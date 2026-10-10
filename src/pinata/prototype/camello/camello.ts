// PROTOTYPE — el camello, a one-humped dromedary as a creature of the piñata garden: calm, a little aloof, chewing
// its cud. Built procedurally once, standing, then posed by bones. Its head, split lip, see-through opening mouth, eyes
// and lids come from the llama (../llama/llama.ts) by way of the jirafa (../jirafa/jirafa.ts, whose long-muzzle mouth,
// jaw slide and module-level per-build layout it follows); the body, the long legs and the pace from the jirafa and the
// burro.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a short deep narrow barrel with one soft dome of a hump
//             centred over it, a chest pad underneath, the hind thighs joined to the flanks down to the stifles, a neck
//             in a deep U (forward and down from the withers to its lowest point level with the chest's middle, then
//             almost upright to the head), a long Roman-nosed head carried level with a domed brow, a droopy upper lip
//             split into two lobes over a hanging lower lip, small round disc ears set far back, long slim legs with
//             knobbly knees and hocks on broad flat two-toed pads (a cleft at the front), a thin tail to the hocks.
//             Eye sockets, the mouth (a groove under an upper-lip bead, opened by a slit right through the muzzle in
//             front of the corners), the lip's cleft (ink) and two slanted comma nostrils are carved into it.
//             Camello space: +x forward (muzzle), +y up (the ground is y = 0), +z the camello's left.
//   stage   — its age (?stage=adulto|cria): the adulto is the real dromedary, the cría a toy-like young camel (a
//             bigger head, a short muzzle, big eyes, a short thick neck, a small round hump, short thick legs) about 0.58
//             of the adult's height, built at its own size (`SIZE` on every layout length, blend, pivot and skin
//             radius); the tiles, the ink, the mesher's cell and the slit's cells stay absolute, so a calf gets fewer
//             tiles, never smaller ones. See SHAPES. Set per build by `configure`.
//   variant — the colours and where the markings go (?variant=A|B|C: caramel, butter cream, chocolate with an alebrije
//             saddle blanket), placed relative to the parts and the tile rows (head-local x for the halter, rows over
//             the neck's upright run for the collar, rows above the pads for the cuffs, the hump's own extent for the
//             blanket), so every stage takes every variant; see PALETTES.
//   skin    — 18 bones (root, three neck bones, head, ears, two tail bones, an upper and a lower bone per leg, the jaw),
//             weighted by nearness to each group of parts; the neck split along its own length.
//   flaps   — tile-sized paper flaps at the silhouette only, and only on the hump's top, under the neck and on the
//             tail; paper cards for the tail's tuft (and variant C's blanket tassels, halter pompoms and fringed tail).
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps, seeded } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** the colours (?variant=): A Caramelo, B Mantequilla, C Fiesta */
export type CamelloVariant = 'A' | 'B' | 'C'
/** the age (?stage=): a grown dromedary, a calf */
export type CamelloAge = 'adulto' | 'cria'
export const STAGES: CamelloAge[] = ['adulto', 'cria']

/** Paper tile size — the fox's (a bigger animal gets more tiles, never bigger ones). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size. */
const MESH_H = 0.012
/** The body's simplification: about half a mesher cell, the normals weighed 3 (the guide's setting). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.006, weights: { normal: 3, planeBias: 3, ink: 3, shade: 2 } }
/** The silhouette flaps (a bake argument): square, tile-sized, sparse. */
export const CAMELLO_OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}
/** vertices this close to an ink line keep the fine mesh's spacing */
const LINE_KEEP = 0.01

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
const tangent = (a: V3, n: V3) => sub(a, mul(n, dot(a, n)))
const dist3 = (p: V3, c: V3) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

// ── shape (per stage) ──────────────────────────────────────────────────────
type XYR = [number, number, number]
interface Shape {
  /** the barrel: a tube from the chest to the rump ([x, y, radius] each), narrowed side to side by `wide` */
  chest: XYR
  rump: XYR
  wide: number
  /** the belly's swell under the barrel: centre (x, y) and radii (x, y; z from the barrel's width) */
  belly: [number, number, number, number]
  /** the chest pad under the brisket: centre (x, y) and radii */
  brisket: [number, number, V3]
  /** the hump: one soft dome over the barrel's middle (centre x, y, radii, how softly it blends into the back) */
  hump: { c: [number, number]; r: V3; k: number }
  /** the hind thigh mass (centre, radii; z per side) joined to the flank down to the stifle, and the upper arm */
  thigh: { c: V3; r: V3 }
  arm: { c: V3; r: V3 }
  /** the neck's centre line, withers → under the back of the skull: [x, y, radius] × 5, a deep U */
  neck: XYR[]
  /** the neck's width side to side × its depth */
  neckWide: number
  /** the collar's lowest point, as a share of the neck's length (on the adulto the top neck bone's run; the cría's short
   * upright run puts it lower, or its top band runs into the halter under the jaw) */
  collar: number
  /** the head: the cranium's centre (x, y), its drawn size (head-local → camello units), its pitch (rad, + = the
   * muzzle up), the muzzle's length × and the cranium's radii (head-local) */
  head: { c: [number, number]; k: number; pitch: number; muzzle: number; cranium: V3 }
  /** EyeStyle.scale */
  eye: number
  /** the ears' size × */
  ear: number
  /** the legs: hip → knee (fore) or stifle-side → hock (hind) → fetlock, [x, y, radius] */
  fore: XYR[]
  hind: XYR[]
  /** the upper bones' pivots: the elbow (fore) and the stifle (hind), [x, y] */
  elbow: [number, number]
  stifle: [number, number]
  /** the legs' half-spread (z): fore, hind */
  legZ: [number, number]
  /** the feet's size × */
  pad: number
  /** the tail's centre line and radii */
  tail: V3[]
  tailR: number[]
  /** × the fringe's keep (the toy is fluffier) */
  fluff: number
}

/** A Dromedario — the real dromedary (side-walking.jpg): hump top ≈ head top ≈ 1.9–2.0, legs to the belly ≈ half the
 * hump's height, a short deep barrel, one soft hump rising ≈ 0.23 over the back, the neck a deep U, a long level head. */
const DROMEDARIO: Shape = {
  chest: [0.36, 1.31, 0.35],
  rump: [-0.36, 1.33, 0.31],
  wide: 0.8,
  belly: [0.0, 1.24, 0.5, 0.29],
  brisket: [0.5, 1.07, [0.16, 0.15, 0.13]],
  hump: { c: [-0.02, 1.64], r: [0.34, 0.27, 0.24], k: 0.13 },
  thigh: { c: [-0.37, 1.16, 0.13], r: [0.19, 0.27, 0.11] },
  arm: { c: [0.42, 1.14, 0.12], r: [0.13, 0.2, 0.09] },
  neck: [
    [0.5, 1.42, 0.2],
    [0.82, 1.27, 0.16],
    [1.05, 1.28, 0.135],
    [1.17, 1.48, 0.115],
    [1.2, 1.73, 0.105],
  ],
  neckWide: 0.82,
  collar: 0.73,
  head: { c: [1.27, 1.87], k: 0.9, pitch: -0.05, muzzle: 1, cranium: [0.13, 0.115, 0.105] },
  eye: 0.92,
  ear: 1,
  fore: [
    [0.43, 1.15, 0.085],
    [0.44, 0.56, 0.056],
    [0.445, 0.13, 0.044],
  ],
  hind: [
    [-0.34, 1.12, 0.1],
    [-0.5, 0.6, 0.058],
    [-0.47, 0.13, 0.044],
  ],
  elbow: [0.43, 1.0],
  stifle: [-0.383, 0.98],
  legZ: [0.12, 0.14],
  pad: 1,
  tail: [
    [-0.62, 1.53, 0],
    [-0.69, 1.4, 0],
    [-0.72, 1.1, 0],
    [-0.71, 0.82, 0],
  ],
  tailR: [0.04, 0.03, 0.023, 0.021],
  fluff: 1,
}

/** the cría — a toy-like young camel (young-side.jpg): a 1.3× head with a shorter muzzle and bigger eyes, a shorter
 * neck still in its U, a smaller rounder hump, a rounder body on shorter thicker legs (still a camel's), fluffier. Its
 * numbers are drawn at the adulto's scale; CRIA_SIZE brings it down to a calf's real size. */
const CAMELLITO: Shape = {
  chest: [0.3, 1.1, 0.33],
  rump: [-0.3, 1.12, 0.31],
  wide: 0.95,
  belly: [0.0, 1.03, 0.45, 0.3],
  brisket: [0.43, 0.88, [0.15, 0.14, 0.14]],
  hump: { c: [-0.03, 1.39], r: [0.25, 0.22, 0.23], k: 0.09 },
  thigh: { c: [-0.31, 0.97, 0.14], r: [0.18, 0.24, 0.12] },
  arm: { c: [0.36, 0.95, 0.13], r: [0.13, 0.18, 0.1] },
  neck: [
    [0.42, 1.2, 0.2],
    [0.66, 1.07, 0.17],
    [0.84, 1.09, 0.15],
    [0.94, 1.27, 0.135],
    [0.96, 1.45, 0.125],
  ],
  neckWide: 0.9,
  collar: 0.6,
  head: { c: [1.03, 1.59], k: 1.17, pitch: 0.0, muzzle: 0.72, cranium: [0.135, 0.125, 0.112] },
  eye: 1.25,
  ear: 1.1,
  fore: [
    [0.37, 0.95, 0.1],
    [0.375, 0.46, 0.072],
    [0.38, 0.13, 0.058],
  ],
  hind: [
    [-0.29, 0.92, 0.118],
    [-0.42, 0.48, 0.074],
    [-0.4, 0.13, 0.058],
  ],
  elbow: [0.37, 0.82],
  stifle: [-0.32, 0.8],
  legZ: [0.14, 0.155],
  pad: 1.15,
  tail: [
    [-0.55, 1.3, 0],
    [-0.61, 1.19, 0],
    [-0.64, 0.95, 0],
    [-0.63, 0.72, 0],
  ],
  tailR: [0.042, 0.032, 0.025, 0.023],
  fluff: 2.2,
}

/** Every shape is drawn this much bigger than its numbers above (taken from the photos at hump ≈ 1.9): at that size
 * it stood only as tall as the fox's ear tips beside it, and read as a smaller animal (the tiburón's lesson: size it
 * against the fox as it looks). The tiles, the mesher's cells and the slit stay absolute: a bigger camel gets more
 * tiles, never bigger ones. */
const GROW = 1.12
const xyr = ([x, y, r]: XYR, g: number): XYR => [x * g, y * g, r * g]
/** a shape's layout grown by g (positions, radii, blends and pivots; proportions and head-local numbers unchanged) */
function grown(sh: Shape, g: number): Shape {
  return {
    ...sh,
    chest: xyr(sh.chest, g),
    rump: xyr(sh.rump, g),
    belly: [sh.belly[0] * g, sh.belly[1] * g, sh.belly[2] * g, sh.belly[3] * g],
    brisket: [sh.brisket[0] * g, sh.brisket[1] * g, mul(sh.brisket[2], g)],
    hump: { c: [sh.hump.c[0] * g, sh.hump.c[1] * g], r: mul(sh.hump.r, g), k: sh.hump.k * g },
    thigh: { c: mul(sh.thigh.c, g), r: mul(sh.thigh.r, g) },
    arm: { c: mul(sh.arm.c, g), r: mul(sh.arm.r, g) },
    neck: sh.neck.map((n) => xyr(n, g)),
    head: { ...sh.head, c: [sh.head.c[0] * g, sh.head.c[1] * g], k: sh.head.k * g },
    eye: sh.eye * g,
    fore: sh.fore.map((n) => xyr(n, g)),
    hind: sh.hind.map((n) => xyr(n, g)),
    elbow: [sh.elbow[0] * g, sh.elbow[1] * g],
    stifle: [sh.stifle[0] * g, sh.stifle[1] * g],
    legZ: [sh.legZ[0] * g, sh.legZ[1] * g],
    pad: sh.pad * g,
    tail: sh.tail.map((p) => mul(p, g)),
    tailR: sh.tailR.map((r) => r * g),
  }
}
/** the cría's size against the drawn numbers (CAMELLITO at GROW stands 0.88 of the adulto): × this it stands 0.58 of
 * the adulto's height, a calf's real size beside its mother (young-side.jpg) */
