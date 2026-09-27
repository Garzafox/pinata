// PROTOTYPE — el xolo, the piñata Xoloitzcuintle (the Mexican hairless dog, Xólotl's dog that guides souls across the
// river), built procedurally once, standing, then posed by bones. A lean sighthound-like dog: a deep chest reaching the
// elbow, a sharp tuck-up to a narrow waist, a level back, a long arched neck carrying a wedge head high, long straight
// fore legs, hind legs with a thigh mass to the stifle and a hock angled back low, long hare feet, a thin rat tail
// hanging from the croup and curling up at its tip, and bat ears (broad at the base, triangular) standing up and out in
// a V.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): chest, withers, loin, croup and forechest masses, the neck
//             tube, a wedge head (a broad cranium tapering through the cheeks to a long straight muzzle with a slight
//             stop, a broad domed nose pad, the lower jaw and chin), bat ears (tubes with a triangular radius profile,
//             flattened a little, a cup tube sunk into their front and subtracted), a small sculpted crown dome for the
//             tuft, the tail tube, four 4-point legs (unioned with a tiny blend) on long hare feet with nails. Eye
//             sockets, comma nostrils and the mouth (a slit right through the muzzle in front of the corners, the lips
//             pressed shut at rest by the jaw's rest pose; the oso's recipe) are carved in.
//             Xolo space: +x forward (muzzle), +y up (the ground is y = 0), +z the dog's left; world units (the fox's).
//   look    — the user's mix of the first pass's variants: the proportions halfway between the show xolo (A) and the
//             toy-like young one (B), the ofrenda xolo's dress (C: near-black charcoal, fuchsia ear cups, a marigold
//             crest of hair from the crown down the nape, a ruff of cempasúchil petals, double leg cuffs, six tail
//             rings), and ears about 70% of the first pass's height.
//   regions — a 3D grid of regions painted per part (the skin, a deep mauve belly and inner thighs, a collar of
//             three bands on the neck, double cuffs above the feet, tail rings); ../paper/tileMaterial.ts lays paper tiles over
//             it, one region per tile. The nails are bare; the nose pad, nostrils, mouth and the ear cups are ink.
//   skin    — 19 bones (root, neck, head, both ears, an upper and a lower bone per leg, the jaw, three tail bones, the fore paws);
//             softmax weights over part groups, the nearest leg only, the neck/head split by the distance along the neck.
//   flaps   — sparse tile-sized paper flaps at the silhouette only (the back line, the croup, the backs of the thighs),
//             plus fixed paper cards: the crown tuft's hair, the crest down the nape and the ruff of petals.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps, seeded } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (a bigger animal gets more tiles, never bigger ones). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size (the fox's: a lean dog's thin legs and long muzzle want a little finer than the burro's). */
const MESH_H = 0.01
/** The body's simplification: about half a mesher cell, the normals weighed 3 (the cerdo's, the vaca's); only the
 * mouth's slit and lips are pinned (see lock in buildXolo). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.005, weights: { normal: 3, planeBias: 4, ink: 3, shade: 3 } }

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
const dist3 = (x: number, y: number, z: number, c: V3) => Math.hypot(x - c[0], y - c[1], z - c[2])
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
const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}
const tint = (c: Rgb, k: number): Rgb => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)]

// ── the build's numbers ───────────────────────────────────────────────────
/** [x, y, radius] */
type N3 = [number, number, number]
interface Mass {
  c: V3
  r: V3
}
interface Shape {
  /** the loin: a tube along the spine [x, y, r] from the withers to the croup (a level back, narrow at the waist) */
  spine: N3[]
  /** body masses: the deep chest (down to the elbow), the withers over it, the forechest, the croup */
  chest: Mass
  withers: Mass
  forechest: Mass
  croup: Mass
  /** the neck's spine [x, y, r] from the withers to the back of the head (long, arched, carrying the head high) */
  neck: N3[]
  /** the head's centre (the cranium), its pitch (+ = muzzle up) and its size (× the head-local numbers) */
  head: V3
  pitch: number
  headK: number
  /** the muzzle's length past the stop (× head-local), the ears' size (their length, and their width × that) and how
   * far they lean out from vertical (rad) */
  muzzle: number
  ear: number
  earW: number
  earOut: number
  /** legs: fore and hind x, z; the fore leg's spine [dx, y, r] (shoulder, elbow, wrist, ankle) and the hind's (hip,
   * stifle, hock, ankle); the hare feet [half length, half width, height] */
  foreX: number
  hindX: number
  foreZ: number
  hindZ: number
  fore: N3[]
  hind: N3[]
  foot: [number, number, number]
  /** the hind thigh (offset from the hip, radii): its own round volume down to the stifle */
  thigh: Mass
  /** the tail's control points (root on the croup → the curled tip) and its radius at the root and the tip */
  tail: V3[]
  tailR: [number, number]
  /** the eye's size (× the head's) */
  eye: number
}

/** The xolo: halfway between the first pass's show xolo (side-light.jpg: elegant, lean, the head carried high) and its
 * toy-like young one (front.jpg: a bigger head, a shorter muzzle and legs) — every proportion that differed moved
 * halfway, the deep chest and the tuck-up kept; the ears (see `ear`, `earW`) about 70% of the show xolo's height. */
const SHAPE: Shape = {
  spine: [
    [0.24, 0.805, 0.125],
    [-0.075, 0.795, 0.101],
    [-0.365, 0.795, 0.118],
  ],
  chest: { c: [0.235, 0.71, 0], r: [0.28, 0.225, 0.158] },
  withers: { c: [0.275, 0.81, 0], r: [0.17, 0.122, 0.14] },
  forechest: { c: [0.445, 0.72, 0], r: [0.09, 0.13, 0.102] },
  croup: { c: [-0.385, 0.785, 0], r: [0.17, 0.122, 0.138] },
  neck: [
    [0.33, 0.83, 0.12],
    [0.465, 0.975, 0.095],
    [0.565, 1.082, 0.083],
  ],
  head: [0.67, 1.162, 0],
  pitch: -0.12,
  headK: 1.215,
  muzzle: 0.9,
  ear: 0.72,
  earW: 1.05,
  earOut: 0.6,
  foreX: 0.275,
  hindX: -0.385,
  foreZ: 0.1,
  hindZ: 0.1,
  fore: [
    [0, 0.73, 0.084],
    [-0.035, 0.48, 0.058],
    [0, 0.125, 0.0405],
    [0.01, 0.0725, 0.0395],
  ],
  hind: [
    [0, 0.735, 0.094],
    [0.105, 0.46, 0.066],
    [-0.09, 0.185, 0.0425],
    [-0.075, 0.0725, 0.0405],
  ],
  foot: [0.0725, 0.043, 0.0415],
  thigh: { c: [-0.01, -0.12, 0.015], r: [0.148, 0.185, 0.084] },
  tail: [
    [-0.51, 0.845, 0],
    [-0.615, 0.79, 0],
    [-0.69, 0.66, 0],
    [-0.725, 0.505, 0],
    [-0.745, 0.39, 0],
    [-0.785, 0.325, 0],
    [-0.845, 0.32, 0],
    [-0.88, 0.37, 0],
  ],
  tailR: [0.041, 0.011],
  eye: 0.63,
}

/** The xolo is built this much bigger than its numbers above (withers ≈ 0.98, about the first pass's show xolo):
 * beside the fox (a thick body and a huge tail) a lean dog at the fox's own height read smaller than it. Built at this
 * size, not scaled after: the mesher's cells and the paper's tiles stay the fox's, so it gets more tiles, never bigger
 * ones. */
const SCALE = 1.22
const grow = (S: Shape, k: number): Shape => {
  const n3 = (v: N3): N3 => [v[0] * k, v[1] * k, v[2] * k]
  const v3 = (v: V3): V3 => [v[0] * k, v[1] * k, v[2] * k]
  const mass = (m: Mass): Mass => ({ c: v3(m.c), r: v3(m.r) })
  return {
    ...S,
    spine: S.spine.map(n3),
    chest: mass(S.chest),
    withers: mass(S.withers),
    forechest: mass(S.forechest),
    croup: mass(S.croup),
    neck: S.neck.map(n3),
    head: v3(S.head),
    headK: S.headK * k,
    ear: S.ear * k,
    foreX: S.foreX * k,
    hindX: S.hindX * k,
    foreZ: S.foreZ * k,
    hindZ: S.hindZ * k,
    fore: S.fore.map(n3),
    hind: S.hind.map(n3),
    foot: [S.foot[0] * k, S.foot[1] * k, S.foot[2] * k],
    thigh: mass(S.thigh),
    tail: S.tail.map(v3),
    tailR: [S.tailR[0] * k, S.tailR[1] * k],
  }
}

// ── the head (head-local: x forward along the muzzle, y up off it, z left) ───────────────────────────────────────
/** the stop: head-local x past which the muzzle is stretched by the shape's `muzzle` */
const STOP_X = 0.08
/** the cranium: broad between the ears (the wedge's wide end) */
const CRANIUM = { c: [0, 0, 0] as V3, r: [0.125, 0.098, 0.1] as V3 }
/** the brow over the stop, blended wide: a slight stop down onto the muzzle */
const BROW = { c: [0.07, 0.028, 0] as V3, r: [0.075, 0.062, 0.078] as V3, k: 0.06 }
/** the cheeks: lean masses under the eyes, so head-on the skull tapers into the muzzle (the wedge) */
const CHEEK = { c: [0.015, -0.04, 0.052] as V3, r: [0.09, 0.066, 0.055] as V3, k: 0.06 }
/** the muzzle: a long straight tapering tube from the stop to the nose */
const MUZZLE: N3[] = [
  [0.07, -0.01, 0.058],
  [0.3, -0.022, 0.032],
]
const MUZZLE_K = 0.06
/** the nose pad: a broad dark dome on the muzzle's end, bulging a little past the lower jaw */
const PAD = { past: 0.012, y: -0.014, r: [0.03, 0.028, 0.036] as V3, k: 0.022 }
/** the lower jaw: a tube under the muzzle tapering to the chin a little behind the nose (a little deeper than it
 * shows: the shut pose slides it up by the slit's gap) */
const JAW_T: N3[] = [
  [0.02, -0.074, 0.056],
  [0.27, -0.064, 0.031],
]
const JAW_FLAT = 0.84
const JAW_K = 0.05
const CHIN = { c: [0.25, -0.074, 0] as V3, r: [0.032, 0.022, 0.026] as V3, k: 0.03 }
/** the crown's little dome the tuft's hair grows from (between the ears, a touch forward) */
const TUFT = { c: [-0.015, 0.09, 0] as V3, r: [0.05, 0.028, 0.04] as V3, k: 0.035 }

