// PROTOTYPE — el tecolote, the piñata great horned owl (the tecolote cornudo), built procedurally once, standing, then
// posed by bones. (Round 1's variant C's body, the user's pick, with round 3's variant A tufts: one broad feather blade a side
// leaning out and back, its tip parted into three lobes.)
//   body    — ONE smooth implicit surface (../paper/sdf.ts): an upright egg body leaning forward (the chest and belly
//             deepest, a rump tapering to a short squared tail fan), a big round head sitting right on it (no neck; a
//             crease under the jaw line) whose front is cut nearly flat into the FACIAL DISC (curved back a little
//             toward its sides, so the eyes show in profile) with a slim raised rim (a ring ruff), two ear tufts rooted at the brow's outer corners leaning out and back, a small hooked beak
//             between and below the eyes, folded wing plates laid on the flanks' own curve (tips reaching the tail),
//             and two short feathered legs (trousers down to thick feathered toes with bare dark talons, soles cut flat
//             on y = 0). Eye sockets are carved in; the beak is meshed whole and cut along its gape (splitBeak), a dark
//             mouth merged in behind it, so the opened beak shows a pink gape.
//             Tecolote space: +x forward (the face), +y up (the ground is y = 0), +z the owl's left.
//             The mesher's even grid is then thinned (../paper/simplify.ts), the inked beak pinned at full resolution.
//   regions — a 3D grid of band regions painted per part (a cacao body, a disc (DISCS) in a plum rim with a cream brow
//             V, a white throat bib, a cream breast barred with broken rust bars on tile rows, the folded wings banded
//             turquoise and magenta, the same on the tufts' tips, cream trousers); ../paper/tileMaterial.ts lays paper
//             tiles over it, one region per tile. The beak and talons stay bare; the beak's horn and gape are ink.
//   skin    — vertices are weighted to 16 bones by how near they are to each group of parts; the head's swivel is
//             spread over two neck bones and the head across a band of the neck and upper chest (see twistOf), so the
//             skin twists smoothly; only the nearest leg counts; the jaw takes the lower mandible, split from the head
//             exactly along the beak's gape.
//   pose    — the legs are posed by two-bone IK from foot targets on the ground, so planted feet stay put.
//   flaps   — sparse tile-sized paper sheets at the silhouette only (../paper/flaps.ts outline mode): on the back and
//             flanks, the tufts and the trousers; none on the face, the breast, the beak or the toes.
import * as THREE from 'three'
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'

/** Paper tile size — the fox's paper (the owl is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size: the beak's closed gape stays a thin line and the talons keep their points. */
const MESH_H = 0.0085
/** The body's simplification (the gallo's). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.002, weights: { normal: 8, planeBias: 4, shade: 6 } }
/** Vertices this close to ink (the beak and its gape) keep the fine mesh's spacing. */
const INK_KEEP = 0.025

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
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)
const dist3 = (x: number, y: number, z: number, c: V3) => Math.hypot(x - c[0], y - c[1], z - c[2])
/** the rotation by `a` (rad) in the xy plane, as ellipsoid axes (x along, y up, z across) */
const tilted = (a: number): [V3, V3, V3] => [
  [Math.cos(a), Math.sin(a), 0],
  [-Math.sin(a), Math.cos(a), 0],
  [0, 0, 1],
]

// ── shape ───────────────────────────────────────────────────────────────────
/**
 * The owl's numbers. Body parts are ellipsoids (centre, radii); the torso's radii are [front-back, along its lean
 * axis, side to side] and it leans forward by `lean` (rad from upright, its top forward). The head is an ellipsoid
 * whose front is cut at `face` of its depth in front of its centre, curved back toward the sides (`dish.curve`: how far
 * back per z², so the eyes sit on its slopes and show in profile), then dished a hair (`dish`: depth, the ellipse's
 * half-height and half-width, its centre's head-local height) and ringed by a slim raised ruff (a tube round the dish's
 * edge, radius `ruff.r`, its top middle dipped by `ruff.dip` between the brows). Eyes: head-local height and how far
 * out, and a size factor on the stage's eye. Beak: its root's head-local height, its pitch (rad, − = pointing down),
 * length and root radius. Tufts: see TuftSpec. Legs (the side plane, x and y): hip → hock → ankle,
 * their distance from the middle and the trousers' radius at each, and the forward toes' length. Tail: a flat fan from
 * `root` to `end` (x, y), half-width at each, half-thickness. Wing: the folded wing's outline on the flank, a teardrop
 * from the shoulder circle (`s`, radius `sr`) to the tip (`t`, `tr`). Neck: the band (y) the head's swivel is spread
 * over.
 */
interface Shape {
  lean: number
  torso: { c: V3; r: V3 }
  chest: { c: V3; r: V3 }
  belly: { c: V3; r: V3 }
  rump: { c: V3; r: V3 }
  head: { c: V3; r: V3 }
  face: number
  dish: { depth: number; r: [number, number]; y: number; curve: number }
  ruff: { r: number; dip: number }
  eye: { y: number; z: number; scale: number; out: number }
  beak: { y: number; pitch: number; len: number; r: number }
  tuft: TuftSpec
  leg: { hip: [number, number]; hock: [number, number]; ankle: [number, number]; z: [number, number, number]; r: [number, number, number]; toe: number }
  tail: { root: [number, number]; end: [number, number]; w: [number, number]; th: number }
  wing: { s: [number, number]; sr: number; t: [number, number]; tr: number }
  neck: [number, number]
}

/**
 * The ear tufts: one broad flattened feather per side whose tip parts into three lobes (two small notches, so the
 * outline breaks like a feather tuft's, not a cat ear's smooth triangle). Rooted on the disc's rim at the angle `at`
 * (rad, up from the rim's side) and `rim` × its radius out, `inset` behind the face's front (so it grows out of the
 * brow); leaning back and out (rad); its length from the root and its half-width; `turn`: its flat face turned from
 * facing out (0) toward facing forward (π/2).
 */
interface TuftSpec {
  at: number
  rim: number
  inset: number
  back: number
  out: number
  len: number
  r: number
  turn: number
}

/** A leaner, taller upright egg with the feathered legs showing and a longer tail; a head a little wider than round 1's
 * (the tecolotito's) with bigger eyes set lower; a nearly flush face in a slim rim. */
const SHAPE: Shape = {
  lean: 0.3,
  torso: { c: [-0.03, 0.36, 0], r: [0.17, 0.26, 0.215] },
  chest: { c: [0.03, 0.36, 0], r: [0.13, 0.17, 0.185] },
  belly: { c: [0.02, 0.235, 0], r: [0.12, 0.09, 0.15] },
  rump: { c: [-0.14, 0.25, 0], r: [0.11, 0.09, 0.13] },
  head: { c: [0.075, 0.66, 0], r: [0.215, 0.165, 0.222] },
  face: 0.488,
  dish: { depth: 0.007, r: [0.148, 0.168], y: 0.004, curve: 1.6 },
  ruff: { r: 0.011, dip: 0.012 },
  eye: { y: 0.012, z: 0.077, scale: 1.08, out: 0.44 },
  beak: { y: -0.045, pitch: -0.36, len: 0.078, r: 0.03 },
  tuft: { at: 0.9, rim: 1.03, inset: 0.035, back: 0.5, out: 0.45, len: 0.21, r: 0.038, turn: 0.85 },
  leg: { hip: [0.05, 0.23], hock: [0.0, 0.13], ankle: [0.06, 0.04], z: [0.085, 0.095, 0.095], r: [0.055, 0.05, 0.04], toe: 0.08 },
  tail: { root: [-0.17, 0.25], end: [-0.3, 0.155], w: [0.055, 0.072], th: 0.016 },
  wing: { s: [0.02, 0.39], sr: 0.1, t: [-0.29, 0.175], tr: 0.03 },
  neck: [0.32, 0.54],
}

/** the eye's size factor on the stage's eye (the builder applies it to the sockets, the stage to the Eye) */
export const EYE_GROW = SHAPE.eye.scale

/** the plane of the flat face (x) at its middle */
const faceX = (S: Shape) => S.head.c[0] + S.face * S.head.r[0]
/** the face's front (x) at z: curved back a little toward the sides */
const faceAt = (S: Shape, z: number) => faceX(S) - S.dish.curve * z * z
/** the facial disc's ellipse coordinate at (y, z): 0 in the middle, 1 on the dish's edge */
const discRho = (S: Shape, y: number, z: number) => Math.hypot((y - S.head.c[1] - S.dish.y) / S.dish.r[0], z / S.dish.r[1])
/** the torso's front-back middle at height y (it leans) */
const axisX = (S: Shape, y: number) => S.torso.c[0] + (y - S.torso.c[1]) * Math.tan(S.lean)

/** the ridge down the middle of the face, between the eyes to the chin, that the beak sits on (an owl's disc is two
 * dishes, one round each eye): its half-width, and how much of the dish's depth it fills */
const RIDGE = { w: 0.036, fill: 0.9 }

/**
 * The head: an ellipsoid with its front cut (a smooth max against the face's front, faceAt: flat up and down, curving
 * back a little toward the sides) and dished a hair: pushed back by the dish's depth in the middle, (1 − ρ²)² so it
 * meets the face without a crease, except down a ridge in the middle from between the eyes to the chin (RIDGE), so the
 * beak stands out of the face. The dish is very shallow: the face reads full and the eyes stand out of it in profile.
 * info: the ellipsoid's.
 */
/** The nape: a soft mass filling the pinch between the back of the head and the back, so in profile the back runs on
 * from the crown to the tail (an owl has no neck to see; the head's slight crease stays only under the jaw line). */
const NAPE = { c: [-0.085, 0.535, 0] as V3, r: [0.1, 0.095, 0.155] as V3, k: 0.06 }
function napePart(): Part {
  return ellipsoid('nape', NAPE.c, NAPE.r, NAPE.k)
}

function headPart(S: Shape): Part {
  // (blended on by a little less than the body's parts: a slight crease at the nape and under the jaw line)
  const e = ellipsoid('head', S.head.c, S.head.r, 0.04)
  const ey = S.head.c[1] + S.eye.y
  const dist = (x: number, y: number, z: number) => {
    const rho = discRho(S, y, z)
    const ridge = RIDGE.fill * Math.exp(-((z / RIDGE.w) ** 2)) * smooth(ey + 0.02, ey - 0.045, y)
    const dish = rho < 1 ? S.dish.depth * (1 - rho * rho) ** 2 * (1 - ridge) : 0
    return smax(e.dist(x, y, z), x - faceAt(S, z) + dish, 0.035)
  }
  return { ...e, dist, info: e.info }
}

/** The ruff: a slim ring tube round the dish's edge, just proud of the face (its top dipped between the brows, so the
 * rim runs down into a V over the beak): a rim line framing the face, not a hood. */
function ruffPart(S: Shape): Part {
  const pts = ruffRing(S)
  return tube('ruff', pts, pts.map(() => S.ruff.r), 0.02)
}

/** the ruff's centre line: round the dish's edge, its top middle dipped */
function ruffRing(S: Shape): V3[] {
  const pts: V3[] = []
  const N = 40
  const cy = S.head.c[1] + S.dish.y
  for (let i = 0; i <= N; i++) {
    const a = (2 * Math.PI * i) / N
    const y = Math.sin(a) * (S.dish.r[0] + S.ruff.r * 0.5)
    const z = Math.cos(a) * (S.dish.r[1] + S.ruff.r * 0.5)
    const dip = y > 0 ? S.ruff.dip * Math.exp(-((z / 0.06) ** 2)) : 0
    pts.push([faceAt(S, z) - S.ruff.r * 0.55, cy + y - dip, z])
  }
  return pts
}

/**
 * A ribbon: a flat feather along a polyline (the gallo's), its flat faces toward ±`normal` (one for all, or one per
 * point). Per sample a half-width `w` across it; half-thickness `th`; in section a rounded rectangle (edges rounded by
 * `edge` ≤ th). info: `t` along it (0 … 1).
 */