const CRIA_SIZE = 0.66
/** each stage's size: every layout length below that isn't the shape's own is × SIZE (the paper's and the mesher's
 * are not) */
const STAGE_SIZE: Record<CamelloAge, number> = { adulto: 1, cria: CRIA_SIZE }
const SHAPES: Record<CamelloAge, Shape> = { adulto: grown(DROMEDARIO, GROW), cria: grown(CAMELLITO, GROW * CRIA_SIZE) }

let S: Shape = SHAPES.adulto
/** the stage's size (see STAGE_SIZE) */
let SIZE = 1
/** a layout length at the stage's size */
const L = (v: number) => v * SIZE

/** A stage's rest head (the cranium's centre and drawn size), its height (the head's or the hump's top), its tail's x
 * and its size: the page frames its views on them before the model is in. */
export function frameOf(stage: CamelloAge): { head: V3; k: number; h: number; tail: number; size: number } {
  const sh = SHAPES[stage]
  return {
    head: [sh.head.c[0], sh.head.c[1], 0],
    k: sh.head.k,
    h: Math.max(sh.head.c[1] + (sh.head.cranium[1] + 0.05) * sh.head.k, sh.hump.c[1] + sh.hump.r[1]),
    tail: sh.tail[sh.tail.length - 1]![0],
    size: STAGE_SIZE[stage],
  }
}

// the neck's centre line (the shape's), its cumulative length and its total
let NECK: V3[] = []
let NECK_R: number[] = []
let NECK_CUM: number[] = []
let NECK_LEN = 1

/** The nearest point on the neck's centre line to p: its share of the neck's length (0 the withers … 1 the head; past
 * the withers it runs on below 0), the point, the line's direction there and the radius. */
function neckAt(p: V3): { s: number; c: V3; t: V3; r: number } {
  let best = Infinity
  let out = { s: 0, c: NECK[0]!, t: [1, 0, 0] as V3, r: NECK_R[0]! }
  for (let i = 0; i < NECK.length - 1; i++) {
    const a = NECK[i]!
    const ab = sub(NECK[i + 1]!, a)
    const len = Math.hypot(...ab)
    let k = dot(sub(p, a), ab) / (len * len || 1)
    k = i === 0 ? Math.min(1, k) : clamp(k, 0, 1)
    const c = add(a, ab, k)
    const d = dist3(p, c)
    if (d < best) {
      best = d
      out = { s: (NECK_CUM[i]! + k * len) / NECK_LEN, c, t: norm(ab), r: NECK_R[i]! + (NECK_R[i + 1]! - NECK_R[i]!) * clamp(k, 0, 1) }
    }
  }
  return out
}
/** the point at share s along the neck's centre line */
function neckPoint(s: number): V3 {
  const d = s * NECK_LEN
  for (let i = 0; i < NECK.length - 1; i++) {
    if (d <= NECK_CUM[i + 1]! || i === NECK.length - 2) {
      const k = (d - NECK_CUM[i]!) / (NECK_CUM[i + 1]! - NECK_CUM[i]!)
      return add(NECK[i]!, sub(NECK[i + 1]!, NECK[i]!), k)
    }
  }
  return NECK[NECK.length - 1]!
}

// the head's frame: its centre (the cranium) and pitch; head-local x forward along the muzzle, y up, z left
let HEAD_C: V3 = [1.2, 1.88, 0]
let HEAD_K = 0.9
let HC = 1
let HS = 0
const hdir = (l: V3): V3 => [l[0] * HC - l[1] * HS, l[0] * HS + l[1] * HC, l[2]]
const hat = (l: V3): V3 => add(HEAD_C, hdir(l), HEAD_K)
const hr = (r: V3): V3 => mul(r, HEAD_K)
/** camello space → head-local */
const hlocal = (p: V3): V3 => {
  const q = mul(sub(p, HEAD_C), 1 / HEAD_K)
  return [q[0] * HC + q[1] * HS, -q[0] * HS + q[1] * HC, q[2]]
}
let HEAD_AXES: [V3, V3, V3] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]

/** The muzzle (head-local): a softly tapered rounded box from the cheeks forward, its top easing down toward the nose
 * (the Roman bridge's arch is its own part), narrower toward the front; `round` its corners' radius. */
const MUZZLE = { x0: 0.04, len: 0.34, top: 0.058, drop: 0.03, bottom: -0.092, half: [0.07, 0.052] as [number, number], round: 0.052 }
let MUZZLE_X1 = MUZZLE.x0 + MUZZLE.len
const MUZZLE_BLEND = 0.1

/** The muzzle's rounded box as a part. */
function muzzlePart(): Part {
  const M = MUZZLE
  const x1 = MUZZLE_X1
  const cx = (M.x0 + x1) / 2
  const hx = (x1 - M.x0) / 2
  const c = hat([cx, (M.top + M.bottom) / 2, 0])
  return {
    name: 'muzzle',
    k: MUZZLE_BLEND * HEAD_K,
    bc: c,
    br: Math.hypot(hx, (M.top - M.bottom) / 2, M.half[0]) * HEAD_K + 0.01,
    dist(x, y, z) {
      const l = hlocal([x, y, z])
      const t = Math.min(1, Math.max(0, (l[0] - M.x0) / (x1 - M.x0)))
      const hz = M.half[0] + (M.half[1] - M.half[0]) * t
      const top = M.top - M.drop * t
      const qx = Math.abs(l[0] - cx) - hx + M.round
      const qy = Math.abs(l[1] - (top + M.bottom) / 2) - (top - M.bottom) / 2 + M.round
      const qz = Math.abs(l[2]) - hz + M.round
      return (Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - M.round) * HEAD_K
    },
    info(x, y, z, out) {
      const l = hlocal([x, y, z])
      out.t = (l[0] - M.x0) / (x1 - M.x0)
      out.a = Math.atan2(l[2], l[1])
      out.r = Math.hypot(l[1], l[2])
    },
  }
}

/** A part stretched side to side (z) by k about the midline. */
function widened(part: Part, k: number): Part {
  return { ...part, br: part.br * Math.max(1, k), dist: (x, y, z) => part.dist(x, y, z / k) * Math.min(1, k), info: (x, y, z, out) => part.info(x, y, z / k, out) }
}

// legs
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
const isFore = (k: LegKey) => k[0] === 'F'
const legPts = (k: LegKey): V3[] => (isFore(k) ? S.fore : S.hind).map(([x, y]): V3 => [x, y, (isFore(k) ? S.legZ[0] : S.legZ[1]) * legSide(k)])
const legR = (k: LegKey) => (isFore(k) ? S.fore : S.hind).map(([, , r]) => r)
/** the knee (fore) or hock (hind): where the upper bone hands over to the lower */
const kneeY = (k: LegKey) => legPts(k)[1]![1]
/** the broad flat pad: a flattened ellipsoid under the fetlock (`at` forward of it), two toe lobes at its front with a
 * cleft between them (a thin upright lens cut in), the sole cut flat on y = 0 — wider than the leg. × S.pad */
const PAD = { at: 0.02, y: 0.045, r: [0.085, 0.05, 0.068] as V3, toeX: 0.072, toeY: 0.04, toeZ: 0.03, toeR: [0.055, 0.04, 0.04] as V3, notchX: 0.125, notchR: [0.05, 0.05, 0.0085] as V3 }
/** the knobbly knee and hock: a knob a little proud of the joint (forward on the knee, back on the hock) */
const KNOB = { off: 0.012, r: [1.1, 1.3, 1.05] as V3, k: 0.03 }
const LEG_UNION_K = 0.008
const LEG_BLEND = 0.06

function legBox(k: LegKey): [V3, V3] {
  const pts = legPts(k)
  const r = Math.max(...legR(k), PAD.r[0] * S.pad) + L(0.04)
  const xs = pts.map((p) => p[0])
  return [
    [Math.min(...xs) - r, 0, pts[0]![2] - r],
    [Math.max(...xs) + r + PAD.notchX * S.pad, pts[0]![1] + r, pts[0]![2] + r],
  ]
}

/** A leg: the tapered tube with its knob at the knee or hock and its two-toed pad (one part, so the union between legs
 * stays tiny). */
function legPart(k: LegKey): Part {
  const pts = legPts(k)
  const radii = legR(k)
  const leg = tube(`leg${k}`, pts, radii, L(LEG_BLEND))
  const [kx, ky, kz] = pts[1]!
  const kr = radii[1]!
  const knob = ellipsoid('knob', [kx + L(isFore(k) ? KNOB.off : -KNOB.off), ky, kz], [kr * KNOB.r[0], kr * KNOB.r[1], kr * KNOB.r[2]], 0)
  const [x, , z] = pts[2]!
  const P = S.pad
  const pad = ellipsoid('pad', [x + PAD.at * P, PAD.y * P, z], mul(PAD.r, P), 0)
  const toes = [1, -1].map((s) => ellipsoid('toe', [x + PAD.toeX * P, PAD.toeY * P, z + s * PAD.toeZ * P], mul(PAD.toeR, P), 0))
  const notch = ellipsoid('notch', [x + PAD.notchX * P, PAD.toeY * P, z], mul(PAD.notchR, P), 0)
  const [box0, box1] = legBox(k)
  const bc = mul(add(box0, box1), 0.5)
  return {
    ...leg,
    bc,
    br: dist3(box1, bc),
    dist: (px, py, pz) => {
      const l = smin(leg.dist(px, py, pz), knob.dist(px, py, pz), L(KNOB.k))
      const foot = smin(pad.dist(px, py, pz), smin(toes[0]!.dist(px, py, pz), toes[1]!.dist(px, py, pz), 0.01), 0.025)
      return smax(smax(smin(l, foot, L(0.04)), -notch.dist(px, py, pz), 0.006), -py, 0.012)
    },
  }
}

// ears: small round discs set far back (the oso's), their fronts cupped
const EAR_BASE: V3 = [-0.085, 0.075, 0.068]
const EAR_DIR: V3 = [-0.5, 0.78, 0.55]
const EAR_DISC = { r: 0.042, up: 0.05, lift: 0.012 }
const EAR_FLAT = 0.62
const EAR_CUP = { r: 0.62, front: 0.55, depth: 0.72, rise: 0.1 }
const EAR_CUP_SHADE = { dark: 0.4, depth: 0.012 }

interface Ear {
  part: Part
  solid: Part
  cup: Part
  base: V3
  dir: V3
}

/** One ear: a round disc up, out and back off the back of the crown, flattened front to back, its front cupped by a
 * smaller sunk disc. */
function earPart(side: 1 | -1): Ear {
  const E = S.ear * HEAD_K
  const base = hat([EAR_BASE[0], EAR_BASE[1], EAR_BASE[2] * side])
  const d = norm(hdir([EAR_DIR[0], EAR_DIR[1], EAR_DIR[2] * side]))
  const fv = norm(tangent([1, 0, 0.45 * side], d))
  const lat = norm(cross(d, fv))
  const R = EAR_DISC.r * E
  const Ru = EAR_DISC.up * E
  const c = add(base, d, EAR_DISC.lift * E)
  const solid = ellipsoid(side === 1 ? 'earL' : 'earR', c, [Ru, R, R * EAR_FLAT], 0.035 * HEAD_K, [d, lat, fv])
  const cupC = add(add(c, d, Ru * EAR_CUP.rise), fv, R * EAR_FLAT + R * EAR_CUP.front - R * EAR_CUP.depth)
  const cup = ellipsoid('cup', cupC, [Ru * EAR_CUP.r, R * EAR_CUP.r, R * EAR_CUP.front], 0, [d, lat, fv])
  return { part: { ...solid, dist: (x, y, z) => -smin(-solid.dist(x, y, z), cup.dist(x, y, z), 0.008) }, solid, cup, base, dir: d }
}
let EARS: [Ear, Ear] = [earPart(1), earPart(-1)]

/** the hump's top (world y) and the back line under it */
let HUMP_TOP = 1.9
let BACK_Y = 1.66