/** the bat ears: rooted on the crown's upper sides, standing up and leaning out by the shape's `earOut` */
const EAR_BASE: V3 = [-0.04, 0.06, 0.084]
/** the ear's length (world units, × the shape's `ear`) */
const EAR_LEN = 0.5
/** its radius along its length (× `ear` × `earW`): broad at the base, then straight down to a small rounded point (a triangle,
 * never an oval: a rounded oval tip reads as a rabbit; never a spike: a fennec's or a horn) */
const EAR_R: [number, number][] = [
  [0, 0.07],
  [0.1, 0.118],
  [0.22, 0.128],
  [0.42, 0.102],
  [0.65, 0.072],
  [0.85, 0.045],
  [1, 0.026],
]
/** front-to-back thickness as a fraction of the width (flattened: a broad ear; the cup makes the shell) */
const EAR_FLAT = 0.58
/** the cup: a tube a little narrower than the ear, in front of its face and sunk in (fractions of the ear's radius),
 * deepest mid-ear and fading out at the root and the tip */
const EAR_CUP = { r: 0.72, depth: 0.62 }
/** how far the cupped face turns outward from straight ahead (rad) */
const EAR_FACE = 0.5
/** the hollow's ink: its own band (see xoloInk), by the hollow's signed distance, steep so its edge is a hairline */
const EAR_INK = { band: -0.097, floor: -0.1, slope: 18, margin: 0.002, near: 0.012 }

// ── the design: every number derived from the shape ───────────────────────────────────────────────────────────
function design() {
  const S = grow(SHAPE, SCALE)
  const HC = S.head
  const HK = S.headK
  const hc = Math.cos(S.pitch)
  const hs = Math.sin(S.pitch)
  const hdir = (l: V3): V3 => [l[0] * hc - l[1] * hs, l[0] * hs + l[1] * hc, l[2]]
  /** head-local → xolo space (the muzzle stretched past the stop) */
  const hat = (l: V3): V3 => add(HC, hdir([l[0] > STOP_X ? STOP_X + (l[0] - STOP_X) * S.muzzle : l[0], l[1], l[2]]), HK)
  const hr = (r: V3): V3 => mul(r, HK)
  /** xolo space → head-local */
  const hlocal = (p: V3): V3 => {
    const q = mul(sub(p, HC), 1 / HK)
    const x = q[0] * hc + q[1] * hs
    return [x > STOP_X ? STOP_X + (x - STOP_X) / S.muzzle : x, -q[0] * hs + q[1] * hc, q[2]]
  }
  const HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
  /** the muzzle's parts' (stretched) ellipsoid: x radii along the muzzle scale with it */
  const mr = (r: V3): V3 => hr([r[0] * S.muzzle, r[1], r[2]])
  /** the nose pad's centre: a fixed way past the muzzle tube's end whatever the muzzle's stretch */
  const padC: V3 = [MUZZLE[1]![0] + PAD.past / S.muzzle, PAD.y, 0]
  return { S, HC, HK, hdir, hat, hr, mr, hlocal, HEAD_AXES, padC }
}
type Design = ReturnType<typeof design>

// ── shape ───────────────────────────────────────────────────────────────────
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
const isFore = (k: LegKey) => k[0] === 'F'
/** the leg's spine: shoulder/hip → elbow/stifle → wrist/hock → ankle (the lower bone turns at the second point) */
function legPts(D: Design, k: LegKey): V3[] {
  const S = D.S
  const x = isFore(k) ? S.foreX : S.hindX
  const z = (isFore(k) ? S.foreZ : S.hindZ) * legSide(k)
  return (isFore(k) ? S.fore : S.hind).map(([dx, y], i): V3 => [x + dx, y, z * (i === 0 ? 0.9 : 1)])
}
const legR = (D: Design, k: LegKey) => (isFore(k) ? D.S.fore : D.S.hind).map(([, , r]) => r)
/** legs are unioned with each other this softly (no webs), and that union is blended onto the body by LEG_K */
const LEG_UNION_K = 0.008
const LEG_K = 0.06

/** The hare foot: a long narrow flattened ellipsoid forward of the ankle, four toe lobes along its front with a nail
 * each, the sole cut flat on the ground. */
function footParts(D: Design, k: LegKey) {
  const pts = legPts(D, k)
  const [x, , z] = pts[pts.length - 1]!
  const [len, wid, h] = D.S.foot
  const side = legSide(k)
  // the feet turn out a hair
  const yaw = -0.05 * side
  const fwd: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)]
  const lat: V3 = [Math.sin(yaw), 0, Math.cos(yaw)]
  const c: V3 = [x + len * 0.45, h * 0.62, z]
  const pad = ellipsoid('foot', c, [len, h, wid], 0, [fwd, [0, 1, 0], lat])
  const toes: Part[] = []
  const nails: Part[] = []
  for (let i = 0; i < 4; i++) {
    // the middle two toes longest (a hare foot)
    const a = (i - 1.5) * 0.5
    const reach = i === 1 || i === 2 ? 0.92 : 0.78
    const tp = add(add(c, fwd, len * reach * Math.cos(a * 0.6)), lat, wid * 0.72 * Math.sin(a))
    toes.push(ellipsoid('foot', [tp[0], h * 0.46, tp[2]], [0.026, 0.024, 0.02], 0, [fwd, [0, 1, 0], lat]))
    const np = add(tp, fwd, 0.024)
    nails.push(ellipsoid('nail', [np[0], h * 0.34, np[2]], [0.014, 0.011, 0.009], 0, [fwd, [0, 1, 0], lat]))
  }
  return { pad, toes, nails, c, fwd, len }
}

/** A leg: the tapered 4-point tube (the hind thigh its own round volume), the foot blended on, the sole cut flat. */
function legPart(D: Design, k: LegKey): Part {
  const pts = legPts(D, k)
  const leg = tube(`leg${k}`, pts, legR(D, k), LEG_K)
  const side = legSide(k)
  const T = D.S.thigh
  const thigh = isFore(k) ? null : ellipsoid('thigh', add(pts[0]!, [T.c[0], T.c[1], T.c[2] * side]), T.r, 0)
  // the fore arm's muscle: a soft lean mass down the upper arm into the forearm's top
  const arm = isFore(k) ? ellipsoid('arm', add(pts[1]!, [0.005, 0.05, 0.005 * side]), [0.068, 0.12, 0.06], 0) : null
  const foot = footParts(D, k)
  return {
    ...leg,
    br: leg.br + 0.2,
    dist: (px, py, pz) => {
      let d = leg.dist(px, py, pz)
      if (thigh) d = smin(d, thigh.dist(px, py, pz), 0.09)
      if (arm) d = smin(d, arm.dist(px, py, pz), 0.05)
      let fd = foot.pad.dist(px, py, pz)
      for (const t of foot.toes) fd = smin(fd, t.dist(px, py, pz), 0.016)
      d = smin(d, fd, 0.035)
      for (const n of foot.nails) d = smin(d, n.dist(px, py, pz), 0.006)
      return -smin(-d, py, 0.006)
    },
  }
}
/** the nails (for painting: bare) */
const nailsOf = (D: Design) => LEGS.flatMap((k) => footParts(D, k).nails)

interface Ear {
  part: Part
  /** the ear before its cup is carved, and the cup itself */
  solid: Part
  cup: Part
  base: V3
  dir: V3
}

/** One bat ear: a tube with a triangular radius profile up and out off the crown, flattened a little front to back, its
 * front face cupped by a narrower sunk tube (a real hollow with a raised rim), facing forward and out. */
function earPart(D: Design, side: 1 | -1): Ear {
  const E = D.S.ear
  const base = D.hat([EAR_BASE[0], EAR_BASE[1], EAR_BASE[2] * side])
  const a = D.S.earOut
  const d = norm([-0.12, Math.cos(a), Math.sin(a) * side])
  const fv = norm(tangent(norm([Math.cos(EAR_FACE), 0, Math.sin(EAR_FACE) * side]), d))
  const n = 12
  const pts: V3[] = []
  const radii: number[] = []
  for (let s = 0; s <= n; s++) {
    const u = s / n
    // a little forward curl in the upper half (the tip leans a touch forward over the cup)
    pts.push(add(add(base, d, EAR_LEN * E * u), fv, 0.03 * E * u * u))
    radii.push(lerpTable(EAR_R, u) * E * D.S.earW)
  }
  const solid = squashed(tube(side === 1 ? 'earL' : 'earR', pts, radii, 0.05, fv), base, fv, EAR_FLAT)
  const env = (u: number) => smooth(0.04, 0.2, u) * (1 - smooth(0.8, 0.97, u))
  const cupR = radii.map((R) => R * EAR_CUP.r)
  const cupPts = pts.map((p, s): V3 => add(p, fv, radii[s]! * EAR_FLAT + cupR[s]! - radii[s]! * EAR_CUP.depth * env(s / n)))
  const cup = tube('cup', cupPts, cupR, 0)
  return { part: { ...solid, dist: (x, y, z) => -smin(-solid.dist(x, y, z), cup.dist(x, y, z), 0.012) }, solid, cup, base, dir: d }
}
/** the hollow's signed distance (< 0 inside the cup's rim) */
const hollowDist = (e: Ear, p: V3) => {
  const c = e.cup.dist(...p)
  return Math.max(c + e.solid.dist(...p) + EAR_INK.margin, c - EAR_INK.near)
}

/** The tail: a thin rat tail through the shape's points (a Catmull-Rom curve), tapering to a round point. */
function tailPart(D: Design) {
  const curve = new THREE.CatmullRomCurve3(D.S.tail.map((p) => new THREE.Vector3(...p)))
  const N = 28
  const pts = curve.getSpacedPoints(N).map((v) => v.toArray() as V3)
  const [r0, r1] = D.S.tailR
  const radii = pts.map((_, i) => {
    const u = i / N
    return r0 + (r1 - r0) * Math.pow(u, 0.8) + 0.012 * (1 - smooth(0, 0.12, u))
  })
  return { part: tube('tail', pts, radii, 0.05), pts }
}
/** the tail's bones sit at these fractions of its length */
const TAIL_JOINTS = [0, 0.3, 0.62]