function ribbon(name: string, pts: V3[], w: number[], normal: V3 | V3[], th: number, edge = th): Part {
  const nAt = (i: number): V3 => (Array.isArray(normal[0]) ? (normal as V3[])[i]! : (normal as V3))
  const segs = pts.slice(0, -1).map((a, i) => {
    const b = pts[i + 1]!
    const ab = sub(b, a)
    const len = Math.hypot(...ab)
    const n = norm(tangent(add(nAt(i), nAt(i + 1)), norm(ab)))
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

/** the head's front (x) at (y, z): the ellipsoid's, or the cut face where that is further back */
function headFrontX(S: Shape, y: number, z: number) {
  const { c, r } = S.head
  const q = 1 - ((y - c[1]) / r[1]) ** 2 - (z / r[2]) ** 2
  return Math.min(c[0] + r[0] * Math.sqrt(Math.max(0, q)), faceAt(S, z))
}

/** a tuft's frame (side +1 = left): its root in the brow (on the disc's rim, a little behind the face), the direction
 * it rises (back and out), its flat face's normal, and `front`: across the flat face toward its front edge (the one
 * forward and toward the middle) */
function tuftFrame(S: Shape, side: 1 | -1) {
  const T = S.tuft
  const y = S.head.c[1] + S.dish.y + S.dish.r[0] * T.rim * Math.sin(T.at)
  const z = S.dish.r[1] * T.rim * Math.cos(T.at)
  const root: V3 = [headFrontX(S, y, z) - T.inset, y, z * side]
  const dir: V3 = [-Math.sin(T.back) * Math.cos(T.out), Math.cos(T.back) * Math.cos(T.out), side * Math.sin(T.out)]
  const nrm = norm(tangent([Math.sin(T.turn), 0, Math.cos(T.turn) * side], dir))
  const a = norm(cross(nrm, dir))
  const front = a[0] - a[2] * side > 0 ? a : mul(a, -1)
  return { root, dir, nrm, front }
}

/** the blade's half-width along it (× the tuft's): a feather's, narrow at the root, fullest a third of the way up,
 * tapering to a soft point (the envelope of its core and tip lobes); its half-thickness, edge rounding, how far it bends
 * back toward the tip and curls out (× its length) */
const BLADE_W = [0.55, 0.8, 0.96, 1, 0.97, 0.86, 0.68, 0.46, 0.24, 0.08]
const BLADE = { th: 0.012, edge: 0.0065, bend: 0.16, curl: 0.2 }
/** the blade's solid core runs up to this share of its length (its half-width along it, × the tuft's); over its top the
 * three tip lobes take over */
const BLADE_CORE = { len: 0.86, w: [0.55, 0.8, 0.96, 1, 0.97, 0.86, 0.68, 0.5, 0.36, 0.24] }
/** the tip lobes: [across the blade from its middle toward its front edge (× the tuft's half-width), fanned apart
 * (rad, + = toward the front edge), length ×]; each from LOBE_FROM of the length up, fanned only a little so they
 * part at the tip: one soft point with two small notches */
// (parting only over the last fifth, fanned a hair: longer and wider apart they splayed into fingers in profile)
const LOBES: [number, number, number][] = [
  [0.17, 0.02, 0.9],
  [0, 0, 1],
  [-0.17, -0.02, 0.93],
]
const LOBE_FROM = 0.7
/** a lobe's half-width along it (× the tuft's): a slim feather tip */
const LOBE_W = [0.52, 0.52, 0.48, 0.41, 0.32, 0.22, 0.12, 0.04]
/** the plum edge up the tuft's outer edge (the rim running on): how far in from that edge */
const TUFT_EDGE = 0.021

/**
 * One ear tuft (side +1 = left), rooted in the brow's outer corner and leaning out and back (see TuftSpec): a broad
 * flat feather blade bending back a little toward its tip, whose top parts into three slim lobes (two small notches).
 * info: `t` along it (0 root … 1 tip), `a` the lobe's index, `r` how far in from its outer edge (the one the disc's
 * rim runs on up into).
 */
function tuftPart(S: Shape, side: 1 | -1): Part {
  const T = S.tuft
  const { root, dir, nrm, front } = tuftFrame(S, side)
  const name = side === 1 ? 'tuftL' : 'tuftR'
  const bend = norm(tangent([-1, 0, 0], dir))
  const out0 = norm(cross(dir, nrm))
  const outward = out0[2] * side > 0 ? out0 : mul(out0, -1)
  /** the blade's axis at s (length from the root): bending back and curling out toward the tip */
  const at = (s: number): V3 => add(add(add(root, dir, s), bend, (BLADE.bend * s * s) / T.len), outward, (BLADE.curl * s * s) / T.len)
  const subs: { part: Part; j: number; t0: number; t1: number }[] = []
  const nc = BLADE_CORE.w.length - 1
  const coreLen = T.len * BLADE_CORE.len
  subs.push({
    part: ribbon(`${name}c`, BLADE_CORE.w.map((_, i) => at((i / nc) * coreLen)), BLADE_CORE.w.map((k) => k * T.r), nrm, BLADE.th, BLADE.edge),
    j: 1,
    t0: 0,
    t1: BLADE_CORE.len,
  })
  const nl = LOBE_W.length - 1
  const s0 = LOBE_FROM * T.len
  LOBES.forEach(([shift, fan, kLen], j) => {
    const s1 = kLen * T.len
    const pts = LOBE_W.map((_, i) => {
      const s = s0 + ((s1 - s0) * i) / nl
      return add(at(s), front, shift * T.r + Math.sin(fan) * (s - s0))
    })
    subs.push({ part: ribbon(`${name}${j}`, pts, LOBE_W.map((k) => k * T.r), nrm, BLADE.th * 0.9, BLADE.edge * 0.9), j, t0: LOBE_FROM, t1: kLen })
  })
  const n = BLADE_W.length - 1
  const widthAt = (t: number) => {
    const f = Math.min(n - 1e-6, Math.max(0, t * n))
    const i = Math.floor(f)
    return BLADE_W[i]! + (BLADE_W[i + 1]! - BLADE_W[i]!) * (f - i)
  }
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const { part: q } of subs)
    for (let j = 0; j < 3; j++) {
      lo[j] = Math.min(lo[j]!, q.bc[j]! - q.br)
      hi[j] = Math.max(hi[j]!, q.bc[j]! + q.br)
    }
  return {
    name,
    // (a small fillet: grown out of the brow, not a broad-based ear)
    k: 0.015,
    bc: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2],
    br: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2,
    dist(x, y, z) {
      let d = 1e9
      // blended by only a hair, so the lobes keep their notches
      for (const { part: q } of subs) d = smin(d, q.dist(x, y, z), 0.005)
      return d
    },
    info(x, y, z, out) {
      let bd = Infinity
      let best = subs[0]!
      for (const l of subs) {
        const d = l.part.dist(x, y, z)
        if (d < bd) {
          bd = d
          best = l
        }
      }
      best.part.info(x, y, z, out)
      out.t = best.t0 + out.t * (best.t1 - best.t0)
      out.a = best.j
      out.r = T.r * widthAt(out.t) + dot(sub([x, y, z], at(out.t * T.len)), front)
    },
  }
}

/** The tail: a short flat fan from the rump, back and down, its end cut square. info: `t` along it. */
function tailPart(S: Shape): Part {
  const { root, end, w, th } = S.tail
  const d = norm([end[0] - root[0], end[1] - root[1], 0])
  const up: V3 = [-d[1], d[0], 0]
  const n = up[1] < 0 ? mul(up, -1) : up
  const at = (u: number): V3 => [root[0] + (end[0] - root[0]) * u, root[1] + (end[1] - root[1]) * u, 0]
  // run on a little past the end, then cut square there
  const r = ribbon('tail', [at(0), at(0.35), at(0.7), at(1.15)], [w[0], w[0] + (w[1] - w[0]) * 0.5, w[1], w[1]], n, th, 0.01)
  const e: V3 = [end[0], end[1], 0]
  return {
    ...r,
    k: 0.045,
    dist: (x, y, z) => smax(r.dist(x, y, z), dot(sub([x, y, z], e), d), 0.012),
  }
}

/** iq's uneven capsule in 2D: from a (radius ra) to b (radius rb) */
function roundCone2(ax: number, ay: number, ra: number, bx: number, by: number, rb: number) {
  const h = Math.hypot(bx - ax, by - ay)
  const ux = (bx - ax) / h
  const uy = (by - ay) / h
  const b = (ra - rb) / h
  const a = Math.sqrt(1 - b * b)
  return {
    h,
    /** distance, and how far along (0 … 1) */
    at(x: number, y: number): [number, number] {
      const qy = (x - ax) * ux + (y - ay) * uy
      const qx = Math.abs(-(x - ax) * uy + (y - ay) * ux)
      const k = -b * qx + a * qy
      const t = Math.min(1, Math.max(0, qy / h))
      if (k < 0) return [Math.hypot(qx, qy) - ra, t]
      if (k > a * h) return [Math.hypot(qx, qy - h) - rb, t]
      return [qx * a + qy * b - ra, t]
    },
  }
}

/**
 * The flank's surface (z, the left side) over a grid of (x, y), so the folded wing can be laid onto it (the gallo's):
 * `at(x, y)` the body's side there (bilinear between the cells).
 */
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
        let s = 0
        while (body(x, y, s) < 0 && s < 0.4) s += 0.01
        lo = Math.max(0, s - 0.01)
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

/** the folded wing plate: half-thickness, its middle's height off the flank, the rounding of its rim, and the least
 * distance from the middle its tip keeps (past the body, over the tail's sides) */
const WING = { th: 0.013, off: 0.012, rim: 0.008, floor: 0.058 }

/**
 * A folded wing (side +1 = left): a plate lying on the flank's own curve (its middle a little off the body's side, so
 * the plate's outer face stands proud with a rounded rim all round), cut to a teardrop from the shoulder back to the
 * tip over the tail. info: `t` from the shoulder (0) to the tip (1).
 */
function wingPart(S: Shape, side: 1 | -1, flank: (x: number, y: number) => number): Part {
  const W = S.wing
  const outline = roundCone2(W.s[0], W.s[1], W.sr, W.t[0], W.t[1], W.tr)
  const mid = (x: number, y: number) => Math.max(flank(x, y), WING.floor) + WING.off
  const dist = (x: number, y: number, z: number) => {
    const a = outline.at(x, y)[0] + WING.rim
    const b = Math.abs(z * side - mid(x, y)) - WING.th + WING.rim
    return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - WING.rim
  }
  const bc: V3 = [(W.s[0] + W.t[0]) / 2, (W.s[1] + W.t[1]) / 2, side * 0.17]
  return {
    name: side === 1 ? 'wingL' : 'wingR',
    k: 0.01,
    bc,
    br: outline.h / 2 + W.sr + 0.12,
    dist,
    info(x, y, _z, out) {
      out.t = outline.at(x, y)[1]
      out.a = 0
      out.r = 0
    },
  }
}

/** leg sub-parts (PartInfo.a of a leg): the feathered trousers, the feathered toes, the bare talons */
const LEG_SUB = { trousers: 0, toe: 1, talon: 2 } as const

/** a leg's joints (side +1 = left) */
function legJoints(S: Shape, side: 1 | -1) {
  const L = S.leg
  return {
    hip: [L.hip[0], L.hip[1], L.z[0] * side] as V3,
    hock: [L.hock[0], L.hock[1], L.z[1] * side] as V3,
    ankle: [L.ankle[0], L.ankle[1], L.z[2] * side] as V3,
  }
}

/**
 * One leg (side +1 = left) as a single part: the feathered trousers (one 3-point tapered tube, hip → hock → ankle),
 * three thick feathered toes forward and one back flat on the ground, each with a dark curved talon. The sole is cut
 * flat on y = 0.
 */
function legPart(S: Shape, side: 1 | -1): Part {
  const { hip, hock, ankle } = legJoints(S, side)
  const z = ankle[2]
  const pieces: { part: Part; sub: number; k: number }[] = [{ part: tube('trousers', [hip, hock, ankle], S.leg.r, 0), sub: LEG_SUB.trousers, k: 0 }]
  const foot: V3 = [ankle[0], 0.024, z]
  const TOES: [number, number][] = [
    [0, S.leg.toe],
    [0.46, S.leg.toe * 0.92],
    [-0.46, S.leg.toe * 0.92],
    [Math.PI, S.leg.toe * 0.6],
  ]
  for (const [a, len] of TOES) {
    const d: V3 = [Math.cos(a), 0, Math.sin(a) * side]
    const tip: V3 = [foot[0] + d[0] * len, 0.019, z + d[2] * len]
    pieces.push({ part: tube('toe', [foot, tip], [0.025, 0.018], 0), sub: LEG_SUB.toe, k: 0.02 })
    // the talon: hooked down from the toe's tip
    const talon: V3[] = [add(tip, d, 0.004), add(add(tip, d, 0.02), [0, 0.001, 0]), add(add(tip, d, 0.032), [0, -0.012, 0])]
    pieces.push({ part: tube('talon', talon, [0.0095, 0.0068, 0.0026], 0), sub: LEG_SUB.talon, k: 0.005 })
  }
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const { part: q } of pieces)
    for (let j = 0; j < 3; j++) {
      lo[j] = Math.min(lo[j]!, q.bc[j]! - q.br)
      hi[j] = Math.max(hi[j]!, q.bc[j]! + q.br)
    }
  return {
    name: side === 1 ? 'legL' : 'legR',
    k: 0,
    bc: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2],
    br: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2,
    dist(x, y, zz) {
      let d = 1e9
      for (const { part: q, k } of pieces) {
        if (dist3(x, y, zz, q.bc) - q.br > d + k) continue
        d = smin(d, q.dist(x, y, zz), k)
      }
      return -smin(-d, y, 0.004)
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

/** the legs are joined to each other with only a hair of blend (the fox's), then that union onto the body */
const LEG_UNION_K = 0.008
const LEG_K = 0.04

/** The whole field: the body's parts blended in order, the legs unioned with each other, then onto the body. */
function owlField(parts: Part[], legs: Part[]): Field {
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

/** the trunk: torso, chest, belly, rump (what the wings are laid on) */
function trunkParts(S: Shape): Part[] {
  return [
    // its long axis leaning forward (top forward) by `lean`
    ellipsoid('torso', S.torso.c, S.torso.r, 0, tilted(-S.lean)),
    ellipsoid('chest', S.chest.c, S.chest.r, 0.1),
    ellipsoid('belly', S.belly.c, S.belly.r, 0.08),
    ellipsoid('rump', S.rump.c, S.rump.r, 0.07, tilted(-0.5)),
  ]
}

// ── beak ────────────────────────────────────────────────────────────────────
/**
 * The beak's own frame: `o` its root on the face (the gape's corners), `u` along it (forward and down), `v` square to
 * it on the upper mandible's side (up and forward); z across. Its gape is the plane v = 0: the beak is meshed whole,
 * then cut there (splitBeak), the upper mandible on the head and the lower on the jaw.
 */
interface BeakFrame {
  o: V3
  u: V3
  v: V3
}
const toW = (F: BeakFrame, u: number, v: number, z: number): V3 => [F.o[0] + F.u[0] * u + F.v[0] * v, F.o[1] + F.u[1] * u + F.v[1] * v, F.o[2] + z]
const toL = (F: BeakFrame, p: V3): V3 => {
  const q = sub(p, F.o)
  return [dot(q, F.u), dot(q, F.v), q[2]]
}

/**
 * The beak (in its frame, see BeakFrame, whose gape plane runs forward and a little down from the face): the culmen, a
 * cone arching up out of the face and curving down in a hook that ends on the gape, and under it the lower mandible,
 * a smaller cone standing out of the face below the gape and tapering to a point tucked just behind the hook. Meshed
 * whole, closed they are one hooked beak with a hairline gape; both a little narrower than tall.
 */
function beakParts(S: Shape, F: BeakFrame): Part[] {
  const { len: L, r } = S.beak
  // (a broad blunt scoop, as wide as the upper at its root, flatter than it is wide and ending under the hook
  // (LOWER_END): opened, the V's lower arm is a solid dark bill round the pink floor; a long pointed cone read, from
  // below, as a tongue sticking out)
  const lower = [
    [-0.03, -0.44 * r],
    [0.3 * L, -0.42 * r],
    [0.6 * L, -0.34 * r],
    [LOWER_END * L, -0.2 * r],
  ].map(([u, v]) => toW(F, u!, v!, 0))
  const culmen = [
    [-0.025, 0.7 * r],
    [0.3 * L, 0.94 * r],
    [0.62 * L, 0.8 * r],
    [0.9 * L, 0.42 * r],
    [1.06 * L, 0.1 * r],
  ].map(([u, v]) => toW(F, u!, v!, 0))
  const mid = toW(F, 0.4 * L, 0, 0)
  return [
    squashed(tube('beak', lower, [0.68 * r, 0.64 * r, 0.54 * r, 0.36 * r], 0.008), mid, F.v, 0.72),
    squashed(tube('culmen', culmen, [0.86 * r, 0.68 * r, 0.46 * r, 0.26 * r, 0.1 * r], 0.008), mid, [0, 0, 1], 0.74),
  ]
}

/** where the lower bill ends, along the beak (× its length): tucked under the hook, which reaches ~1.06 */
const LOWER_END = 0.84

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['body', 'dark', 'belly', 'bar', 'bib', 'disc', 'rim', 'brow', 'turq', 'magenta', 'leg', 'beak', 'talon', 'sun', 'fire', 'leaf', 'violet'] as const
export type Region = (typeof REGIONS)[number]
export const PALETTE: Record<Region, Rgb> = {
  // a warm cacao / cinnamon brown, and a deeper one for the back's bars
  body: [0x8c, 0x4d, 0x2a],
  dark: [0x5c, 0x2f, 0x1c],
  belly: [0xf3, 0xe3, 0xc2],
  bar: [0xb8, 0x52, 0x22],
  bib: [0xfb, 0xf7, 0xee],
  // (the disc's and the brows' colours are the chosen disc's: see DISCS)
  disc: [0xd2, 0x8e, 0x50],
  rim: [0x4e, 0x17, 0x3c],
  brow: [0xf7, 0xed, 0xd6],
  turq: [0x2b, 0xb3, 0xb1],
  magenta: [0xd6, 0x31, 0x7a],
  leg: [0xf1, 0xe2, 0xbe],
  beak: [0x3b, 0x3f, 0x4c],
  talon: [0x2a, 0x2a, 0x33],
  // the alebrije's other colours (see LOOKS)
  sun: [0xff, 0xd0, 0x3a],
  fire: [0xff, 0x7a, 0x1e],
  leaf: [0x8c, 0xcf, 0x3f],
  violet: [0x7b, 0x4f, 0xd1],
}

/**
 * The colour schemes (?look=): the body and its darker shade, the breast and trousers, and the accents recoloured over
 * the same painted pattern (the flaps are baked in the look's colours, so each look bakes on its own). rosa: a hot
 * pink piñata; cobalto: a cobalt alebrije on warm yellow; naranja: a cempasúchil orange; cacao: the first, brown.
 */
export type Look = 'rosa' | 'cobalto' | 'naranja' | 'cacao'
export const LOOKS: Record<Look, Partial<Record<Region, Rgb>>> = {
  rosa: {
    body: [0xe8, 0x45, 0x8f],
    dark: [0x9c, 0x1f, 0x5c],
    bar: [0xe8, 0x45, 0x8f],
    magenta: [0x7b, 0x4f, 0xd1],
    violet: [0x3f, 0x2a, 0x9e],
  },
  cobalto: {
    body: [0x2d, 0x56, 0xd6],
    dark: [0x1b, 0x2b, 0x7c],
    belly: [0xff, 0xe7, 0x9e],
    leg: [0xff, 0xe7, 0x9e],
    bar: [0x2d, 0x56, 0xd6],
    turq: [0x22, 0xc7, 0xb8],
    magenta: [0xe8, 0x45, 0x8f],
    sun: [0xff, 0xf3, 0xe0],
  },
  naranja: {
    body: [0xf0, 0x7c, 0x1c],
    dark: [0xa8, 0x3a, 0x0e],
    bar: [0xf0, 0x7c, 0x1c],
    fire: [0xd8, 0x2a, 0x3c],
  },
  cacao: {},
}
const lookPalette = (look: Look): Record<Region, Rgb> => ({ ...PALETTE, ...LOOKS[look] })

/** The facial disc's colour options (?disc=): each with its brow V and the eyes' lid in the disc's colour. cream (the
 * default, the user's pick): a pale ivory like the bib (its V a whiter cream); marigold: a bright cempasúchil orange;
 * cinnamon: a warm tawny a step lighter than the body; pink: a soft piñata pink. */
export type Disc = 'marigold' | 'cinnamon' | 'cream' | 'pink'
export const DISCS: Record<Disc, { disc: Rgb; brow: Rgb; lid: string }> = {
  marigold: { disc: [0xfb, 0x9b, 0x12], brow: [0xfb, 0xf1, 0xdc], lid: '#e88a0c' },
  cinnamon: { disc: [0xd2, 0x8e, 0x50], brow: [0xf7, 0xed, 0xd6], lid: '#c07c42' },
  cream: { disc: [0xef, 0xdf, 0xbc], brow: [0xff, 0xfc, 0xf4], lid: '#dccaa4' },
  pink: { disc: [0xf3, 0x9c, 0xba], brow: [0xfb, 0xf1, 0xe4], lid: '#e08aa8' },
}
/** no paper on the beak and talons */
export const BARE_REGIONS: Region[] = ['beak', 'talon']
export const tecolotePaper = (disc: Disc = 'cream', look: Look = 'cobalto'): Paper => ({
  colors: REGIONS.map((r) => (r === 'disc' ? DISCS[disc].disc : r === 'brow' ? DISCS[disc].brow : lookPalette(look)[r])),
  tileW: TILE_W,
  tileH: TILE_H,
  vox: VOX,
})

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

interface PaintCtx {
  S: Shape
  /** the eyes' centres */
  eyes: V3[]
  beak: BeakFrame
}

/** the tile row a height falls in (side-plane rows are TILE_H tall from y = 0) */
const rowOf = (y: number) => Math.floor(y / TILE_H)
/** a broken bar on every `every`th tile row: short bars, a gap here and there (`keep` of them kept) */
const barAt = (p: V3, every: number, keep: number, seed: number) => {
  const row = rowOf(p[1])
  if (row % every !== 0) return false
  return hash(row, Math.floor((p[2] + 1) / 0.064 + (row % 2) * 0.5), Math.floor((p[0] + 1) / 0.064 + (row % 2) * 0.5), seed) < keep
}
/** where the horn of the beak starts (along it): a little in front of the face, so the root stays in the feathers */
const BEAK_FACE_U = 0.008

/** the brow V's half-width, and the rim ring's (round the ruff's centre line) */
const BROW_W = 0.02
/** the rim ring: out to this ellipse coordinate (1 = the dish's edge) */
const RIM = { out: 1.19 }
/** the white bib: its middle this far under the dish's bottom, and its half-height (the puff's centre); the white
 * reaches from `top` under the dish's bottom (right under the rim, a pale throat under the beak) down to `bottom`, its
 * half-width `w` at the bottom widening upward by `spread` per unit */
const BIB = { below: 0.125, h: 0.06, top: 0.006, bottom: 0.19, w: 0.075, spread: 0.55 }
const bibYOf = (S: Shape) => S.head.c[1] + S.dish.y - S.dish.r[0] - BIB.below

/**
 * The face's paint on the head (and the ruff): inside the dish the disc; the pale V of an owl's brows over it (up from
 * between the eyes, just over each eye's inner top, to the tuft's root: a line in (y, |z|)); round the disc a thin plum
 * ring along the ruff, up the sides to the tufts' roots. null: not the face.
 */
function faceRegion(p: V3, ctx: PaintCtx, jit: number): Region | null {
  const { S } = ctx
  if (p[0] < faceAt(S, p[2]) - 0.08) return null
  const rho = discRho(S, p[1], p[2])
  const e = ctx.eyes[0]!
  const root = tuftFrame(S, 1).root
  // (a straight V, steep, just over the eyes' inner tops; ending at the tuft's inner edge)
  const V: [number, number][] = [
    [e[1] - 0.006, 0],
    // (stopping short of the crown, where the brow's tiles would stand up edge-on)
    [root[1] - 0.012, Math.abs(root[2]) - 0.022],
  ]
  const az = Math.abs(p[2])
  let d = Infinity
  for (let i = 0; i < V.length - 1; i++) {
    const [ay, bz] = V[i]!
    const [cy, dz] = V[i + 1]!
    const sy = cy - ay
    const sz = dz - bz
    const k = Math.min(1, Math.max(0, ((p[1] - ay) * sy + (az - bz) * sz) / (sy * sy + sz * sz)))
    d = Math.min(d, Math.hypot(p[1] - ay - sy * k, az - bz - sz * k))
  }
  if (d < BROW_W + jit * 0.2) return 'brow'
  // (round the sides and the bottom, up to the tufts' roots: over the top the brows and the crown take over)
  // (an even band just outside the dish's edge, near the face: two tiles wide, so it reads as one ring, not blocks)
  if (p[1] < root[1] - 0.01 + jit && p[0] > faceAt(S, p[2]) - 0.06 && rho > 0.985 && rho < RIM.out + jit * 0.8) return 'rim'
  if (rho < 1) return 'disc'
  return null
}

/**
 * Band layout. `jit` is ±half a tile per region cell, so band edges step. Bare parts by part; the face by the dish;
 * the white bib under it; the breast cream (to about 55° round from the front) with broken rust bars on every third
 * tile row; the back and flanks brown with a few dark bars; the wings banded across; the tufts' tips turquoise and
 * magenta; the tail barred; the trousers and toes cream.
 */
/** the alebrije's accents, in the order its bands and rows run through them */
const ACCENTS: Region[] = ['magenta', 'sun', 'turq', 'fire', 'leaf', 'violet']
/** the breast's chevron rows (owl breast feathers, a V pointing down): how much a row rises per unit out from the
 * middle, every how many tile rows a band starts and how many rows it is (two: a one-row band is thinner than the
 * region grid's cells and breaks into scattered tiles), and the colours in turn (on the pale breast) */
const CHEVRON = { rise: 0.55, every: 4, rows: 2, colors: ['magenta', 'turq', 'fire', 'violet'] as Region[] }
/** the back's piñata rings: every how many tile rows, how many rows thick, cycling the accents; between them sparse
 * single-tile dots */
const RINGS = { every: 6, rows: 2, dots: 0.12 }
/** the trousers' cuffs (y, whole tile rows): a magenta ring over the hock, a turquoise one over the toes */
const CUFFS: [number, number, Region][] = [
  [0.1, 0.125, 'magenta'],
  [0.05, 0.075, 'turq'],
]

/** sparse single-tile dots (an alebrije's speckle) in the accents, on every other tile row */
const dotAt = (p: V3, keep: number, seed: number): Region | null => {
  const row = rowOf(p[1])
  if (row % 2 !== 0) return null
  const col = Math.floor((p[2] + 1) / TILE_W + (row % 4) * 0.5)
  const deep = Math.floor((p[0] + 1) / TILE_W)
  return hash(row, col, deep, seed) < keep ? ACCENTS[Math.floor(hash(row, col, deep, seed + 1) * ACCENTS.length)]! : null
}

function regionOf(name: string, info: PartInfo, jit: number, p: V3, ctx: PaintCtx): Region {
  const { S } = ctx
  if (name === 'legL' || name === 'legR') {
    if (info.a === LEG_SUB.talon) return 'talon'
    // (cuffs as whole rings on tile rows: no jitter)
    if (info.a === LEG_SUB.trousers) for (const [lo, hi, r] of CUFFS) if (p[1] >= lo && p[1] < hi) return r
    return 'leg'
  }
  if (name === 'beak' || name === 'culmen') return toL(ctx.beak, p)[0] > BEAK_FACE_U + 0.03 ? 'beak' : 'disc'
  if (name === 'ruff') return faceRegion(p, ctx, jit) ?? 'body'
  if (name.startsWith('tuft')) {
    // (no pale inside: head-on it reads as a cat ear's)
    const t = info.t + jit
    // stepped bands up to the points (sun, fire, magenta, turquoise at the tips); a plum line up the outer edge, the
    // rim running on
    if (t > 0.86) return 'turq'
    if (t > 0.72) return 'magenta'
    if (t > 0.58) return 'fire'
    if (t > 0.44) return 'sun'
    return info.r < TUFT_EDGE + jit * 0.3 ? 'rim' : 'body'
  }
  if (name === 'wingL' || name === 'wingR') {
    // the shoulder's coverts darker than the flank (so the folded wing's outline reads), dotted; a rainbow of bands
    // across (sun, turquoise, magenta, fire); the primaries dark with bars in the sun's colour
    const t = info.t + jit * 1.2
    if (t < 0.2) return dotAt(p, 0.2, 31) ?? 'dark'
    if (t < 0.3) return 'sun'
    if (t < 0.4) return 'turq'
    if (t < 0.5) return 'magenta'
    if (t < 0.6) return 'fire'
    // (the primaries dark, barred only here and there: their tips must read against the tail's paler fan)
    return barAt(p, 3, 0.5, 5) ? 'sun' : 'dark'
  }
  if (name === 'openL' || name === 'openR') {
    // the open wing in the folded plate's colours, banded across it the same way: the flank's brown at the root, the
    // inner wing dark (its secondaries barred cream parallel to the trailing edge), a turquoise and a magenta band
    // across, then the primaries dark barred cream across the span (a stripe along the span read as a racing stripe)
    // (the same rainbow as the folded plate, and the inner wing's coverts dotted)
    const t = info.t + jit * 0.8
    if (t < 0.08) return 'body'
    if (t < 0.3) return info.r > 0.55 ? (Math.floor((info.r - 0.55) / 0.12) % 2 === 0 ? 'sun' : 'dark') : (dotAt(p, 0.2, 37) ?? 'dark')
    if (t < 0.37) return 'sun'
    if (t < 0.44) return 'turq'
    if (t < 0.51) return 'magenta'
    if (t < 0.58) return 'fire'
    return Math.floor((t - 0.58) / 0.075) % 2 === 1 ? 'sun' : 'dark'
  }
  // the tail striped across in the accents, every other tile row
  if (name === 'tail') {
    const row = rowOf(p[1])
    return row % 2 === 0 ? ACCENTS[(row / 2) % ACCENTS.length]! : 'body'
  }
  if (name === 'head') {
    const f = faceRegion(p, ctx, jit)
    if (f) return f
  }
  // the white bib: right under the disc's rim (the pale throat under the beak), narrowing down the front
  // (the swivel's twist runs through its top; all white there, so no edge shears but its sides)
  const bibY = bibYOf(S)
  const dishBottom = S.head.c[1] + S.dish.y - S.dish.r[0]
  const front = p[0] - axisX(S, p[1])
  const bibLo = dishBottom - BIB.bottom
  if (front > 0.05 && p[1] + jit < dishBottom - BIB.top && p[1] + jit > bibLo && Math.abs(p[2]) + jit < BIB.w + BIB.spread * (p[1] - bibLo)) return 'bib'
  // (no bars or rings on the head: a row of them reads as a headband; dots only)
  if (name === 'head') return dotAt(p, RINGS.dots, 41) ?? 'body'
  // the breast and belly: cream round the front, with rows of chevrons (a V pointing down) in the accents
  const ang = Math.atan2(Math.abs(p[2]), front)
  if (ang + jit * 3 < 0.95 && p[1] < bibY + 0.02) {
    const row = rowOf(p[1] + CHEVRON.rise * Math.abs(p[2]))
    return row % CHEVRON.every < CHEVRON.rows ? CHEVRON.colors[Math.floor(row / CHEVRON.every) % CHEVRON.colors.length]! : 'belly'
  }
  // the back and flanks: the body colour ringed like a piñata (whole tile rows, cycling the accents), dotted between
  const row = rowOf(p[1])
  if (row % RINGS.every < RINGS.rows) return ACCENTS[Math.floor(row / RINGS.every) % ACCENTS.length]!
  return dotAt(p, RINGS.dots, 17) ?? 'body'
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
/** root · body (pivoting at the hips) · two neck bones · head · jaw · the tufts · tail · bib · thigh, shank and foot per
 * leg (the legs hang from the root, so the body's lean and waddle never move the hips' IK) */
export const BONES = ['root', 'body', 'neck1', 'neck2', 'head', 'jaw', 'tuftL', 'tuftR', 'tail', 'bib', 'thighL', 'thighR', 'shankL', 'shankR', 'footL', 'footR'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 3, 4, 4, 4, 1, 1, 0, 0, 10, 11, 12, 13]
export const BODY_BONE = 1
export const HEAD_BONE = 4
export const JAW_BONE = 5
export const TAIL_BONE = 8
export const BIB_BONE = 9

/** The rig: every bone's pivot (rest pose) and the legs' IK numbers. Pure numbers: the stage uses it too. */
export interface Rig {
  pivots: V3[]
  hip: [number, number]
  thighA: number
  shankA: number
  l1: number
  l2: number
  ankle: [number, number]
}

/** the jaw's hinge, in the beak's frame: just behind and under the gape's corners, so the lower mandible swings down
 * and back as a wedge and the gape opens to a V from its corners */
const JAW_HINGE_L: [number, number] = [-0.026, -0.006]

/** The beak's frame on the plain face (see BeakFrame): its root where a ray forward from inside the head meets the
 * dish, at the beak's height. */
function beakFrame(S: Shape, f: Field): BeakFrame {
  const { p } = hitSurface(f, add(S.head.c, [0, S.beak.y, 0]), [1, 0, 0])
  const a = S.beak.pitch
  return { o: add(p, [-0.004, 0, 0]), u: [Math.cos(a), Math.sin(a), 0], v: [-Math.sin(a), Math.cos(a), 0] }
}

/** The rig (the jaw hinges in the beak's frame). */
function rigFrom(S: Shape, F: BeakFrame): Rig {
  const hc = S.head.c
  const [n0, n1] = S.neck
  const nx = (hc[0] + axisX(S, n0)) / 2
  const L = S.leg
  const pivots: V3[] = [
    [0, 0, 0],
    [L.hip[0], L.hip[1], 0],
    [nx, n0 + (n1 - n0) / 3, 0],
    [nx + 0.01, n0 + (2 * (n1 - n0)) / 3, 0],
    [hc[0] - 0.02, n1, 0],
    toW(F, JAW_HINGE_L[0], JAW_HINGE_L[1], 0),
    tuftFrame(S, 1).root,
    tuftFrame(S, -1).root,
    [S.tail.root[0] + 0.02, S.tail.root[1], 0],
    [axisX(S, n0), n0 + 0.02, 0],
    [L.hip[0], L.hip[1], L.z[0]],
    [L.hip[0], L.hip[1], -L.z[0]],
    [L.hock[0], L.hock[1], L.z[1]],
    [L.hock[0], L.hock[1], -L.z[1]],
    [L.ankle[0], L.ankle[1], L.z[2]],
    [L.ankle[0], L.ankle[1], -L.z[2]],
  ]
  return {
    pivots,
    hip: L.hip,
    ankle: L.ankle,
    thighA: Math.atan2(L.hock[1] - L.hip[1], L.hock[0] - L.hip[0]),
    shankA: Math.atan2(L.ankle[1] - L.hock[1], L.ankle[0] - L.hock[0]),
    l1: Math.hypot(L.hock[0] - L.hip[0], L.hock[1] - L.hip[1]),
    l2: Math.hypot(L.ankle[0] - L.hock[0], L.ankle[1] - L.hock[1]),
  }
}

/** the parts before the beak (the beak's root is found on them); the folded wings apart (they are hinged pieces of
 * their own, see wingPieces), laid on the trunk's flanks */
function headlessParts(S: Shape): { parts: Part[]; legs: Part[]; wings: [Part, Part]; flank: (x: number, y: number) => number } {
  const trunk = trunkParts(S)
  const trunkField = fieldOf(trunk)
  const W = S.wing
  const flank = flankOf(trunkField, [W.t[0] - W.tr - 0.03, W.t[1] - W.tr - 0.03], [W.s[0] + W.sr + 0.03, W.s[1] + W.sr + 0.03], 0.005)
  const parts = [...trunk, tailPart(S), headPart(S), napePart(), ruffPart(S), tuftPart(S, 1), tuftPart(S, -1)]
  return { parts, legs: [legPart(S, 1), legPart(S, -1)], wings: [wingPart(S, 1, flank), wingPart(S, -1, flank)], flank }
}

/** skinning groups: parts that move together */
const GROUP_OF: Record<string, number> = {
  torso: 0,
  chest: 0,
  belly: 0,
  rump: 0,
  head: 0,
  nape: 0,
  ruff: 0,
  wingL: 1,
  wingR: 1,
  tail: 2,
  beak: 3,
  culmen: 3,
  tuftL: 4,
  tuftR: 5,
  legL: 6,
  legR: 7,
}
const GROUPS = 8
/** how quickly a vertex's weight falls off with its distance to a group, past the nearest one */
const SKIN_TAU = 0.03

/** the swivel's band on the front, over the throat (y): through the white bib's top only (all white there, and as wide
 * as the bib), so the bib's edges never shear */
const FRONT_NECK: [number, number] = [0.455, 0.54]

/**
 * The head's share of the swivel at p (0 the body … 1 the head), spread over the neck band (Shape.neck) so a big turn
 * twists the skin smoothly over several centimetres (on the front a shorter band over the throat, FRONT_NECK, above the
 * bib); points further out from the neck's axis than the neck count as lower (the shoulders and the wings' tops stay
 * with the body).
 */
function twistOf(S: Shape, rig: Rig, p: V3) {
  const nx = rig.pivots[2]![0]
  const r = Math.hypot(p[0] - nx, p[2])
  // (as wide as the white bib, so its sides never shear)
  const f = smooth(0.02, 0.1, p[0] - axisX(S, p[1])) * smooth(0.22, 0.14, Math.abs(p[2]))
  const n0 = S.neck[0] + (FRONT_NECK[0] - S.neck[0]) * f
  const n1 = S.neck[1] + (FRONT_NECK[1] - S.neck[1]) * f
  return smooth(n0, n1, p[1] - 0.9 * Math.max(0, r - 0.17) * smooth(n1 + 0.04, n1 - 0.02, p[1]))
}

/** Bone weights (all 16) for a rest-pose point; `jawShare` is how much of the head's weight the jaw takes there, unless
 * the vertex's own share `jaw` is given (not NaN). */
function skinner(S: Shape, rig: Rig, parts: Part[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const bibC: V3 = [axisX(S, S.neck[0]) + S.chest.r[0] + 0.05, bibYOf(S), 0]
  const L = S.leg
  return (p: V3, jaw: number): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (dist3(...p, q.bc) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    // only the nearer leg counts, so the legs never pull on each other
    if (d[6]! < d[7]!) d[7] = Infinity
    else d[6] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    // the core: the swivel spread over body → neck1 → neck2 → head
    const core = e[0]! / sum
    const s = twistOf(S, rig, p) * 3
    const hat = (k: number) => Math.max(0, 1 - Math.abs(s - k))
    // the bib: the white throat patch puffs out on its own bone (a share of whatever it rides)
    const bib = 0.85 * Math.exp(-(((p[1] - bibC[1]) / 0.07) ** 2) - (p[2] / 0.12) ** 2) * smooth(-0.1, -0.02, p[0] - bibC[0])
    w[1] = core * hat(0) + e[1]! / sum
    w[2] = core * hat(1)
    w[3] = core * hat(2)
    // the head, and the jaw: the lower mandible (and a little of the chin round it)
    const beak = e[3]! / sum
    const headW = core * hat(3) + beak
    const j = headW > 1e-4 ? (Number.isNaN(jaw) ? jawShare(p) : jaw) : 0
    w[4] = headW * (1 - j)
    w[5] = headW * j
    w[6] = e[4]! / sum
    w[7] = e[5]! / sum
    w[8] = e[2]! / sum
    if (bib > 1e-3) {
      for (const b of [1, 2, 3]) w[b] = w[b]! * (1 - bib)
      w[9] = bib * (core * (hat(0) + hat(1) + hat(2)))
    }
    // each leg: the thigh above the hock, the shank, the foot below the ankle
    for (let k = 0; k < 2; k++) {
      const lw = e[6 + k]! / sum
      if (lw < 1e-6) continue
      const shank = smooth(L.hock[1] + 0.025, L.hock[1] - 0.02, p[1])
      const foot = smooth(L.ankle[1] + 0.012, L.ankle[1] - 0.012, p[1])
      w[10 + k] = lw * (1 - shank)
      w[12 + k] = lw * (shank - foot)
      w[14 + k] = lw * foot
    }
    return w
  }
}

/** The four biggest weights, renormalised, as skinIndex / skinWeight. */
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
/** how deep the eye sits in its socket (the rim stays proud of the surface) */
const EYE_SINK = 0.026
/** the crater's sphere centre sits this far out from the surface (× eye scale) */
const SOCKET_OUT = 0.035
/** the mouth's inside: the tongue's pink (MOUTH_INK's last band) on the floor, a dark rose everywhere else */
const MOUTH_TONGUE = -0.004
const MOUTH_DARK = -0.001
/** the mandibles' cutting edges inside the gape: the horn's slate */
const MOUTH_HORN = 0.007
/**
 * The beak's ink, in order (each over the last): the horn's slate over the whole beak from its root line, so the
 * face's tiles stop on a smooth curve; the mouth's dark rose (its inside, and the gape's line); the tongue's pink.
 */
export const MOUTH_INK: Ink = [
  { below: 0.012, color: [0x3b, 0x3f, 0x4c] },
  { below: 0.0028, color: [0x6e, 0x1a, 0x3a] },
  { below: -0.0025, color: [0xe0, 0x6a, 0x8c] },
]
/** the closed beak's line: the amount added to the distance from it, so the dark band is a hairline */
const BEAK_LINE_W = 0.0028 - 0.0016
/** how fast the ink rises across the horn's root line (per unit) */
const BEAK_INK_SLOPE = 3

/** The beak's outline in its gape plane (on the plain field `f`): per u from the gape's corners forward, the half-width
 * there; where the corners are (`back`: where the gape plane leaves the face), and the u where the beak ends. */
function beakOutline(f: Field, F: BeakFrame, S: Shape): { side: [number, number][]; back: number; tipU: number } {
  const zOut = S.beak.r * 1.4
  let back = -0.03
  while (back < 0.03 && f(...toW(F, back, 0, zOut)) < 0) back += 0.0005
  const edgeZ = (u: number) => {
    let z = zOut
    while (z > 0 && f(...toW(F, u, 0, z)) > 0) z -= 0.0005
    return z
  }
  const side: [number, number][] = []
  for (let u = back; u < 2 * S.beak.len; u += 0.003) {
    const z = edgeZ(u)
    if (z > 0) side.push([u, z])
    else break
  }
  let tipU = side[side.length - 1]![0]
  while (f(...toW(F, tipU, 0, 0)) < 0) tipU += 0.0005
  return { side, back, tipU }
}

/** Eyes and the beak's gape on the plain body field `f`; `carve` cuts the eyes' sockets in, `inkAt` and `lineAt` colour
 * the beak and its gape's line, `jawShare` says how much of the head the jaw takes. */
function face(S: Shape, f: Field, eyeScale: number, F: BeakFrame, beak: Part[]) {
  const sc = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    // in the disc, facing forward, turned out a little (by S.eye.out, as the face curves back there) so both show from
    // the three-quarter views and the near one's iris from the side
    const { p } = hitSurface(f, add(S.head.c, [0, S.eye.y, S.eye.z * side]), [1, 0, 0])
    const n = norm([1, 0.03, Math.tan(S.eye.out) * side])
    return { p: add(p, n, -EYE_SINK * sc), n, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * sc), r: 0.078 * sc }))
  const { side, back, tipU } = beakOutline(f, F, S)
  const beakD = (p: V3) => {
    let d = 1
    for (const b of beak) if (dist3(...p, b.bc) - b.br < 0.05) d = Math.min(d, b.dist(...p))
    return d
  }
  const beakMid = toW(F, S.beak.len * 0.4, 0, 0)
  /** on the beak itself (where the mesh is cut along the gape) */
  const onBeak = (l: V3, d: number) => l[0] >= back && l[0] < tipU + 0.01 && d < 0.006
  /** how much of the head's weight at p the jaw takes: all of it under the gape on the beak (a clean step, the mesh
   * is cut there), a ramp elsewhere near it (the chin's feathers round the lower mandible stretch as it opens) */
  const jawShare = (p: V3) => {
    if (dist3(...p, beakMid) > 0.13) return 0
    const l = toL(F, p)
    const d = beakD(p)
    const below = onBeak(l, d) ? (l[1] < 0 ? 1 : 0) : smooth(0.006, -0.012, l[1])
    // (none behind the hinge: there the jaw's turn would lift the skin up into the face and fold it inside out)
    // (only the bill's own fillet: when the chin's feathers beside it went down with the jaw too, the gape's corners
    // opened wide onto the roof's flat edge and slivers of sky)
    return below * smooth(JAW_HINGE_L[0] + 0.004, Math.max(back, JAW_HINGE_L[0] + 0.012), l[0]) * smooth(0.014, 0.005, d) * smooth(tipU + 0.03, tipU + 0.005, l[0])
  }
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      let d = base(x, y, z)
      for (const s of sockets) if (dist3(x, y, z, s.c) < s.r + 0.03) d = -smin(-d, dist3(x, y, z, s.c) - s.r, 0.02)
      return d
    }
  /** the horn: under the beak's ink line (0.012) from its root line forward, on the mandibles only; one smooth ramp */
  const inkAt = (p: V3) => {
    const d = beakD(p)
    if (d > 0.03) return 1
    // (only on the mandibles themselves: their fillets into the face stay the face's paper)
    const out = Math.max(BEAK_FACE_U - toL(F, p)[0], d - 0.004)
    return 0.012 + Math.min(0.05, Math.max(-0.0075, BEAK_INK_SLOPE * out))
  }
  /** the gape's line on the plain beak's surface, in the gape plane: from one corner along that side to the tip, round
   * it and back along the other side */
  // (from a little in front of the corners: at the corners themselves the plane cuts the fillet into the face, and a
  // line there would run out across the face like a moustache)
  const lip = side.filter(([u]) => u > back + 0.01)
  const line: V3[] = [...lip.map(([u, z]) => toW(F, u, 0, z)), toW(F, tipU, 0, 0), ...[...lip].reverse().map(([u, z]) => toW(F, u, 0, -z))]
  const lineC = toW(F, (back + tipU) / 2, 0, 0)
  const lineR = (tipU - back) / 2 + 0.05
  const lineAt = (p: V3): [number, number, number, number] => {
    if (dist3(...p, lineC) > lineR) return [0.1, 0, 0, 0]
    let best: [number, number, number, number] = [0.1, 0, 0, 0]
    let bd = Infinity
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i]!
      const ab = sub(line[i + 1]!, a)
      const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
      const q = add(a, ab, k)
      const off = sub(q, p)
      const dd = dot(off, off)
      if (dd >= bd) continue
      bd = dd
      // (fading out into the gape's corners)
      const fade = smooth(back + 0.024, back + 0.01, toL(F, q)[0])
      best = [off[0], off[1], off[2], BEAK_LINE_W + 0.006 * fade]
    }
    return best
  }
  return { eyes, carve, inkAt, lineAt, jawShare, side, back, tipU, onBeak, beakD }
}