function configure(stage: CamelloAge) {
  S = SHAPES[stage]
  SIZE = STAGE_SIZE[stage]
  NECK = S.neck.map(([x, y]): V3 => [x, y, 0])
  NECK_R = S.neck.map(([, , r]) => r)
  NECK_CUM = [0]
  for (let i = 1; i < NECK.length; i++) NECK_CUM.push(NECK_CUM[i - 1]! + dist3(NECK[i]!, NECK[i - 1]!))
  NECK_LEN = NECK_CUM[NECK_CUM.length - 1]!
  HEAD_K = S.head.k
  HC = Math.cos(S.head.pitch)
  HS = Math.sin(S.head.pitch)
  HEAD_C = [S.head.c[0], S.head.c[1], 0]
  HEAD_AXES = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
  MUZZLE_X1 = MUZZLE.x0 + MUZZLE.len * S.head.muzzle
  EARS = [earPart(1), earPart(-1)]
  BACK_Y = Math.max(S.chest[1] + S.chest[2], S.rump[1] + S.rump[2])
  HUMP_TOP = S.hump.c[1] + S.hump.r[1]
}

/** the head's parts (head-local numbers; the lip and chin follow the muzzle's front) */
function headParts(): Part[] {
  const x1 = MUZZLE_X1
  const k = HEAD_K
  return [
    // the cranium, blended wide into the neck's top; a domed brow over the eyes; the jowls
    ellipsoid('cranium', HEAD_C, hr(S.head.cranium), 0.12 * k, HEAD_AXES),
    ellipsoid('brow', hat([0.035, 0.07, 0]), hr([0.085, 0.045, 0.088]), 0.05 * k, HEAD_AXES),
    ellipsoid('cheek', hat([0.02, -0.055, 0]), hr([0.12, 0.075, 0.095]), 0.08 * k, HEAD_AXES),
    muzzlePart(),
    // the Roman nose: a long soft arch along the muzzle's top
    ellipsoid('bridge', hat([x1 * 0.6, 0.046, 0]), hr([0.15 * S.head.muzzle + 0.02, 0.034, 0.058]), 0.05 * k, HEAD_AXES),
    // the droopy upper lip: two soft lobes side by side overhanging the lower lip (a valley between them, the cleft)
    ellipsoid('lip', hat([x1 - 0.015, -0.062, 0.025]), hr([0.055, 0.047, 0.037]), 0.03 * k, HEAD_AXES),
    ellipsoid('lip', hat([x1 - 0.015, -0.062, -0.025]), hr([0.055, 0.047, 0.037]), 0.016 * k, HEAD_AXES),
    // the lower lip and chin, hanging a touch under it, its front behind the upper lip's: some body, so the open jaw
    // reads as a jaw, not a flap
    ellipsoid('chin', hat([x1 - 0.1, -0.118, 0]), hr([0.11, 0.045, 0.048]), 0.04 * k, HEAD_AXES),
    // the stop between and in front of the eyes, so the face stands flush with their rims
    ellipsoid('stop', hat([0.11, 0.02, 0]), hr([0.08, 0.06, 0.078]), 0.05 * k, HEAD_AXES),
  ]
}

const HEAD_PARTS = new Set(['cranium', 'brow', 'cheek', 'muzzle', 'bridge', 'lip', 'chin', 'stop'])
const BODY_PARTS = new Set(['torso', 'belly', 'brisket', 'hump', 'thigh', 'arm', 'tailRoot'])
const isLeg = (p: Part) => p.name.startsWith('leg')

/** Every part, legs last. */
function bodyParts(): Part[] {
  const w = S.wide
  const parts: Part[] = []
  // a short deep barrel, narrow side to side, the belly rounding it out underneath
  parts.push(widened(tube('torso', [[S.chest[0], S.chest[1], 0], [S.rump[0], S.rump[1], 0]], [S.chest[2], S.rump[2]], 0), w))
  parts.push(ellipsoid('belly', [S.belly[0], S.belly[1], 0], [S.belly[2], S.belly[3], S.belly[3] * w * 1.05], L(0.12)))
  // the chest pad under the brisket (where it kneels)
  parts.push(ellipsoid('brisket', [S.brisket[0], S.brisket[1], 0], S.brisket[2], L(0.1)))
  // the hump: one soft dome, blended wide into the back so it rises out of it (never a cone or a box)
  parts.push(ellipsoid('hump', [S.hump.c[0], S.hump.c[1], 0], [S.hump.r[0], S.hump.r[1], S.hump.r[2] * w], S.hump.k))
  // the hind thighs joined to the flanks down to the stifles (no gap between thigh and belly), the upper arms
  for (const side of [1, -1]) {
    parts.push(ellipsoid('thigh', [S.thigh.c[0], S.thigh.c[1], S.thigh.c[2] * side], S.thigh.r, L(0.08), [norm([1, 0.3, 0]), norm([-0.3, 1, 0]), [0, 0, 1]]))
    parts.push(ellipsoid('arm', [S.arm.c[0], S.arm.c[1], S.arm.c[2] * side], S.arm.r, L(0.07)))
  }
  // a soft swell under the tail's root
  parts.push(ellipsoid('tailRoot', add(S.tail[0]!, [L(0.03), L(-0.02), 0]), [L(0.07), L(0.07), L(0.06)], L(0.06)))
  // the neck: thick at its base where it swells into the chest and the withers, slimmer under the head; a little
  // narrower side to side than front to back
  parts.push(widened(tube('neck', NECK, NECK_R, L(0.12)), S.neckWide))
  parts.push(...headParts())
  for (const e of EARS) parts.push(e.part)
  parts.push(tube('tail', S.tail, S.tailR, L(0.03)))
  for (const k of LEGS) parts.push(legPart(k))
  return parts
}

/** The body's field: everything but the legs blended in order, the legs unioned with each other (LEG_UNION_K), then
 * blended onto the body with their own fillet. */