/** The head's parts (the ears apart). */
function headParts(D: Design): Part[] {
  const { hat, hr, mr, HEAD_AXES } = D
  const parts: Part[] = []
  parts.push(ellipsoid('cranium', hat(CRANIUM.c), hr(CRANIUM.r), 0.1, HEAD_AXES))
  parts.push(ellipsoid('cranium', hat(BROW.c), hr(BROW.r), BROW.k, HEAD_AXES))
  for (const side of [1, -1]) parts.push(ellipsoid('cheek', hat([CHEEK.c[0], CHEEK.c[1], CHEEK.c[2] * side]), hr(CHEEK.r), CHEEK.k, HEAD_AXES))
  const up = D.hdir([0, 1, 0])
  parts.push(squashed(tube('muzzle', MUZZLE.map(([x, y]) => hat([x, y, 0])), MUZZLE.map(([, , r]) => r * D.HK), MUZZLE_K, up), D.HC, [0, 0, 1], 0.9))
  parts.push(ellipsoid('pad', hat(D.padC), hr(PAD.r), PAD.k, HEAD_AXES))
  parts.push(squashed(tube('jaw', JAW_T.map(([x, y]) => hat([x, y, 0])), JAW_T.map(([, , r]) => r * D.HK), JAW_K, up), hat([0.15, -0.066, 0]), up, JAW_FLAT))
  parts.push(ellipsoid('chin', hat(CHIN.c), mr(CHIN.r), CHIN.k, HEAD_AXES))
  parts.push(ellipsoid('tuft', hat(TUFT.c), hr(TUFT.r), TUFT.k, HEAD_AXES))
  return parts
}

/** Everything but the legs (blended on after, see xoloField). */
function bodyParts(D: Design, ears: readonly [Ear, Ear], tail: Part): Part[] {
  const S = D.S
  const parts: Part[] = []
  parts.push(
    tube(
      'loin',
      S.spine.map(([x, y]): V3 => [x, y, 0]),
      S.spine.map(([, , r]) => r),
      0,
    ),
  )
  parts.push(ellipsoid('chest', S.chest.c, S.chest.r, 0.12))
  parts.push(ellipsoid('withers', S.withers.c, S.withers.r, 0.1))
  parts.push(ellipsoid('chest', S.forechest.c, S.forechest.r, 0.08))
  parts.push(ellipsoid('croup', S.croup.c, S.croup.r, 0.1))
  parts.push(tail)
  parts.push(
    tube(
      'neck',
      S.neck.map(([x, y]): V3 => [x, y, 0]),
      S.neck.map(([, , r]) => r),
      0.1,
    ),
  )
  parts.push(...headParts(D))
  for (const e of ears) parts.push(e.part)
  return parts
}

/** The body's field: the body parts in order, the legs unioned with each other (LEG_UNION_K), then that union blended
 * onto the body (LEG_K). */