/**
 * Cuts the mesh along the beak's gape (the plane v = 0 of its frame): every triangle of the beak crossing it (`inBeak`)
 * is split there, and each cut edge's new vertex is doubled, one copy for each side. Returns the new geometry and each
 * vertex's side of the cut (+1 the upper copy, −1 the lower, 0 elsewhere). (The gallo's, in the beak's own frame.)
 */
function splitBeak(geo: THREE.BufferGeometry, F: BeakFrame, inBeak: (c: V3) => boolean): { geo: THREE.BufferGeometry; cut: Int8Array } {
  const pos = Array.from(geo.attributes.position!.array as Float32Array)
  const nrm = Array.from(geo.attributes.normal!.array as Float32Array)
  const index = Array.from(geo.index!.array)
  const cut: number[] = new Array(pos.length / 3).fill(0)
  const P = (v: number): V3 => [pos[v * 3]!, pos[v * 3 + 1]!, pos[v * 3 + 2]!]
  const vOf = (v: number) => toL(F, P(v))[1]
  const up = (v: number) => vOf(v) >= 0
  const made = new Map<string, [number, number]>()
  const crossing = (a: number, b: number): [number, number] => {
    const key = a < b ? `${a},${b}` : `${b},${a}`
    const had = made.get(key)
    if (had) return had
    const t = (0 - vOf(a)) / (vOf(b) - vOf(a))
    const p = [0, 1, 2].map((j) => pos[a * 3 + j]! + (pos[b * 3 + j]! - pos[a * 3 + j]!) * t)
    const n = norm([0, 1, 2].map((j) => nrm[a * 3 + j]! + (nrm[b * 3 + j]! - nrm[a * 3 + j]!) * t) as V3)
    const pair: [number, number] = [pos.length / 3, pos.length / 3 + 1]
    for (const s of [1, -1]) {
      pos.push(p[0]!, p[1]!, p[2]!)
      nrm.push(...n)
      cut.push(s)
    }
    made.set(key, pair)
    return pair
  }
  const out: number[] = []
  /** each cut edge: how many split triangles share it, and the stitch that would close it (wound like the surface) */
  const uses = new Map<string, { n: number; fill: number[] }>()
  const use = (a: number, b: number, fill: number[]) => {
    const key = a < b ? `${a},${b}` : `${b},${a}`
    const e = uses.get(key)
    if (e) e.n++
    else uses.set(key, { n: 1, fill })
  }
  for (let i = 0; i < index.length; i += 3) {
    const tri = [index[i]!, index[i + 1]!, index[i + 2]!]
    const ups = tri.filter(up).length
    const c = mul(add(add(P(tri[0]!), P(tri[1]!)), P(tri[2]!)), 1 / 3)
    if (ups === 0 || ups === 3 || !inBeak(c)) {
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
    use(l, p, [l, p, xo, l, xo, xl])
    use(l, q, [l, zl, zo, l, zo, q])
  }
  // Where the cut ends, an edge cut on one side only (its other triangle is off the beak, uncut) would open a chink
  // of sky as the jaw drops: stitch it with two triangles, flat at rest, that stretch like the chin's feathers.
  for (const e of uses.values()) if (e.n === 1) out.push(...e.fill)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nrm), 3))
  g.setIndex(out)
  return { geo: g, cut: Int8Array.from(cut) }
}