function camelloField(parts: Part[]): Field {
  const legs = parts.filter(isLeg)
  const body = fieldOf(parts.filter((p) => !isLeg(p)))
  return (x, y, z) => {
    const b = body(x, y, z)
    let l = Infinity
    for (const p of legs) {
      if (Math.hypot(x - p.bc[0], y - p.bc[1], z - p.bc[2]) - p.br > Math.min(l, b + L(LEG_BLEND))) continue
      l = smin(l, p.dist(x, y, z), L(LEG_UNION_K))
    }
    return smin(b, l, L(LEG_BLEND))
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['coat', 'light', 'callus', 'earIn', 'tuft', 'pad', 'nail', 'band1', 'band2', 'band3', 'band4'] as const
export type Region = (typeof REGIONS)[number]
/** regions without paper (plain colour): the pads' soles and the toenails only */
export const BARE_REGIONS: Region[] = ['pad', 'nail']

/** A variant's palette: the colours and the markings (every list is from the front, or from the bottom, outward). */
interface Palette {
  colors: Record<Region, Rgb>
  /** the halter's noseband round the muzzle: bands from the light mask backward */
  halter: Region[]
  /** the collar round the neck's upright run: bands of two tile rows, upward */
  collar: Region[]
  /** cuffs above the pads: bands of two tile rows, upward */
  cuffs: Region[]
  /** a girth band round the barrel behind the elbows: bands of two tile columns, backward */
  girth: Region[]
  /** a saddle blanket draped over the hump: its field, its border (the lower edge and the ends) and a zig-zag band
   * above the border in two colours */
  blanket: { field: Region; border: Region; zig: [Region, Region] } | null
  /** the tail tuft's cards, dealt in turn */
  tuftCards: Region[]
  /** paper extras: tassels at the blanket's corners, pompoms on the halter's sides, a fringe down the tail */
  cornerTassels: boolean
  pompoms: boolean
  tailFringe: boolean
}

const PALETTES: Record<CamelloVariant, Palette> = {
  // A — warm caramel and sand, a cream muzzle and belly; a turquoise and hot-pink noseband, a pink, marigold and
  // turquoise collar, turquoise cuffs, a pink and marigold girth, a marigold tail tuft
  A: {
    colors: {
      coat: [0xd9, 0xa4, 0x66],
      light: [0xf4, 0xe0, 0xbc],
      callus: [0x8c, 0x5c, 0x36],
      earIn: [0xf3, 0xc6, 0xa6],
      tuft: [0xf7, 0xa2, 0x1b],
      pad: [0x5a, 0x46, 0x3c],
      nail: [0x2e, 0x22, 0x1c],
      band1: [0x1c, 0xb5, 0xb0],
      band2: [0xee, 0x2a, 0x8a],
      band3: [0xf7, 0xa2, 0x1b],
      band4: [0x2a, 0x5a, 0xc8],
    },
    halter: ['band1', 'band2'],
    collar: ['band2', 'band3', 'band1'],
    cuffs: ['band1'],
    girth: ['band2', 'band3'],
    blanket: null,
    tuftCards: ['tuft', 'band3', 'band2'],
    cornerTassels: false,
    pompoms: false,
    tailFringe: false,
  },
  // B — butter cream with lavender, mint and bubblegum pink: a pink and lavender noseband, a mint, lavender and pink
  // collar, mint cuffs, a lavender and mint girth, a pink tail tuft
  B: {
    colors: {
      coat: [0xfb, 0xe5, 0xaa],
      light: [0xff, 0xf7, 0xe4],
      callus: [0xd8, 0xa8, 0x72],
      earIn: [0xff, 0xc2, 0xd6],
      tuft: [0xff, 0x8a, 0xbe],
      pad: [0x8a, 0x6c, 0x5c],
      nail: [0x5a, 0x40, 0x34],
      band1: [0xb2, 0x94, 0xec],
      band2: [0x78, 0xda, 0xb4],
      band3: [0xff, 0x8a, 0xbe],
      band4: [0x8c, 0x6c, 0xd8],
    },
    halter: ['band3', 'band1'],
    collar: ['band2', 'band1', 'band3'],
    cuffs: ['band2'],
    girth: ['band1', 'band2'],
    blanket: null,
    tuftCards: ['tuft', 'band1', 'band2'],
    cornerTassels: false,
    pompoms: false,
    tailFringe: false,
  },
  // C — chocolate brown dressed for a fair: an alebrije saddle blanket over the hump (fuchsia, a turquoise and marigold
  // zig-zag, a cobalt border) with tassels at its corners, a marigold and turquoise noseband with pompoms, a collar,
  // striped cuffs and a fringed multicolour tail
  C: {
    colors: {
      coat: [0x74, 0x47, 0x2c],
      light: [0xd9, 0xae, 0x80],
      callus: [0x3c, 0x24, 0x18],
      earIn: [0xe8, 0xa8, 0x8c],
      tuft: [0xe4, 0x2e, 0x8a],
      pad: [0x3a, 0x2a, 0x22],
      nail: [0x22, 0x16, 0x12],
      band1: [0xe4, 0x2e, 0x8a],
      band2: [0x12, 0xb0, 0xac],
      band3: [0xf6, 0xa0, 0x16],
      band4: [0x2c, 0x52, 0xcc],
    },
    halter: ['band3', 'band2'],
    collar: ['band1', 'band3', 'band2'],
    cuffs: ['band3', 'band1'],
    girth: [],
    blanket: { field: 'band1', border: 'band4', zig: ['band2', 'band3'] },
    tuftCards: ['band1', 'band3', 'band2', 'band4'],
    cornerTassels: true,
    pompoms: true,
    tailFringe: true,
  },
}
let PAL: Palette = PALETTES.A

export const camelloPaper = (variant: CamelloVariant, tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTES[variant].colors[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})
export const colorOf = (variant: CamelloVariant, r: Region): Rgb => PALETTES[variant].colors[r]

const rowOf = (y: number) => Math.floor(y / TILE_H + 1e-6)

/** The halter (head-local x): the light mask in front of HALTER.x1, the noseband's bands `w` each behind it (at least
 * `minW` wide in the world, so a calf's smaller head keeps bands as wide as the adulto's) */
const HALTER = { x1: 0.16, w: 0.04, minW: 0.04 }
/** the cuffs start this many tile rows up (above the pad) */
const CUFF_ROW = 4
/** the pads' soles: the lowest tile row */
const SOLE_ROW = 1
/** the tail's tuft: from this far above the tail's end down */
const TUFT_LEN = 0.22
/** the callus on the fore knees: half-height, and how far forward of the leg's axis it starts */
const CALLUS = { h: 0.05, fwd: -0.01 }
/** the girth: its front this far behind the elbow */
const GIRTH_BACK = 0.04

// layout markers set per build (see layoutMarks)
let COLLAR_ROW = 0
let COLLAR_S = 0.7
let BELLY_ROW = 0
let BLANKET = { front: 0, back: 0, bottom: 0 }

/** Where the markings sit for this stage: the collar on whole tile rows from the shape's share up the neck (on the
 * adulto a little above the neck's top bone, so it rides that one bone), the belly's light edge a row over the belly's bottom, the blanket over the hump's extent and a
 * little past it, draped down the flanks to below the barrel's middle (kneeling-saddle.jpg). */
function layoutMarks() {
  COLLAR_S = S.collar
  COLLAR_ROW = rowOf(neckPoint(COLLAR_S)[1]) + 1
  BELLY_ROW = rowOf(S.belly[1] - S.belly[3]) + 3
  const hx = S.hump.c[0]
  const hw = S.hump.r[0] * 1.25
  BLANKET = { front: hx + hw, back: hx - hw, bottom: rowOf(Math.min(S.chest[1], S.rump[1]) - L(0.12)) * TILE_H }
}

/** a triangle wave 0 … 1 … 0 */
const tri = (u: number) => 1 - Math.abs(2 * (u - Math.floor(u)) - 1)

/** The collar's region at p (null: not on it). Painted over every part it crosses (the throat's head parts included),
 * so it stays one ring. */
function collarAt(p: V3): Region | null {
  if (!PAL.collar.length) return null
  const row = rowOf(p[1]) - COLLAR_ROW
  if (row < 0 || row >= 2 * PAL.collar.length) return null
  const n = neckAt(p)
  if (n.s < COLLAR_S - 0.05 || dist3(p, n.c) > n.r * 1.6 + L(0.05)) return null
  return PAL.collar[Math.floor(row / 2)]!
}

/** The blanket's region at p (null: off it): its field over the hump, a zig-zag band and a border along its lower
 * edge (rows up from it), and a border two tiles wide down its front and back ends. */
function blanketAt(p: V3): Region | null {
  const B = PAL.blanket
  if (!B) return null
  const [x, y] = p
  if (y < BLANKET.bottom || x > BLANKET.front || x < BLANKET.back) return null
  if (x > BLANKET.front - 2 * TILE_W || x < BLANKET.back + 2 * TILE_W) return B.border
  const rows = (y - BLANKET.bottom) / TILE_H
  if (rows < 2) return B.border
  if (rows < 7) {
    // the zig-zag: the split between its two colours runs up and down between rows 3 and 6
    const split = 3 + 3 * tri((x - BLANKET.back) / (6 * TILE_W))
    return rows < split ? B.zig[0] : B.zig[1]
  }
  return B.field
}

/** The girth's region at p (null: off it): bands two tile columns wide running round the barrel behind the elbows. */
function girthAt(p: V3): Region | null {
  if (!PAL.girth.length) return null
  const front = S.elbow[0] - L(GIRTH_BACK)
  const i = Math.floor((front - p[0]) / (2 * TILE_W))
  if (i < 0 || i >= PAL.girth.length) return null
  // round the barrel only, under the hump's front slope
  if (p[1] > BACK_Y + L(0.02)) return null
  return PAL.girth[i]!
}

function legRegion(k: LegKey, p: V3): Region {
  const [x, y, z] = p
  const row = rowOf(y)
  if (row < SOLE_ROW) return 'pad'
  const pts = legPts(k)
  const fx = pts[2]![0]
  // the toenails: the toes' front tips
  if (x > fx + (PAD.toeX + 0.03) * S.pad && y < 0.07 * S.pad) return 'nail'
  const c = row - CUFF_ROW
  if (c >= 0 && c < 2 * PAL.cuffs.length) return PAL.cuffs[Math.floor(c / 2)]!
  if (isFore(k) && Math.abs(y - pts[1]![1]) < L(CALLUS.h) && x > pts[1]![0] + L(CALLUS.fwd)) return 'callus'
  // the inner side lighter, above the cuffs
  if (Math.abs(z) < Math.abs(pts[0]![2]) - L(0.025) && y > L(0.25)) return 'light'
  return 'coat'
}

/** Band layout: every edge stepped by the tiles themselves (one region per tile), no jitter. */
function regionOf(name: string, cup: (p: V3) => number, p: V3): Region {
  const y = p[1]
  if (name.startsWith('leg')) return legRegion(name.slice(3) as LegKey, p)
  if (name === 'earL' || name === 'earR') return cup(p) < 0.006 ? 'earIn' : 'coat'
  if (name === 'tail') return y < S.tail[S.tail.length - 1]![1] + L(TUFT_LEN) ? 'tuft' : 'coat'
  const c = collarAt(p)
  if (c) return c
  if (HEAD_PARTS.has(name)) {
    const l = hlocal(p)
    if (l[0] > HALTER.x1) return 'light'
    const i = Math.floor((HALTER.x1 - l[0]) / Math.max(HALTER.w, HALTER.minW / HEAD_K))
    if (i < PAL.halter.length) return PAL.halter[i]!
    return 'coat'
  }
  if (BODY_PARTS.has(name)) {
    const b = blanketAt(p)
    if (b) return b
    const g = girthAt(p)
    if (g) return g
    if (rowOf(y) < BELLY_ROW && name !== 'tailRoot') return 'light'
  }
  return 'coat'
}

function paint(parts: Part[], min: V3, dims: V3): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const cup = (p: V3) => Math.min(...EARS.map((e) => e.cup.dist(...p)))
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
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(part.name, cup, p))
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
/** root · neck (withers, the U's bottom, the upright run) · head · ears · tail (root, middle) · upper legs (the elbows
 * and stifles) · lower legs (the knees and hocks) · jaw */
export const BONES = ['root', 'neck0', 'neck1', 'neck2', 'head', 'earL', 'earR', 'tail0', 'tail1', 'upFL', 'upFR', 'upBL', 'upBR', 'lowFL', 'lowFR', 'lowBL', 'lowBR', 'jaw'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 3, 4, 4, 0, 7, 0, 0, 0, 0, 9, 10, 11, 12, 4]
export const NECK_BONES = [1, 2, 3]
export const HEAD_BONE = 4
export const EAR_BONES = [5, 6]
export const TAIL_BONES = [7, 8]
export const JAW_BONE = 17
/** the neck's bones sit at these shares of its length: the withers, the U's bottom, partway up the upright run */
const NECK_AT = [0, 0.52, 0.64]
/** each neck bone's share of the skin hands over across ± this share of the neck's length (soft, so a bend spreads) */
const NECK_SPLIT = 0.05
/** the neck takes over from the body across these shares of its length */
const NECK_RAMP: [number, number] = [-0.05, 0.2]

const GROUP_OF: Record<string, number> = {
  torso: 0,
  belly: 0,
  brisket: 0,
  hump: 0,
  thigh: 0,
  arm: 0,
  tailRoot: 0,
  neck: 1,
  cranium: 2,
  brow: 2,
  cheek: 2,
  muzzle: 2,
  bridge: 2,
  lip: 2,
  chin: 2,
  stop: 2,
  earL: 3,
  earR: 4,
  tail: 5,
  ...Object.fromEntries(LEGS.map((k, i) => [`leg${k}`, 6 + i] as const)),
}
const GROUPS = 10
const SKIN_TAU = 0.03

function pivotsNow(jawHinge: V3): V3[] {
  return [
    [0, 0, 0],
    ...NECK_AT.map((s) => neckPoint(s)),
    NECK[NECK.length - 1]!,
    EARS[0].base,
    EARS[1].base,
    S.tail[0]!,
    S.tail[2]!,
    ...LEGS.map((k): V3 => [...(isFore(k) ? S.elbow : S.stifle), legPts(k)[0]![2]]),
    ...LEGS.map((k) => legPts(k)[1]!),
    jawHinge,
  ]
}

/** Bone weights (all 18) for a rest-pose point on the body. Only the nearest leg counts (no webs between legs). */
function skinner(parts: Part[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const e = new Float64Array(GROUPS)
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (dist3(p, q.bc) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    let leg = 6
    for (let g = 7; g < 10; g++) if (d[g]! < d[leg]!) leg = g
    for (let g = 6; g < 10; g++) if (g !== leg) d[g] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / L(SKIN_TAU))
    w.fill(0)
    // the body and the neck as one trunk, split by how far along the neck the point is
    const s = neckAt(p).s
    const trunk = (e[0]! + e[1]!) / sum
    const nk = smooth(NECK_RAMP[0], NECK_RAMP[1], s) * (e[1]! > 1e-3 || s > NECK_RAMP[1] ? 1 : 0)
    w[0] = trunk * (1 - nk)
    const n1 = smooth(NECK_AT[1]! - NECK_SPLIT, NECK_AT[1]! + NECK_SPLIT, s)
    const n2 = smooth(NECK_AT[2]! - NECK_SPLIT, NECK_AT[2]! + NECK_SPLIT, s)
    w[1] = trunk * nk * (1 - n1)
    w[2] = trunk * nk * (n1 - n2)
    w[3] = trunk * nk * n2
    w[HEAD_BONE] = e[2]! / sum
    w[5] = e[3]! / sum
    w[6] = e[4]! / sum
    const tl = smooth(S.tail[2]![1] + L(0.08), S.tail[2]![1] - L(0.08), p[1])
    w[7] = (e[5]! / sum) * (1 - tl)
    w[8] = (e[5]! / sum) * tl
    for (let i = 0; i < 4; i++) {
      const lw = e[6 + i]! / sum
      const ky = kneeY(LEGS[i]!)
      const low = smooth(ky + L(0.05), ky - L(0.05), p[1])
      w[9 + i] = lw * (1 - low)
      w[13 + i] = lw * low
    }
    if (w[HEAD_BONE]! > 1e-4) {
      const j = jawShare(p)
      w[JAW_BONE] = w[HEAD_BONE]! * j
      w[HEAD_BONE] = w[HEAD_BONE]! * (1 - j)
    }
    return w
  }
}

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
/** how deep the eye sits in its socket (× eye scale) */
const EYE_SINK = 0.034
/** the socket: a round crater round the eye, the rim just proud of its lip (the jirafa's) */
const SOCKET = { out: -0.0045, r: 0.0588, k: 0.008 }
/** where the eyes sit: rays from inside the head out to its sides, high and set back, turned forward (world) just
 * enough that both show head-on over the narrow face */
const EYE_FROM: V3 = [0.0, 0.035, 0]
const EYE_DIR: V3 = [0.95, 0.16, 1]
const EYE_TURN = 0.6
/** The mouth (head-local; the jirafa's rays, the llama's recipe): one family of rays round the lower front of the
 * muzzle, under the overhanging upper lip, from the muzzle's middle at `front` behind its tip and back along each side
 * to a corner `side` behind (inside the light mask), `run` per radian of the sweep; `el` each ray's angle below level
 * at the front, along the side and at the corner; `r` the groove's radius there. */
const MOUTH = { front: 0.075, side: 0.075, run: 0.08, el: [-0.36, -0.42, -0.36] as V3, r: [0.0068, 0.0082, 0.0068] as V3, steps: 40 }
const MOUTH_Y = -0.07
const MOUTH_STEPS = 72
const MOUTH_SMOOTH = 40
const MOUTH_LINE = { side: -0.0042, front: -0.004 }
const GROOVE = { wide: 1.7, depth: 0.32, ends: 0.12, ink: 0.25, lip: 2.4, bead: { w: 1.3, h: 0.24 }, lipSides: [0.35, 0.95] as [number, number] }
/** The ink: the mouth line's dark core and warm edge; inside the open mouth (the slit's walls, by depth) a dark rim, a
 * warm maroon, then dark toward the throat (drawn flat after the lights on the page). */
export const MOUTH_INK: Ink = [
  { below: 0.0012, color: [0x5e, 0x36, 0x28] },
  { below: -0.0012, color: [0x26, 0x12, 0x0c] },
  { below: -0.009, color: [0x6a, 0x1c, 0x2a] },
  { below: -0.03, color: [0x2c, 0x06, 0x10] },
]
/** The slit (the llama's via the jirafa's): a thin slab through the muzzle along the mouth line, right through from
 * side to side in front of the corners; its half-height at the lips SLIT.cells mesher cells, `corner` × that at the
 * corners, growing `grow` per unit in (the roof rises) up to `hMax` × h, rounded by `k` × h */
const SLIT = { corner: 0.8, taper: 0.07, grow: 0.3, hMax: 2.2, k: 1.3, cells: 1.9 }
const SLIT_INK = 1.1
const SLIT_ROUND = 0.017
const JAW = { ramp: 0.004, rampBack: 0.06, fade: [-0.065, 0.055] as [number, number] }
const JAW_HINGE_AT = { back: 0.03, up: 0.03 }
/** the split lip: a short ink line up the middle of the lip's front between its lobes toward the nostrils, from `from`
 * to `to` of the way from the mouth's middle (it starts a tile above the mouth, or head-on it reads as a tooth gap) */
const CLEFT = { from: 0.24, to: 0.62, steps: 12, w: -0.0016, fade: 0.0034 }
/** The nostrils: slanted slit-commas high on the muzzle's tip (the llama's), inked */
const NOSTRIL = { at: [0.85, 0.5, 0.36] as V3, len: 0.032, curl: 0.24, steps: 10, w: [-0.0058, -0.0007] as [number, number], r: [0.004, 0.0016] as [number, number], deep: 0.0014 }
const NOSTRIL_SHADE = { dark: 0.45, depth: 0.004 }

function face(f: Field, eyeScale: number) {
  const E = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const dir = norm(hdir([EYE_DIR[0], EYE_DIR[1], EYE_DIR[2] * side]))
    const hit = hitSurface(f, hat(EYE_FROM), dir)
    const n = norm(add(mul(hit.n, 1 - EYE_TURN), dir, EYE_TURN))
    return { p: add(hit.p, n, -EYE_SINK * E), n, up: [0, 1, 0], fwd: norm(hdir([1, -0.1, 0])) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET.out) * E), r: SOCKET.r * E }))

  const MUZZLE_END: V3 = [MUZZLE_X1 - 0.09, -0.045, 0]
  const up = hdir([0, 1, 0])
  const nostrils: Part[] = []
  const nostrilLines: { pts: V3[]; normals: V3[]; taper: (t: number) => number }[] = []
  let nosMid: V3 = [0, 0, 0]
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, hat(MUZZLE_END), hdir(norm([NOSTRIL.at[0], NOSTRIL.at[1], NOSTRIL.at[2] * side])))
    nosMid = add(nosMid, p, 0.5)
    const along = norm(tangent(add(up, [0, 0, side], 0.85), n))
    const across = cross(n, along)
    const pts: V3[] = []
    for (let i = 0; i <= NOSTRIL.steps; i++) {
      const t = i / NOSTRIL.steps
      const len = NOSTRIL.len * (HEAD_K / 0.9)
      let q = add(add(p, along, len * t), across, -side * NOSTRIL.curl * len * t * t)
      for (let it = 0; it < 6; it++) q = add(q, gradient(f, ...q), -f(...q))
      pts.push(q)
    }
    const normals = pts.map((q) => gradient(f, ...q))
    const thin = (t: number) => smooth(0.25, 1, t)
    nostrilLines.push({ pts, normals, taper: (t) => NOSTRIL.w[0] + (NOSTRIL.w[1] - NOSTRIL.w[0]) * thin(t) })
    const slit = pts.map((q, i) => add(q, normals[i]!, -NOSTRIL.deep))
    nostrils.push(tube('nostril', slit, pts.map((_, i) => NOSTRIL.r[0] + (NOSTRIL.r[1] - NOSTRIL.r[0]) * thin(i / NOSTRIL.steps)), 0))
  }

  // the mouth: one groove round the lower front of the muzzle under the lip, back along its sides (see MOUTH)
  const M = MOUTH
  const mx = MUZZLE_X1 - M.front
  const sideLen = M.side * (0.7 + 0.3 * S.head.muzzle)
  const sweep = Math.PI / 2 + sideLen / M.run
  const rough: { p: V3; r: number }[] = []
  for (let i = 0; i <= M.steps; i++) {
    const u = (2 * i) / M.steps - 1
    const side = u < 0 ? -1 : 1
    const psi = Math.abs(u) * sweep
    const yaw = Math.min(psi, Math.PI / 2)
    const back = Math.max(0, psi - Math.PI / 2) * M.run
    const k = back / sideLen
    const el = M.el[0] + (M.el[1] - M.el[0]) * smooth(0.6, 1.0, psi / (Math.PI / 2)) + (M.el[2] - M.el[1]) * smooth(0.35, 1, k)
    const r = M.r[0] + (M.r[1] - M.r[0]) * smooth(0.5, 1.0, psi / (Math.PI / 2)) + (M.r[2] - M.r[1]) * smooth(0.5, 1, k)
    const d = hdir([Math.cos(yaw) * Math.cos(el), Math.sin(el), Math.sin(yaw) * Math.cos(el) * side])
    const { p } = hitSurface(f, hat([mx - back, MOUTH_Y, 0]), d, 0.6)
    rough.push({ p, r: r * HEAD_K })
  }
  const cum = [0]
  for (let i = 1; i < rough.length; i++) cum.push(cum[i - 1]! + dist3(rough[i]!.p, rough[i - 1]!.p))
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
  for (let pass = 0; pass < MOUTH_SMOOTH; pass++) {
    line = line.map((p, i) => (i === 0 || i === line.length - 1 ? p : snap(add(mul(p, 0.5), add(line[i - 1]!, line[i + 1]!), 0.25))))
    for (let i = 1; i < radii.length - 1; i++) radii[i] = (radii[i - 1]! + 2 * radii[i]! + radii[i + 1]!) / 4
  }
  const upper: V3[] = []
  const surf = line.slice()
  const normals = line.map((p) => gradient(f, ...p))
  line.forEach((p, i) => {
    const u = norm(tangent(up, normals[i]!))
    upper.push(snap(add(p, u, radii[i]! * GROOVE.lip)))
    line[i] = add(p, u, -radii[i]! * GROOVE.ink)
  })
  const mouthBox = surf.reduce((a, q) => add(a, q, 1 / surf.length), [0, 0, 0] as V3)
  const mouthBoxR = Math.max(...surf.map((q) => dist3(q, mouthBox))) + 0.06
  const nearestOn = (P: V3[], p: V3): [number, number] => {
    let bd = Infinity
    let bt = 0
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i]!
      const ab = sub(P[i + 1]!, a)
      const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
      const dd = dist3(add(a, ab, k), p)
      if (dd < bd) {
        bd = dd
        bt = i + k
      }
    }
    return [bd, bt]
  }
  const radiusAt = (t: number) => {
    const i = Math.min(radii.length - 2, Math.floor(t))
    return radii[i]! + (radii[i + 1]! - radii[i]!) * (t - i)
  }
  const mouthCarve = (p: V3) => {
    if (dist3(p, mouthBox) > mouthBoxR) return 0
    const [dg, tg] = nearestOn(surf, p)
    const rg = radiusAt(tg)
    const t = tg / MOUTH_STEPS
    const env = smooth(0, GROOVE.ends, t) * smooth(1, 1 - GROOVE.ends, t)
    let d = GROOVE.depth * rg * env * Math.exp(-((dg / (GROOVE.wide * rg)) ** 2))
    const [db, tb] = nearestOn(upper, p)
    const rb = radiusAt(tb)
    const lipEnv = smooth(GROOVE.lipSides[1], GROOVE.lipSides[0], Math.abs(tb / MOUTH_STEPS - 0.5) * 2) * env
    d -= GROOVE.bead.h * rb * lipEnv * Math.exp(-((db / (GROOVE.bead.w * rb)) ** 2))
    return d
  }

  // the slit: its half-height at least SLIT.cells mesher cells (head-local)
  const slitH = (SLIT.cells * MESH_H) / HEAD_K
  const lineLocal = surf.map(hlocal)
  const cornerX = Math.max(lineLocal[0]![0], lineLocal[lineLocal.length - 1]![0])
  const back = cornerX + 0.01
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
  const slit = (p: V3) => {
    if (dist3(p, mouthBox) > mouthBoxR) return 1
    const l = hlocal(p)
    let inward = Infinity
    for (let i = 0; i < lineLocal.length - 1; i++) {
      const a = lineLocal[i]!
      const b = lineLocal[i + 1]!
      const ex = b[0] - a[0]
      const ez = b[2] - a[2]
      const k = Math.min(1, Math.max(0, ((l[0] - a[0]) * ex + (l[2] - a[2]) * ez) / (ex * ex + ez * ez || 1)))
      inward = Math.min(inward, Math.hypot(l[0] - a[0] - ex * k, l[2] - a[2] - ez * k))
    }
    inward *= HEAD_K
    const h0 = slitH * HEAD_K * (SLIT.corner + (1 - SLIT.corner) * smooth(back, back + SLIT.taper, l[0]))
    const h = Math.min(SLIT.hMax * slitH * HEAD_K, h0 + SLIT.grow * inward)
    const dy = Math.abs(l[1] * HEAD_K - (slitY(l[0], l[2]) * HEAD_K - h0 + h)) - h
    return -smin(-dy, -(back - l[0]) * HEAD_K, SLIT.k * slitH * HEAD_K)
  }
  const jawShare = (p: V3) => {
    const l = hlocal(p)
    const ramp = JAW.ramp + (JAW.rampBack - JAW.ramp) * (1 - smooth(back - 0.03, back + 0.02, l[0]))
    return smooth(-ramp, ramp, slitY(l[0], l[2]) - l[1]) * smooth(back + JAW.fade[0], back + JAW.fade[1], l[0])
  }
  const hx = cornerX - JAW_HINGE_AT.back
  const jawHinge = hat([hx, slitY(hx, 0.08) + JAW_HINGE_AT.up, 0])
  // the jaw's rest slide up (world), so the lips press shut all along the slit
  const jawLift = 2 * slitH * HEAD_K

  const mouthTaper = (t: number) => {
    const m = Math.abs(t - 0.5) * 2
    return MOUTH_LINE.side + (MOUTH_LINE.front - MOUTH_LINE.side) * (1 - smooth(0.12, 0.34, m)) + 0.004 * smooth(0.94, 1, m)
  }
  // the split lip's cleft: from just above the mouth's middle up between the lip's lobes toward the nostrils
  const lipMid = line[Math.round(MOUTH_STEPS / 2)]!
  const cleft: V3[] = []
  for (let i = 0; i <= CLEFT.steps; i++) cleft.push(snap(add(lipMid, sub(nosMid, lipMid), CLEFT.from + ((CLEFT.to - CLEFT.from) * i) / CLEFT.steps)))
  const inkLines = [
    { pts: line, normals, taper: mouthTaper },
    { pts: cleft, normals: cleft.map((p) => gradient(f, ...p)), taper: (t: number) => CLEFT.w + CLEFT.fade * (1 - smooth(0, 0.22, t) * smooth(1, 0.72, t)) },
    ...nostrilLines,
  ]
  const allInk = inkLines.flatMap((L) => L.pts)
  const inkC: V3 = mul(allInk.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / allInk.length)
  const inkR = Math.max(...allInk.map((q) => dist3(q, inkC))) + 0.06
  const lineAt = (p: V3): [number, number, number, number] => {
    if (dist3(p, inkC) > inkR) return [0.1, 0, 0, 0]
    let best: [number, number, number, number] = [0.1, 0, 0, 0]
    let bd = Infinity
    for (const L of inkLines)
      for (let i = 0; i < L.pts.length - 1; i++) {
        const a = L.pts[i]!
        const ab = sub(L.pts[i + 1]!, a)
        const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
        const off = sub(add(a, ab, k), p)
        const dd = dot(off, off)
        if (dd >= bd) continue
        bd = dd
        const n = norm(add(mul(L.normals[i]!, 1 - k), L.normals[i + 1]!, k))
        const t = tangent(off, n)
        best = [t[0], t[1], t[2], L.taper((i + k) / (L.pts.length - 1))]
      }
    return best
  }

  const near = (g: Part, p: V3, m: number) => dist3(p, g.bc) - g.br < m
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      const p: V3 = [x, y, z]
      let d = base(x, y, z)
      for (const s of sockets) {
        const ds = dist3(p, s.c) - s.r
        if (ds < 0.05) d = -smin(-d, ds, SOCKET.k)
      }
      d += mouthCarve(p)
      d = -smin(-d, slit(p), SLIT_ROUND)
      for (const o of nostrils) if (near(o, p, 0.03)) d = -smin(-d, o.dist(x, y, z), 0.004)
      return d
    }
  const inkAt = (p: V3) => (slit(p) < 0.008 ? 0.004 - SLIT_INK * Math.max(0, -f(...p)) : 1)
  const shadeAt = (p: V3) => {
    let d = 1
    for (const o of nostrils) if (near(o, p, 0.03)) d = Math.min(d, o.dist(...p))
    if (d > 0.01) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / NOSTRIL_SHADE.depth))
    return 1 - NOSTRIL_SHADE.dark * k * k * (3 - 2 * k)
  }
  const lips = surf[Math.round(MOUTH_STEPS / 2)]!
  return { eyes, mouth: line, lips, carve, inkAt, lineAt, shadeAt, jawShare, jawHinge, jawLift, slit }
}