function xoloField(body: Part[], legs: Part[]): Field {
  const b0 = fieldOf(body)
  return (x, y, z) => {
    const b = b0(x, y, z)
    let l = Infinity
    for (const p of legs) {
      if (dist3(x, y, z, p.bc) - p.br > Math.min(l, b + LEG_K)) continue
      l = smin(l, p.dist(x, y, z), LEG_UNION_K)
    }
    return smin(b, l, LEG_K)
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['skin', 'pink', 'magenta', 'turquoise', 'marigold', 'nail'] as const
export type Region = (typeof REGIONS)[number]
/** near-black charcoal (a little warm, so the paper reads), the belly a deep mauve */
const PALETTE: Record<Region, Rgb> = {
  skin: [0x33, 0x32, 0x3a],
  pink: [0x8c, 0x5a, 0x6e],
  magenta: [0xf0, 0x2e, 0x92],
  turquoise: [0x22, 0xc6, 0xc2],
  marigold: [0xfd, 0xb4, 0x1c],
  nail: [0x16, 0x14, 0x18],
}
export const xoloPalette = () => PALETTE
/** regions without paper (plain colour): the nails */
export const BARE_REGIONS: Region[] = ['nail']
export const xoloPaper = (tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTE[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})
/** the hair: the crown tuft's and the crest's cards, marigold */
export const HAIR_COLORS: Rgb[] = [
  [0xf7, 0x94, 0x1d],
  [0xfb, 0xb0, 0x1e],
  [0xe0, 0x5a, 0x1a],
]
/** the ruff: cempasúchil petals */
const PETALS: Rgb[] = [
  [0xfb, 0xb0, 0x1e],
  [0xf7, 0x94, 0x1d],
  [0xff, 0xc8, 0x2e],
  [0xe8, 0x74, 0x1a],
]
const BANDS: Region[] = ['marigold', 'magenta', 'turquoise']
/** the cuffs above the feet: whole rings from `from` (on a tile-row edge: rows are TILE_H from y = 0), each `rows` tile
 * rows tall, two rounds of the band order up the leg */
const CUFF = { from: 4 * TILE_H, rows: 2 }
const CUFF_BANDS: Region[] = [...BANDS, ...BANDS]
/** the collar: three bands across the neck's own axis, whole rings (no jitter), each `band` wide (two tile rows),
 * starting `at` of the way from the neck's root to the head's pivot; only within `reach` of the neck's axis */
const COLLAR = { at: 0.44, band: 0.05, reach: 0.08 }
/** the tail's six rings, laid by length back from the tip (world units, whole tile rows, so they never stretch with
 * the tail): the tip `tip` long, then `gap` of skin and a ring `ring` long, in this order toward the root */
const TAIL_RINGS = { tip: 4 * TILE_H, ring: 3 * TILE_H, gap: 2 * TILE_H, order: ['turquoise', 'magenta', 'marigold', 'turquoise', 'magenta', 'marigold'] as Region[] }
const tailRing = (fromTip: number): Region | null => {
  if (fromTip < TAIL_RINGS.tip) return TAIL_RINGS.order[0]!
  const u = fromTip - TAIL_RINGS.tip
  const i = Math.floor(u / (TAIL_RINGS.ring + TAIL_RINGS.gap))
  if (i + 1 >= TAIL_RINGS.order.length) return null
  return u - i * (TAIL_RINGS.ring + TAIL_RINGS.gap) >= TAIL_RINGS.gap ? TAIL_RINGS.order[i + 1]! : null
}
/** the pink-mauve belly: where the body's own surface faces down past this */
const BELLY = { facing: -0.68, backX: 0.12 }

/** The xolo's neck frame: along its axis from the neck's pivot toward the head's, and how far along a point is (0 at
 * the neck's pivot, 1 at the head's). */
function neckFrame(D: Design) {
  const a = NECK_PIVOT(D)
  const b = POLL(D)
  const dir = norm(sub(b, a))
  const len = Math.hypot(...sub(b, a))
  const s = (p: V3) => dot(sub(p, a), dir) / len
  const off = (p: V3) => Math.hypot(...tangent(sub(p, a), dir))
  return { a, dir, len, s, off }
}

const HEAD_NAMES = new Set(['cranium', 'cheek', 'muzzle', 'pad', 'jaw', 'chin', 'tuft'])
const MUZZLE_NAMES = new Set(['muzzle', 'pad', 'jaw', 'chin'])
const BODY_NAMES = new Set(['loin', 'chest', 'withers', 'croup'])

/** a part's own outward direction at p (its gradient; cheap) */
const partNormal = (q: Part, p: V3): V3 => {
  const e = 0.004
  return norm([
    q.dist(p[0] + e, p[1], p[2]) - q.dist(p[0] - e, p[1], p[2]),
    q.dist(p[0], p[1] + e, p[2]) - q.dist(p[0], p[1] - e, p[2]),
    q.dist(p[0], p[1], p[2] + e) - q.dist(p[0], p[1], p[2] - e),
  ])
}

interface PaintCtx {
  neck: ReturnType<typeof neckFrame>
  radius: (s: number) => number
  /** the tail's length */
  tailLen: number
  info: PartInfo
}

/** Region layout. `jit` is ±half a tile per region cell, for the edges that step. */
function regionOf(D: Design, q: Part, p: V3, jit: number, ctx: PaintCtx): Region {
  const [x, y, z] = p
  const name = q.name
  if (name === 'nail') return 'nail'
  if (name.startsWith('leg')) {
    const bands = CUFF_BANDS
    const row = Math.floor((y - CUFF.from) / (CUFF.rows * TILE_H))
    if (y >= CUFF.from && row < bands.length) return bands[row]!
    // the inner thighs: pink on the hind legs' inner side, high
    const k = name.slice(3) as LegKey
    if (!isFore(k) && y > 0.5 * (D.S.hind[0]![1] / 0.8) && z * legSide(k) < D.S.hindZ - 0.07 + jit * 0.3) return 'pink'
    return 'skin'
  }
  if (name === 'earL' || name === 'earR') return 'skin'
  if (name === 'tail') {
    q.info(x, y, z, ctx.info)
    return tailRing((1 - ctx.info.t) * ctx.tailLen) ?? 'skin'
  }
  // the collar: whole rings round the neck (over the throat and the skull's back too)
  const N = ctx.neck
  const s = N.s(p)
  const c0 = COLLAR.at
  const w = COLLAR.band / N.len
  if (!MUZZLE_NAMES.has(name) && s >= c0 && s < c0 + BANDS.length * w && N.off(p) < ctx.radius(s) + COLLAR.reach) return BANDS[BANDS.length - 1 - Math.floor((s - c0) / w)]!
  // the belly: the body's underside, from the chest's floor back to the groin
  if (BODY_NAMES.has(name) && x < D.S.chest.c[0] + BELLY.backX && x > D.S.hindX - 0.05) {
    const n = partNormal(q, p)
    if (n[1] + jit * 6 < BELLY.facing) return 'pink'
  }
  return 'skin'
}

function paint(D: Design, parts: Part[], min: V3, dims: V3, tailLen: number): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const neck = neckFrame(D)
  const nr = D.S.neck.map(([, , r]) => r)
  const radius = (s: number) => lerpTable([[0, nr[0]!], [0.5, nr[1]!], [1, nr[2]!]], s)
  const ctx: PaintCtx = { neck, radius, tailLen, info: { t: 0, a: 0, r: 0 } }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        // (cells a little way off the surface are painted too: a tile's centre laid back on its plane can land there)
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
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(D, part, p, jit, ctx))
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
/** root · neck · head · ears · upper legs (shoulders / hips) · lower legs (elbows / stifles) · jaw · tail · the fore
 * paws (at the wrists: the play bow lays them flat, the walk flicks them back) */
export const BONES = ['root', 'neck', 'head', 'earL', 'earR', 'upFL', 'upFR', 'upBL', 'upBR', 'lowFL', 'lowFR', 'lowBL', 'lowBR', 'jaw', 'tail0', 'tail1', 'tail2', 'pawFL', 'pawFR'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 2, 0, 0, 0, 0, 5, 6, 7, 8, 2, 0, 14, 15, 9, 10]
export const NECK_BONE = 1
export const HEAD_BONE = 2
export const JAW_BONE = 13
export const TAIL_BONE = 14
export const PAW_BONE = 17
/** the neck's pivot: in the withers, at the neck's root */
const NECK_PIVOT = (D: Design): V3 => {
  const n = D.S.neck[0]!
  return [n[0] - 0.03, n[1] - 0.02, 0]
}
/** the head's pivot: the atlas, behind the skull at about the ears' height */
const POLL = (D: Design): V3 => D.hat([-0.1, -0.01, 0])

/** skinning groups: parts that move together (body, neck, head, each ear, each leg, the tail) */
const GROUP_OF: Record<string, number> = {
  loin: 0,
  chest: 0,
  withers: 0,
  croup: 0,
  neck: 1,
  cranium: 2,
  cheek: 2,
  muzzle: 2,
  pad: 2,
  jaw: 2,
  chin: 2,
  tuft: 2,
  earL: 3,
  earR: 4,
  ...Object.fromEntries(LEGS.map((k, i) => [`leg${k}`, 5 + i] as const)),
  tail: 9,
}
const GROUPS = 10
const SKIN_TAU = 0.025
/** how far up its own axis an ear's skin starts (below, the head's) */
const EAR_ROOT = 0.06
/** along the neck (0 at its pivot, 1 at the head's): all body before `body[0]`, all neck from `body[1]`; all head
 * from `head[1]`; the collar (see COLLAR) lies in the neck's own stretch, so its rings never shear */
const NECK_RAMP = { body: [-0.1, 0.28] as [number, number], head: [0.96, 1.1] as [number, number] }

/** Bone weights (all 19) for a rest-pose point; `jawShare` is how much of the head's weight the jaw takes there. */
function skinner(D: Design, parts: Part[], tail: Part, ears: readonly [Ear, Ear], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const e = new Float64Array(GROUPS)
  const N = neckFrame(D)
  const knees = LEGS.map((k) => legPts(D, k)[1]![1])
  const wrists = LEGS.map((k) => legPts(D, k)[2]![1])
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (dist3(...p, q.bc) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    // an ear owns only what stands above its root (its broad base spans the crown: the crown's skin stays the head's)
    ears.forEach((e, i) => {
      const along = dot(sub(p, e.base), e.dir)
      if (along < EAR_ROOT) d[3 + i] = d[3 + i]! + (EAR_ROOT - along) * 1.5
    })
    // only the nearest leg counts (no webs between legs)
    let leg = 5
    for (let g = 6; g < 9; g++) if (d[g]! < d[leg]!) leg = g
    for (let g = 5; g < 9; g++) if (g !== leg) d[g] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    // the body's, the neck's and the head's shares by how far along the neck the point is
    const bnh = e[0]! + e[1]! + e[2]!
    const s = N.s(p)
    const toNeck = smooth(NECK_RAMP.body[0], NECK_RAMP.body[1], s)
    const toHead = smooth(NECK_RAMP.head[0], NECK_RAMP.head[1], s)
    // (the head's own parts stay the head's however far back they reach: the skull's back)
    const headOwn = e[2]! / (bnh || 1)
    const head = Math.max(toHead, headOwn * smooth(0.95, 1.0, s))
    e[0] = bnh * (1 - toNeck) * (1 - head)
    e[1] = bnh * toNeck * (1 - head)
    e[2] = bnh * head
    w.fill(0)
    for (let g = 0; g < 5; g++) w[g] = e[g]! / sum
    // each leg splits between its upper and lower bone at the elbow / stifle
    for (let i = 0; i < 4; i++) {
      const lw = e[5 + i]! / sum
      const ky = knees[i]!
      const low = smooth(ky + 0.05, ky - 0.05, p[1])
      w[5 + i] = lw * (1 - low)
      w[9 + i] = lw * low
      // the fore paws below the wrist
      if (i < 2) {
        const paw = smooth(wrists[i]! + 0.03, wrists[i]! - 0.02, p[1])
        w[PAW_BONE + i] = w[9 + i]! * paw
        w[9 + i] = w[9 + i]! * (1 - paw)
      }
    }
    // the tail: along its length between its three bones (the root blends into the body by the softmax)
    const tw = e[9]! / sum
    if (tw > 1e-5) {
      tail.info(...p, info)
      const s1 = smooth(TAIL_JOINTS[1]! - 0.08, TAIL_JOINTS[1]! + 0.08, info.t)
      const s2 = smooth(TAIL_JOINTS[2]! - 0.08, TAIL_JOINTS[2]! + 0.08, info.t)
      w[TAIL_BONE] = tw * (1 - s1)
      w[TAIL_BONE + 1] = tw * (s1 - s2)
      w[TAIL_BONE + 2] = tw * s2
    }
    // the jaw: whatever of the head lies under the mouth's slit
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
/** how deep the eye sits in its socket and the socket's crater (× eye scale; the vaca's seating) */
const EYE_SINK = 0.034
const SOCKET = { out: -0.0045, r: 0.0588, k: 0.01 }
/** where the eyes sit: rays from inside the head out to the sides of the brow, turned forward (almond eyes set a
 * little oblique, both showing head-on) */
const EYE_FROM: V3 = [0.035, 0.025, 0]
const EYE_DIR: V3 = [0.74, 0.3, 0.6]
/** the mouth, per side: [head-local x, angle below the side direction (rad), groove radius] from the corner (far back,
 * under the eye: a dog's long gape) forward along the muzzle's lower side, where the upper lip meets the jaw */
const MOUTH_CTRL: [number, number, number][] = [
  [0.07, -0.62, 0.006],
  [0.12, -0.56, 0.0068],
  [0.17, -0.5, 0.007],
  [0.215, -0.44, 0.007],
  [0.245, -0.38, 0.007],
]
/** the front arc under the nose pad: [head-local x of the rays' centre, how far round (rad, each way), ray drop] */
const MOUTH_FRONT = { x: 0.23, th: 1.1, drop: -0.22, steps: 10, r: 0.007 }
/** the rays leave from this head-local height */
const MOUTH_Y = -0.044
const MOUTH_STEPS = 72
/** the mouth's ink line (tileMaterial's `line`: more negative = wider) */
const MOUTH_LINE = { side: -0.016, front: -0.017 }
/** the upper lip's bead, the lower lip's bead (radius, how far under the slit's edge), the lips' rolled edges: thin */
const LIP = 0.0075
const LOWER_LIP = { r: 0.011, drop: 0.005, out: 0.005 }
/**
 * The mouth opens: a slab carved in along the mouth line (its mid-surface the line's head-local height, blended by
 * nearness across x, z). `h` its half-height at the lips (≥ SLIT_CELLS mesher cells, or the lips fuse into a curtain
 * when it opens), `corner` × that at the corners, growing by `grow` per unit of depth up to `hMax`; a shallow pocket
 * (`depth`, `depthCorner` at the corners) behind the corners, and right through the muzzle in front of them
 * (`through`, head-local x past `back`), so opened there is daylight between the jaws (the vaca's, the oso's).
 */
const SLIT_CELLS = 1.5
const SLIT = {
  h: Math.max(0.0105, SLIT_CELLS * MESH_H),
  corner: 0.75,
  grow: 0.3,
  hMax: 0.026,
  depth: 0.035,
  depthCorner: 0.35,
  deepen: 0.05,
  back: 0.08,
  round: 0.015,
  k: 0.007,
  taper: 0.05,
  bowl: 0.45,
  through: [0.03, 0.07] as [number, number],
}
/** the upper lip's rolled edge laid along the slit's top edge after the cut, and the lower's along its bottom edge */
const ROLL = { r: 0.0085, up: SLIT.h + 0.003, in: 0.005, k: 0.006 }
const LOW_ROLL = { r: 0.0095, over: 0.001, in: 0.005, k: 0.007 }
/** the jaw's hinge (head-local): at the mouth's corners, a little above the slit */
const JAW_HINGE: V3 = [SLIT.back - 0.02, -0.035, 0]
/** the jaw's rest: slid up (along the head's up) by the slit's whole gap, so the lips press shut and the closed mouth
 * is a thin line, not a grin; the eat clip opens it from there */
const JAW_SHUT = 2 * SLIT.h
/** the jaw's share of the head's weight: a step across the slit's mid-surface, fading out behind the corners */
const JAW = { ramp: 0.004, rampBack: 0.04, fade: [SLIT.back - 0.045, SLIT.back + 0.01] as [number, number], deep: { ramp: 0.012, from: 0.016, to: 0.03 } }
/** The mouth's, nostrils' and nose pad's ink bands (then the ear cups', see xoloInk). */
const MOUTH_INK: Ink = [
  // (index 0, the lips' band: the skin a shade darker, see xoloInk)
  { below: 0.008, color: [0, 0, 0] },
  { below: 0.0028, color: [0x2a, 0x1c, 0x22] },
  // the nose pad's leather and the slit's walls
  { below: -0.0045, color: [0x1e, 0x18, 0x1c] },
  // the open mouth's back and the nostrils' insides, near black
  { below: -0.02, color: [0x10, 0x08, 0x0b] },
  // the tongue on the floor
  { below: -0.06, color: [0xd0, 0x62, 0x7c] },
]
/** the ear cups: fuchsia, inked by the hollow's depth */
const EAR_CUP_COLOR: Rgb = [0xd8, 0x2a, 0x86]
export const xoloInk = (): Ink => [
  { below: MOUTH_INK[0]!.below, color: tint(PALETTE.skin, 0.7) },
  ...MOUTH_INK.slice(1),
  { below: -0.09, color: EAR_CUP_COLOR },
]
/** the nose pad's ink: by its distance, steep, so its edge is a clean curve with a hairline rim */
const PAD_INK = { at: 0.003, slope: 4, floor: -0.012 }
const WALL_INK_MIN = -0.045
/** (the walls' first `lipTo` of depth keep the lips' colour: the slit's edges step with the mesher's cells, and shut, a
 * dark wall showing between them drew a jagged black seam; the ink line draws the seam) */
const WALL_INK = { lip: 0.005, lipTo: [0.012, 0.02] as [number, number], rim: 0.001, dark: [0.4, 0.65] as [number, number] }
const LIP_INK = { value: 0.005, bead: 0.004, lower: 0.016 }
const TONGUE_INK = -0.075
/** (low on the floor, its top under the lower lip's) */
const TONGUE = { from: 0.016, drop: 0.016, k: 0.01 }
/** the nostrils: commas on the pad's front, splayed out (head-local sizes) */
const NOSTRIL_AT: V3 = [0.8, 0.1, 0.55]
const NOSTRIL_HEAD: V3 = [0.01, 0.0075, 0.01]
const NOSTRIL_TAIL: V3 = [0.013, 0.005, 0.0075]
/** Eyes, nostrils and mouth, placed on the plain body field `f`; `carve` cuts them in, `inkAt`, `lineAt` and
 * `shadeAt` colour them. */
function face(D: Design, f: Field, eyeScale: number) {
  const { hat, hdir, hlocal, HK } = D
  const S = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, hat(EYE_FROM), hdir([EYE_DIR[0], EYE_DIR[1], EYE_DIR[2] * side]))
    return { p: add(p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: norm(hdir([1, 0.05, 0])) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET.out) * S), r: SOCKET.r * S }))

  // the nose pad (its ink) and the nostrils: commas on its front, the tails slanting out and down
  const pad = ellipsoid('pad', hat(D.padC), D.hr(PAD.r), 0, D.HEAD_AXES)
  const up = hdir([0, 1, 0])
  const nostrils: Part[] = []
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, hat(D.padC), hdir(norm([NOSTRIL_AT[0], NOSTRIL_AT[1], NOSTRIL_AT[2] * side])))
    const along = norm(tangent(add(mul(up, -0.6), [0, 0, side], 1), n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.002), mul(NOSTRIL_HEAD, HK), 0, [along, across, n]))
    nostrils.push(ellipsoid('nostril', add(add(p, along, 0.013 * HK), n, 0.002), mul(NOSTRIL_TAIL, HK), 0, [along, across, n]))
  }

  // the mouth: one groove from the corner at one cheek, forward along the muzzle's lower side, round under the nose pad
  // and back to the other corner
  const ctrl = (k: number, t: number) => {
    const u = t * (MOUTH_CTRL.length - 1)
    const i = Math.min(MOUTH_CTRL.length - 2, Math.floor(u))
    return MOUTH_CTRL[i]![k]! + (MOUTH_CTRL[i + 1]![k]! - MOUTH_CTRL[i]![k]!) * (u - i)
  }
  const rough: { p: V3; r: number }[] = []
  const sideLine = (side: number) => {
    const out: { p: V3; r: number }[] = []
    for (let i = 0; i <= 12; i++) {
      const t = i / 12
      const ang = ctrl(1, t)
      const { p } = hitSurface(f, hat([ctrl(0, t), MOUTH_Y, 0]), hdir([0, Math.sin(ang), Math.cos(ang) * side]), 0.6)
      out.push({ p, r: ctrl(2, t) })
    }
    return out
  }
  rough.push(...sideLine(1))
  for (let i = 1; i < MOUTH_FRONT.steps; i++) {
    const th = MOUTH_FRONT.th * (1 - (2 * i) / MOUTH_FRONT.steps)
    const { p } = hitSurface(f, hat([MOUTH_FRONT.x, MOUTH_Y, 0]), hdir(norm([Math.cos(th), MOUTH_FRONT.drop, Math.sin(th)])), 0.6)
    rough.push({ p, r: MOUTH_FRONT.r })
  }
  rough.push(...sideLine(-1).reverse())
  // resampled evenly by length, smoothed and dropped back onto the surface
  const cum = [0]
  for (let i = 1; i < rough.length; i++) cum.push(cum[i - 1]! + Math.hypot(...sub(rough[i]!.p, rough[i - 1]!.p)))
  const total = cum[cum.length - 1]!
  let line: V3[] = []
  const radii: number[] = []
  for (let i = 0, j = 0; i <= MOUTH_STEPS; i++) {
    const s = (i / MOUTH_STEPS) * total
    while (j < rough.length - 2 && cum[j + 1]! < s) j++
    const k = (s - cum[j]!) / (cum[j + 1]! - cum[j]! || 1)
    line.push(add(mul(rough[j]!.p, 1 - k), rough[j + 1]!.p, k))
    radii.push(rough[j]!.r * (1 - k) + rough[j + 1]!.r * k)
  }
  const snap = (p: V3): V3 => {
    let q = p
    for (let it = 0; it < 6; it++) q = add(q, gradient(f, ...q), -f(...q))
    return q
  }
  for (let pass = 0; pass < 8; pass++) {
    line = line.map((p, i) => (i === 0 || i === line.length - 1 ? p : snap(add(mul(p, 0.5), add(line[i - 1]!, line[i + 1]!), 0.25))))
    for (let i = 1; i < radii.length - 1; i++) radii[i] = (radii[i - 1]! + 2 * radii[i]! + radii[i + 1]!) / 4
  }
  // the slit's mid-surface: the line's head-local height, blended by nearness across (x, z)
  const lineLocal = line.map(hlocal)
  const slitY = (x: number, z: number) => {
    let sw = 0
    let sy = 0
    for (const q of lineLocal) {
      const w = 1 / ((q[0] - x) ** 2 + (q[2] - z) ** 2 + 1e-4) ** 1.5
      sw += w
      sy += w * q[1]
    }
    return sy / sw
  }
  const upper: V3[] = []
  const lower: V3[] = []
  const roll: V3[] = []
  const lowRoll: V3[] = []
  const normals = line.map((p) => gradient(f, ...p))
  line.forEach((p, i) => {
    const n = normals[i]!
    const r = radii[i]!
    const u = norm(tangent(up, n))
    const P = add(p, n, -r * 0.3)
    upper.push(add(add(P, u, r * 0.95), n, r * 0.25 - LIP * 0.3))
    roll.push(add(add(p, u, ROLL.up), n, -ROLL.in))
    lowRoll.push(add(add(p, u, -(SLIT.h + LOW_ROLL.r - LOW_ROLL.over)), n, -LOW_ROLL.in))
    lower.push(add(add(P, u, -(SLIT.h + LOWER_LIP.drop)), n, r * 0.25 - LIP * 0.3 + LOWER_LIP.out))
    // the ink runs a little under the groove's middle, on the lower lip's top edge (the seam when shut)
    line[i] = add(p, u, -r * 0.45)
  })
  const lips: Part[] = [tube('lip', upper, radii.map((r) => Math.max(LIP, r * 0.8)), 0), tube('lip', lower, radii.map(() => LOWER_LIP.r), 0)]
  const rollLip = tube('lip', roll, roll.map((_, i) => ROLL.r * (0.55 + 0.45 * Math.sin((Math.PI * i) / (roll.length - 1)))), 0)
  const lowRollLip = tube('lip', lowRoll, lowRoll.map((_, i) => LOW_ROLL.r * (0.5 + 0.5 * Math.sin((Math.PI * i) / (lowRoll.length - 1)))), 0)
  const lineTaper = (t: number) => {
    const mid = Math.abs(t - 0.5) * 2
    return MOUTH_LINE.side + (MOUTH_LINE.front - MOUTH_LINE.side) * (1 - smooth(0.12, 0.34, mid)) + 0.01 * smooth(0.8, 1, mid)
  }
  const mouthC: V3 = mul(line.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / line.length)
  const mouthR = Math.max(...line.map((q) => Math.hypot(...sub(q, mouthC)))) + 0.05
  /** the pocket's reach at the slit's mid-surface: shallow at the corners, right through in front of them */
  const reachAt = (l: V3) => {
    const pocket = SLIT.depth * (SLIT.depthCorner + (1 - SLIT.depthCorner) * smooth(SLIT.back, SLIT.back + SLIT.deepen, l[0]))
    const t = smooth(SLIT.back + SLIT.through[0], SLIT.back + SLIT.through[1], l[0])
    return pocket + (1 - pocket) * t
  }
  const inkReachAt = (l: V3) => Math.min(SLIT.depth, reachAt(l))
  /** the slit: negative inside */
  const slit = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 1
    const l = hlocal(p)
    const depth = -f(...p)
    const h = Math.min(SLIT.hMax, SLIT.h * (SLIT.corner + (1 - SLIT.corner) * smooth(SLIT.back, SLIT.back + SLIT.taper, l[0])) + SLIT.grow * Math.max(0, depth))
    const off = Math.abs(l[1] - slitY(l[0], l[2])) * HK
    const dy = off - h
    const bowl = 1 - SLIT.bowl * Math.min(1, off / SLIT.hMax) ** 2
    const reach = bowl * reachAt(l)
    const back = SLIT.back + SLIT.round * (off / SLIT.hMax) ** 2
    return -smin(smin(-dy, reach - depth, SLIT.k), -(back - l[0]) * HK, SLIT.k)
  }
  /** the tongue: a soft mass on the jaw's side of the slit, forward of the corners (negative inside) */
  const tongue = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 1
    const l = hlocal(p)
    const below = (slitY(l[0], l[2]) - l[1]) * HK
    const smax = (a: number, b: number) => -smin(-a, -b, TONGUE.k)
    return smax(smax(TONGUE.drop - below, TONGUE.from + f(...p)), (SLIT.back + 0.03 - l[0]) * HK)
  }
  /** how much of the head's weight at p the jaw takes: all of it under the slit, none over it */
  const jawShare = (p: V3) => {
    const l = hlocal(p)
    const ramp = JAW.ramp + (JAW.rampBack - JAW.ramp) * (1 - smooth(SLIT.back - 0.03, SLIT.back + 0.02, l[0]))
    const upR = ramp + JAW.deep.ramp * smooth(JAW.deep.from, JAW.deep.to, -f(...p))
    return smooth(-upR, ramp, slitY(l[0], l[2]) - l[1]) * smooth(JAW.fade[0], JAW.fade[1], l[0])
  }
  const lineDist = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 1
    let bd = Infinity
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i]!
      const ab = sub(line[i + 1]!, a)
      const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
      const o = sub(add(a, ab, k), p)
      bd = Math.min(bd, dot(o, o))
    }
    return Math.sqrt(bd)
  }
  /** the mouth's ink line at p (tileMaterial's `line`): the offset to the nearest point of the line, and the taper */
  const lineAt = (p: V3): [number, number, number, number] => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR || jawShare(p) > 0.5) return [0.1, 0, 0, 0]
    let best: [number, number, number, number] = [0.1, 0, 0, 0]
    let bd = Infinity
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i]!
      const ab = sub(line[i + 1]!, a)
      const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
      const c = add(a, ab, k)
      const off = sub(c, p)
      const d = dot(off, off)
      if (d >= bd) continue
      bd = d
      const n = norm(add(mul(normals[i]!, 1 - k), normals[i + 1]!, k))
      const t = tangent(off, n)
      best = [t[0], t[1], t[2], lineTaper((i + k) / (line.length - 1))]
    }
    return best
  }

  const near = (g: Part, p: V3, m: number) => dist3(...p, g.bc) - g.br < m
  const nearest = (list: Part[], p: V3, m: number) => {
    let d = 1
    for (const g of list) if (near(g, p, m)) d = Math.min(d, g.dist(...p))
    return d
  }
  /** the face carved into a field */
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      const p: V3 = [x, y, z]
      let d = base(x, y, z)
      for (const s of sockets) d = -smin(-d, dist3(x, y, z, s.c) - s.r, SOCKET.k)
      if (Math.hypot(...sub(p, mouthC)) < mouthR + 0.03) {
        for (const l of lips) if (near(l, p, 0.05)) d = smin(d, l.dist(x, y, z), 0.012)
        d = -smin(-d, slit(p), 0.005)
        if (near(rollLip, p, 0.03)) d = smin(d, rollLip.dist(x, y, z), ROLL.k)
        if (near(lowRollLip, p, 0.03)) d = smin(d, lowRollLip.dist(x, y, z), LOW_ROLL.k)
        if (d > -0.01) d = smin(d, tongue(p), 0.005)
      }
      for (const o of nostrils) if (near(o, p, 0.03)) d = -smin(-d, o.dist(x, y, z), 0.005)
      return d
    }
  /** The ink: the nose pad's leather (by its distance), the nostrils deeper, and the slit's walls (a thin rim just
   * inside the lips, dark deeper, the tongue on the floor), so the open mouth shows a dark hollow. */
  const inkAt = (p: V3) => {
    const depth = Math.max(0, -f(...p))
    // the pad: dark leather within its dome, a hairline rim at its edge
    const pd = near(pad, p, 0.04) ? pad.dist(...p) : 1
    let nose = Math.max(PAD_INK.floor, (pd - PAD_INK.at) * PAD_INK.slope - 0.006)
    const o = nearest(nostrils, p, 0.03)
    if (o < 0.03) nose = Math.min(nose, Math.max(-0.035, o * 2 - 0.004 - 2 * depth))
    const low = near(lowRollLip, p, 0.02) ? lowRollLip.dist(...p) : 1
    const upD = near(rollLip, p, 0.02) ? rollLip.dist(...p) : 1
    const lowRim = lineDist(p) < LIP_INK.lower && jawShare(p) > 0.5
    if (slit(p) >= 0.008) return Math.min(low, upD) < LIP_INK.bead || lowRim ? Math.min(nose, LIP_INK.value) : nose
    const into = depth / inkReachAt(hlocal(p))
    let wall = Math.min(nose, WALL_INK.lip + (WALL_INK.rim - WALL_INK.lip) * smooth(WALL_INK.lipTo[0], WALL_INK.lipTo[1], depth))
    wall = wall + (WALL_INK_MIN - wall) * smooth(WALL_INK.dark[0], WALL_INK.dark[1], into)
    const lipD = Math.min(upD, low)
    wall = wall + (Math.max(wall, LIP_INK.value) - wall) * smooth(0.01, 0.002, lipD)
    const l = hlocal(p)
    const below = (slitY(l[0], l[2]) - l[1]) * HK
    const onTongue = smooth(0.004, 0, tongue(p)) * smooth(0.9, 0.99, jawShare(p)) * smooth(0.004, 0.009, below)
    return Math.min(wall, WALL_INK_MIN + (TONGUE_INK - WALL_INK_MIN) * onTongue)
  }
  /** a baked darkening deep in the nostrils */
  const shadeAt = (p: V3) => {
    if (nearest(nostrils, p, 0.03) > 0.01) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / 0.01))
    return 1 - 0.45 * k * k * (3 - 2 * k)
  }
  /** how much of the mouth's inside p is (its shading flattened there) */
  const pocketAt = (p: V3) => {
    if (slit(p) >= 0.008) return 0
    const into = -f(...p) / inkReachAt(hlocal(p))
    return smooth(WALL_INK.dark[0] - 0.15, WALL_INK.dark[0], into) * smooth(-0.002, 0.004, tongue(p))
  }
  const nose = hitSurface(f, hat(D.padC), hdir([1, 0, 0])).p
  // the front of the mouth, between the lips at the middle (the bite point: the food is brought up to it)
  const front = line[Math.floor(line.length / 2)]!
  return { eyes, nose, front, mouth: line, carve, inkAt, lineAt, shadeAt, jawShare, pocketAt }
}