/** A piece of the mouth's inside, meshed on its own: vertices, normals, triangles, each vertex's share of the jaw and
 * its ink. */
interface MouthPiece {
  pos: number[]
  nrm: number[]
  idx: number[]
  jaw: number[]
  ink: number[]
}

/**
 * The mouth's inside (the gallo's, in the beak's frame), hidden in the closed beak and showing only as it opens: the
 * roof (the upper mandible's cut face, on the head, dark) and the floor (the lower's, on the jaw: the pink tongue), a
 * dark sheet standing just inside each side of the gape whose rows fan from the head to the jaw (so from the side the open
 * gape is dark, not see-through), notched toward the tip so the dark stays in the throat of the V, and a wall across
 * the back of the mouth, fanning the same way.
 */
const MOUTH_SHEET = { back: -0.004, half: 0.0035, cols: 18, rows: 11, gap: 0.0006, notch: 0.45, out: 0.92 }
function mouthParts(F: BeakFrame, side: [number, number][], back: number, tipU: number, lowerU: number, billZ: number): MouthPiece {
  const m: MouthPiece = { pos: [], nrm: [], idx: [], jaw: [], ink: [] }
  const vert = (l: V3, n: V3, jaw: number, ink: number) => {
    m.pos.push(...toW(F, l[0], l[1], l[2]))
    m.nrm.push(...norm([F.u[0] * n[0] + F.v[0] * n[1], F.u[1] * n[0] + F.v[1] * n[1], n[2]]))
    m.jaw.push(jaw)
    m.ink.push(ink)
    return m.jaw.length - 1
  }
  const tri = (a: number, b: number, c: number) => {
    const P = (i: number): V3 => [m.pos[i * 3]!, m.pos[i * 3 + 1]!, m.pos[i * 3 + 2]!]
    const N: V3 = [m.nrm[a * 3]!, m.nrm[a * 3 + 1]!, m.nrm[a * 3 + 2]!]
    const f = cross(sub(P(b), P(a)), sub(P(c), P(a)))
    if (dot(f, N) >= 0) m.idx.push(a, b, c)
    else m.idx.push(a, c, b)
  }
  const grid = (rows: number, cols: number, at: (r: number, c: number) => V3, n: V3, jaw: (r: number, c: number) => number, ink: number | ((r: number) => number)) => {
    const base = m.jaw.length
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) vert(at(r, c), n, jaw(r, c), typeof ink === 'number' ? ink : ink(r))
    for (let r = 0; r < rows - 1; r++)
      for (let c = 0; c < cols - 1; c++) {
        const a = base + r * cols + c
        tri(a, a + cols, a + 1)
        tri(a + 1, a + cols, a + cols + 1)
      }
  }
  // the roof and the floor: the beak's outline in the gape plane, a hair inside the surface
  // (stopping short of the hook's tip, where the gape plane only grazes the culmen and a cap would show through)
  // (and starting a little in front of the gape's corners, where the face's fillet round the beak is thin)
  // (all but a hair of the cut's width: a margin left open shows through the hollow mandibles to the sky)
  const outline: [number, number][] = [...side.filter(([u]) => u > back + 0.002 && u < tipU - 0.012), [tipU - 0.012, 0]]
  // (their outer rows the horn's slate, the cutting edges, so the opened V has two dark mandibles and the pink tongue
  // lies narrow between them)
  // (no wider than the bill: the gape plane's outline near the corners is the face's fillet's)
  const across = (r: number, c: number): V3 => [outline[c]![0], 0, Math.min(billZ * 1.15, outline[c]![1] * 0.97) * (1 - r / 3)]
  grid(7, outline.length, across, [0, -1, 0], () => 0, (r) => (r === 0 || r === 6 ? MOUTH_HORN : MOUTH_DARK))
  // (the floor only as far as the lower bill reaches: past it, a pink cap ran on under the hook like a tongue)
  const floorLine: [number, number][] = [...side.filter(([u]) => u > back + 0.002 && u < lowerU - 0.008), [lowerU - 0.008, 0]]
  const floor = (r: number, c: number): V3 => [floorLine[c]![0], 0, Math.min(billZ * 1.15, floorLine[c]![1] * 0.97) * (1 - r / 3)]
  grid(7, floorLine.length, floor, [0, 1, 0], () => 1, (r) => (Math.abs(r - 3) > 1 ? MOUTH_HORN : MOUTH_TONGUE))
  /** the gape's half-width at u (along the outline) */
  const sideZ = (u: number) => {
    const i = side.findIndex(([su]) => su >= u)
    if (i <= 0) return side[Math.max(0, i)]?.[1] ?? 0
    const [u0, z0] = side[i - 1]!
    const [u1, z1] = side[i]!
    return z0 + ((z1 - z0) * (u - u0)) / (u1 - u0 || 1)
  }
  const { cols, rows, notch } = MOUTH_SHEET
  const u0 = back + MOUTH_SHEET.back
  const u1 = tipU - 0.01
  const uMid = u0 + notch * (u1 - u0)
  for (const s of [1, -1])
    grid(
      rows,
      cols,
      (r, c) => {
        const k = Math.abs(1 - (2 * r) / (rows - 1))
        const uEnd = uMid + (u1 - uMid) * k ** 1.6
        const u = u0 + ((uEnd - u0) * c) / (cols - 1)
        const half = MOUTH_SHEET.half * Math.min(1, (u1 + 0.002 - u) / 0.02)
        // (out at the gape's sides, a little inside them, so the opened V's sides are closed from any angle; never
        // wider than the bill itself: near the corners the gape plane cuts the face's fillet, and a sheet that wide
        // stood out past the mandibles as a flat dark slab with slivers of sky beside it)
        return [u, half * (1 - (2 * r) / (rows - 1)), s * Math.max(MOUTH_SHEET.gap, Math.min(billZ, sideZ(u) * MOUTH_SHEET.out))]
      },
      [0, 0, s],
      (r) => r / (rows - 1),
      MOUTH_DARK,
    )
  // the back wall, across the gape's corners, facing forward
  // (wider than the gape and curving back into the head at its ends: through the opened corners it would otherwise show
  // a chink of sky)
  const wallU = back + 0.006
  const zb = side.find(([u]) => u > wallU)?.[1] ?? side[0]![1]
  grid(
    rows,
    19,
    (r, c) => {
      const k = (c / 9 - 1) * 1.8
      const out = Math.max(0, Math.abs(k) - 1.05)
      return [wallU - 0.05 * out * out, MOUTH_SHEET.half * (1 - (2 * r) / (rows - 1)), zb * k]
    },
    [1, 0, 0],
    // (only across the gape does it fan down with the jaw; its wings past the corners stay in the head, or they swing
    // out of the face under the opened beak as a flat dark slab)
    (r, c) => (r / (rows - 1)) * smooth(1.25, 1.0, Math.abs((c / 9 - 1) * 1.8)),
    MOUTH_DARK,
  )
  return m
}