// ── flaps and cards ─────────────────────────────────────────────────────────
const tint = (rgb: Rgb, k: number): Rgb => [rgb[0] * k, rgb[1] * k, rgb[2] * k]
/** flaps only where one bone holds at least this share of the skin (they ride that bone rigidly) */
const FLAP_SHARED = 0.95
/** the fringe's keep in each zone (× the shape's fluff): the hump's top, under the neck, the tail */
const FRINGE = { hump: 0.32, throat: 0.3, tail: 0.5, back: 0.12 }
/** regions that never get fringe */
const NO_FLAPS = new Set<Region>(['light', 'callus', 'earIn', 'pad', 'nail', 'band1', 'band2', 'band3', 'band4'])

/** Silhouette flaps, sparse and only at the hump's top, under the neck (the throat's shaggy hair) and on the tail (the
 * toy's fringe a little denser and running along its back too); none on the face, eyes, muzzle, belly or bands. */
function bodyFlaps(body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[]): Flap[][] {
  const toward = norm([-1, -0.35, 0])
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => dist3(p, a.p) < a.r)) return null
      const r = regionAt(tiles, p)
      if (NO_FLAPS.has(r)) return null
      const b = dominant(weights(p))
      let keep = 0
      if (b === 0) {
        // the hump's top, and (the toy) the back's line
        if (p[1] > HUMP_TOP - 0.45 * (HUMP_TOP - BACK_Y) && Math.abs(p[0] - S.hump.c[0]) < S.hump.r[0]) keep = FRINGE.hump
        else if (p[1] > BACK_Y - L(0.08) && S.fluff > 1.5) keep = FRINGE.back
      } else if (NECK_BONES.includes(b)) {
        // under the neck: the throat side of its centre line
        const n = neckAt(p)
        const under: V3 = [n.t[1], -n.t[0], 0]
        if (dot(sub(p, n.c), under) > 0.45 * n.r) keep = FRINGE.throat
      } else if (TAIL_BONES.includes(b)) keep = FRINGE.tail
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < keep * S.fluff ? PAL.colors[r] : null
    },
    (p) => {
      const b = dominant(weights(p))
      if (NECK_BONES.includes(b)) return [0, -1, 0]
      return TAIL_BONES.includes(b) ? [0, -1, 0] : toward
    },
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const w = weights(f.p)
    const b = dominant(w)
    if (w[b]! < FLAP_SHARED) continue
    if (b === 0 && f.n[1] > 0.6) {
      // the hump's top: smaller and flatter, so the dome still reads
      f.scale *= 0.8
      f.lift *= 0.6
    }
    out[b]!.push(f)
  }
  return out
}