// ── flaps and cards ─────────────────────────────────────────────────────────
/** the share of sampled flaps kept per bone (BONES order): the back line and croup (root), the backs of the upper legs;
 * none on the neck (the collar), the head (the face), the ears, the jaw, the lower legs (cuffs, feet) or the tail */
const FLAP_KEEP = [0.14, 0, 0, 0, 0, 0.12, 0.12, 0.2, 0.2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
const NO_FLAP: Region[] = ['pink', 'nail', ...BANDS]

/** Silhouette flaps, grouped by the bone they ride (only where that bone holds ≥ 95% of the skin). */
function bodyFlaps(D: Design, body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, color: Record<Region, Rgb>): Flap[][] {
  const toward = norm([-1, -0.25, 0])
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      const r = regionAt(tiles, p)
      if (NO_FLAP.includes(r)) return null
      const w = weights(p)
      const b = dominant(w)
      if (w[b]! < 0.95) return null
      // the legs: only their backs, well above the cuffs
      if (b >= 5 && b <= 8 && p[1] < 0.45) return null
      // the body: the back line and the croup, not the belly or the chest's front
      if (b === 0 && (p[1] < D.S.spine[1]![1] || p[0] > D.S.withers.c[0] + 0.05)) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? color[r] : null
    },
    (p) => {
      const b = dominant(weights(p))
      return b >= 5 ? [0, -1, 0] : toward
    },
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    // the legs: only facing back
    if (b >= 5 && b <= 8 && f.n[0] > -0.3) continue
    if (b === 0 && f.n[1] > 0.7) {
      // the very top of the back: small and lying flat
      f.scale *= 0.7
      f.lift *= 0.5
    }
    out[b]!.push(f)
  }
  return out
}