/** `geo` with the mouth's inside merged in, after its own vertices. */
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
/** the share of sampled flaps kept, per bone (BONES order): a sparse fringe on the back, the crown, the tail and the
 * trousers; none on the neck band, jaw, bib or feet, nor on the tufts (their notched tips are their feathered edge) */
const FLAP_KEEP = [0, 0.12, 0, 0, 0.07, 0, 0, 0, 0.2, 0, 0.22, 0.22, 0.18, 0.18, 0, 0]
/** a flap only where one bone holds this much of the skin (riding it rigidly, it would float off a bending joint) */
const FLAP_SOLE = 0.95
const FLAP_REGIONS: Region[] = ['body', 'dark', 'leg', ...ACCENTS]

/** Silhouette flaps, grouped by the bone they ride on, thinned per bone (FLAP_KEEP); the body's hang down and back, the
 * tufts' point along the tuft. */
function bodyFlaps(S: Shape, body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[], wing: Part, palette: Record<Region, Rgb>): Flap[][] {
  const toward = norm([-0.55, -1, 0])
  const tufts = [tuftFrame(S, 1), tuftFrame(S, -1)]
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => dist3(...p, a.p) < a.r)) return null
      // (none under the folded wings, a piece of their own now: they would poke out through the plate)
      if (wing.dist(p[0], p[1], Math.abs(p[2])) < 0.03) return null
      const w = weights(p)
      const b = dominant(w)
      if (w[b]! < FLAP_SOLE) return null
      const r = regionAt(tiles, p)
      if (!FLAP_REGIONS.includes(r)) return null
      // not on the face's side of the head, not on the toes
      if (b === HEAD_BONE && p[0] > faceAt(S, p[2]) - 0.1) return null
      // the body's only on its back half: seen head-on, cards on the wings' edges stand off like loose squares
      if (b === BODY_BONE && p[0] > axisX(S, p[1]) - 0.03) return null
      // none round the neck, where the swivel twists the skin under them
      if (b === BODY_BONE && p[1] > S.neck[0] + 0.08) return null
      // (the head's only over its crown: low on the back of the head they stick straight out as it swivels)
      if (b === HEAD_BONE && p[1] < S.head.c[1] + 0.03) return null
      // (the trousers' only on their outer sides, well above the feet: head-on a card off a leg's back floats)
      if (r === 'leg' && (p[1] < S.leg.hock[1] || Math.abs(p[2]) < S.leg.z[1])) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? palette[r] : null
    },
    (p) => {
      const b = dominant(weights(p))
      if (b === 6 || b === 7) return tufts[b - 6]!.dir
      return toward
    },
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
 * Each wing is rigid pieces of its own, hinged at the shoulder (a plate sculpted into the body can't open and beat; the
 * gallo's lesson). Folded, it is the plate on the flank (wingPart, meshed where it lies, so the standing owl is
 * unchanged); as it starts to open it gives way to the open wing, one broad owl wing drawn in the wing's own frame and
 * grown out along its span as it opens, split at the wrist so the hand can flex as it beats. (An opened flank plate
 * with a separate primaries paddle under its tip read as two paddles, not a wing.) The open frame: the shoulder at the
 * origin, the span along +z (the left wing), the leading edge toward +x, the upper face toward +y.
 */