/** the tail's tuft: flat crepe ribbons hanging from the tail's end in a loose bunch down past the hocks */
const TUFT = { n: 26, r: 0.018, flare: 0.16, lift: 0.08 }
/** a tassel bunch: `n` cards round a ring of radius `r`, flaring by `flare` as they hang, lifted `lift` off their facing */
interface TasselShape {
  n: number
  r: number
  flare: number
  lift: number
  scale: number
}
const CORNER_TASSEL: TasselShape = { n: 12, r: 0.008, flare: 0.22, lift: 0.06, scale: 1 }
/** the halter's pompom tassels: a slim bunch of strips hanging from each side of the noseband's lower edge */
const POMPOM: TasselShape = { n: 16, r: 0.006, flare: 0.14, lift: 0.05, scale: 1 }

/** A round bunch of cards hanging straight down from `root`, off a surface facing `out`. */
function tassel(root: V3, out: V3, t: TasselShape, colors: Region[], rand: () => number): Flap[] {
  const cards: Flap[] = []
  const o = norm([out[0], 0, out[2]])
  const side: V3 = [-o[2], 0, o[0]]
  for (let i = 0; i < t.n; i++) {
    const a = ((i + 0.5 * rand()) / t.n) * Math.PI * 2
    const radial = add(mul(o, Math.cos(a)), side, Math.sin(a))
    cards.push({
      p: add(add(root, o, t.r * 0.8), radial, t.r),
      n: norm(add(radial, o, 0.35)),
      dir: norm(add([0, -1, 0], radial, t.flare)),
      lift: t.lift * (0.5 + rand()),
      color: tint(PAL.colors[colors[i % colors.length]!], 0.95 + rand() * 0.1),
      scale: t.scale * (0.85 + rand() * 0.3),
    })
  }
  return cards
}

/** The paper cards by bone: the tail's tuft (and variant C's fringe down the tail), variant C's blanket corner tassels
 * (on the root) and halter pompoms (on the head). Kinds by bone: tail bones the tuft's ribbons, the root the tassels,
 * the head the pompoms (see the stage's looks). */
function paperCards(f: Field): Flap[][] {
  const out: Flap[][] = BONES.map(() => [])
  const rand = seeded(29)
  const end = S.tail[S.tail.length - 1]!
  for (let i = 0; i < TUFT.n; i++) {
    const a = ((i + 0.5 * rand()) / TUFT.n) * Math.PI * 2 * 3
    const radial: V3 = [Math.cos(a), 0, Math.sin(a)]
    const ring = L(TUFT.r) * (0.4 + 0.6 * rand())
    out[TAIL_BONES[1]!]!.push({
      p: add(add(end, radial, ring), [0, 1, 0], L(0.03 - 0.06 * rand())),
      n: norm(add(radial, [-0.3, 0, 0], 0.5)),
      dir: norm(add([0, -1, 0], radial, TUFT.flare)),
      lift: TUFT.lift * (0.4 + rand()),
      color: tint(PAL.colors[PAL.tuftCards[i % PAL.tuftCards.length]!], 0.9 + rand() * 0.15),
      scale: 0.8 + rand() * 0.35,
    })
  }
  if (PAL.tailFringe) {
    // a fringe down both sides of the tail's lower two thirds
    const a = S.tail[1]!
    const b = end
    for (let i = 0; i < 18; i++) {
      const t = 0.15 + 0.85 * (i / 17)
      const c = add(a, sub(b, a), t)
      for (const side of [1, -1]) {
        out[t < 0.4 ? TAIL_BONES[0]! : TAIL_BONES[1]!]!.push({
          p: add(c, [0, 0, side], L(0.016)),
          n: [0, 0, side],
          dir: norm([-0.5, -1, 0.3 * side]),
          lift: 0.25 + 0.2 * rand(),
          color: tint(PAL.colors[PAL.tuftCards[(i + (side > 0 ? 0 : 2)) % PAL.tuftCards.length]!], 0.92 + rand() * 0.12),
          scale: 0.45 + 0.2 * rand(),
        })
      }
    }
  }
  if (PAL.cornerTassels && PAL.blanket) {
    for (const x of [BLANKET.front - 0.02, BLANKET.back + 0.02])
      for (const side of [1, -1]) {
        const { p, n } = hitSurface(f, [x, BLANKET.bottom + 0.01, 0], [0, 0, side], 0.6)
        out[0]!.push(...tassel(add(p, n, 0.002), n, CORNER_TASSEL, [PAL.blanket.zig[1], PAL.blanket.field, PAL.blanket.zig[0], PAL.blanket.border], rand))
      }
  }
  if (PAL.pompoms && PAL.halter.length) {
    // a tassel hanging from each side of the noseband, low on the cheek, clear of the eye
    const hx = HALTER.x1 - HALTER.w
    for (const side of [1, -1]) {
      const { p, n } = hitSurface(f, hat([hx, -0.04, 0]), hdir([0, -0.45, side]), 0.5)
      out[HEAD_BONE]!.push(...tassel(add(p, n, 0.002), n, POMPOM, [...PAL.halter, ...PAL.collar], rand))
    }
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
/** One leg pair's numbers for the kneel (found at build time from the shape): the upper bone's pivot (rest), the
 * upper and lower segments' lengths and rest angles from straight down (rad, + = the foot forward), and the knob's
 * radius (what rests on the ground once the lower segment folds). */
export interface LegFit {
  pivot: V3
  l1: number
  l2: number
  rest1: number
  rest2: number
  knob: number
}

/** Where the eat and kneel clips reach, found from the rig (see fitClips). */
export interface ClipFit {
  /** the browse: the neck's bends and the nod; the twig's leaves at the mouth's front, and the head's forward there */
  eat: { neck: [number, number, number]; nod: number; twig: V3; toward: V3 }
  /** the kneel: the fore and hind legs, how low the elbows and stifles come in the cush (world y) */
  kneel: { fore: LegFit; hind: LegFit; elbowLow: number; stifleLow: number }
  /** the stage's size (the walk's bob and stride and the idle's breath go with it) */
  size: number
}

export interface Camello {
  /** the whole body, skinned to BONES; `ink`, `inkLine`, `shade` and `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  eyeScale: number
  flaps: Flap[][]
  cards: Flap[][]
  pivots: V3[]
  /** the jaw bone's rest offset from the head bone: slid up so the lips press shut */
  jawRest: V3
  fit: ClipFit
  stage: CamelloAge
  variant: CamelloVariant
  /** the head's rest centre (the page aims its close-ups there) and size, the model's height, the stage's size */
  head: V3
  headK: number
  height: number
  size: number
}

function bounds(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts) {
    const box: [V3, V3] = isLeg(p) ? legBox(p.name.slice(3) as LegKey) : [sub(p.bc, [p.br, p.br, p.br]), add(p.bc, [p.br, p.br, p.br])]
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, box[0][i]! - pad)
      max[i] = Math.max(max[i]!, box[1][i]! + pad)
    }
  }
  min[1] = Math.max(min[1]!, -0.02)
  min[2] = Math.max(min[2]!, -0.42)
  max[2] = Math.min(max[2]!, 0.42)
  return { min, max }
}

/** the neck's tiles hold the side plane (so its rows, the collar's included, run level round its upright run), the
 * belly's sides too; round the ink features each tile keeps the plane the uncarved face faces */
const NECK_BIAS = 0.25
const BELLY_BIAS = 0.25
const FEATURE_HOLD = { k: 0.9, near: 0.012, fade: 0.03 }
const FACE_BIAS = 0.3

/** `stage` the age (its shape and size), `variant` the colours and markings; `simplify`: null keeps the mesher's full
 * grid. */