/** the crown tuft's hair: `n` thin strips rooted over the dome's top and front (elevation `el`, rad, from its equator;
 * `around`, rad either side of ahead), standing up and a little forward (not scattered flat: confetti; not a row: a
 * comb) */
const HAIR = { n: 60, el: [0.7, 1.55] as [number, number], around: 1.25, lift: [1.1, 1.4] as [number, number], scale: [0.85, 1.2] as [number, number] }
/** the crest: rows of strips down the nape along the neck's top, from the crown to `to` of the neck's length */
const CREST = { rows: 24, per: 4, to: 0.3, lift: [0.95, 1.25] as [number, number] }
/** the ruff: rings of petals round the neck (at `at` of its length), each `n` petals, lifted into a collar */
const RUFF = { rings: [0.46, 0.53, 0.6], n: 20, lift: [0.55, 0.85] as [number, number] }

/** Fixed paper cards (surface mode), grouped by the bone they ride: `hair` (thin strips) and `petals` (broad). */
function paperCards(D: Design, f: Field, weights: (p: V3) => Float64Array): { hair: Flap[][]; petals: Flap[][] } {
  const hair: Flap[][] = BONES.map(() => [])
  const petals: Flap[][] = BONES.map(() => [])
  const rand = seeded(41)
  const colors = HAIR_COLORS
  const pick = <T>(list: T[]) => list[Math.floor(rand() * list.length) % list.length]!
  const { hat, hdir } = D
  const B = hat(TUFT.c)
  const hUp = hdir([0, 1, 0])
  const hFwd = hdir([1, 0, 0])
  const golden = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < HAIR.n; i++) {
    const u = (i + 0.5) / HAIR.n
    const el = HAIR.el[1] - (HAIR.el[1] - HAIR.el[0]) * Math.sqrt(u) + (rand() - 0.5) * 0.1
    const th = ((((i * golden) % (2 * Math.PI)) / (2 * Math.PI)) * 2 - 1) * HAIR.around + (rand() - 0.5) * 0.15
    const d = norm(add(mul(hUp, Math.sin(el)), add(mul(hFwd, Math.cos(el) * Math.cos(th)), [0, 0, Math.cos(el) * Math.sin(th)])))
    const { p, n } = hitSurface(f, B, d, 0.3)
    // (only on the crown: never rooted on an ear)
    const hw = weights(p)
    if (hw[3]! + hw[4]! > 0.5) continue
    hair[HEAD_BONE]!.push({
      p: add(p, n, -0.004),
      n,
      // up and forward, fanning out a little with its place on the dome
      dir: norm(add(add(mul(hUp, 0.2), hFwd, 1), d, 0.35)),
      lift: HAIR.lift[0] + (HAIR.lift[1] - HAIR.lift[0]) * rand(),
      color: tint(pick(colors), 0.92 + rand() * 0.14),
      scale: HAIR.scale[0] + (HAIR.scale[1] - HAIR.scale[0]) * rand(),
    })
  }
  // the crest: from behind the tuft down the nape, along the neck's top line, raked back
  const N = neckFrame(D)
  const side0: V3 = [0, 0, 1]
  const nUp = norm(cross(side0, N.dir))
  for (let r = 0; r < CREST.rows; r++) {
    const s = 1.1 - ((1.1 - CREST.to) * r) / (CREST.rows - 1)
    const axis = add(N.a, N.dir, N.len * s)
    for (let c = 0; c < CREST.per; c++) {
      const lat = (c - (CREST.per - 1) / 2) * 0.35 + (rand() - 0.5) * 0.12
      const { p, n } = hitSurface(f, axis, norm(add(nUp, side0, lat)), 0.4)
      const b = dominant(weights(p))
      if (b !== NECK_BONE && b !== HEAD_BONE) continue
      hair[b]!.push({
        p: add(p, n, -0.004),
        n,
        dir: norm(add(add(nUp, N.dir, -0.55), side0, lat * 0.4)),
        lift: CREST.lift[0] + (CREST.lift[1] - CREST.lift[0]) * rand(),
        color: tint(pick(colors), 0.9 + rand() * 0.16),
        scale: (0.95 + rand() * 0.3) * (1 - 0.25 * (r / CREST.rows)),
      })
    }
  }
  // the ruff of cempasúchil petals: rings round the neck, lifted back and out like a marigold's
  for (const [ri, at] of RUFF.rings.entries()) {
    const axis = add(N.a, N.dir, N.len * at)
    for (let i = 0; i < RUFF.n; i++) {
      const th = ((i + (ri % 2) * 0.5) / RUFF.n) * Math.PI * 2
      const out = norm(add(mul(nUp, Math.cos(th)), side0, Math.sin(th)))
      const { p, n } = hitSurface(f, axis, out, 0.4)
      const b = dominant(weights(p))
      petals[b]!.push({
        p: add(p, n, -0.003),
        n,
        dir: norm(add(mul(N.dir, -1), out, 0.25)),
        lift: RUFF.lift[0] + (RUFF.lift[1] - RUFF.lift[0]) * rand(),
        color: tint(pick(PETALS), 0.94 + rand() * 0.12),
        scale: 0.9 + rand() * 0.25 - ri * 0.08,
      })
    }
  }
  return { hair, petals }
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Xolo {
  /** the whole body, skinned to BONES; it carries `ink`, `inkLine`, `shade` and `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  eyeScale: number
  flaps: Flap[][]
  /** the tuft's and the crest's hair and the ruff's petals, per bone */
  hair: Flap[][]
  petals: Flap[][]
  /** each bone's pivot (rest pose) and the jaw's rest position under the head (slid up to shut the mouth) */
  pivots: V3[]
  jawRest: V3
  /** the tail bones' rest directions (each toward the next joint), for their side-to-side swing */
  tailDirs: V3[]
  /** the front of the mouth between the lips (rest pose): the bite point */
  bite: V3
  /** the mouth's line (rest pose) */
  mouth: V3[]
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
  min[2] = Math.max(min[2]!, -0.6)
  max[2] = Math.min(max[2]!, 0.6)
  return { min, max }
}