const WING_H = 0.0065
/** plates like the gallo's: a light normal weight, the error a quarter of the plate's thickness */
const WING_SIMPLIFY: SimplifySettings = { error: 0.003, weights: { normal: 2 } }
/**
 * The open wing: its root (inside the body) and tip (z), the leading edge (x) at the root and how far it bulges forward
 * mid-span, the trailing edge at the root and how far back it bows mid-span, the tip's round (its span), the
 * secondaries' scallops along the trailing edge (pitch, depth), half-thickness at root and tip, the rims' rounding, the
 * midsurface's height, its camber and the tip's droop.
 */
const OPEN = {
  z: [-0.03, 0.6] as [number, number],
  le: 0.085,
  wristBulge: 0.035,
  te: -0.1,
  teRise: 0.11,
  tip: 0.12,
  pitch: 0.038,
  depth: 0.011,
  th: [0.012, 0.0065] as [number, number],
  rim: 0.006,
  y: 0.012,
  camber: 0.012,
  droop: 0.03,
}
/** where the hand is hinged (z in the open frame): the wing is cut there into two pieces */
export const WRIST = 0.3
/** below this much spread the folded plate shows, above it the open wing */
export const WING_SWAP = 0.16

// (rounded, broadest a little inside the middle of the span, the trailing edge curving more than the leading: parallel
// edges read as a plank from above)
const openLe = (z: number) => OPEN.le + OPEN.wristBulge * Math.sin(Math.PI * Math.min(1, Math.max(0, (z + 0.03) / 0.66)))
const openTe = (z: number) => OPEN.te - OPEN.teRise * Math.sin(Math.PI * Math.min(1, Math.max(0, (z + 0.08) / 0.72))) ** 0.8

/** The open wing's outline in the open frame's (x, z): the leading edge bulging at the wrist and curving back to a
 * rounded tip, the trailing edge scalloped (the secondaries' and primaries' tips). */
function openOutline(): [number, number][] {
  const [z0, z1] = OPEN.z
  const zc = z1 - OPEN.tip
  const pts: [number, number][] = []
  for (let z = z0; z < zc; z += 0.008) pts.push([openLe(z), z])
  // the round tip: half an ellipse from the leading edge over to the trailing edge
  const xc = (openLe(zc) + openTe(zc)) / 2
  const hc = (openLe(zc) - openTe(zc)) / 2
  for (let i = 0; i <= 20; i++) {
    const a = (Math.PI * i) / 20
    pts.push([xc + hc * Math.cos(a), zc + OPEN.tip * Math.sin(a)])
  }
  for (let z = zc; z > z0; z -= 0.003) {
    const q = ((((zc - z) / OPEN.pitch) % 1) + 1) % 1
    pts.push([openTe(z) + OPEN.depth * (1 - Math.sqrt(Math.max(0, 1 - (q * 2 - 1) ** 2))), z])
  }
  pts.push([openTe(z0), z0])
  return pts
}

/** The signed distance (− inside) to a closed outline in a plane, (x, z) points (the gallo's). */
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

/** The open wing (side +1 = left) in the open frame: a slab either side of a cambered midsurface that droops toward
 * the tip, thinning outward, cut to its outline, rounded rims. info: `t` along the span, `r` across the chord (0 the
 * leading edge … 1 the trailing edge). */
function openPart(side: 1 | -1): Part {
  const d2 = outlineSdf(openOutline())
  const [z0, z1] = OPEN.z
  const across = (x: number, z: number) => {
    const le = openLe(Math.min(z, z1 - OPEN.tip))
    const te = openTe(Math.min(z, z1 - OPEN.tip))
    return Math.min(1, Math.max(0, (le - x) / (le - te)))
  }
  const mid = (x: number, z: number) => {
    const v = across(x, z)
    return OPEN.y + OPEN.camber * (1 - (2 * v - 0.8) ** 2) - OPEN.droop * Math.max(0, (z - WRIST) / (z1 - WRIST)) ** 2
  }
  const half = (z: number) => OPEN.th[0] + (OPEN.th[1] - OPEN.th[0]) * Math.min(1, Math.max(0, (z - z0) / (z1 - z0)))
  return {
    name: side === 1 ? 'openL' : 'openR',
    k: 0,
    bc: [-0.04, OPEN.y, ((z0 + z1) / 2) * side],
    br: (z1 - z0) / 2 + 0.2,
    dist(x, y, z) {
      const zz = z * side
      const a = d2(x, zz) + OPEN.rim
      const b = Math.abs(y - mid(x, zz)) - half(zz) + OPEN.rim
      return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - OPEN.rim
    },
    info(x, _y, z, out) {
      out.t = (z * side - z0) / (z1 - z0)
      out.a = 0
      out.r = across(x, z * side)
    },
  }
}

export interface Wings {
  /** per side, left then right: the arm folded in its place on the flank (rest pose), and the open wing's inner and
   * outer (hand) pieces in the wing's own frame */
  pieces: THREE.BufferGeometry[]
  /** the left wing's shoulder (rest pose; the right mirrors it) */
  pivot: V3
  /** the turn (a quaternion, x y z w) that takes the left arm from folded on the flank to open (see Wings) */
  open: [number, number, number, number]
  tiles: Tiles
}

/** the left piece mirrored to the right (z → −z, the triangles turned over so they still face out) */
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

/**
 * The wings: each folded arm meshed where it lies on the flank, the open wing in its own frame cut at the wrist, and
 * their paper (the arm's bands as before; the open wing's the same colours laid along its span: dark coverts at the
 * leading edge, a turquoise and a magenta row, the flight feathers barred cream). The open turn takes the arm's long
 * axis (shoulder → tip, back and down) out along +z, its outer face up and its lower edge forward.
 */
function wingPieces(S: Shape, wings: [Part, Part], ctx: PaintCtx, simplify: boolean): Wings {
  const W = S.wing
  const arm = wings[0]
  const armFine = surfaceNets((x, y, z) => arm.dist(x, y, z), [W.t[0] - W.tr - 0.03, W.t[1] - W.tr - 0.03, 0.02], [W.s[0] + W.sr + 0.03, W.s[1] + W.sr + 0.03, 0.34], WING_H)
  const open = openPart(1)
  const lo: V3 = [-0.24, -0.06, OPEN.z[0] - 0.02]
  const hi: V3 = [0.16, 0.06, OPEN.z[1] + 0.02]
  const inner = surfaceNets((x, y, z) => Math.max(open.dist(x, y, z), z - WRIST), lo, [hi[0], hi[1], WRIST + 0.02], WING_H)
  // (the hand a hair thinner and reaching in under the inner piece, so no seam opens at the wrist as it flexes)
  const outer = surfaceNets((x, y, z) => Math.max(open.dist(x, y, z) + 0.0015, WRIST - 0.016 - z), [lo[0], lo[1], WRIST - 0.04], hi, WING_H)
  const left = [armFine, inner, outer].map((g) => (simplify ? simplifyMesh(g, WING_SIMPLIFY) : g))
  const pieces = [...left, ...left.map(mirrored)]
  // the shoulder: the teardrop's round end's centre, a little inside the plate (so the root turns within the body)
  let z = 0.3
  while (z > 0 && arm.dist(W.s[0], W.s[1], z) > 0) z -= 0.002
  const pivot: V3 = [W.s[0], W.s[1], z - 0.03]
  // the open turn: rows (lower edge → x, outer face → y, long axis → z)
  const A = norm([W.t[0] - W.s[0], W.t[1] - W.s[1], 0])
  const lower: V3 = [-A[1], A[0], 0]
  const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...lower), new THREE.Vector3(0, 0, 1), new THREE.Vector3(...A)).invert()
  const q = new THREE.Quaternion().setFromRotationMatrix(m)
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
  const tiles = paint([wings[0], wings[1], open, openPart(-1)], min, dims, ctx)
  return { pieces, pivot, open: [q.x, q.y, q.z, q.w], tiles }
}

/** One wing's hinges for a pose: the arm's place and turn on the body bone (rest-pose coordinates), the hand's turn
 * about the wrist, how far the open wing has grown along its span, and which shows (the folded plate or the open
 * wing). */
export interface WingRig {
  armPos: THREE.Vector3
  armQ: THREE.Quaternion
  handQ: THREE.Quaternion
  grow: number
  open: boolean
}
const _t = new THREE.Quaternion()
const _open = new THREE.Quaternion()
const X_AXIS = new THREE.Vector3(1, 0, 0)
const Y_AXIS = new THREE.Vector3(0, 1, 0)
const Z_AXIS = new THREE.Vector3(0, 0, 1)
/**
 * The wing `side` (0 left, 1 right) for a pose: folded on the flank (spread 0) or open out to the side (spread 1),
 * beating (`flap`, + = up) and swept (`sweep`, + = forward), its hand flexed at the wrist (`hand`, + = up); the open
 * wing grows out along its span as it opens and undoes the body's pitch, so it stays level as the body tips forward in
 * flight. The right wing mirrors the left (z → −z).
 */