export function buildCamello(stage: CamelloAge, variant: CamelloVariant, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Camello {
  configure(stage)
  PAL = PALETTES[variant]
  layoutMarks()
  const eyeScale = S.eye
  const parts = bodyParts()
  const plain = camelloField(parts)
  const { eyes, mouth, lips, carve, inkAt, lineAt, shadeAt, jawShare, jawHinge, jawLift, slit } = face(plain, eyeScale)
  const f = carve(plain)
  const b = bounds(parts, 0.03)
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  const weights = skinner(parts, jawShare)
  const pos = body.attributes.position as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const bias = new Float32Array(pos.count * 3)
  const lock = new Uint8Array(pos.count)
  const bellyY = S.belly[1] - S.belly[3]
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    ink[i] = inkAt(p)
    inkLine.set(lineAt(p), i * 4)
    let sh = shadeAt(p)
    for (const e of EARS) {
      if (dist3(p, e.solid.bc) > e.solid.br) continue
      const k = Math.min(1, Math.max(0, -e.solid.dist(...p) / EAR_CUP_SHADE.depth))
      sh = Math.min(sh, 1 - EAR_CUP_SHADE.dark * k * k * (3 - 2 * k))
    }
    shade[i] = sh
    const w = weights(p)
    const neckW = w[1]! + w[2]! + w[3]!
    bias[i * 3 + 2] = NECK_BIAS * neckW + BELLY_BIAS * w[0]! * smooth(bellyY + 0.14, bellyY + 0.06, p[1])
    const hw = w[HEAD_BONE]! + w[JAW_BONE]!
    if (hw > 0.02) {
      const g = gradient(plain, ...p)
      const a = [Math.abs(g[0]), Math.abs(g[1]), Math.abs(g[2])]
      const top = a[0]! >= a[1]! && a[0]! >= a[2]! ? 0 : a[1]! >= a[2]! ? 1 : 2
      const off = inkLine.subarray(i * 4, i * 4 + 3)
      const nearInk = 1 - smooth(FEATURE_HOLD.near, FEATURE_HOLD.near + FEATURE_HOLD.fade, Math.hypot(off[0]!, off[1]!, off[2]!))
      bias[i * 3 + top] = bias[i * 3 + top]! + hw * (FACE_BIAS + FEATURE_HOLD.k * nearInk)
    }
    const line = inkLine.subarray(i * 4, i * 4 + 3)
    const jw = w[JAW_BONE]!
    lock[i] = Math.hypot(line[0]!, line[1]!, line[2]!) < LINE_KEEP || (jw > 0.02 && jw < 0.98 && slit(p) > -0.004) ? 1 : 0
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  addSkin(body, weights)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(parts, b.min, dims)
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), ...mouth.map((p) => ({ p, r: L(0.05) }))]
  const flaps = bodyFlaps(body, tiles, flapSettings, weights, avoid)
  const pivots = pivotsNow(jawHinge)
  const jawRest = add(sub(pivots[JAW_BONE]!, pivots[HEAD_BONE]!), HEAD_AXES[1], jawLift)
  const fit = fitClips(pivots, jawRest, lips)
  return {
    body: simplify ? simplifyMesh(body, simplify, lock) : body,
    tiles,
    eyes,
    eyeScale,
    flaps,
    cards: paperCards(f),
    pivots,
    jawRest,
    fit,
    stage,
    variant,
    head: HEAD_C,
    headK: HEAD_K,
    height: Math.max(HEAD_C[1] + S.head.cranium[1] * HEAD_K, HUMP_TOP),
    size: SIZE,
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface CamelloPose {
  /** the body's lift (world), its slide forward, a breath (a tiny swell), its pitch (rad, + = nose up, about the
   * origin) and roll */
  bob: number
  slide: number
  breath: number
  pitch: number
  roll: number
  /** the neck's three bones (rad, + = back and up), the head's nod (+ = muzzle up) and turn (+ = toward its left) */
  neck: [number, number, number]
  nod: number
  headYaw: number
  /** per ear [left, right]: lean back (rad) and splay outward (rad) */
  earBack: [number, number]
  earOut: [number, number]
  /** tail: swing to the side, lift back (rad), and the lower half's own swing */
  tailSwing: number
  tailLift: number
  tailTip: number
  /** per leg FL, FR, BL, BR: the upper bone's swing (+ = forward) and the lower's bend (+ = the foot back; a hock flexes
   * with −) */
  hip: [number, number, number, number]
  knee: [number, number, number, number]
  /** the jaw: open (rad) and a sideways grind (rad) */
  jaw: number
  jawSide: number
}

export const FROZEN: CamelloPose = {
  bob: 0,
  slide: 0,
  breath: 1,
  pitch: 0,
  roll: 0,
  neck: [0, 0, 0],
  nod: 0,
  headYaw: 0,
  earBack: [0, 0],
  earOut: [0, 0],
  tailSwing: 0,
  tailLift: 0,
  tailTip: 0,
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
  jaw: 0,
  jawSide: 0,
}

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Object3D[], pose: CamelloPose, model: Pick<Camello, 'jawRest'>) {
  const [root, n0, n1, n2, head, earL, earR, tail0, tail1] = bones as [THREE.Object3D, THREE.Object3D, THREE.Object3D, THREE.Object3D, THREE.Object3D, THREE.Object3D, THREE.Object3D, THREE.Object3D, THREE.Object3D]
  root.position.set(pose.slide, pose.bob, 0)
  root.rotation.set(pose.roll, 0, pose.pitch)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  // the head's turn is shared along the neck
  n0.rotation.set(0, -pose.headYaw * 0.15, pose.neck[0], 'YZX')
  n1.rotation.set(0, -pose.headYaw * 0.2, pose.neck[1], 'YZX')
  n2.rotation.set(0, -pose.headYaw * 0.25, pose.neck[2], 'YZX')
  head.rotation.set(0, -pose.headYaw * 0.4, pose.nod, 'YZX')
  // + about x swings a left (+z) ear outward; + about z leans it back
  earL.rotation.set(pose.earOut[0], 0, pose.earBack[0])
  earR.rotation.set(-pose.earOut[1], 0, pose.earBack[1])
  // − about z lifts the tail back and up
  tail0.rotation.set(pose.tailSwing, 0, -pose.tailLift)
  tail1.rotation.set(pose.tailTip, 0, -pose.tailLift * 0.5)
  for (let i = 0; i < 4; i++) {
    bones[9 + i]!.rotation.set(0, 0, pose.hip[i]!)
    bones[13 + i]!.rotation.set(0, 0, -pose.knee[i]!)
  }
  bones[JAW_BONE]!.position.set(...model.jawRest)
  bones[JAW_BONE]!.rotation.set(0, pose.jawSide, -pose.jaw, 'YZX')
}

/** a plain Object3D rig on the pivots (the page builds its bones the same way), for forward kinematics */
function rigOf(pivots: V3[]) {
  const bones = BONES.map(() => new THREE.Object3D())
  bones.forEach((b, i) => {
    const parent = BONE_PARENT[i]!
    const pv = pivots[i]!
    const pp: V3 = parent < 0 ? [0, 0, 0] : pivots[parent]!
    b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
    if (parent >= 0) bones[parent]!.add(b)
  })
  return bones
}

/** the neck's bend shared along its three bones (most at the withers: the neck swings from the shoulders) */
const NECK_SHARE: [number, number, number] = [0.6, 0.25, 0.15]
const neckBend = (b: number): [number, number, number] => [b * NECK_SHARE[0], b * NECK_SHARE[1], b * NECK_SHARE[2]]
/** the browse's reach: the neck swung forward and down from the withers, the upright run lifted back, the muzzle
 * angled down and forward (rad, world) so the front of the mouth meets the twig */
const EAT_REACH = { neck: [-0.26, 0.12, 0.1] as [number, number, number], muzzle: -0.32 }
/** how far the chest and the belly stay off the ground in the cush (world) */
const CUSH_CLEAR = 0.04

/** The eat clip's reach found on the rig (the same pose code the page runs), and the legs' numbers for the kneel. */
function fitClips(pivots: V3[], jawRest: V3, lips: V3): ClipFit {
  const bones = rigOf(pivots)
  const model = { jawRest }
  const at = (bone: number, p: V3): V3 => {
    bones[0]!.updateMatrixWorld(true)
    const v = new THREE.Vector3(p[0] - pivots[bone]![0], p[1] - pivots[bone]![1], p[2] - pivots[bone]![2]).applyMatrix4(bones[bone]!.matrixWorld)
    return [v.x, v.y, v.z]
  }
  const neck = EAT_REACH.neck
  const nod = EAT_REACH.muzzle - S.head.pitch - (neck[0] + neck[1] + neck[2])
  applyPose(bones, { ...FROZEN, neck, nod }, model)
  const mouth = at(HEAD_BONE, lips)
  const toward: V3 = [Math.cos(EAT_REACH.muzzle), Math.sin(EAT_REACH.muzzle), 0]
  const twig = add(mouth, toward, L(0.06))

  // the kneel's legs: segment lengths and rest angles from straight down, from each pair's left leg
  const legFit = (k: LegKey, pivot: V3): LegFit => {
    const pts = legPts(k)
    const knee = pts[1]!
    const sole: V3 = [pts[2]![0], 0, pts[2]![2]]
    const a = sub(knee, pivot)
    const b = sub(sole, knee)
    return { pivot, l1: Math.hypot(a[0], a[1]), l2: Math.hypot(b[0], b[1]), rest1: Math.atan2(a[0], -a[1]), rest2: Math.atan2(b[0], -b[1]), knob: legR(k)[1]! * KNOB.r[1] }
  }
  const fore = legFit('FL', pivots[9]!)
  const hind = legFit('BL', pivots[11]!)
  // in the cush the chest pad and the belly rest just off the ground
  const chestBottom = S.brisket[1] - S.brisket[2][1]
  const bellyBottom = S.belly[1] - S.belly[3]
  return {
    eat: { neck, nod, twig, toward },
    kneel: { fore, hind, elbowLow: fore.pivot[1] - chestBottom + L(CUSH_CLEAR), stifleLow: hind.pivot[1] - bellyBottom + L(CUSH_CLEAR) },
    size: SIZE,
  }
}

/** How much of each motion (1 = as designed, 0 = still) and the rate (× the clip's). */
export interface CamelloAmount {
  legs: number
  neck: number
  head: number
  ears: number
  tail: number
  bob: number
  rate: number
}
export const CAMELLO_AMOUNT: CamelloAmount = { legs: 1, neck: 1, head: 1, ears: 1, tail: 1, bob: 1, rate: 1 }

/** The blinks: every 3–4 s at uneven gaps with the odd double blink; quick down, a little slower up. `slow` (the cud
 * chewing idle): sleepy, long slow closes. */
const BLINKS = [0.9, 4.3, 7.6, 7.92, 11.4]
const BLINK_PERIOD = 14.2
const BLINK = { close: 0.07, hold: 0.04, open: 0.13 }
const SLOW_BLINK = { close: 0.28, hold: 0.25, open: 0.45 }
/** How shut the eyes are at time t (0 open, 1 shut). */
export function blinkAt(t: number, slow = false): number {
  const B = slow ? SLOW_BLINK : BLINK
  const u = ((t % BLINK_PERIOD) + BLINK_PERIOD) % BLINK_PERIOD
  let shut = 0
  for (const b of BLINKS) {
    const d = u - b
    if (d < 0 || d > B.close + B.hold + B.open) continue
    const k = d < B.close ? d / B.close : d < B.close + B.hold ? 1 : 1 - (d - B.close - B.hold) / B.open
    shut = Math.max(shut, k * k * (3 - 2 * k))
  }
  return shut
}

/** one stride (s): long and swaying (a calf's shorter legs step quicker: × √size) */
const STRIDE = 1.5
/** the pace: both legs of one side swing together (FL with BL, FR with BR) */
const LEG_PHASE = [0, Math.PI, 0, Math.PI]

/** The walk on the spot: a pace, the body rolling from side to side with each stride, the neck swinging forward and
 * down as each stride lands and back up between, the head held level against it, the tail swinging. */
export function walkPose(t: number, headYaw = 0, a: CamelloAmount = CAMELLO_AMOUNT, size = 1): CamelloPose {
  const ph = (2 * Math.PI * t * a.rate) / (STRIDE * Math.sqrt(size))
  const hip = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.34 : 0.3) * Math.sin(ph + o)) as CamelloPose['hip']
  // the fore knee folds while the leg swings forward; the hind hock the other way
  const knee = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.9 : -0.7) * Math.max(0, Math.cos(ph + o)) ** 1.4) as CamelloPose['knee']
  // twice a stride: the neck forward and down as a stride lands, back up between
  const bob2 = Math.sin(2 * ph + 0.6)
  const neck: [number, number, number] = [a.neck * -0.09 * (1 + bob2) * 0.5 - a.neck * 0.02, a.neck * 0.03 * bob2, a.neck * 0.02 * bob2]
  return {
    ...FROZEN,
    bob: -a.bob * 0.016 * size * (1 - Math.cos(2 * ph)),
    breath: 1 + 0.006 * Math.sin((2 * Math.PI * t) / 3.8),
    // pacing rolls the body from side to side, toward the side whose legs are planted
    roll: a.bob * 0.045 * Math.sin(ph),
    neck,
    // the head held level against the neck's swing
    nod: -(neck[0] + neck[1] + neck[2]) + a.head * 0.02 * bob2,
    headYaw: headYaw + a.head * 0.04 * Math.sin(ph),
    earBack: [a.ears * (0.1 + 0.08 * Math.sin(2 * ph - 0.8)), a.ears * (0.1 + 0.08 * Math.sin(2 * ph - 0.5))],
    earOut: [a.ears * 0.05 * Math.sin(ph + 0.4), -a.ears * 0.05 * Math.sin(ph + 0.4)],
    tailSwing: a.tail * 0.22 * Math.sin(ph + 0.9),
    tailTip: a.tail * 0.28 * Math.sin(ph + 0.2),
    tailLift: a.tail * 0.04,
    hip,
    knee,
  }
}