/** the muzzle's tiles lie on the forward plane where it faces up the head (the up and forward planes tie on its slope) */
const FACE_BIAS = 0.6
const EAR_BIAS = 0.5

export function buildXolo(flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Xolo {
  const D = design()
  const eyeScale = D.S.eye * D.HK
  const ears = [earPart(D, 1), earPart(D, -1)] as const
  const tail = tailPart(D)
  const core = bodyParts(D, ears, tail.part)
  const legs = LEGS.map((k) => legPart(D, k))
  const parts = [...core, ...legs]
  const plain = xoloField(core, legs)
  const { eyes, front, mouth, carve, inkAt, lineAt, shadeAt, jawShare, pocketAt } = face(D, plain, eyeScale)
  const f = carve(plain)
  const b = bounds(parts, 0.04)
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  const weights = skinner(D, parts, tail.part, ears, jawShare)
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const bias = new Float32Array(pos.count * 3)
  const lock = new Uint8Array(pos.count)
  const pocketNormal = norm(D.hdir([1, -0.4, 0]))
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    let k = inkAt(p)
    // the ear cups: their own ink band, by the hollow's depth (tiles in a cup tear into shards)
    for (const e of ears) if (dist3(...p, e.solid.bc) < e.solid.br + 0.02) k = Math.min(k, Math.max(EAR_INK.floor, EAR_INK.band + EAR_INK.slope * hollowDist(e, p)))
    ink[i] = k
    inkLine.set(lineAt(p), i * 4)
    let sh = shadeAt(p)
    // the cups darken toward their deepest point
    for (const e of ears) {
      if (dist3(...p, e.solid.bc) > e.solid.br) continue
      const t = Math.min(1, Math.max(0, -e.solid.dist(...p) / 0.025))
      sh = Math.min(sh, 1 - 0.3 * t * t * (3 - 2 * t))
    }
    shade[i] = sh
    const w = weights(p)
    const n: V3 = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]
    const l = D.hlocal(p)
    // the muzzle's top (facing up the head) lays its tiles on the forward plane
    const upH = dot(n, D.HEAD_AXES[1])
    const faceB = FACE_BIAS * (w[HEAD_BONE]! + w[JAW_BONE]!) * smooth(0.02, 0.12, l[0]) * smooth(-0.35, 0.05, upH)
    bias[i * 3] = faceB
    for (const [ei, e] of ears.entries()) {
      if (dist3(...p, e.solid.bc) > e.solid.br) continue
      bias[i * 3] = bias[i * 3]! + EAR_BIAS * w[3 + ei]! * smooth(-0.1, 0.3, n[0])
    }
    bias[i * 3 + 2] = 0.7 * faceB + 0.3 * w[NECK_BONE]!
    const pk = pocketAt(p)
    if (pk > 0) {
      const q = norm(add(mul(n, 1 - pk), pocketNormal, pk))
      nrm.setXYZ(i, q[0], q[1], q[2])
    }
    // pinned: only the mouth's slit, lips and line (and the nostrils, whose ink is interpolated tightly)
    const line = inkLine.subarray(i * 4, i * 4 + 3)
    lock[i] = Math.hypot(line[0]!, line[1]!, line[2]!) < 0.03 || (k < 0.008 && dist3(...p, front) < 0.14 * D.HK) ? 1 : 0
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  addSkin(body, weights)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  let tailLen = 0
  for (let i = 1; i < tail.pts.length; i++) tailLen += Math.hypot(...sub(tail.pts[i]!, tail.pts[i - 1]!))
  const tiles = paint(D, [...parts, ...nailsOf(D)], b.min, dims, tailLen)
  const flaps = bodyFlaps(D, body, tiles, flapSettings, weights, PALETTE)
  const cards = paperCards(D, f, weights)
  const tailAt = (u: number) => tail.pts[Math.round(u * (tail.pts.length - 1))]!
  const tailPivots = TAIL_JOINTS.map(tailAt)
  const tailDirs = TAIL_JOINTS.map((u, i) => norm(sub(i + 1 < TAIL_JOINTS.length ? tailAt(TAIL_JOINTS[i + 1]!) : tailAt(1), tailAt(u))))
  const pivots: V3[] = [
    [0, 0, 0],
    NECK_PIVOT(D),
    POLL(D),
    ears[0].base,
    ears[1].base,
    ...LEGS.map((k) => legPts(D, k)[0]!),
    ...LEGS.map((k) => legPts(D, k)[1]!),
    D.hat(JAW_HINGE),
    ...tailPivots,
    legPts(D, 'FL')[2]!,
    legPts(D, 'FR')[2]!,
  ]
  const jawRest = add(sub(pivots[JAW_BONE]!, pivots[HEAD_BONE]!), D.hdir([0, 1, 0]), JAW_SHUT)
  return {
    body: simplify ? simplifyMesh(body, simplify, lock) : body,
    tiles,
    eyes,
    eyeScale,
    flaps,
    hair: cards.hair,
    petals: cards.petals,
    pivots,
    jawRest,
    tailDirs,
    bite: front,
    mouth,
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface XoloPose {
  /** whole-body bob (world units) and breath (a tiny swell about the ground) */
  bob: number
  breath: number
  /** the body's roll (rad, + = leaning to its left) */
  roll: number
  /** pitching about the hind hips (rad, + = the front up, − = a bow), the hind feet pinned where they stand */
  rear: number
  /** neck raise and head nod (rad, + = up), head turn (+ = toward its left), head tilt (rad, + = the left ear down) */
  neck: number
  nod: number
  headYaw: number
  tilt: number
  /** per ear [left, right]: tip back and tip out (rad) */
  earBack: [number, number]
  earOut: [number, number]
  /** per leg FL, FR, BL, BR: swing at the shoulder / hip (+ = forward) and bend at the elbow / stifle (+ = foot back) */
  hip: [number, number, number, number]
  knee: [number, number, number, number]
  /** the fore paws FL, FR: bend at the wrist (rad, + = the toes turn back and down) */
  wrist: [number, number]
  /** the jaw: open (rad, + = the lower lip drops) and a sideways grind */
  jaw: number
  jawSide: number
  /** the tail: its three bones' side-to-side swing (rad) and a lift at the root (rad, + = up) */
  wag: [number, number, number]
  tailLift: number
}

export const FROZEN: XoloPose = {
  bob: 0,
  breath: 1,
  roll: 0,
  rear: 0,
  neck: 0,
  nod: 0,
  headYaw: 0,
  tilt: 0,
  earBack: [0, 0],
  earOut: [0, 0],
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
  wrist: [0, 0],
  jaw: 0,
  jawSide: 0,
  wag: [0, 0, 0],
  tailLift: 0,
}

/** How much of each motion (1 = as designed) and the rate (× the clip's). */
export interface XoloAmount {
  legs: number
  head: number
  ears: number
  tail: number
  bob: number
  rate: number
}
export const XOLO_AMOUNT: XoloAmount = { legs: 1, head: 1, ears: 1, tail: 1, bob: 1, rate: 1 }

/** one stride (s): an easy long dog's walk */
const STRIDE = 0.9
/** leg phases (FL, FR, BL, BR): a lateral-sequence walk (left hind, left fore, right hind, right fore) */
const LEG_PHASE = [-Math.PI / 2, Math.PI / 2, 0, Math.PI]

/**
 * The walk on the spot: each leg swings from the shoulder / hip; while it bears weight the elbow / stifle turns against
 * the swing so the lower leg stays upright and the foot flat, and on the forward swing it folds back, lifting the foot.
 * The head is carried a little lower and forward, bobbing with each step; the tail swings.
 */
export function walkPose(t: number, headYaw = 0, a: XoloAmount = XOLO_AMOUNT): XoloPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const hip = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.34 : 0.3) * Math.sin(ph + o)) as XoloPose['hip']
  const knee = LEG_PHASE.map((o, i) => hip[i]! + a.legs * (i < 2 ? 0.95 : 0.8) * Math.max(0, Math.cos(ph + o)) ** 1.4) as XoloPose['knee']
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  const sw = Math.sin(ph + 0.6)
  return {
    ...FROZEN,
    bob: -a.bob * 0.014 * (1 - Math.cos(2 * ph)),
    breath: 1 + 0.006 * breath,
    roll: -a.bob * 0.025 * Math.sin(ph + Math.PI / 4),
    neck: a.head * (-0.14 + 0.035 * Math.sin(2 * ph + 1.1)),
    nod: a.head * (0.04 + 0.05 * Math.sin(2 * ph + 0.3)),
    headYaw: headYaw + a.head * 0.08 * Math.sin(ph + 0.4),
    earBack: [a.ears * (0.06 + 0.05 * Math.sin(2 * ph - 0.6)), a.ears * (0.06 + 0.05 * Math.sin(2 * ph - 0.2))],
    earOut: [a.ears * 0.04 * Math.sin(2 * ph - 1.2), a.ears * 0.04 * Math.sin(2 * ph - 0.9)],
    hip,
    knee,
    // the fore paws flick back as they swing forward
    wrist: [a.legs * 0.7 * Math.max(0, Math.cos(ph + LEG_PHASE[0]!)) ** 2, a.legs * 0.7 * Math.max(0, Math.cos(ph + LEG_PHASE[1]!)) ** 2],
    wag: [a.tail * 0.22 * sw, a.tail * 0.3 * Math.sin(ph + 0.1), a.tail * 0.38 * Math.sin(ph - 0.4)],
    tailLift: a.tail * 0.1,
  }
}