export function wingRig(pose: TecolotePose, side: 0 | 1, wings: Wings, out: WingRig) {
  const s = pose.spread[side]
  out.armPos.set(...wings.pivot)
  _open.set(...wings.open)
  out.armQ.identity().slerp(_open, s)
  _t.setFromAxisAngle(Y_AXIS, pose.sweep * s)
  out.armQ.premultiply(_t)
  _t.setFromAxisAngle(X_AXIS, -pose.flap[side] * s)
  out.armQ.premultiply(_t)
  _t.setFromAxisAngle(Z_AXIS, -pose.pitch * s)
  out.armQ.premultiply(_t)
  out.handQ.setFromAxisAngle(X_AXIS, -pose.hand[side] * s)
  out.grow = 0.55 + 0.45 * smooth(WING_SWAP, 0.8, s)
  out.open = s >= WING_SWAP
  if (side === 1) {
    out.armPos.z = -out.armPos.z
    for (const q of [out.armQ, out.handQ]) q.set(-q.x, -q.y, q.z, q.w)
  }
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Tecolote {
  /** the whole body, skinned to BONES; it carries `ink` (the beak and its gape, the mouth), `planeBias` and `shade` */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  /** silhouette flaps per bone */
  flaps: Flap[][]
  rig: Rig
  /** the hinged wings (their own paper: `wings.tiles`) */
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
  min[1] = Math.max(min[1]!, -0.03)
  min[2] = Math.max(min[2]!, -0.36)
  max[2] = Math.min(max[2]!, 0.36)
  max[1] = Math.min(max[1]!, 1.1)
  return { min, max }
}

/** Baked occlusion (the gallo's): darker in creases (the wing's rim, the jaw line, under the tail); the face is left out. */
const AO_STEPS: [number, number][] = [
  [0.012, 0.5],
  [0.024, 0.3],
  [0.04, 0.2],
]
const AO_K = 0.9
const AO_MIN = 0.5
/** the flat face's tiles keep to the front plane (x), so the disc reads as one flat dish of paper */
const FACE_BIAS = 0.35

/** `simplify`: null keeps the mesher's full grid. */
export function buildTecolote(eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null, look: Look = 'cobalto'): Tecolote {
  const S = SHAPE
  const { parts: headless, legs, wings: wingParts } = headlessParts(S)
  const F = beakFrame(S, owlField(headless, legs))
  const rig = rigFrom(S, F)
  const beak = beakParts(S, F)
  const parts = [...headless, ...beak]
  const plain = owlField(parts, legs)
  const fc = face(S, plain, eyeScale * S.eye.scale, F, beak)
  const f = fc.carve(plain)
  const all = [...parts, ...legs]
  const b = bounds(all, 0.03)
  // the beak meshed whole, then cut along its gape; the mouth's inside merged in
  const { geo: whole, cut } = splitBeak(surfaceNets(f, b.min, b.max, MESH_H), F, (c) => fc.onBeak(toL(F, c), fc.beakD(c)) && Math.abs(toL(F, c)[2]) < 0.05)
  const mouth = mouthParts(F, fc.side, fc.back, fc.tipU, LOWER_END * S.beak.len, 0.68 * S.beak.r)
  const body = withMouth(whole, mouth)
  // each vertex's share of the jaw where it's fixed: the cut's copies and the mouth's inside; elsewhere jawShare's
  const jawOf = new Float32Array(body.attributes.position!.count).fill(NaN)
  cut.forEach((c, i) => c && (jawOf[i] = c > 0 ? 0 : 1))
  mouth.jaw.forEach((j, i) => (jawOf[cut.length + i] = j))
  const skin = skinner(S, rig, all, fc.jawShare)
  const weights = (p: V3) => skin(p, NaN)
  const weightsOf = (i: number, p: V3) => skin(p, jawOf[i]!)
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const bias = new Float32Array(pos.count * 3)
  const shade = new Float32Array(pos.count)
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const mouthIn = i >= cut.length
    ink[i] = mouthIn ? mouth.ink[i - cut.length]! : fc.inkAt(p)
    inkLine.set(mouthIn ? [0.1, 0, 0, 0] : fc.lineAt(p), i * 4)
    const w = weightsOf(i, p)
    const n: V3 = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]
    // the disc's tiles on the front plane
    const fx = faceAt(S, p[2])
    // (only where the skin faces forward: on the crown behind the face the tiles would stand up edge-on)
    bias[i * 3] = FACE_BIAS * smooth(fx - 0.06, fx - 0.02, p[0]) * (discRho(S, p[1], p[2]) < 1.15 ? 1 : 0) * smooth(0.35, 0.7, n[0])
    lock[i] = ink[i]! < INK_KEEP ? 1 : 0
    shade[i] = 1
    const onFace = w[HEAD_BONE]! + w[JAW_BONE]!
    if (!mouthIn && !(onFace > 0.5 && p[0] > fx - 0.08)) {
      let occ = 0
      for (const [h, k] of AO_STEPS) occ += (k * Math.max(0, h - f(...add(p, n, h)))) / h
      shade[i] = 1 - Math.min(1 - AO_MIN, AO_K * occ)
    }
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  addSkin(body, weightsOf)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const ctx: PaintCtx = { S, eyes: fc.eyes.map((e) => e.p), beak: F }
  const tiles = paint(all, b.min, dims, ctx)
  const avoid = fc.eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale }))
  const flaps = bodyFlaps(S, body, tiles, flapSettings, weights, avoid, wingParts[0], lookPalette(look))
  const wings = wingPieces(S, wingParts, ctx, simplify !== null)
  return { body: simplify ? simplifyMesh(body, simplify, lock) : body, tiles, eyes: fc.eyes, flaps, rig, wings }
}

// ── pose ────────────────────────────────────────────────────────────────────
/** A foot's target: the ankle moved (dx, dy) from its rest place, and the toes curled (rad, − = toes down). */
export interface Foot {
  dx: number
  dy: number
  curl: number
}

export interface TecolotePose {
  /** the body's lift (model units), roll (rad, + = leans to its left), sway (a turn about y) and pitch (rad, + =
   * leans back, − = forward) */
  bob: number
  roll: number
  sway: number
  pitch: number
  /** the body's breath (1 = at rest) and the bib puffed out (0 = at rest) */
  breath: number
  puff: number
  /** the neck's bend forward/back (rad, + = back), the head's swivel (rad, + = toward the owl's right), nod (+ = beak
   * up) and tilt (+ = toward its left shoulder); `level`: how much the neck undoes the body's roll */
  neck: number
  headYaw: number
  nod: number
  tilt: number
  level: number
  /** the beak open (rad, + = the lower mandible drops) */
  jaw: number
  /** each tuft [left, right] raised (rad, + = more upright) and flicked out (rad) */
  tuft: [number, number]
  tuftOut: [number, number]
  /** the tail lifted (rad, + = up) and swung (rad) */
  tail: number
  tailSwing: number
  feet: [Foot, Foot]
  /** each wing [left, right]: opened (0 folded on the flank … 1 out to the side), its stroke (rad, + = up) and its
   * hand flexed (rad, + = up); both swept (rad, + = forward); see wingRig */
  spread: [number, number]
  flap: [number, number]
  hand: [number, number]
  sweep: number
  /** the whole owl off the ground (the root: model units up), moved over it (x, z), turned (heading, rad about y) and
   * banked into a turn (rad, + = its left wing down) */
  lift: number
  travel: [number, number]
  heading: number
  bank: number
}

const PLANTED: Foot = { dx: 0, dy: 0, curl: 0 }

/** Standing: square on its feet, head level, looking ahead. */
export const FROZEN: TecolotePose = {
  bob: 0,
  roll: 0,
  sway: 0,
  pitch: 0,
  breath: 1,
  puff: 0,
  neck: 0,
  headYaw: 0,
  nod: 0,
  tilt: 0,
  level: 1,
  jaw: 0,
  tuft: [0, 0],
  tuftOut: [0, 0],
  tail: 0,
  tailSwing: 0,
  feet: [
    { dx: 0.02, dy: 0, curl: 0 },
    { dx: -0.015, dy: 0, curl: 0 },
  ],
  spread: [0, 0],
  flap: [0, 0],
  hand: [0, 0],
  sweep: 0,
  lift: 0,
  travel: [0, 0],
  heading: 0,
  bank: 0,
}

/** How much of each motion (1 = as designed, 0 = still) and the rate (× the clip's). */
export interface TecoloteAmount {
  legs: number
  wings: number
  head: number
  tufts: number
  tail: number
  bob: number
  rate: number
}
export const TECOLOTE_AMOUNT: TecoloteAmount = { legs: 1, wings: 1, head: 1, tufts: 1, tail: 1, bob: 1, rate: 1 }

/** one full waddle (s: a step with each foot), the step's length, how high a foot lifts, the share of it planted */
const STRIDE = { t: 0.9, len: 0.09, lift: 0.075, stance: 0.55 }

/** A foot through one stride (u 0 … 1): planted and sliding back, then lifted high and set down flat ahead. */
function strideFoot(u: number, a: number): Foot {
  if (u < STRIDE.stance) return { dx: a * STRIDE.len * (0.5 - u / STRIDE.stance), dy: 0, curl: 0 }
  const v = (u - STRIDE.stance) / (1 - STRIDE.stance)
  const s = Math.sin(Math.PI * v)
  // the toes droop a little in the air and come down flat
  return { dx: a * STRIDE.len * (-0.5 + v * v * (3 - 2 * v)), dy: a * STRIDE.lift * s ** 0.7, curl: -a * 0.25 * s ** 2 }
}

/**
 * The waddle, on the spot: short steps on the big feet, each lifted high and put down flat; the body rocks over onto
 * the planted foot and bobs, swinging a little about its middle, the wings hugging the flanks; the head holds level
 * and steady (the neck undoes the body's roll and swing); the tail swishes a beat behind.
 */