/** a quick flick: up fast, a slower settle, once every `period` s at phase `at` */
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

/** the cud's chew (Hz) */
const CUD = 1.15
/** one idle loop (s) */
const IDLE = 9
/** Standing, chewing the cud: the jaw working with a sideways grind (the lips moving), the head a little up and aloof,
 * looking slowly about, an ear flick now and then, a tail swish; the blinks slow and sleepy (see blinkAt). */
export function idlePose(t: number, headYaw = 0, a: CamelloAmount = CAMELLO_AMOUNT, size = 1): CamelloPose {
  const u = (t * a.rate) % IDLE
  const look = keyed(
    [
      [0, 0],
      [1.8, 0.28],
      [4.0, 0.28],
      [5.2, -0.2],
      [7.6, -0.2],
      [8.8, 0],
    ],
    u,
  )
  const breath = Math.sin((2 * Math.PI * t) / 3.8)
  const cp = 2 * Math.PI * CUD * t
  // the grind: the jaw swings to one side as it closes, back as it opens
  return {
    ...FROZEN,
    bob: a.bob * -0.004 * size * (1 - breath),
    breath: 1 + a.bob * 0.01 * breath,
    neck: [a.neck * 0.03 * Math.sin((2 * Math.PI * t) / 6.1), a.neck * -0.02 * Math.sin((2 * Math.PI * t) / 6.1 - 0.7), 0],
    nod: a.head * (0.05 + 0.02 * Math.sin(cp * 0.5)),
    headYaw: headYaw + a.head * look,
    earBack: [a.ears * (0.1 + 0.5 * flick(u, IDLE, 0.3)), a.ears * (0.1 + 0.5 * flick(u, IDLE, 0.72))],
    earOut: [a.ears * 0.05 * Math.sin(t * 0.8), a.ears * 0.05 * Math.sin(t * 0.6 + 1)],
    tailSwing: a.tail * 0.35 * Math.sin(2 * Math.PI * 1.4 * u) * Math.max(flick(u, IDLE, 0.45), flick(u, IDLE, 0.9)),
    tailTip: a.tail * 0.3 * Math.sin(2 * Math.PI * 1.4 * u - 0.8) * Math.max(flick(u, IDLE, 0.45), flick(u, IDLE, 0.9)),
    jaw: a.head * 0.07 * (0.5 - 0.5 * Math.cos(cp)),
    jawSide: a.head * 0.07 * Math.sin(cp - Math.PI / 2),
  }
}

/** one browse (s): up into the twig, three nibbles (the lip and jaw open wide, snapped shut, a pull back), then
 * chewing with the sideways grind */
export const EAT = 8
const BITES = [1.3, 2.3, 3.3]
const JAW_OPEN = { bite: 0.4, chew: 0.12 }

/** How far into the eat clip the head is (0 resting … 1 at the twig) and how hard it is pulling (0 … 1). */
export function eatPhase(t: number): { reach: number; tug: number } {
  const u = ((t % EAT) + EAT) % EAT
  const reach = keyed(
    [
      [0, 0],
      [1.1, 1],
      [4.0, 1],
      [4.9, 0.3],
      [7.3, 0.3],
      [8, 0],
    ],
    u,
  )
  let tug = 0
  for (const b of BITES) {
    const x = u - b
    if (x > 0.3 && x < 0.8) tug = Math.max(tug, smooth(0.3, 0.42, x) * (1 - smooth(0.5, 0.8, x)))
  }
  return { reach, tug }
}

/** Browsing: the neck reaches forward and the head angles down to the thorny twig in front, three nibbles (the split
 * lip and the jaw opening wide, snapped shut, a pull back tearing the leaves), then chewing the cud with the head half
 * back up, grinding sideways. */
export function eatPose(t: number, headYaw: number, a: CamelloAmount, fit: ClipFit): CamelloPose {
  const u = ((t % EAT) + EAT) % EAT
  const { reach, tug } = eatPhase(t)
  let bite = 0
  for (const b of BITES) {
    const x = u - b
    if (x < 0 || x > 0.45) continue
    bite = Math.max(bite, x < 0.25 ? smooth(0, 0.25, x) : 1 - smooth(0.25, 0.4, x))
  }
  const chewOn = smooth(4.5, 4.8, u) * (1 - smooth(7.0, 7.3, u))
  const cp = 2 * Math.PI * CUD * (u - 4.5)
  const E = fit.eat
  const breath = Math.sin((2 * Math.PI * t) / 3.8)
  return {
    ...FROZEN,
    bob: a.bob * -0.004 * fit.size * (1 - breath),
    breath: 1 + a.bob * 0.01 * breath,
    // reaching in as it bites, pulling back as it tugs
    neck: [a.neck * (E.neck[0] * reach - 0.03 * bite + 0.05 * tug), a.neck * (E.neck[1] * reach), a.neck * E.neck[2] * reach],
    nod: a.head * (E.nod * reach - 0.05 * bite + 0.08 * tug),
    headYaw: headYaw * (1 - reach) + a.head * 0.05 * chewOn * Math.sin(cp - 0.8),
    earBack: [a.ears * (0.08 + 0.18 * reach), a.ears * (0.08 + 0.18 * reach)],
    earOut: [a.ears * 0.08 * tug, a.ears * 0.08 * tug],
    tailSwing: a.tail * 0.15 * Math.sin(2 * Math.PI * 0.7 * u),
    tailTip: a.tail * 0.2 * Math.sin(2 * Math.PI * 0.7 * u - 0.7),
    jaw: a.head * (JAW_OPEN.bite * bite + JAW_OPEN.chew * chewOn * (0.5 - 0.5 * Math.cos(cp))),
    jawSide: a.head * 0.08 * chewOn * Math.sin(cp - Math.PI / 2),
  }
}

/** one kneel (s): standing, the fore legs fold (onto the knees), the hind legs fold (the cush), a rest, the hind end
 * rises (back onto the knees), then the front, standing */
export const KNEEL = 12
/** the front's fold (0 standing … 1 on the knees … 2 the cush) and the hind's (0 standing … 1 the cush) over the clip */
const KNEEL_FRONT: [number, number][] = [
  [0.6, 0],
  [2.3, 1],
  [2.8, 1],
  [4.3, 2],
  [7.6, 2],
  [9.0, 1],
  [9.4, 1],
  [10.8, 0],
]
const KNEEL_HIND: [number, number][] = [
  [0.6, 0],
  [2.3, 0.12],
  [2.8, 0.12],
  [4.3, 1],
  [7.6, 1],
  [9.0, 0.12],
  [9.4, 0.12],
  [10.8, 0],
]
/** the forearm's lean forward on the knees (rad from straight down) */
const ON_KNEES = 0.22

/** A fore leg's segments' world angles and its pivot's height for a fold (0 … 2). */
function foreFold(L: LegFit, fold: number, cushLow: number): { a1: number; a2: number; h: number } {
  let a1: number
  let a2: number
  if (fold <= 1) {
    const k = smooth(0, 1, fold)
    a1 = L.rest1 + (ON_KNEES - L.rest1) * k
    a2 = L.rest2 + (-Math.PI / 2 - 0.05 - L.rest2) * k
  } else {
    const k = smooth(0, 1, fold - 1)
    // the cush: the forearm laid forward until the chest rests (cushLow: the elbow's height then)
    const cushA = Math.acos(clamp((cushLow - L.knob) / L.l1, -1, 1))
    a1 = ON_KNEES + (cushA - ON_KNEES) * k
    a2 = -Math.PI / 2 - 0.05 - 0.12 * k
  }
  return { a1, a2, h: L.l1 * Math.cos(a1) + Math.max(L.l2 * Math.cos(a2), L.knob) }
}
/** A hind leg's: the tibia swings back to lie along the ground behind, the cannon folds forward under the belly. */
function hindFold(L: LegFit, fold: number, cushLow: number): { a1: number; a2: number; h: number } {
  const k = smooth(0, 1, fold)
  const cushA = -Math.acos(clamp((cushLow - L.knob) / L.l1, -1, 1))
  const a1 = L.rest1 + (cushA - L.rest1) * k
  const a2 = L.rest2 + (Math.PI / 2 + 0.15 - L.rest2) * k
  return { a1, a2, h: L.l1 * Math.cos(a1) + Math.max(L.l2 * Math.cos(a2), L.knob) }
}

/** The kneel (the cush): the fore legs fold first so it drops onto its knee calluses, the body tipping forward, then
 * the hind legs fold and it settles with the legs tucked under, the neck staying up in its U and the head level; a
 * rest with a chew; then it rises hind end first, back onto its knees, then the front. */
export function kneelPose(t: number, headYaw: number, a: CamelloAmount, fit: ClipFit): CamelloPose {
  const u = ((t % KNEEL) + KNEEL) % KNEEL
  const K = fit.kneel
  const ff = keyed(KNEEL_FRONT, u) * Math.min(1, a.legs)
  const hf = keyed(KNEEL_HIND, u) * Math.min(1, a.legs)
  const F = foreFold(K.fore, ff, K.elbowLow)
  const H = hindFold(K.hind, hf, K.stifleLow)
  // the body: pitched so the elbows and the stifles sit at those heights, slid so its middle stays put
  const E = K.fore.pivot
  const Sp = K.hind.pivot
  const v = sub(E, Sp)
  const d = Math.hypot(v[0], v[1])
  const pitch = Math.asin(clamp((F.h - H.h) / d, -1, 1)) - Math.atan2(v[1], v[0])
  const c = Math.cos(pitch)
  const s = Math.sin(pitch)
  const rot = (p: V3): [number, number] => [p[0] * c - p[1] * s, p[0] * s + p[1] * c]
  const bob = H.h - rot(Sp)[1]
  const mid: V3 = mul(add(E, Sp), 0.5)
  const slide = mid[0] - rot(mid)[0]
  const hipF = F.a1 - K.fore.rest1 - pitch
  const kneeF = F.a1 - K.fore.rest1 - (F.a2 - K.fore.rest2)
  const hipH = H.a1 - K.hind.rest1 - pitch
  const kneeH = H.a1 - K.hind.rest1 - (H.a2 - K.hind.rest2)
  // the neck stays up in its U against the pitch, the head level; lying, a slow chew
  const down = smooth(0, 1, Math.max(ff - 1, 0)) * smooth(0, 1, hf)
  const neck: [number, number, number] = [a.neck * (-pitch * 0.75 - 0.06 * down), a.neck * -pitch * 0.15, 0]
  const cp = 2 * Math.PI * CUD * t
  const breath = Math.sin((2 * Math.PI * t) / 3.8)
  return {
    ...FROZEN,
    bob,
    slide,
    pitch,
    breath: 1 + a.bob * 0.01 * breath,
    neck,
    nod: -pitch - neck[0] - neck[1] - neck[2] + a.head * 0.04 * down,
    headYaw: headYaw * (1 - 0.5 * down) + a.head * 0.15 * down * Math.sin(0.5 * u),
    earBack: [a.ears * (0.1 + 0.25 * down + 0.4 * flick(u, KNEEL, 0.5)), a.ears * (0.1 + 0.25 * down)],
    earOut: [a.ears * 0.1 * down, a.ears * 0.1 * down],
    // lying, the tail swings back just far enough that its tuft rests on the ground behind (hanging, it went through
    // the ground; swung level, it stuck out like a stick)
    tailSwing: a.tail * 0.12 * Math.sin(2 * Math.PI * 0.5 * u) * down,
    tailLift: a.tail * 0.72 * smooth(0, 1, hf),
    tailTip: -a.tail * 0.35 * smooth(0, 1, hf),
    hip: [hipF, hipF, hipH, hipH],
    knee: [kneeF, kneeF, kneeH, kneeH],
    jaw: a.head * 0.06 * down * (0.5 - 0.5 * Math.cos(cp)),
    jawSide: a.head * 0.06 * down * Math.sin(cp - Math.PI / 2),
  }
}