/** an ear flick: a quick swing and a slower settle, once every `period` s at phase `at` */
const flick = (t: number, period: number, at: number) => {
  const x = ((t % period) / period - at) * period
  return x > 0 ? Math.exp(-x * 5) * Math.min(1, x * 18) : 0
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

/** Standing about: breathing, a slow look round, a head tilt (a dog's listening), ear twitches and swivels, a slow tail
 * wag (blinks: blinkAt). */
export function idlePose(t: number, headYaw = 0, a: XoloAmount = XOLO_AMOUNT): XoloPose {
  const u = t % 10
  const look = keyed(
    [
      [0, 0],
      [1.2, 0.35],
      [3.0, 0.35],
      [3.8, -0.2],
      [6.4, -0.2],
      [7.2, 0],
    ],
    u,
  )
  // the head tilt: 4.2–6.2 s of each 10 s, the ears pricked forward
  const tiltOn = keyed(
    [
      [4.2, 0],
      [4.7, 1],
      [6.0, 1],
      [6.5, 0],
    ],
    u,
  )
  const breath = Math.sin((2 * Math.PI * t) / 3.4)
  const fl = [flick(t, 3.1, 0.3), flick(t, 4.3, 0.7)]
  const wag = Math.sin(2 * Math.PI * 0.9 * t)
  return {
    ...FROZEN,
    bob: a.bob * -0.004 * (1 - breath),
    breath: 1 + a.bob * 0.014 * breath,
    neck: a.head * (0.02 * breath + 0.04 * tiltOn),
    nod: a.head * (0.03 * breath - 0.05 * tiltOn),
    headYaw: headYaw * (1 - Math.abs(look)) + a.head * look,
    tilt: a.head * 0.32 * tiltOn,
    // twitches and swivels: flicks back, turned out, and forward (−) while tilting
    earBack: [a.ears * (0.45 * fl[0]! - 0.12 * tiltOn), a.ears * (0.45 * fl[1]! - 0.12 * tiltOn)],
    earOut: [a.ears * (0.3 * fl[0]! + 0.08 * Math.sin(t * 0.7)), a.ears * (0.3 * fl[1]! - 0.08 * Math.sin(t * 0.7 + 1))],
    wag: [a.tail * 0.18 * wag, a.tail * 0.26 * Math.sin(2 * Math.PI * 0.9 * t - 0.5), a.tail * 0.34 * Math.sin(2 * Math.PI * 0.9 * t - 1)],
  }
}

/** one feed (s): reach into the bowl, three bites, back up, chewing, a pause */
export const EAT = 7
/** the reach: the front lowered (a bow about the hind hips), the neck lowered and the head nodded (rad) so the front
 * of the mouth meets the food, the muzzle pointing down and forward (not straight down) */
export const REACH = { rear: -0.22, neck: -1.05, nod: 0.3, fore: 0.62 }
/** the bites' times (s into the clip) and how wide the jaw opens (rad): a nibble with a visible gap, then chewing */
export const BITES = [1.1, 1.85, 2.6]
const JAW_OPEN = { bite: 0.24, chew: 0.1 }

/**
 * Eating from a clay cazuela: the head reaches down and forward into the bowl (–1.0 s), three bites (each an open, a
 * snap shut and a tug back), the head comes up (–3.6 s) and chews with a sideways grind (–6.2 s).
 */
export function eatPose(t: number, headYaw = 0, a: XoloAmount = XOLO_AMOUNT): XoloPose {
  const u = (t * a.rate) % EAT
  const down = keyed(
    [
      [0, 0],
      [0.95, 1],
      [3.0, 1],
      [3.6, 0],
    ],
    u,
  )
  let bite = 0
  let tug = 0
  for (const at of BITES) {
    const x = u - at
    if (x < -0.3 || x > 0.7) continue
    bite = Math.max(bite, x < 0 ? smooth(-0.3, 0, x) : 1 - smooth(0.25, 0.4, x))
    tug = Math.max(tug, smooth(0.3, 0.42, x) * (1 - smooth(0.42, 0.7, x)))
  }
  const chewOn = smooth(3.4, 3.7, u) * (1 - smooth(5.9, 6.2, u))
  const cp = 2 * Math.PI * 1.8 * (u - 3.4)
  const chewOpen = chewOn * (0.5 - 0.5 * Math.cos(cp))
  const grind = chewOn * Math.sin(cp - 0.8)
  const breath = Math.sin((2 * Math.PI * t) / 3.4)
  const r = REACH.rear * down * a.legs
  return {
    ...FROZEN,
    bob: a.bob * -0.004 * (1 - breath),
    breath: 1 + a.bob * 0.012 * breath,
    rear: r,
    neck: a.head * (REACH.neck * down + 0.05 * tug + 0.03 * chewOn),
    nod: a.head * (REACH.nod * down + 0.08 * tug + 0.06 * chewOn),
    headYaw: headYaw * (1 - down) + a.head * (0.05 * tug + 0.05 * grind),
    earBack: [a.ears * 0.15 * down, a.ears * 0.15 * down],
    earOut: [a.ears * 0.1 * down, a.ears * 0.1 * down],
    // the fore legs: the upper arms turned back and the elbows bent forward under the lowered chest (a zig-zag that
    // shortens them by as much as the shoulders drop), the hind legs upright
    hip: [-r - REACH.fore * down * a.legs, -r - REACH.fore * down * a.legs, -r, -r],
    knee: [-2 * REACH.fore * down * a.legs, -2 * REACH.fore * down * a.legs, 0, 0],
    jaw: a.head * (JAW_OPEN.bite * bite + JAW_OPEN.chew * chewOpen),
    jawSide: a.head * 0.06 * grind,
    wag: [a.tail * 0.12 * Math.sin(t * 5), a.tail * 0.18 * Math.sin(t * 5 - 0.5), a.tail * 0.24 * Math.sin(t * 5 - 1)],
    tailLift: a.tail * 0.1 * down,
  }
}

/** one bow (s): down, bouncing, back up, a pause */
const BOW = 5
/** the play bow: the chest down on the fore arms (the body pitched about the hind hips, rad), the upper arms turned
 * back to stand under the shoulders, the fore arms flat along the ground (rad), the head raised only enough to look
 * ahead at its playmate (lifted to the sky, nose up, it read as sad), the tail up and wagging; `pant` opens the jaw
 * into a panting grin (rad) */
export const BOW_POSE = { rear: -0.62, foreHip: 0.05, foreKnee: -1.5, wrist: 1.4, neck: 0.42, nod: 0.02, pant: 0.16 }

/**
 * The play bow: the chest drops onto the fore arms, rear up (–0.6 s), a little bounce on the front with the tail
 * wagging fast and the ears pricked (–3.6 s), then up again (–4.3 s).
 */
export function bowPose(t: number, headYaw = 0, a: XoloAmount = XOLO_AMOUNT): XoloPose {
  const u = (t * a.rate) % BOW
  const down = keyed(
    [
      [0, 0],
      [0.6, 1],
      [3.6, 1],
      [4.3, 0],
    ],
    u,
  )
  const bounce = down * smooth(0.6, 0.9, u) * (1 - smooth(3.3, 3.6, u)) * Math.max(0, Math.sin(2 * Math.PI * 1.6 * (u - 0.6)))
  const r = (BOW_POSE.rear + 0.08 * bounce) * down * a.legs
  const wag = Math.sin(2 * Math.PI * 3.2 * t)
  const breath = Math.sin((2 * Math.PI * t) / 2.2)
  return {
    ...FROZEN,
    breath: 1 + 0.01 * breath,
    rear: r,
    neck: a.head * (BOW_POSE.neck * down - 0.05 * bounce),
    nod: a.head * (BOW_POSE.nod * down + 0.04 * bounce),
    headYaw: headYaw * (1 - down),
    tilt: a.head * 0.14 * down * Math.sin(2 * Math.PI * 0.5 * u),
    // ears pricked up and forward, a little in: eager, not pinned back
    earBack: [a.ears * (-0.2 * down + 0.04 * bounce), a.ears * (-0.2 * down + 0.04 * bounce)],
    earOut: [a.ears * -0.08 * down, a.ears * -0.08 * down],
    // a quick pant: the mouth open in a grin, never shut while bowing
    jaw: a.head * down * (BOW_POSE.pant + 0.04 * Math.sin(2 * Math.PI * 3.2 * t)),
    // the hind legs turn back by as much as the body pitches (they stay upright); the fore legs fold flat
    hip: [-r + BOW_POSE.foreHip * down * a.legs, -r + BOW_POSE.foreHip * down * a.legs, -r, -r],
    knee: [BOW_POSE.foreKnee * down * a.legs, BOW_POSE.foreKnee * down * a.legs, 0, 0],
    // the paws laid flat forward at the ends of the fore arms
    wrist: [BOW_POSE.wrist * down * a.legs, BOW_POSE.wrist * down * a.legs],
    wag: [a.tail * 0.35 * wag * down, a.tail * 0.45 * Math.sin(2 * Math.PI * 3.2 * t - 0.6) * down, a.tail * 0.55 * Math.sin(2 * Math.PI * 3.2 * t - 1.2) * down],
    tailLift: a.tail * 0.9 * down,
  }
}

/** The blinks: every 3–4 s at uneven gaps with the odd double blink, over one BLINK_PERIOD (s, repeating); each closes
 * fast, holds a moment and opens more slowly. */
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

const _q = new THREE.Quaternion()
const _qz = new THREE.Quaternion()
const _axis = new THREE.Vector3()
const Z = new THREE.Vector3(0, 0, 1)

/** Sets the rig's bones (in BONES order) to a pose; `rig` is the model's pivots, the jaw's rest and the tail's rest
 * directions. */
export function applyPose(bones: THREE.Bone[], pose: XoloPose, rig: { pivots: V3[]; jawRest: V3; tailDirs: V3[] }) {
  const [root, neck, head, earL, earR] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  // pitching turns the body about the hind hips (the hind legs turn back by as much, so their feet stay put)
  const hp = rig.pivots[7]!
  const c = Math.cos(pose.rear)
  const s = Math.sin(pose.rear)
  root.position.set(hp[0] - (hp[0] * c - hp[1] * s), hp[1] - (hp[0] * s + hp[1] * c) + pose.bob, 0)
  root.rotation.set(pose.roll, 0, pose.rear)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  neck.rotation.set(0, 0, pose.neck)
  head.rotation.set(pose.tilt, -pose.headYaw, pose.nod, 'YZX')
  // the ears stand up and out: about z tips one back, about x tips it out (to its own side)
  earL.rotation.set(pose.earOut[0], 0, pose.earBack[0])
  earR.rotation.set(-pose.earOut[1], 0, pose.earBack[1])
  for (let i = 0; i < 4; i++) {
    bones[5 + i]!.rotation.set(0, 0, pose.hip[i]!)
    bones[9 + i]!.rotation.set(0, 0, -pose.knee[i]!)
  }
  bones[PAW_BONE]!.rotation.set(0, 0, -pose.wrist[0])
  bones[PAW_BONE + 1]!.rotation.set(0, 0, -pose.wrist[1])
  bones[JAW_BONE]!.position.set(...rig.jawRest)
  bones[JAW_BONE]!.rotation.set(0, pose.jawSide, -pose.jaw, 'YZX')
  // the tail: each bone swings sideways about the axis across its own rest direction; the root lifts about z
  for (let i = 0; i < 3; i++) {
    const d = rig.tailDirs[i]!
    _axis.set(-d[1], d[0], 0).normalize()
    _q.setFromAxisAngle(_axis, pose.wag[i]!)
    if (i === 0) _q.premultiply(_qz.setFromAxisAngle(Z, -pose.tailLift))
    bones[TAIL_BONE + i]!.quaternion.copy(_q)
  }
}