export function walkPose(t: number, headYaw = 0, a: TecoloteAmount = TECOLOTE_AMOUNT): TecolotePose {
  const u = ((((t * a.rate) / STRIDE.t) % 1) + 1) % 1
  const rock = Math.sin(2 * Math.PI * u + 0.5)
  const sway = a.bob * 0.07 * Math.sin(2 * Math.PI * u)
  return {
    ...FROZEN,
    bob: -0.008 - a.bob * 0.012 * (0.5 + 0.5 * Math.cos(4 * Math.PI * (u - 0.08))),
    roll: a.bob * 0.1 * rock,
    sway,
    pitch: -0.04,
    neck: 0.03,
    headYaw: headYaw - sway * a.head,
    nod: 0.01,
    level: a.head,
    tuft: [a.tufts * 0.04 * Math.sin(4 * Math.PI * u - 1), a.tufts * 0.04 * Math.sin(4 * Math.PI * u - 1)],
    tail: a.tail * 0.05 * Math.sin(4 * Math.PI * u - 1.2),
    tailSwing: a.tail * 0.12 * Math.sin(2 * Math.PI * u - 1.4),
    feet: [strideFoot(u, a.legs), strideFoot((u + 0.5) % 1, a.legs)],
  }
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

/** one idle (s) */
export const IDLE = 9
/** the swivel over the shoulder (rad): about 120° */
const SWIVEL = 2.1

/**
 * Standing about: a slow breath; the head swivels right round to look over its shoulder (–1.9 s), holds, turns back
 * (–4.4 s); a curious tilt one way then the other with a small bob (–7 s); the tufts twitch now and then.
 */
export function idlePose(t: number, headYaw = 0, a: TecoloteAmount = TECOLOTE_AMOUNT): TecolotePose {
  const u = (((t * a.rate) % IDLE) + IDLE) % IDLE
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  const swivel = keyed(
    [
      [0.9, 0],
      [1.9, 1],
      [3.5, 1],
      [4.4, 0],
    ],
    u,
  )
  const tilt = keyed(
    [
      [5.0, 0],
      [5.4, 1],
      [6.0, 1],
      [6.4, -0.8],
      [6.9, -0.8],
      [7.3, 0],
    ],
    u,
  )
  const bob = keyed(
    [
      [5.2, 0],
      [5.45, 1],
      [5.7, 0],
      [6.35, 0],
      [6.6, 1],
      [6.85, 0],
    ],
    u,
  )
  // twitches: short flicks of one tuft or both
  const twitch = (at: number) => Math.exp(-(((u - at) / 0.06) ** 2))
  const tl = twitch(2.6) + twitch(7.8) + 0.6 * twitch(8.1)
  const tr = twitch(2.75) + twitch(4.9)
  return {
    ...FROZEN,
    bob: a.bob * 0.004 * breath,
    breath: 1 + a.bob * 0.014 * breath,
    headYaw: headYaw + a.head * SWIVEL * swivel,
    tilt: a.head * 0.32 * tilt,
    nod: a.head * (0.03 * swivel - 0.06 * bob),
    tuft: [a.tufts * (0.15 * tl + 0.05 * swivel), a.tufts * (0.15 * tr + 0.05 * swivel)],
    tuftOut: [a.tufts * 0.12 * tl, a.tufts * 0.12 * tr],
    tail: a.tail * 0.02 * breath,
    tailSwing: a.tail * 0.06 * swivel,
  }
}

/** one meal (s) */
export const EAT = 5.2
/** the reach: the body bends forward over its feet, the neck and head down in front of the toes, the face turned down
 * and forward (about 55°) so the open gape still faces the side and the front; a toy's neck is short, so the beak stops
 * ~0.22 over the ground and the food sits on a tall tuft of grass (FOOD) */
const STOOP = { pitch: -0.82, neck: -0.04, nod: -0.08, bob: -0.05 }
/** how wide the beak opens (rad): the bite, and the gulp */
const JAW_OPEN = { bite: 0.6, gulp: 0.4 }

/** where the food is: a paper grasshopper on a tuft of tall grass in front of the toes, as high as the
 * stooped beak reaches (checked by forward kinematics on the rig) */
export const FOOD = { x: 0.44, h: 0.225 }

/**
 * Eating a paper grasshopper off a tuft at its feet: the whole body bends forward and the head comes down to it (–0.9 s),
 * the face lifts with the beak opening wide over it (–1.35 s), strikes down and snaps shut on it (–1.5 s), a tug;
 * again (–2.4 s); the head comes up (–3.1 s) and is tossed back to gulp, the beak opening once more (–3.9 s); then it
 * settles.
 */
export function eatPose(t: number, headYaw = 0, a: TecoloteAmount = TECOLOTE_AMOUNT): TecolotePose {
  const u = (((t * a.rate) % EAT) + EAT) % EAT
  const down = keyed(
    [
      [0, 0],
      [0.9, 1],
      [2.5, 1],
      [3.1, 0],
    ],
    u,
  )
  const open = keyed(
    [
      [0.8, 0],
      [1.3, 1],
      [1.42, 1],
      [1.52, 0],
      [1.9, 0],
      [2.2, 0.8],
      [2.3, 0.8],
      [2.4, 0],
    ],
    u,
  )
  // the strike down onto the food as the beak snaps shut
  const strike = keyed(
    [
      [1.38, 0],
      [1.5, 1],
      [1.7, 0],
      [2.28, 0],
      [2.4, 0.8],
      [2.6, 0],
    ],
    u,
  )
  // the tug after each bite
  const tug = keyed(
    [
      [1.5, 0],
      [1.65, 1],
      [1.85, 0],
      [2.4, 0],
      [2.55, 0.6],
      [2.7, 0],
    ],
    u,
  )
  const toss = keyed(
    [
      [3.0, 0],
      [3.35, 1],
      [3.8, 1],
      [4.2, 0],
    ],
    u,
  )
  const gulp = keyed(
    [
      [3.3, 0],
      [3.5, 1],
      [3.7, 1],
      [3.85, 0],
    ],
    u,
  )
  const h = a.head
  return {
    ...FROZEN,
    bob: a.bob * STOOP.bob * down,
    pitch: a.bob * STOOP.pitch * down + 0.05 * toss,
    neck: h * (STOOP.neck * down + 0.1 * tug),
    headYaw: headYaw * (1 - down),
    // (the face lifts as the beak opens wide over the food, then strikes down onto it)
    nod: h * (STOOP.nod * down + 0.72 * open - 0.3 * strike + 0.1 * tug + 0.35 * toss),
    tilt: h * 0.12 * tug,
    jaw: h * (JAW_OPEN.bite * open + JAW_OPEN.gulp * gulp),
    tuft: [a.tufts * -0.1 * down, a.tufts * -0.1 * down],
    tail: a.tail * 0.35 * down,
    feet: [PLANTED, PLANTED],
  }
}

/** one hooting (s) */
export const HOOT = 4.6
/**
 * Hooting: it leans forward, the tail lifts and the tufts rise (–0.6 s); three rhythmic hoots, each puffing out the
 * white bib with the beak parting a little and the head dipping (–3.2 s); then it settles.
 */
export function hootPose(t: number, headYaw = 0, a: TecoloteAmount = TECOLOTE_AMOUNT): TecolotePose {
  const u = (((t * a.rate) % HOOT) + HOOT) % HOOT
  const set = keyed(
    [
      [0, 0],
      [0.6, 1],
      [3.3, 1],
      [3.9, 0],
    ],
    u,
  )
  let hoot = 0
  for (const at of [0.9, 1.65, 2.4]) {
    const x = u - at
    if (x < 0 || x > 0.6) continue
    hoot = Math.max(hoot, smooth(0, 0.12, x) * (1 - smooth(0.32, 0.6, x)))
  }
  const h = a.head
  return {
    ...FROZEN,
    pitch: a.bob * -0.22 * set,
    bob: a.bob * -0.006 * set,
    puff: a.bob * (0.12 * set + 0.3 * hoot),
    neck: h * 0.1 * set,
    headYaw: headYaw * (1 - 0.5 * set),
    nod: h * (0.08 * set - 0.1 * hoot),
    jaw: h * 0.14 * hoot,
    tuft: [a.tufts * (0.25 * set + 0.06 * hoot), a.tufts * (0.25 * set + 0.06 * hoot)],
    tail: a.tail * (0.4 * set + 0.08 * hoot),
  }
}

/** one flight (s): lift-off, a circle round its spot, the landing back where it started */
export const FLY = 10.6
/** the flight's circle (its radius, round a centre on the owl's left) and its height */
const FLIGHT = { r: 0.32, h: 0.38 }
/** the wingbeat (Hz) and its stroke (rad) */
const BEAT = { hz: 2.2, amp: 0.62 }

/**
 * Flying: it crouches, opening its wings (–0.7 s), springs up on a hard downstroke with its feet pushing off and then
 * tucked back under the tail, climbs as it beats (–2.2 s), flies one slow circle round its spot banked into the turn
 * (a glide in the middle, wings held out), comes down in a long glide, flares upright with the wings swept forward,
 * beating to brake and the feet reaching forward (–8.7 s), lands with a bob on bent legs where it started, folds its
 * wings (–9.5 s) and shakes its feathers into place.
 */
export function flyPose(t: number, headYaw = 0, a: TecoloteAmount = TECOLOTE_AMOUNT): TecolotePose {
  const u = (((t * a.rate) % FLY) + FLY) % FLY
  const crouch = keyed(
    [
      [0, 0],
      [0.5, 1],
      [0.72, 0],
    ],
    u,
  )
  const spread = keyed(
    [
      [0.25, 0],
      [0.7, 1],
      [8.95, 1],
      [9.55, 0],
    ],
    u,
  )
  // off the ground from the spring to the touch-down, with its height
  const height = keyed(
    [
      [0.6, 0],
      [0.95, FLIGHT.h * 0.35],
      [2.2, FLIGHT.h * 0.9],
      [3.6, FLIGHT.h],
      [6.6, FLIGHT.h],
      [8.1, 0.12],
      [8.75, 0],
    ],
    u,
  )
  const air = keyed(
    [
      [0.55, 0],
      [0.9, 1],
      [8.3, 1],
      [8.75, 0],
    ],
    u,
  )
  // round the circle: out ahead from the spring, once round, and back onto the spot facing ahead as it lands
  const phi = 2 * Math.PI * keyed(
    [
      [0.6, 0],
      [8.75, 1],
    ],
    u,
  )
  // the turn's rate (for the bank): the keyed ease's slope, largest mid-flight
  const turning = Math.sin(Math.PI * Math.min(1, Math.max(0, (u - 0.6) / 8.15)))
  // the beat: strong on the climb, gliding in the middle of the circle and on the way down, braking at the flare
  const amp = keyed(
    [
      [0.5, 0.2],
      [0.8, 1],
      [2.4, 0.85],
      [3.8, 0.7],
      [4.3, 0.08],
      [5.4, 0.08],
      [5.9, 0.7],
      [6.8, 0.55],
      [7.4, 0.12],
      [8.0, 0.12],
      [8.25, 1],
      [8.8, 0.9],
      [9.1, 0],
    ],
    u,
  )
  const ph = 2 * Math.PI * BEAT.hz * (u - 0.55)
  const beat = Math.cos(ph)
  // the flare: body upright, wings swept forward, feet reaching for the ground
  const flare = keyed(
    [
      [7.9, 0],
      [8.35, 1],
      [8.8, 1],
      [9.1, 0],
    ],
    u,
  )
  const tuck = keyed(
    [
      [0.75, 0],
      [1.2, 1],
      [7.7, 1],
      [8.2, 0],
    ],
    u,
  )
  const reach = keyed(
    [
      [7.9, 0],
      [8.4, 1],
      [8.75, 0],
    ],
    u,
  )
  // the landing's bob on bent legs, and the shake once the wings are folded
  const land = keyed(
    [
      [8.7, 0],
      [8.85, 1],
      [9.3, 0],
    ],
    u,
  )
  const shake = smooth(9.5, 9.6, u) * (1 - smooth(9.95, 10.1, u)) * Math.sin(2 * Math.PI * 11 * u)
  const w = a.wings
  const lift = a.bob * height
  // (while still on the ground the feet stay planted: the legs straighten as the body rises, then let go)
  const planted = 1 - smooth(0.62, 0.8, u)
  const foot = (k: number): Foot => ({
    dx: a.legs * (-0.07 * tuck + 0.07 * reach) + k,
    dy: -lift * planted + a.legs * (0.09 * tuck + 0.03 * reach) + 0.012 * crouch,
    curl: a.legs * (-0.35 * tuck + 0.3 * reach),
  })
  const flap = w * (air * (0.12 + BEAT.amp * amp * beat) + 0.25 * (1 - air) * spread)
  return {
    ...FROZEN,
    bob: a.bob * (-0.045 * crouch - 0.04 * land + 0.012 * air * amp * Math.sin(ph)),
    // tipped forward to fly (the head lifts to look ahead), upright to flare
    pitch: a.bob * (-0.3 * crouch - 0.55 * air * (1 - flare) + 0.12 * flare - 0.1 * land),
    roll: a.bob * 0.08 * shake,
    neck: a.head * (0.12 * air - 0.1 * flare),
    headYaw: headYaw * (1 - air),
    nod: a.head * (0.1 * crouch + 0.42 * air * (1 - flare) + 0.1 * flare - 0.06 * land),
    level: a.head,
    tuft: [a.tufts * (-0.3 * air + 0.1 * shake), a.tufts * (-0.3 * air - 0.1 * shake)],
    tail: a.tail * (0.3 * crouch + 0.15 * air + 0.3 * flare),
    tailSwing: a.tail * 0.1 * shake,
    feet: [foot(0.02), foot(-0.015)],
    spread: [w * spread, w * spread],
    flap: [flap, flap],
    hand: [w * air * 0.35 * amp * Math.cos(ph - 0.9), w * air * 0.35 * amp * Math.cos(ph - 0.9)],
    sweep: w * (0.3 * flare - 0.08 * air),
    lift,
    travel: [FLIGHT.r * Math.sin(phi), FLIGHT.r * (1 - Math.cos(phi))],
    heading: -phi,
    bank: a.bob * 0.32 * air * turning * (1 - flare),
  }
}

/** Two-bone IK in the side plane: the thigh's and shank's angles that put the ankle at (x, y) from the hip at (hx, hy),
 * the hock bending back (a bird's). */
export function legIK(rig: Rig, hx: number, hy: number, x: number, y: number): [number, number] {
  const { l1: L1, l2: L2 } = rig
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

/** how the swivel is shared: neck1, neck2, head (a big turn spread over the band) */
const SWIVEL_SHARE: [number, number, number] = [0.3, 0.3, 0.4]

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: TecolotePose, rig: Rig) {
  const [root, body, neck1, neck2, head, jaw, tuftL, tuftR, tail, bib] = bones as [
    THREE.Bone,
    THREE.Bone,
    THREE.Bone,
    THREE.Bone,
    THREE.Bone,
    THREE.Bone,
    THREE.Bone,
    THREE.Bone,
    THREE.Bone,
    THREE.Bone,
  ]
  const P = rig.pivots
  // the root carries the whole owl, legs and all: off the ground, over it, turned and banked
  root.position.set(pose.travel[0], pose.lift, pose.travel[1])
  root.rotation.set(pose.bank, pose.heading, 0, 'YXZ')
  body.position.set(P[1]![0], P[1]![1] + pose.bob, 0)
  body.rotation.set(pose.roll, pose.sway, pose.pitch, 'YXZ')
  body.scale.set(pose.breath, pose.breath, pose.breath)
  const back = 1 / pose.breath
  for (const b of [neck1, tail, bib]) b.scale.setScalar(back)
  // the neck undoes the body's roll (the head stays level); the swivel spread over the neck and head
  neck1.rotation.set(-pose.roll * pose.level, pose.headYaw * SWIVEL_SHARE[0], pose.neck * 0.5, 'YXZ')
  neck2.rotation.set(0, pose.headYaw * SWIVEL_SHARE[1], pose.neck * 0.5, 'YXZ')
  head.rotation.set(pose.tilt, pose.headYaw * SWIVEL_SHARE[2], pose.nod, 'YXZ')
  // − about z drops the lower mandible (down and back, away from the hook)
  jaw.rotation.set(0, 0, -pose.jaw)
  // a tuft rises by turning forward about z (they lean back at rest) and flicks out about x (the right mirrors)
  tuftL.rotation.set(pose.tuftOut[0], 0, -pose.tuft[0])
  tuftR.rotation.set(-pose.tuftOut[1], 0, -pose.tuft[1])
  // the tail reaches back from its pivot: − about z lifts it
  tail.rotation.set(pose.tailSwing, 0, -pose.tail)
  // the bib swells out from the chest
  bib.scale.setScalar(back * (1 + pose.puff))
  // the legs: from the hips to the feet's targets, the toes kept level (or curled); they hang from the root
  for (let s = 0; s < 2; s++) {
    const foot = pose.feet[s]!
    const hip = P[10 + s]!
    const thigh = bones[10 + s]!
    thigh.position.set(hip[0], hip[1] + pose.bob, hip[2])
    const [a1, a2] = legIK(rig, rig.hip[0], rig.hip[1] + pose.bob, rig.ankle[0] + foot.dx, rig.ankle[1] + foot.dy)
    thigh.rotation.set(0, 0, a1 - rig.thighA)
    bones[12 + s]!.rotation.set(0, 0, a2 - rig.shankA - (a1 - rig.thighA))
    bones[14 + s]!.rotation.set(0, 0, foot.curl - (a2 - rig.shankA))
  }
}
