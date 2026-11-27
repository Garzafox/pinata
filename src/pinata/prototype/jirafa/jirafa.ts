// PROTOTYPE — la jirafa, the tallest creature of the piñata garden (a giraffe; an original design), built procedurally
// once, standing, then posed by bones. Built on the llama's recipe (../llama/llama.ts: its face, slit and jaw) with the
// venado's build arguments (../venado/venado.ts: configure, pivots in the result).
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a short deep barrel whose back slopes down from a withers
//             hump to a lower croup, a long neck leaning forward (~56°) that is deep at its base and tapers to 0.4 of
//             that under the head, a small long tapered head pitched forward-down with a soft blunt muzzle and a small
//             forehead bump, two tufted ossicones rising from the crown, leaf ears out sideways (cupped), a short mane
//             ridge down the back of the neck, a thin tail hanging to the hocks, and four long slim legs (the fore legs
//             straight columns under the chest, the hind legs with a thigh mass down to the stifle and a hock angled
//             back), hooves cut flat, all blended with smooth-min. Eye sockets, slit-comma nostrils and the mouth (a
//             groove under an upper-lip bead with an ink line, over a slit that runs right through the muzzle in front
//             of its corners, so the jaw can open it) are carved in.
//             Jirafa space: +x forward (muzzle), +y up (the ground is y = 0), +z the jirafa's left.
//   stage   — its age (?stage=cria|joven|adulta): the adulta is the real giraffe's proportions, the cría a toy-like
//             calf (a bigger rounder head with bigger eyes, a shorter muzzle and neck, shorter legs, a rounder barrel,
//             stubby thick ossicones, rounder ears) about 0.55 of the adult's height, the joven halfway between. Every
//             proportion lerps between the two (`shapeAt`) and the whole build is laid out at the stage's own size
//             (`SIZE`): the parts and their blends scale with it, while everything the paper and the mesher set stays
//             absolute (the mesher's cell, the slit's half-height in cells, tile rows, the cream line's width, the ink),
//             so a calf gets fewer tiles, never smaller ones.
//   coat    — the colours and markings (?variant=A|B|C: Clásica, Jirafita, Fiesta): the coat's patches are a Voronoi
//             network on the surface (seeds scattered with a minimum gap, a little closer on a smaller stage, so a
//             calf has fewer patches rather than tiny ones), cream lines between them two tile rows wide or more;
//             bands on tile rows placed relative to the parts (cuffs above the hooves, a collar a third of the way up
//             the neck, rings up the ossicones).
//   skin    — body vertices are weighted to 18 bones (root, three neck bones, head, jaw, both ears, two tail bones and an
//             upper and a lower bone per leg) by how near they are to each group of parts (softmax, nearest leg only).
//   flaps   — tile-sized paper sheets at the silhouette only where one bone holds the skin, plus the tail's crepe
//             tassel.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps, seeded } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** the coat (?variant=): A Clásica, B Jirafita, C Fiesta */
export type JirafaCoat = 'A' | 'B' | 'C'
/** the age (?stage=): a calf, a youngster, a grown giraffe */
export type JirafaStage = 'cria' | 'joven' | 'adulta'
export const STAGES: JirafaStage[] = ['cria', 'joven', 'adulta']
/** each stage's age: 0 the cría's shape … 1 the adulta's (every proportion and the size lerp between them) */
const AGE: Record<JirafaStage, number> = { cria: 0, joven: 0.5, adulta: 1 }

/** Paper tile size — the fox's paper (a big animal gets more tiles, never bigger ones). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size: the giraffe is tall, so a touch coarser than the llama's (the face's slit is sized in cells). */
const MESH_H = 0.012
/** The body's simplification: the surface moves at most about half a mesher cell, the normals weighed 3, the ink 3
 * (the mouth's walls), the tile planes' bias 3; only the lips' rim is pinned (see buildJirafa). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.006, weights: { normal: 3, planeBias: 3, ink: 3, shade: 2 } }
/** Square, tile-sized paper flaps at the silhouette only (the burro's): a sparse, aligned fringe. */
export const JIRAFA_OUTLINE: OutlineFlapSettings = {
  density: 520,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}
/** vertices this close to an ink line (the mouth's, the nostrils') and on the lips' rim keep the fine mesh */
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
/** a with its component along unit n removed */
const tangent = (a: V3, n: V3) => sub(a, mul(n, dot(a, n)))
const dist3 = (p: V3, c: V3) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)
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

// ── shape (per stage) ───────────────────────────────────────────────────────
interface Shape {
  /** the legs' length × (the body rides up or down with them) */
  leg: number
  /** the neck's length ×, its lean from level (rad) and its radii × */
  neck: number
  neckLean: number
  neckR: number
  /** the head's drawn size (head-local → the shape's units), its pitch (rad, − = the muzzle down), the cranium's radii
   * and the muzzle's length × */
  head: number
  pitch: number
  cranium: V3
  muzzle: number
  /** the barrel's width × (side to side) and the belly's swell × */
  wide: number
  belly: number
  /** EyeStyle.scale at full size */
  eye: number
  /** the ossicones' length and thickness × */
  ossicone: { len: number; r: number }
  /** the ears' length and width × */
  ear: { len: number; wide: number }
  /** the mane ridge's radius */
  mane: number
}

/** the grown giraffe's proportions (side-full.jpg): the calm, elegant take */
const ADULTA: Shape = {
  leg: 1,
  neck: 1,
  neckLean: 0.98,
  neckR: 1,
  head: 0.92,
  pitch: -0.78,
  cranium: [0.17, 0.14, 0.13],
  muzzle: 1,
  wide: 0.84,
  belly: 1,
  eye: 1.45,
  ossicone: { len: 1, r: 1 },
  ear: { len: 1, wide: 1 },
  mane: 0.03,
}
/** the calf (pass 1's Jirafita shape): a bigger, rounder head with bigger eyes, a shorter muzzle, a neck 0.8 of the
 * adult's, legs a little shorter, a rounder barrel, stubby thick ossicones, rounder ears */
const CRIA: Shape = {
  leg: 0.86,
  neck: 0.8,
  neckLean: 1.0,
  neckR: 1.08,
  head: 1.18,
  pitch: -0.6,
  cranium: [0.18, 0.16, 0.15],
  muzzle: 0.74,
  wide: 1.0,
  belly: 1.16,
  eye: 2.0,
  ossicone: { len: 0.62, r: 1.3 },
  ear: { len: 0.86, wide: 1.3 },
  mane: 0.028,
}
/** the overall size at age 0 (× the adulta's layout): its ossicone tips about 1.9 up, a bit over the fox's ears */
const CRIA_SIZE = 0.617

const mix = (a: number, b: number, k: number) => a + (b - a) * k
/** the proportions at an age (0 the cría … 1 the adulta) */
function shapeAt(age: number): Shape {
  const m = (f: (s: Shape) => number) => mix(f(CRIA), f(ADULTA), age)
  return {
    leg: m((s) => s.leg),
    neck: m((s) => s.neck),
    neckLean: m((s) => s.neckLean),
    neckR: m((s) => s.neckR),
    head: m((s) => s.head),
    pitch: m((s) => s.pitch),
    cranium: [m((s) => s.cranium[0]), m((s) => s.cranium[1]), m((s) => s.cranium[2])],
    muzzle: m((s) => s.muzzle),
    wide: m((s) => s.wide),
    belly: m((s) => s.belly),
    eye: m((s) => s.eye),
    ossicone: { len: m((s) => s.ossicone.len), r: m((s) => s.ossicone.r) },
    ear: { len: m((s) => s.ear.len), wide: m((s) => s.ear.wide) },
    mane: m((s) => s.mane),
  }
}
/** the stage's overall size (× the adulta's layout) */
export const stageSize = (stage: JirafaStage) => mix(CRIA_SIZE, 1, AGE[stage])

let S: Shape = ADULTA
/** the stage's size: every length of the layout below is × SIZE (the paper's and the mesher's are not) */
let SIZE = 1
/** how far the body rides up (+) or down with the legs' length (the layout's units) */
let LIFT = 0
/** a layout length at the stage's size */
const L = (v: number) => v * SIZE
const Y = (y: number) => (y + LIFT) * SIZE
/** A leg's rest height at the layout's height y: stretched above the hooves so the hips land exactly LIFT higher. */
const legY = (y: number) => (y < 0.1 ? y : 0.1 + (y - 0.1) * (1 + LIFT / 1.45)) * SIZE
/** a layout point at the stage's size (y through Y: the body rides with the legs) */
const P = (x: number, y: number, z: number): V3 => [x * SIZE, Y(y), z * SIZE]

/** the neck: its base inside the withers, its axis, its length and the four points' radii */
let NECK_BASE: V3 = [0.38, 1.78, 0]
let NECK_DIR: V3 = [0.56, 0.83, 0]
let NECK_LEN = 1.59
let NECK_PTS: V3[] = []
let NECK_R: number[] = []
/** 0 at the neck's base … 1 at its top, along its axis */
const neckS = (p: V3) => dot(sub(p, NECK_BASE), NECK_DIR) / NECK_LEN

// the head's frame: its centre (the cranium) and pitch; head-local x forward along the muzzle, y up, z left
let HEAD_C: V3 = [1.33, 3.12, 0]
let HEAD_K = 0.92
let HC = Math.cos(-0.78)
let HS = Math.sin(-0.78)
const hdir = (l: V3): V3 => [l[0] * HC - l[1] * HS, l[0] * HS + l[1] * HC, l[2]]
const hat = (l: V3): V3 => add(HEAD_C, hdir(l), HEAD_K)
const hr = (r: V3): V3 => mul(r, HEAD_K)
/** jirafa space → head-local */
const hlocal = (p: V3): V3 => {
  const q = mul(sub(p, HEAD_C), 1 / HEAD_K)
  return [q[0] * HC + q[1] * HS, -q[0] * HS + q[1] * HC, q[2]]
}
let HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]

/** the muzzle (head-local): a softly tapered rounded box from the cheeks to a soft blunt end, its top easing down to
 * the nose, narrower toward the front; `round` its corners' radius */
const MUZZLE = { x0: 0.04, len: 0.46, top: 0.075, drop: 0.045, bottom: -0.115, half: [0.098, 0.07] as [number, number], round: 0.064 }
let MUZZLE_X1 = MUZZLE.x0 + MUZZLE.len
/** how softly the muzzle grows out of the face */
const MUZZLE_BLEND = 0.12

/** The muzzle's rounded box as a part (see MUZZLE). */
function muzzlePart(): Part {
  const M = MUZZLE
  const x1 = MUZZLE_X1
  const cx = (M.x0 + x1) / 2
  const hx = (x1 - M.x0) / 2
  const c = hat([cx, (M.top + M.bottom) / 2, 0])
  return {
    name: 'muzzle',
    k: L(MUZZLE_BLEND),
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
/** the legs' layout: [x, y, radius] hip → knee (fore) or hock (hind) → fetlock; the fore legs straight columns under the
 * chest, the hind leg from the stifle (under the thigh mass) back to the hock, then down to a fetlock under the rump */
const LEG_SHAPE: Record<'F' | 'B', [number, number, number][]> = {
  F: [
    [0.345, 1.5, 0.086],
    [0.352, 0.8, 0.058],
    [0.358, 0.2, 0.047],
  ],
  B: [
    [-0.35, 1.13, 0.084],
    [-0.5, 0.72, 0.055],
    [-0.458, 0.2, 0.047],
  ],
}
/** the bones' hip pivots (the layout's, before LIFT), inside the body */
const HIP: Record<'F' | 'B', [number, number]> = { F: [0.345, 1.56], B: [-0.4, 1.5] }
let LEG_Z = 0.12
const legPts = (k: LegKey): V3[] => LEG_SHAPE[k[0] as 'F' | 'B'].map(([x, y]): V3 => [L(x), legY(y), LEG_Z * legSide(k)])
const legR = (k: LegKey) => LEG_SHAPE[k[0] as 'F' | 'B'].map(([, , r]) => L(r))
/** the knee (fore) or hock (hind): where the upper bone hands over to the lower */
const kneeY = (k: LegKey) => legPts(k)[1]![1]
/** the hoof: from the fetlock down to a wider sole cut flat on the ground; `top` its paint's top (whole tile rows:
 * four on the adulta, fewer on a smaller stage), the rest the layout's (see configure) */
const HOOF_LAYOUT = { rows: 4, r: 0.066, fwd: 0.014, y: 0.06 }
let HOOF = { top: 4 * TILE_H, r: 0.066, fwd: 0.014, y: 0.06 }
const LEG_UNION_K = 0.008
const LEG_BLEND_LAYOUT = 0.06
let LEG_BLEND = LEG_BLEND_LAYOUT

/** a leg's box: its points, its radii and its hoof */
function legBox(k: LegKey): [V3, V3] {
  const pts = legPts(k)
  const r = Math.max(...legR(k), HOOF.r) + 0.02
  const xs = pts.map((p) => p[0])
  return [
    [Math.min(...xs) - r, 0, pts[0]![2] - r],
    [Math.max(...xs) + r + HOOF.fwd, pts[0]![1] + r, pts[0]![2] + r],
  ]
}

/** A leg: the tapered tube with its hoof, the sole cut flat on y = 0 (one part, so the union between legs stays tiny). */
function legPart(k: LegKey): Part {
  const pts = legPts(k)
  const leg = tube(`leg${k}`, pts, legR(k), LEG_BLEND)
  const [x, y, z] = pts[2]!
  const hoof = tube('hoof', [[x, y, z], [x + HOOF.fwd, HOOF.y, z]], [legR(k)[2]!, HOOF.r], 0)
  return {
    ...leg,
    bc: [x, legY(0.8), z],
    br: legY(0.8) + L(0.2),
    dist: (px, py, pz) => smax(smin(leg.dist(px, py, pz), hoof.dist(px, py, pz), L(0.05)), -py, 0.012),
  }
}

// ears
const EAR_LEN = 0.24
/** the leaf: round at the root, broad in the middle, a soft point */
const EAR_R: [number, number][] = [
  [0, 0.028],
  [0.25, 0.04],
  [0.5, 0.046],
  [0.72, 0.038],
  [0.9, 0.02],
  [1, 0.006],
]
const EAR_FLAT = 0.52
const EAR_CUP = { r: 0.62, depth: 0.58 }
const EAR_CUP_SHADE = { dark: 0.35, depth: 0.02 }
const EAR_BLEND = 0.035
const earCupEnv = (u: number) => smooth(0.18, 0.4, u) * (1 - smooth(0.78, 0.96, u))

interface Ear {
  part: Part
  solid: Part
  cup: Part
  base: V3
  dir: V3
  len: number
  radii: number[]
  pts: V3[]
}

/** One ear: out sideways under and behind the ossicones, a little back and up, its cupped face forward. */
function earPart(side: 1 | -1): Ear {
  const base = hat([-0.1, 0.045, 0.1 * side])
  const d = norm([-0.42, 0.22, side])
  const fv = norm(tangent([1, 0.15, 0.25 * side], d))
  const len = EAR_LEN * S.ear.len * (HEAD_K / 0.92)
  const n = 10
  const pts: V3[] = []
  const radii: number[] = []
  for (let s = 0; s <= n; s++) {
    const u = s / n
    // a slight droop toward the tip
    pts.push(add(add(base, d, len * u), [0, -1, 0], 0.03 * u * u * len))
    radii.push(lerpTable(EAR_R, u) * S.ear.wide * (HEAD_K / 0.92))
  }
  const solid = squashed(tube(side === 1 ? 'earL' : 'earR', pts, radii, EAR_BLEND * (HEAD_K / 0.92), fv), base, fv, EAR_FLAT)
  const cupR = radii.map((R) => R * EAR_CUP.r)
  const cupPts = pts.map((p, s): V3 => add(p, fv, radii[s]! * EAR_FLAT + cupR[s]! - radii[s]! * EAR_CUP.depth * earCupEnv(s / n)))
  const cup = tube('cup', cupPts, cupR, 0)
  return { part: { ...solid, dist: (x, y, z) => -smin(-solid.dist(x, y, z), cup.dist(x, y, z), 0.01) }, solid, cup, base, dir: d, len, radii, pts }
}
let EARS: [Ear, Ear] = [earPart(1), earPart(-1)]

/** the ossicones: straight up and a touch back from the crown, parallel, thick at the root and flared into the tuft's
 * knob; `len` from the skin (world, × the shape's), the tube's radii root → tip, the knob's radius */
const OSSICONE = { at: [-0.03, 0.08, 0.056] as V3, dir: [-0.14, 1, 0.03] as V3, len: 0.17, r: [0.036, 0.031, 0.026, 0.03], knob: 0.036 }
interface Ossicone {
  part: Part
  root: V3
  skin: V3
  tip: V3
}
let OSSICONES: Ossicone[] = []

function ossiconePart(f: Field, side: 1 | -1): Ossicone {
  const root = hat([OSSICONE.at[0], OSSICONE.at[1], OSSICONE.at[2] * side])
  const d = norm([OSSICONE.dir[0], OSSICONE.dir[1], OSSICONE.dir[2] * side])
  const skin = hitSurface(f, root, d, 0.5).p
  const g = (HEAD_K / 0.92) * S.ossicone.r
  const len = OSSICONE.len * S.ossicone.len * (HEAD_K / 0.92)
  const tip = add(skin, d, len)
  const pts = [root, skin, add(skin, d, len * 0.55), tip]
  const hk = HEAD_K / 0.92
  const shaft = tube(side === 1 ? 'ossiL' : 'ossiR', pts, OSSICONE.r.map((r) => r * g), 0.03 * hk)
  const knob = ellipsoid('knob', add(tip, d, -0.006 * hk), [OSSICONE.knob * g, OSSICONE.knob * g * 0.85, OSSICONE.knob * g], 0)
  return {
    root,
    skin,
    tip,
    part: { ...shaft, br: shaft.br + 0.05, dist: (x, y, z) => smin(shaft.dist(x, y, z), knob.dist(x, y, z), 0.02 * hk) },
  }
}

/** the tail: from the croup's back down behind the buttocks to about the hocks, where the tassel takes over */
let TAIL_PTS: V3[] = []
const TAIL_R = [0.04, 0.03, 0.022, 0.026]
function tailPoints(): V3[] {
  return [P(-0.56, 1.66, 0), P(-0.635, 1.57, 0), P(-0.67, 1.3, 0), [L(-0.675), legY(0.96), 0]]
}

/** the mane: a ridge following the back of the neck from the withers to the poll */
let MANE_PTS: V3[] = []
let MANE_RADII: number[] = []

function maneLine(f: Field) {
  const back = norm([-NECK_DIR[1], NECK_DIR[0], 0])
  const pts: V3[] = []
  const radii: number[] = []
  const n = 16
  for (let i = 0; i <= n; i++) {
    const s = 0.08 + 0.9 * (i / n)
    const a = add(NECK_BASE, NECK_DIR, s * NECK_LEN)
    const { p, n: nn } = hitSurface(f, a, back, 0.6)
    pts.push(add(p, nn, 0.004))
    // thin at both ends, fullest along the middle
    radii.push(L(S.mane) * (0.35 + 0.65 * smooth(0.0, 0.2, i / n) * smooth(1.0, 0.8, i / n)))
  }
  MANE_PTS = pts
  MANE_RADII = radii
}

function configure(stage: JirafaStage) {
  S = shapeAt(AGE[stage])
  SIZE = stageSize(stage)
  LIFT = (S.leg - 1) * 1.45
  LEG_Z = L(0.12 * (0.55 + (0.45 * S.wide) / 0.84))
  LEG_BLEND = L(LEG_BLEND_LAYOUT)
  HOOF = { top: Math.max(2, Math.round(HOOF_LAYOUT.rows * SIZE)) * TILE_H, r: L(HOOF_LAYOUT.r), fwd: L(HOOF_LAYOUT.fwd), y: L(HOOF_LAYOUT.y) }
  NECK_BASE = P(0.38, 1.78, 0)
  NECK_DIR = [Math.cos(S.neckLean), Math.sin(S.neckLean), 0]
  NECK_LEN = L(1.59 * S.neck)
  NECK_PTS = [0, 0.34, 0.67, 1].map((s) => add(NECK_BASE, NECK_DIR, s * NECK_LEN))
  NECK_R = [0.25, 0.165, 0.125, 0.1].map((r) => L(r * S.neckR))
  HEAD_K = L(S.head)
  HC = Math.cos(S.pitch)
  HS = Math.sin(S.pitch)
  // the head hangs off the neck's top at the back of its jaw (the neck enters under the back of the skull)
  HEAD_C = sub(NECK_PTS[3]!, mul(hdir([-0.03, -0.08, 0]), HEAD_K))
  HEAD_AXES = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
  MUZZLE_X1 = MUZZLE.x0 + MUZZLE.len * S.muzzle
  EARS = [earPart(1), earPart(-1)]
  TAIL_PTS = tailPoints()
}

/** Everything but the ossicones and the mane (they're placed on this field's surface), legs apart. */
function coreParts(): Part[] {
  const w = S.wide
  const parts: Part[] = []
  // a short deep barrel, narrow side to side: the chest high and deep, the rump lower (the back slopes down to it)
  parts.push(widened(tube('torso', [P(0.2, 1.7, 0), P(-0.36, 1.52, 0)], [L(0.3), L(0.22)], 0), w))
  parts.push(ellipsoid('belly', P(-0.06, 1.585, 0), [L(0.4), L(0.27 * S.belly), L(0.25 * w * S.belly)], L(0.12)))
  // the brisket in front, the withers' hump over the shoulders, the rump behind
  parts.push(ellipsoid('brisket', P(0.4, 1.64, 0), [L(0.2), L(0.26), L(0.19 * w)], L(0.1)))
  parts.push(ellipsoid('withers', P(0.2, 1.9, 0), [L(0.3), L(0.12), L(0.13 * w)], L(0.12)))
  parts.push(ellipsoid('rump', P(-0.4, 1.54, 0), [L(0.2), L(0.17), L(0.2 * w)], L(0.1)))
  // the thigh mass down to the stifle, and the upper arm behind the elbow (they ride their legs, see GROUP_OF)
  for (const side of [1, -1]) {
    const tz = 0.11 * side * (w / 0.84)
    parts.push(ellipsoid(side === 1 ? 'thighBL' : 'thighBR', P(-0.36, 1.27, tz * 1.08), [L(0.2), L(0.32), L(0.11)], L(0.08), [norm([1, 0.25, 0]), norm([-0.25, 1, 0]), [0, 0, 1]]))
    parts.push(ellipsoid(side === 1 ? 'armFL' : 'armFR', P(0.36, 1.43, tz), [L(0.12), L(0.22), L(0.085)], L(0.07)))
  }
  // the neck: deep at its base, where it swells into the chest and the withers, tapering to 0.4 of that at the head;
  // a little narrower side to side than front to back
  parts.push(widened(tube('neck', NECK_PTS, NECK_R, L(0.14)), 0.84))
  parts.push(ellipsoid('neck', add(NECK_BASE, NECK_DIR, 0.1 * NECK_LEN), [L(0.26 * S.neckR), L(0.2 * S.neckR), L(0.17 * S.neckR)], L(0.14), [NECK_DIR, [-NECK_DIR[1], NECK_DIR[0], 0], [0, 0, 1]]))
  // the head: the cranium, blended wide into the neck's top; a small bump on the forehead; the jowls; the long muzzle;
  // the stop filling between the eyes
  parts.push(ellipsoid('cranium', HEAD_C, hr(S.cranium), L(0.12), HEAD_AXES))
  parts.push(ellipsoid('brow', hat([0.19, 0.075, 0]), hr([0.07, 0.035, 0.045]), L(0.05), HEAD_AXES))
  parts.push(ellipsoid('cheek', hat([0.04, -0.065, 0]), hr([0.15, 0.09, 0.115]), L(0.08), HEAD_AXES))
  parts.push(muzzlePart())
  // the soft lower lip and chin under the muzzle's front: the lower jaw has some body when it opens
  parts.push(ellipsoid('chin', hat([MUZZLE_X1 - 0.13, -0.11, 0]), hr([0.13, 0.042, 0.06]), L(0.05), HEAD_AXES))
  parts.push(ellipsoid('stop', hat([0.2, 0.0, 0]), hr([0.1, 0.07, 0.085]), L(0.06), HEAD_AXES))
  for (const e of EARS) parts.push(e.part)
  parts.push(tube('tail', TAIL_PTS, TAIL_R.map(L), L(0.03)))
  return parts
}

const isLeg = (p: Part) => p.name.startsWith('leg')

/** The body's field: everything but the legs blended in order, the legs unioned with each other (LEG_UNION_K), then
 * blended onto the body with their own fillet. */
function jirafaField(parts: Part[]): Field {
  const legs = parts.filter(isLeg)
  const body = fieldOf(parts.filter((p) => !isLeg(p)))
  return (x, y, z) => {
    const b = body(x, y, z)
    let l = Infinity
    for (const p of legs) {
      if (Math.hypot(x - p.bc[0], y - p.bc[1], z - p.bc[2]) - p.br > Math.min(l, b + LEG_BLEND)) continue
      l = smin(l, p.dist(x, y, z), LEG_UNION_K)
    }
    return smin(b, l, LEG_BLEND)
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['ground', 'patch1', 'patch2', 'patch3', 'face', 'belly', 'hoof', 'tuft', 'mane', 'earIn', 'ossi', 'band1', 'band2', 'band3'] as const
export type Region = (typeof REGIONS)[number]
/** regions without paper (plain colour) */
export const BARE_REGIONS: Region[] = ['hoof']

/** A coat: the colours and how the markings are laid out. */
interface Coat {
  colors: Record<Region, Rgb>
  /** the patches' colours, dealt so no colour clumps */
  patches: Region[]
  /** the seeds' minimum gap (world, on the adulta; × GAP_K on a smaller stage): on the body, the neck's base → top, the
   * face, the upper legs */
  gap: { body: number; neck: number; neckTop: number; face: number; leg: number }
  /** the cream line's width (d2 − d1 > line: a patch), a patch's reach as a share of its gap, how softly its corners
   * round, and a star edge: `jag` its depth, `points` how many */
  line: number
  reach: number
  round: number
  jag: number
  points: number
  /** bands, two tile rows each: above the hooves, round the neck a third of the way up, up the ossicones */
  cuffs: Region[]
  collar: Region[]
  ossicone: Region[]
  /** the tail tassel's cards */
  tassel: Region[]
}

const COATS: Record<JirafaCoat, Coat> = {
  // Clásica — reticulated: large rounded caramel and chestnut patches on thin (two-row) cream lines, a paler face, dark tufts
  A: {
    colors: {
      ground: [0xf4, 0xe4, 0xc6],
      patch1: [0xc6, 0x72, 0x2c],
      patch2: [0xa6, 0x55, 0x24],
      patch3: [0xb8, 0x63, 0x28],
      face: [0xf6, 0xe7, 0xcc],
      belly: [0xf8, 0xef, 0xdc],
      hoof: [0x3a, 0x28, 0x20],
      tuft: [0x3a, 0x22, 0x16],
      mane: [0x86, 0x46, 0x20],
      earIn: [0xfc, 0xf1, 0xe2],
      ossi: [0xcf, 0x92, 0x52],
      band1: [0x1c, 0xb5, 0xb0],
      band2: [0xe8, 0x37, 0x8f],
      band3: [0xf7, 0xa2, 0x1b],
    },
    patches: ['patch1', 'patch2'],
    gap: { body: 0.29, neck: 0.25, neckTop: 0.16, face: 0.12, leg: 0.15 },
    line: 0.062,
    reach: 0.62,
    round: 0.05,
    jag: 0,
    points: 0,
    cuffs: ['band1'],
    collar: [],
    ossicone: [],
    tassel: ['tuft'],
  },
  // Jirafita — sunny and soft: bigger rounder marigold and honey patches on butter cream, a peach face, cocoa hooves and tufts,
  // a pink collar and cuffs
  B: {
    colors: {
      ground: [0xff, 0xf2, 0xd4],
      patch1: [0xf2, 0x9c, 0x28],
      patch2: [0xe8, 0xb2, 0x4a],
      patch3: [0xee, 0x8e, 0x30],
      face: [0xff, 0xd6, 0xb0],
      belly: [0xff, 0xf7, 0xe6],
      hoof: [0x6a, 0x42, 0x2c],
      tuft: [0x7a, 0x46, 0x24],
      mane: [0xcc, 0x78, 0x2c],
      earIn: [0xff, 0xc4, 0xc4],
      ossi: [0xf6, 0xbe, 0x70],
      band1: [0xf7, 0x8c, 0xb6],
      band2: [0x6c, 0xd0, 0xb4],
      band3: [0x7c, 0xc0, 0xf0],
    },
    patches: ['patch1', 'patch2'],
    gap: { body: 0.36, neck: 0.3, neckTop: 0.2, face: 0.14, leg: 0.17 },
    line: 0.068,
    reach: 0.6,
    round: 0.11,
    jag: 0,
    points: 0,
    cuffs: ['band1'],
    collar: ['band1', 'band2'],
    ossicone: [],
    tassel: ['tuft'],
  },
  // Fiesta — the alebrije: Masai-style jagged star-edged patches in fuchsia, turquoise and marigold on a pale lilac ground, a
  // fuchsia mane, banded ossicones, striped cuffs, a banded collar and a multicolour tassel
  C: {
    colors: {
      ground: [0xf2, 0xe7, 0xf8],
      patch1: [0xe4, 0x2e, 0x8a],
      patch2: [0x12, 0xb0, 0xac],
      patch3: [0xf6, 0x9e, 0x16],
      face: [0xfa, 0xf1, 0xf6],
      belly: [0xf8, 0xf2, 0xfb],
      hoof: [0x3c, 0x22, 0x5a],
      tuft: [0x5c, 0x2c, 0x8e],
      mane: [0xd4, 0x26, 0x80],
      earIn: [0xff, 0xd8, 0x88],
      ossi: [0xf6, 0x9e, 0x16],
      band1: [0x12, 0xb0, 0xac],
      band2: [0xe4, 0x2e, 0x8a],
      band3: [0xf6, 0x9e, 0x16],
    },
    patches: ['patch1', 'patch2', 'patch3'],
    gap: { body: 0.27, neck: 0.24, neckTop: 0.16, face: 0.12, leg: 0.15 },
    line: 0.1,
    reach: 0.64,
    round: 0.02,
    jag: 0.45,
    points: 6,
    cuffs: ['band2', 'band1', 'band3'],
    collar: ['band1', 'band2', 'band3'],
    ossicone: ['band1', 'band2'],
    tassel: ['band2', 'band1', 'band3', 'tuft'],
  },
}
let COAT: Coat = COATS.A
/** the seeds' gaps on a smaller stage: × the square root of its size (the calf's patches a little closer than the
 * adult's, so it has fewer of them rather than the adult's count shrunk into slivers; the line stays tile rows) */
let GAP_K = 1

/** The head's rest centre for a stage and its size against the adulta's (the page frames its close-ups on them; no
 * build needed). */
export function restHead(stage: JirafaStage): { c: V3; k: number } {
  configure(stage)
  return { c: [HEAD_C[0], HEAD_C[1], HEAD_C[2]], k: HEAD_K / ADULTA.head }
}

/** the paper for a coat (the page builds its material from it) */
export const jirafaPaper = (coat: JirafaCoat, tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => COATS[coat].colors[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})
export const coatColor = (coat: JirafaCoat, r: Region): Rgb => COATS[coat].colors[r]

/** A patch's seed on the surface: where it sits, its gap, its colour, and the frame its star edge turns in. */
interface Seed {
  p: V3
  n: V3
  u: V3
  v: V3
  gap: number
  /** the zone's fade where the seed sits: its patch's reach shrinks with it */
  fade: number
  color: Region
  phase: number
}

/** The seeds in a hash grid, for the nearest three to a point. */
class SeedGrid {
  readonly cell = 0.3
  private map = new Map<string, number[]>()
  constructor(readonly seeds: Seed[]) {
    seeds.forEach((s, i) => {
      const key = this.key(s.p)
      const list = this.map.get(key) ?? []
      list.push(i)
      this.map.set(key, list)
    })
  }
  private key(p: V3) {
    return `${Math.floor(p[0] / this.cell)},${Math.floor(p[1] / this.cell)},${Math.floor(p[2] / this.cell)}`
  }
  /** the nearest seed's index and the nearest three distances (Infinity past the searched cells) */
  nearest3(p: V3): [number, number, number, number] {
    const i0 = Math.floor(p[0] / this.cell)
    const j0 = Math.floor(p[1] / this.cell)
    const k0 = Math.floor(p[2] / this.cell)
    let b = -1
    let d1 = Infinity
    let d2 = Infinity
    let d3 = Infinity
    for (let i = i0 - 1; i <= i0 + 1; i++)
      for (let j = j0 - 1; j <= j0 + 1; j++)
        for (let k = k0 - 1; k <= k0 + 1; k++) {
          const list = this.map.get(`${i},${j},${k}`)
          if (!list) continue
          for (const s of list) {
            const d = dist3(p, this.seeds[s]!.p)
            if (d < d1) {
              d3 = d2
              d2 = d1
              d1 = d
              b = s
            } else if (d < d2) {
              d3 = d2
              d2 = d
            } else if (d < d3) d3 = d
          }
        }
    return [b, d1, d2, d3]
  }
  /** seeds within r of p */
  near(p: V3, r: number): number[] {
    const out: number[] = []
    const n = Math.ceil(r / this.cell)
    const i0 = Math.floor(p[0] / this.cell)
    const j0 = Math.floor(p[1] / this.cell)
    const k0 = Math.floor(p[2] / this.cell)
    for (let i = i0 - n; i <= i0 + n; i++)
      for (let j = j0 - n; j <= j0 + n; j++)
        for (let k = k0 - n; k <= k0 + n; k++) for (const s of this.map.get(`${i},${j},${k}`) ?? []) if (dist3(p, this.seeds[s]!.p) < r) out.push(s)
    return out
  }
}

/** where a part of the coat is (for the seeds' gap and the patches' fading) */
type Zone = 'body' | 'neck' | 'face' | 'leg' | 'none'
const BODY_PARTS = new Set(['torso', 'belly', 'brisket', 'withers', 'rump'])
const HEAD_PARTS = new Set(['cranium', 'brow', 'cheek', 'muzzle', 'stop', 'chin'])
/** the head's patches stay behind this (head-local x) and above this (y), and this far (× the eye's radius) off the eyes */
const FACE_PATCH = { x: 0.09, y: -0.03, eye: 1.55 }
/** the belly: from this downward facing (the plain field's normal y), the patches fade and the paler belly shows */
const BELLY_FACE: [number, number] = [-0.35, -0.7]

/** the coat's context at p: its zone, the seed gap there and how much a patch may reach (0 … 1: faded out) */
interface CoatCtx {
  zone: Zone
  gap: number
  fade: number
}

function coatAt(name: string, p: V3, eyes: EyeSpec[], eyeScale: number, ny: () => number, seeding = false): CoatCtx {
  const G = { body: COAT.gap.body * GAP_K, neck: COAT.gap.neck * GAP_K, neckTop: COAT.gap.neckTop * GAP_K, face: COAT.gap.face * GAP_K, leg: COAT.gap.leg * GAP_K }
  if (BODY_PARTS.has(name)) {
    const k = smooth(BELLY_FACE[1], BELLY_FACE[0], ny())
    return { zone: 'body', gap: G.body, fade: k }
  }
  if (name === 'neck') {
    const s = Math.min(1, Math.max(0, neckS(p)))
    return { zone: 'neck', gap: G.neck + (G.neckTop - G.neck) * smooth(0.15, 0.95, s), fade: 1 }
  }
  if (HEAD_PARTS.has(name)) {
    const l = hlocal(p)
    // seeds only on the back of the head; a patch reaching forward from one keeps its round edge (a hard edge here cut
    // it into single stray tiles)
    if (seeding && (l[0] > FACE_PATCH.x || l[1] < FACE_PATCH.y)) return { zone: 'none', gap: G.face, fade: 0 }
    for (const e of eyes) if (dist3(p, e.p) < 0.058 * eyeScale * FACE_PATCH.eye) return { zone: 'none', gap: G.face, fade: 0 }
    return { zone: 'face', gap: G.face, fade: 1 }
  }
  const leg = /^(leg|thigh|arm)(FL|FR|BL|BR)$/.exec(name)
  if (leg) {
    // fading out toward the knee or the hock: plain cream below
    const ky = kneeY(leg[2] as LegKey)
    const fade = smooth(ky + L(0.02), ky + L(0.34), p[1])
    const upper = name.startsWith('thigh') || name.startsWith('arm')
    return { zone: 'leg', gap: upper ? (G.leg + G.body) / 2 : G.leg, fade }
  }
  return { zone: 'none', gap: G.body, fade: 0 }
}

/** Seeds for the patches: a seeded Poisson scatter over the body's mesh with a minimum gap per zone (absolute units),
 * colours dealt so each seed takes the colour its near neighbours have least. */
function placeSeeds(geo: THREE.BufferGeometry, parts: Part[], plain: Field, eyes: EyeSpec[], eyeScale: number, coat: JirafaCoat): Seed[] {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const rand = seeded(coat === 'A' ? 101 : coat === 'B' ? 202 : 303)
  const order: number[] = []
  for (let i = 0; i < pos.count; i += 7) order.push(i)
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[order[i], order[j]] = [order[j]!, order[i]!]
  }
  const seeds: Seed[] = []
  const grid = new Map<string, number[]>()
  const cell = 0.2
  const key = (p: V3, di = 0, dj = 0, dk = 0) => `${Math.floor(p[0] / cell) + di},${Math.floor(p[1] / cell) + dj},${Math.floor(p[2] / cell) + dk}`
  for (const v of order) {
    const p: V3 = [pos.getX(v), pos.getY(v), pos.getZ(v)]
    const part = nearestPart(parts, p)
    if (!part) continue
    const ctx = coatAt(part.name, p, eyes, eyeScale, () => gradient(plain, ...p)[1], true)
    if (ctx.zone === 'none' || ctx.fade < 0.35) continue
    let ok = true
    search: for (let di = -2; di <= 2; di++)
      for (let dj = -2; dj <= 2; dj++)
        for (let dk = -2; dk <= 2; dk++)
          for (const s of grid.get(key(p, di, dj, dk)) ?? []) {
            const q = seeds[s]!
            if (dist3(p, q.p) < (q.gap + ctx.gap) / 2) {
              ok = false
              break search
            }
          }
    if (!ok) continue
    const n = gradient(plain, ...p)
    const u = norm(Math.abs(n[1]) < 0.9 ? tangent([0, 1, 0], n) : tangent([1, 0, 0], n))
    seeds.push({ p, n, u, v: cross(n, u), gap: ctx.gap, fade: ctx.fade, color: COAT.patches[0]!, phase: rand() * Math.PI * 2 })
    const k = key(p)
    grid.set(k, [...(grid.get(k) ?? []), seeds.length - 1])
  }
  // colours: each seed the one its neighbours (within 1.6 gaps) use least, ties broken by a hash
  const sg = new SeedGrid(seeds)
  seeds.forEach((s, i) => {
    const count = new Map<Region, number>(COAT.patches.map((r) => [r, 0]))
    for (const j of sg.near(s.p, s.gap * 1.6)) if (j < i) count.set(seeds[j]!.color, (count.get(seeds[j]!.color) ?? 0) + 1)
    let best = COAT.patches[0]!
    let bc = Infinity
    COAT.patches.forEach((r, ri) => {
      const c = count.get(r)! + hash(i, ri, 3, 9) * 0.5
      if (c < bc) {
        bc = c
        best = r
      }
    })
    s.color = best
  })
  return seeds
}

function nearestPart(parts: Part[], p: V3, max = VOX * 3): Part | null {
  let best = max
  let part: Part | null = null
  for (const q of parts) {
    if (dist3(p, q.bc) - q.br > best) continue
    const d = q.dist(...p)
    if (d < best) {
      best = d
      part = q
    }
  }
  return part
}

/** The patch at p (its seed) or null: inside the seed's Voronoi cell by more than the cream line, within its reach,
 * corners rounded; a star edge (C) turns the line thinner and the reach longer at its points. */
function patchAt(grid: SeedGrid, p: V3, fade: number): Seed | null {
  const [b, d1, d2, d3] = grid.nearest3(p)
  if (b < 0) return null
  const s = grid.seeds[b]!
  // the seed's own fade sets the patch's size (a hard zone edge would cut slivers); the point's only trims the belly
  let reach = s.gap * COAT.reach * s.fade * Math.min(1, 0.4 + fade)
  if (reach < PATCH_MIN) return null
  let line = COAT.line
  if (COAT.jag > 0) {
    const q = sub(p, s.p)
    const c = Math.cos(COAT.points * Math.atan2(dot(q, s.v), dot(q, s.u)) + s.phase)
    reach *= 1 + 0.22 * COAT.jag * c
    line *= 1 - COAT.jag * c
  }
  if (d1 > reach) return null
  const g = COAT.round > 0 ? smin(d2 - d1, d3 - d1, COAT.round) : Math.min(d2 - d1, d3 - d1)
  return g > line ? s : null
}

/** no patch smaller than this reach (world): about two tiles either side of its seed */
const PATCH_MIN = 0.05

/** A banded row index: which of `bands` (two tile rows each) covers row `row` counted from `from` (null: none). */
function bandAt(bands: Region[], row: number, from: number): Region | null {
  const i = Math.floor((row - from) / 2)
  return i >= 0 && i < bands.length ? bands[i]! : null
}
const rowOf = (y: number) => Math.floor(y / TILE_H + 1e-6)

/** the collar's first row: a third of the way up the neck, on its axis */
let COLLAR_ROW = 0

function regionOf(name: string, info: PartInfo, p: V3, ctx: () => CoatCtx, grid: SeedGrid, ny: () => number): Region {
  const [, y] = p
  const row = rowOf(y)
  if (isLegName(name) || name === 'hoof') {
    if (y < HOOF.top) return 'hoof'
    const cuff = bandAt(COAT.cuffs, row, rowOf(HOOF.top) + 1)
    if (cuff && name.startsWith('leg')) return cuff
  }
  if (name === 'earL' || name === 'earR') {
    const e = EARS[name === 'earL' ? 0 : 1]
    // the cup's hollow pale; the back and the rim the face's colour
    if (dist3(p, e.cup.bc) - e.cup.br < 0.02 && e.cup.dist(...p) < 0.012 && info.t > 0.12) return 'earIn'
    return 'face'
  }
  if (name === 'ossiL' || name === 'ossiR' || name === 'knob') {
    const o = OSSICONES[name === 'ossiR' ? 1 : name === 'ossiL' ? 0 : dist3(p, OSSICONES[0]!.tip) < dist3(p, OSSICONES[1]!.tip) ? 0 : 1]!
    const top = rowOf(o.tip[1] + 0.018)
    if (row >= top - 2) return 'tuft'
    const skinRow = rowOf(o.skin[1]) + 1
    const band = bandAt(COAT.ossicone, row, skinRow)
    if (band && row < top - 2) return band
    return row < skinRow ? 'face' : 'ossi'
  }
  if (name === 'mane') return 'mane'
  if (name === 'tail') return y < TAIL_PTS[3]![1] + L(0.07) ? 'tuft' : 'ground'
  const c = ctx()
  if (name === 'neck' && COAT.collar.length) {
    const band = bandAt(COAT.collar, row, COLLAR_ROW)
    if (band && neckS(p) > 0.12) return band
  }
  if (c.zone !== 'none' && c.fade > 0) {
    const s = patchAt(grid, p, c.fade)
    if (s) return s.color
  }
  if (HEAD_PARTS.has(name)) return 'face'
  if (BODY_PARTS.has(name) && ny() < -0.55) return 'belly'
  return 'ground'
}
const isLegName = (n: string) => /^(leg|thigh|arm)/.test(n)

function paint(parts: Part[], plain: Field, min: V3, dims: V3, grid: SeedGrid, eyes: EyeSpec[], eyeScale: number): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        const part = nearestPart(parts, p)
        if (!part) continue
        part.info(...p, info)
        let nyc: number | null = null
        const ny = () => (nyc ??= gradient(plain, ...p)[1])
        let cc: CoatCtx | null = null
        const ctx = () => (cc ??= coatAt(part.name, p, eyes, eyeScale, ny))
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(part.name, info, p, ctx, grid, ny))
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
/** root · neck (base, middle, top) · head · ears · tail (root, middle) · upper legs · lower legs · jaw */
export const BONES = ['root', 'neck0', 'neck1', 'neck2', 'head', 'earL', 'earR', 'tail0', 'tail1', 'upFL', 'upFR', 'upBL', 'upBR', 'lowFL', 'lowFR', 'lowBL', 'lowBR', 'jaw'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 3, 4, 4, 0, 7, 0, 0, 0, 0, 9, 10, 11, 12, 4]
export const NECK_BONES = [1, 2, 3]
export const HEAD_BONE = 4
export const EAR_BONES = [5, 6]
export const TAIL_BONES = [7, 8]
export const JAW_BONE = 17
/** the neck's bones sit at these shares of its length */
const NECK_AT = [0, 0.34, 0.67]

/** skinning groups: parts that move together */
const GROUP_OF: Record<string, number> = {
  torso: 0,
  belly: 0,
  brisket: 0,
  withers: 0,
  rump: 0,
  neck: 1,
  mane: 1,
  cranium: 2,
  brow: 2,
  cheek: 2,
  muzzle: 2,
  stop: 2,
  chin: 2,
  ossiL: 2,
  ossiR: 2,
  earL: 3,
  earR: 4,
  tail: 5,
  ...Object.fromEntries(LEGS.flatMap((k, i) => [[`leg${k}`, 6 + i] as const, [`thigh${k}`, 6 + i] as const, [`arm${k}`, 6 + i] as const])),
}
const GROUPS = 10
/** the skin's softness between groups (the layout's; × SIZE) */
const SKIN_TAU = 0.03
/** the neck takes over from the body across these shares of its length (a broad ramp, so it bends at its base
 * without creasing the withers) */
const NECK_RAMP: [number, number] = [-0.04, 0.24]

function pivotsNow(jawHinge: V3): V3[] {
  return [
    [0, 0, 0],
    ...NECK_AT.map((s) => add(NECK_BASE, NECK_DIR, s * NECK_LEN)),
    NECK_PTS[3]!,
    EARS[0].base,
    EARS[1].base,
    TAIL_PTS[0]!,
    TAIL_PTS[2]!,
    ...LEGS.map((k): V3 => [L(HIP[k[0] as 'F' | 'B'][0]), Y(HIP[k[0] as 'F' | 'B'][1]), LEG_Z * legSide(k)]),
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
    // the body and the neck as one trunk, split by how far up the neck the point is
    const s = neckS(p)
    const trunk = (e[0]! + e[1]!) / sum
    const nk = smooth(NECK_RAMP[0], NECK_RAMP[1], s) * (e[1]! > 1e-3 || s > NECK_RAMP[1] ? 1 : 0)
    w[0] = trunk * (1 - nk)
    const n1 = smooth(NECK_AT[1]! - 0.1, NECK_AT[1]! + 0.1, s)
    const n2 = smooth(NECK_AT[2]! - 0.1, NECK_AT[2]! + 0.1, s)
    w[1] = trunk * nk * (1 - n1)
    w[2] = trunk * nk * (n1 - n2)
    w[3] = trunk * nk * n2
    w[HEAD_BONE] = e[2]! / sum
    w[5] = e[3]! / sum
    w[6] = e[4]! / sum
    // the tail: its root bone above its middle, the lower bone below
    const tl = smooth(TAIL_PTS[2]![1] + L(0.08), TAIL_PTS[2]![1] - L(0.08), p[1])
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
/** the socket: a round crater round the eye, the rim just proud of its lip (the venado's) */
const SOCKET = { out: -0.0045, r: 0.0588, k: 0.008 }
/** where the eyes sit: rays from inside the head out to its sides, high and back, turned forward (world) just enough
 * that both show head-on over the narrow face */
const EYE_FROM: V3 = [-0.04, 0.0, 0]
const EYE_DIR: V3 = [0.6, 0.02, 1]
/** how far the eye's facing turns from the skull's normal toward EYE_DIR */
const EYE_TURN = 0.6
/**
 * The mouth (head-local), the llama's: ONE family of rays round the muzzle's lower front from its middle (at head-local x
 * `x`, height MUZZLE_END's) and back along each side to a corner `side` behind, `run` per radian of the sweep; `el`
 * each ray's angle below level at the front, along the side and at the corner; `r` the groove's radius there. Low
 * and long under the muzzle, as a giraffe's is.
 */
const MOUTH = { front: 0.085, side: 0.15, run: 0.09, el: [-0.3, -0.34, -0.28] as V3, r: [0.0068, 0.0085, 0.007] as V3, steps: 40 }
const MOUTH_STEPS = 72
const MOUTH_SMOOTH = 40
/** the mouth's ink line: the amount added to the distance from it (see tileMaterial's `line`) */
const MOUTH_LINE = { side: -0.0042, front: -0.004 }
/** the groove and the upper lip's bead: soft bell profiles across the line (see the llama's GROOVE) */
const GROOVE = { wide: 1.7, depth: 0.32, ends: 0.12, ink: 0.25, lip: 2.4, bead: { w: 1.3, h: 0.24 }, lipSides: [0.35, 0.95] as [number, number] }
/** The ink: the mouth line's dark core and warm edge; inside the open mouth (the slit's walls, by depth) a dark rim, a
 * warm maroon, then dark toward the throat (drawn flat after the lights on the page). */
export const MOUTH_INK: Ink = [
  { below: 0.0012, color: [0x5e, 0x36, 0x28] },
  { below: -0.0012, color: [0x26, 0x12, 0x0c] },
  { below: -0.009, color: [0x6a, 0x1c, 0x2a] },
  { below: -0.03, color: [0x2c, 0x06, 0x10] },
]
/** The slit (the llama's, see SLIT in ../llama/llama.ts): a thin slab through the muzzle along the mouth line, its
 * mid-surface the line's own head-local height, right through from side to side in front of the corners; `h` its
 * half-height at the lips (≥ 1.5 mesher cells: set in configureFace), narrowing to `corner` × that at the corners,
 * growing `grow` per unit in (the roof rises; the floor stays level with the lower lip) up to `hMax` × h, rounded by
 * `k` × h */
const SLIT = { corner: 0.8, taper: 0.07, grow: 0.3, hMax: 2.2, k: 1.3, cells: 1.9 }
const SLIT_INK = 1.1
/** how round the lips' rims are where the slit breaks out (world): over a mesher cell, so the lips don't mesh as a
 * staircase (the slit runs at ~45° to the grid on the pitched head) */
const SLIT_ROUND = 0.017
/** the jaw's share of the head's weight: a step across the slit's mid-surface (half-width `ramp` at the slit, widening
 * to `rampBack` behind the corners), fading out behind the corners over `fade` (head-local x before / after them) */
const JAW = { ramp: 0.004, rampBack: 0.06, fade: [-0.065, 0.055] as [number, number] }
/** the jaw's hinge: just behind the mouth's corners, a little above the slit (hinged in front of them, the shut turn
 * opened the mouth behind the hinge into a torn notch at each corner) */
const JAW_HINGE_AT = { back: 0.03, up: 0.03 }
/** The nostrils: slanted slit-commas high on the muzzle's front (the llama's), inked */
const NOSTRIL = { at: [0.5, 0.62, 0.5] as V3, len: 0.036, curl: 0.22, steps: 10, w: [-0.0058, -0.0007] as [number, number], r: [0.004, 0.0016] as [number, number], deep: 0.0014 }
const NOSTRIL_SHADE = { dark: 0.45, depth: 0.004 }

/** Eyes, nostrils and mouth, placed on the plain body field `f`; `carve` cuts them in, `inkAt`, `lineAt` and
 * `shadeAt` colour them, `jawShare` weighs the jaw. */
function face(f: Field, eyeScale: number) {
  const E = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const dir = norm([EYE_DIR[0], EYE_DIR[1], EYE_DIR[2] * side])
    const hit = hitSurface(f, hat(EYE_FROM), dir)
    // facing between the skull's side and the ray (turned forward): both eyes show head-on, and the socket cuts a
    // clean round crater instead of a slanting brow over the nose side
    const n = norm(add(mul(hit.n, 1 - EYE_TURN), dir, EYE_TURN))
    return { p: add(hit.p, n, -EYE_SINK * E), n, up: [0, 1, 0], fwd: norm([1, -0.25, 0]) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET.out) * E), r: SOCKET.r * E }))

  const MUZZLE_END: V3 = [MUZZLE_X1 - 0.12, -0.05, 0]
  const up = hdir([0, 1, 0])
  const nostrils: Part[] = []
  const nostrilLines: { pts: V3[]; normals: V3[]; taper: (t: number) => number }[] = []
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, hat(MUZZLE_END), hdir(norm([NOSTRIL.at[0], NOSTRIL.at[1], NOSTRIL.at[2] * side])))
    const along = norm(tangent(add(up, [0, 0, side], 0.85), n))
    const across = cross(n, along)
    const pts: V3[] = []
    for (let i = 0; i <= NOSTRIL.steps; i++) {
      const t = i / NOSTRIL.steps
      const len = NOSTRIL.len * (HEAD_K / 0.92)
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

  // the mouth: one groove round the muzzle's lower front and back along its sides (see MOUTH)
  const M = MOUTH
  const mx = MUZZLE_X1 - M.front
  const sweep = Math.PI / 2 + M.side / M.run
  const rough: { p: V3; r: number }[] = []
  for (let i = 0; i <= M.steps; i++) {
    const u = (2 * i) / M.steps - 1
    const side = u < 0 ? -1 : 1
    const psi = Math.abs(u) * sweep
    const yaw = Math.min(psi, Math.PI / 2)
    const back = Math.max(0, psi - Math.PI / 2) * M.run
    const k = back / M.side
    const el = M.el[0] + (M.el[1] - M.el[0]) * smooth(0.6, 1.0, psi / (Math.PI / 2)) + (M.el[2] - M.el[1]) * smooth(0.35, 1, k)
    const r = M.r[0] + (M.r[1] - M.r[0]) * smooth(0.5, 1.0, psi / (Math.PI / 2)) + (M.r[2] - M.r[1]) * smooth(0.5, 1, k)
    const d = hdir([Math.cos(yaw) * Math.cos(el), Math.sin(el), Math.sin(yaw) * Math.cos(el) * side])
    const { p } = hitSurface(f, hat([mx - back, MUZZLE_END[1], 0]), d, 0.6)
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
  const frontX = Math.max(...lineLocal.map((q) => q[0]))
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
  // the hinge just behind the corners, a little above the slit
  const hx = cornerX - JAW_HINGE_AT.back
  const jawHinge = hat([hx, slitY(hx, 0.08) + JAW_HINGE_AT.up, 0])
  // the jaw's rest slide up (world), so the lips press shut all along: the slit's whole gap (a turn would close it
  // only far from the hinge; the long side runs stayed open)
  const jawLift = 2 * slitH * HEAD_K

  const mouthTaper = (t: number) => {
    const m = Math.abs(t - 0.5) * 2
    return MOUTH_LINE.side + (MOUTH_LINE.front - MOUTH_LINE.side) * (1 - smooth(0.12, 0.34, m)) + 0.004 * smooth(0.94, 1, m)
  }
  const inkLines = [{ pts: line, normals, taper: mouthTaper }, ...nostrilLines]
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
/** the share of sampled flaps kept, per bone (BONES order): a sparse fringe on the back, the neck and the tail, a
 * few on the back of the head and the ears, the upper legs nearly clean, none below the knees */
const FLAP_KEEP = [0.12, 0.1, 0.1, 0.1, 0.05, 0.08, 0.08, 0.3, 0.3, 0.03, 0.03, 0.03, 0.03, 0, 0, 0, 0, 0]
const NO_FLAPS = new Set<Region>(['hoof', 'face', 'belly', 'earIn', 'tuft', 'band1', 'band2', 'band3', 'mane', 'ossi'])

function bodyFlaps(body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[]): Flap[][] {
  const toward = norm([-1, -0.45, 0])
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => dist3(p, a.p) < a.r)) return null
      // none on the face (in front of the ears)
      const hl = hlocal(p)
      if (hl[0] > -0.14 && Math.hypot(...hl) < 0.8) return null
      const r = regionAt(tiles, p)
      if (NO_FLAPS.has(r)) return null
      const b = dominant(weights(p))
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? COAT.colors[r] : null
    },
    (p) => {
      const b = dominant(weights(p))
      if (b === 5 || b === 6) return EARS[b - 5]!.dir
      if (NECK_BONES.includes(b)) return mul(NECK_DIR, -1)
      return TAIL_BONES.includes(b) || b >= 9 ? [0, -1, 0] : toward
    },
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const w = weights(f.p)
    const b = dominant(w)
    if (w[b]! < FLAP_SHARED) continue
    // the belly's underside: a clean edge between the legs
    if (b === 0 && f.n[1] < -0.5) continue
    if (b === HEAD_BONE || EAR_BONES.includes(b)) {
      f.scale *= 0.6
      f.lift *= 0.5
    } else if (f.n[1] > 0.6) {
      f.scale *= 0.7
      f.lift *= 0.5
    }
    out[b]!.push(f)
  }
  return out
}

/** the tail's tassel: flat crepe ribbons hanging from the tail's end in a loose bunch down to about the hocks */
const TASSEL = { n: 30, r: 0.02, flare: 0.14, lift: 0.08 }

function paperCards(): Flap[][] {
  const out: Flap[][] = BONES.map(() => [])
  const rand = seeded(29)
  const end = TAIL_PTS[3]!
  for (let i = 0; i < TASSEL.n; i++) {
    const a = ((i + 0.5 * rand()) / TASSEL.n) * Math.PI * 2 * 3
    const radial: V3 = [Math.cos(a), 0, Math.sin(a)]
    const ring = L(TASSEL.r) * (0.4 + 0.6 * rand())
    const color = COAT.colors[COAT.tassel[i % COAT.tassel.length]!]
    out[TAIL_BONES[1]!]!.push({
      p: add(add(end, radial, ring), [0, 1, 0], L(0.03 - 0.06 * rand())),
      n: norm(add(radial, [-0.3, 0, 0], 0.5)),
      dir: norm(add([0, -1, 0], radial, TASSEL.flare)),
      lift: TASSEL.lift * (0.4 + rand()),
      color: tint(color, 0.9 + rand() * 0.15),
      scale: 0.8 + rand() * 0.35,
    })
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
/** Where the eat and drink clips reach, found by forward kinematics on the rig (see fitClips). */
export interface ClipFit {
  /** the eat clip's reach into the branch: the neck's bends and the nod; the branch's leaves round the mouth's front */
  eat: { neck: [number, number, number]; nod: number; branch: V3; toward: V3 }
  /** the drink: the body pitched about the hind hips, the fore legs splayed (rad) with their knees bent and their hips
   * swung to keep the hooves on the ground; the neck's bends and the nod bringing the mouth to the puddle */
  drink: { pitch: number; splay: number; knee: number; hipF: number; neck: [number, number, number]; nod: number; puddle: V3 }
}

export interface Jirafa {
  /** the whole body, skinned to BONES; `ink` (the mouth's walls), `inkLine` (the mouth, the nostrils), `shade` and
   * `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  eyeScale: number
  flaps: Flap[][]
  cards: Flap[][]
  /** each bone's pivot, rest pose */
  pivots: V3[]
  /** the jaw bone's rest offset from the head bone: slid up so the lips press shut */
  jawRest: V3
  /** the body's pitch pivot (the hind hips) */
  pitchAt: V3
  fit: ClipFit
  stage: JirafaStage
  coat: JirafaCoat
  /** the stage's size (× the adulta's layout) and the model's height (its ossicone tips) */
  size: number
  height: number
}

function bounds(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts) {
    // (a leg's bounding sphere is as wide as it is tall: its box is its points' and its hoof's)
    const box: [V3, V3] = isLeg(p) ? legBox(p.name.slice(3) as LegKey) : [sub(p.bc, [p.br, p.br, p.br]), add(p.bc, [p.br, p.br, p.br])]
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, box[0][i]! - pad)
      max[i] = Math.max(max[i]!, box[1][i]! + pad)
    }
  }
  min[1] = Math.max(min[1]!, -0.02)
  min[2] = Math.max(min[2]!, L(-0.42))
  max[2] = Math.min(max[2]!, L(0.42))
  return { min, max }
}

/** the neck's tiles hold the side plane (so its rows, the collar's included, run level round it), the belly's sides
 * too; round the ink features each tile keeps the plane the uncarved face faces (the grooves never flip it) */
const NECK_BIAS = 0.25
const BELLY_BIAS = 0.25
const FEATURE_HOLD = { k: 0.9, near: 0.012, fade: 0.03 }
const FACE_BIAS = 0.3

/** `stage` the age (its shape and size), `coat` the colours; `simplify`: null keeps the mesher's full grid (?mesh=full). */
export function buildJirafa(stage: JirafaStage, coat: JirafaCoat, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Jirafa {
  configure(stage)
  COAT = COATS[coat]
  GAP_K = Math.sqrt(SIZE)
  const eyeScale = L(S.eye)
  const core = coreParts()
  const legs = LEGS.map(legPart)
  const field0 = jirafaField([...core, ...legs])
  OSSICONES = [ossiconePart(field0, 1), ossiconePart(field0, -1)]
  maneLine(field0)
  const mane = tube('mane', MANE_PTS, MANE_RADII, L(0.014))
  const parts = [...core, ...OSSICONES.map((o) => o.part), mane, ...legs]
  const plain = jirafaField(parts)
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
    bias[i * 3 + 2] = NECK_BIAS * neckW + BELLY_BIAS * w[0]! * smooth(Y(1.5), Y(1.42), p[1])
    const hw = w[HEAD_BONE]! + w[JAW_BONE]!
    if (hw > 0.02) {
      // the face keeps each tile on the plane the uncarved face faces, firmly round the ink lines
      const g = gradient(plain, ...p)
      const a = [Math.abs(g[0]), Math.abs(g[1]), Math.abs(g[2])]
      const top = a[0]! >= a[1]! && a[0]! >= a[2]! ? 0 : a[1]! >= a[2]! ? 1 : 2
      const off = inkLine.subarray(i * 4, i * 4 + 3)
      const nearInk = 1 - smooth(FEATURE_HOLD.near, FEATURE_HOLD.near + FEATURE_HOLD.fade, Math.hypot(off[0]!, off[1]!, off[2]!))
      bias[i * 3 + top] = bias[i * 3 + top]! + hw * (FACE_BIAS + FEATURE_HOLD.k * nearInk)
    }
    const line = inkLine.subarray(i * 4, i * 4 + 3)
    const jw = w[JAW_BONE]!
    // pinned: right on an ink line, and the lips' rim where the jaw's skin hands over to the head's
    lock[i] = Math.hypot(line[0]!, line[1]!, line[2]!) < LINE_KEEP || (jw > 0.02 && jw < 0.98 && slit(p) > -0.004) ? 1 : 0
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  addSkin(body, weights)
  // the collar a third of the way up the neck (on its axis), on a row boundary
  COLLAR_ROW = rowOf(add(NECK_BASE, NECK_DIR, 0.3 * NECK_LEN)[1])
  const seeds = placeSeeds(body, parts, plain, eyes, eyeScale, coat)
  const grid = new SeedGrid(seeds)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(parts, plain, b.min, dims, grid, eyes, eyeScale)
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), ...mouth.map((p) => ({ p, r: L(0.05) }))]
  const flaps = bodyFlaps(body, tiles, flapSettings, weights, avoid)
  const pivots = pivotsNow(jawHinge)
  const pitchAt: V3 = [pivots[11]![0], pivots[11]![1], 0]
  const jawRest = add(sub(pivots[JAW_BONE]!, pivots[HEAD_BONE]!), HEAD_AXES[1], jawLift)
  const fit = fitClips(pivots, pitchAt, jawRest, lips)
  return {
    body: simplify ? simplifyMesh(body, simplify, lock) : body,
    tiles,
    eyes,
    eyeScale,
    flaps,
    cards: paperCards(),
    pivots,
    jawRest,
    pitchAt,
    fit,
    stage,
    coat,
    size: SIZE,
    height: Math.max(...OSSICONES.map((o) => o.tip[1])) + OSSICONE.knob * (HEAD_K / 0.92) * S.ossicone.r,
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface JirafaPose {
  /** whole-body bob (world), breath (a tiny swell), pitch (rad, + = nose up, about the hind hips) and roll */
  bob: number
  breath: number
  pitch: number
  roll: number
  /** the neck's three bones (rad, + = back and up), the head's nod (+ = muzzle up) and turn (+ = toward its left) */
  neck: [number, number, number]
  nod: number
  headYaw: number
  /** per ear [left, right]: swing back (rad) and droop (rad, + = the tip down) */
  earBack: [number, number]
  earDroop: [number, number]
  /** tail: swing to the side, lift back (rad), and the lower half's own swing */
  tailSwing: number
  tailLift: number
  tailTip: number
  /** per leg FL, FR, BL, BR: hip swing (+ = forward), knee bend (+ = hoof back; a hind hock flexes with −) and splay
   * (rad, + = the hoof outward) */
  hip: [number, number, number, number]
  knee: [number, number, number, number]
  splay: [number, number, number, number]
  /** the jaw: open (rad) and a sideways grind (rad) */
  jaw: number
  jawSide: number
}

export const FROZEN: JirafaPose = {
  bob: 0,
  breath: 1,
  pitch: 0,
  roll: 0,
  neck: [0, 0, 0],
  nod: 0,
  headYaw: 0,
  earBack: [0, 0],
  earDroop: [0, 0],
  tailSwing: 0,
  tailLift: 0,
  tailTip: 0,
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
  splay: [0, 0, 0, 0],
  jaw: 0,
  jawSide: 0,
}

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Object3D[], pose: JirafaPose, model: Pick<Jirafa, 'jawRest' | 'pitchAt'>) {
  const [root, n0, n1, n2, head, earL, earR, tail0, tail1] = bones as [THREE.Object3D, THREE.Object3D, THREE.Object3D, THREE.Object3D, THREE.Object3D, THREE.Object3D, THREE.Object3D, THREE.Object3D, THREE.Object3D]
  // pitched about the hind hips (the drink tips the body forward over its straight hind legs)
  const [cx, cy] = model.pitchAt
  const c = Math.cos(pose.pitch)
  const s = Math.sin(pose.pitch)
  root.position.set(cx - (cx * c - cy * s), cy - (cx * s + cy * c) + pose.bob, 0)
  root.rotation.set(pose.roll, 0, pose.pitch)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  // the head's turn is shared along the neck
  n0.rotation.set(0, -pose.headYaw * 0.15, pose.neck[0], 'YZX')
  n1.rotation.set(0, -pose.headYaw * 0.2, pose.neck[1], 'YZX')
  n2.rotation.set(0, -pose.headYaw * 0.25, pose.neck[2], 'YZX')
  head.rotation.set(0, -pose.headYaw * 0.4, pose.nod, 'YZX')
  // the ears stand out sideways: about y swings one back, about x tips it down
  earL.rotation.set(pose.earDroop[0], -pose.earBack[0], 0)
  earR.rotation.set(-pose.earDroop[1], pose.earBack[1], 0)
  // − about z lifts the tail back and up
  tail0.rotation.set(pose.tailSwing, 0, -pose.tailLift)
  tail1.rotation.set(pose.tailTip, 0, -pose.tailLift * 0.5)
  for (let i = 0; i < 4; i++) {
    // the splay: outward is −x for a left leg (+z), +x for a right one
    const side = i % 2 === 0 ? -1 : 1
    bones[9 + i]!.rotation.set(side * pose.splay[i]!, 0, pose.hip[i]!)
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

/** the neck's bend shared along its three bones (most at the base: the neck swings from the shoulders) */
const NECK_SHARE: [number, number, number] = [0.58, 0.26, 0.16]
const neckBend = (b: number): [number, number, number] => [b * NECK_SHARE[0], b * NECK_SHARE[1], b * NECK_SHARE[2]]
/** the eat clip's reach: the neck a little more upright, the head tipped up and forward so the muzzle points level */
const EAT_REACH = { neck: 0.12, muzzle: -0.05 }
/** the drink: the fore legs splayed and their knees bent; the mouth this high over the ground; the muzzle this steep */
const DRINK = { splay: 0.52, knee: 0.45, mouth: 0.06, muzzle: -1.35 }

/**
 * The eat and drink clips' reach, found on the rig (the same pose code the page runs): where the mouth meets the
 * branch, and for the drink the pitch that keeps the splayed fore hooves on the ground, then the neck's bend that brings
 * the lips down to the puddle.
 */
function fitClips(pivots: V3[], pitchAt: V3, jawRest: V3, lips: V3): ClipFit {
  const bones = rigOf(pivots)
  const model = { jawRest, pitchAt }
  const at = (bone: number, p: V3): V3 => {
    bones[0]!.updateMatrixWorld(true)
    const v = new THREE.Vector3(p[0] - pivots[bone]![0], p[1] - pivots[bone]![1], p[2] - pivots[bone]![2]).applyMatrix4(bones[bone]!.matrixWorld)
    return [v.x, v.y, v.z]
  }
  const restPitch = S.pitch
  // eat: the head tipped up to a level muzzle, the neck a touch more upright
  const eatNeck = neckBend(EAT_REACH.neck)
  const eatNod = EAT_REACH.muzzle - restPitch - EAT_REACH.neck
  applyPose(bones, { ...FROZEN, neck: eatNeck, nod: eatNod }, model)
  const mouth = at(HEAD_BONE, lips)
  const toward: V3 = [Math.cos(EAT_REACH.muzzle), Math.sin(EAT_REACH.muzzle), 0]
  const branch = add(mouth, toward, L(0.07))

  // drink: the fore hooves' soles (rest points on the lower legs)
  const sole = (i: number): V3 => {
    const p = legPts(LEGS[i]!)[2]!
    return [p[0] + HOOF.fwd, 0, p[2]]
  }
  const hipF = (pitch: number) => -pitch + 0.35 * DRINK.knee
  const drinkPose = (pitch: number, neck: number, nod: number): JirafaPose => ({
    ...FROZEN,
    pitch,
    neck: neckBend(neck),
    nod,
    hip: [hipF(pitch), hipF(pitch), -pitch, -pitch],
    knee: [DRINK.knee, DRINK.knee, 0, 0],
    splay: [DRINK.splay, DRINK.splay, 0, 0],
  })
  const footY = (pitch: number) => {
    applyPose(bones, drinkPose(pitch, 0, 0), model)
    return at(13, sole(0))[1]
  }
  // nose-down pitch until the splayed fore hooves are back on the ground
  let lo = -0.7
  let hi = 0
  for (let it = 0; it < 40; it++) {
    const m = (lo + hi) / 2
    if (footY(m) < 0) lo = m
    else hi = m
  }
  const pitch = (lo + hi) / 2
  // the neck's bend down until the lips reach the water, the muzzle held steep
  const lipsY = (bend: number) => {
    applyPose(bones, drinkPose(pitch, bend, DRINK.muzzle - restPitch - pitch - bend), model)
    return at(HEAD_BONE, lips)[1]
  }
  let a = -2.3
  let z = 0
  for (let it = 0; it < 40; it++) {
    const m = (a + z) / 2
    if (lipsY(m) < L(DRINK.mouth)) a = m
    else z = m
  }
  const bend = (a + z) / 2
  const nod = DRINK.muzzle - restPitch - pitch - bend
  applyPose(bones, drinkPose(pitch, bend, nod), model)
  const lp = at(HEAD_BONE, lips)
  return {
    eat: { neck: eatNeck, nod: eatNod, branch, toward },
    drink: { pitch, splay: DRINK.splay, knee: DRINK.knee, hipF: hipF(pitch), neck: neckBend(bend), nod, puddle: [lp[0] + L(0.02), 0, 0] },
  }
}

/** How much of each motion (1 = as designed, 0 = still) and the rate (× the clip's). */
export interface JirafaAmount {
  legs: number
  neck: number
  head: number
  ears: number
  tail: number
  bob: number
  rate: number
}
export const JIRAFA_AMOUNT: JirafaAmount = { legs: 1, neck: 1, head: 1, ears: 1, tail: 1, bob: 1, rate: 1 }

/** The blinks: every 3–4 s at uneven gaps with the odd double blink; quick down, a little slower up. */
const BLINKS = [0.9, 4.3, 7.6, 7.92, 11.4]
const BLINK_PERIOD = 14.2
const BLINK = { close: 0.07, hold: 0.04, open: 0.13 }
/** How shut the eyes are at time t (0 open, 1 shut), for every clip. */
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

/** one stride (s): long and slow */
const STRIDE = 1.6
/** the giraffe's pace-like walk: the fore and hind leg of the same side swing forward nearly together */
const LEG_PHASE = [0, Math.PI, 0.15, Math.PI + 0.15]

/** The walk on the spot: long slow strides on the same side together, the neck swinging forward and down as each
 * stride lands and back up (a big slow bob), the head held level against it, the tail swinging. */
export function walkPose(t: number, headYaw = 0, a: JirafaAmount = JIRAFA_AMOUNT): JirafaPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const hip = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.3 : 0.27) * Math.sin(ph + o)) as JirafaPose['hip']
  // the fore knee folds while the leg swings forward; the hind hock the other way
  const knee = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.95 : -0.75) * Math.max(0, Math.cos(ph + o)) ** 1.4) as JirafaPose['knee']
  // twice a stride: down and forward as a stride lands, back up between
  const bob2 = Math.sin(2 * ph + 0.6)
  return {
    ...FROZEN,
    bob: -a.bob * 0.016 * (1 - Math.cos(2 * ph)),
    breath: 1 + 0.006 * Math.sin((2 * Math.PI * t) / 3.8),
    // pacing rolls the body from side to side
    roll: a.bob * 0.025 * Math.sin(ph),
    neck: [a.neck * -0.08 * bob2, a.neck * -0.05 * bob2, a.neck * -0.02 * bob2],
    nod: a.head * 0.11 * bob2,
    headYaw: headYaw + a.head * 0.05 * Math.sin(ph),
    earBack: [a.ears * (0.1 + 0.08 * Math.sin(2 * ph - 0.8)), a.ears * (0.1 + 0.08 * Math.sin(2 * ph - 0.5))],
    earDroop: [a.ears * 0.06 * Math.sin(2 * ph - 1.2), a.ears * 0.06 * Math.sin(2 * ph - 0.9)],
    tailSwing: a.tail * 0.2 * Math.sin(ph + 0.9),
    tailTip: a.tail * 0.25 * Math.sin(ph + 0.2),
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

/** one idle loop (s) */
const IDLE = 8
/** Standing: a slow sway of the neck, the head looking about, the ears flicking one at a time, a tail swish, a slow
 * chew (the jaw working a little, grinding sideways). */
export function idlePose(t: number, headYaw = 0, a: JirafaAmount = JIRAFA_AMOUNT): JirafaPose {
  const u = (t * a.rate) % IDLE
  const sway = Math.sin((2 * Math.PI * t) / 5.3)
  const look = keyed(
    [
      [0, 0],
      [1.6, 0.3],
      [3.4, 0.3],
      [4.4, -0.25],
      [6.4, -0.25],
      [7.6, 0],
    ],
    u,
  )
  const breath = Math.sin((2 * Math.PI * t) / 3.6)
  const chew = Math.sin(2 * Math.PI * 1.3 * t)
  return {
    ...FROZEN,
    bob: a.bob * -0.004 * (1 - breath),
    breath: 1 + a.bob * 0.01 * breath,
    neck: [a.neck * 0.04 * sway, a.neck * 0.03 * Math.sin((2 * Math.PI * t) / 5.3 - 0.6), a.neck * -0.02 * sway],
    nod: a.head * (0.04 * Math.sin((2 * Math.PI * t) / 4.1) - 0.02 * sway),
    headYaw: headYaw + a.head * look,
    earBack: [a.ears * (0.08 + 0.45 * flick(u, IDLE, 0.22)), a.ears * (0.08 + 0.45 * flick(u, IDLE, 0.61))],
    earDroop: [a.ears * -0.15 * flick(u, IDLE, 0.22), a.ears * -0.15 * flick(u, IDLE, 0.61)],
    tailSwing: a.tail * 0.35 * Math.sin(2 * Math.PI * 1.6 * u) * Math.max(flick(u, IDLE, 0.4), flick(u, IDLE, 0.85)),
    tailTip: a.tail * 0.3 * Math.sin(2 * Math.PI * 1.6 * u - 0.8) * Math.max(flick(u, IDLE, 0.4), flick(u, IDLE, 0.85)),
    jaw: a.head * 0.045 * Math.max(0, chew),
    jawSide: a.head * 0.03 * Math.sin(2 * Math.PI * 1.3 * t - Math.PI / 2),
  }
}

/** one browse (s): up into the branch, three bites (the jaw open wide, a pull back tearing the leaves), then chewing */
export const EAT = 7.5
const BITES = [1.2, 2.2, 3.2]
const JAW_OPEN = { bite: 0.42, chew: 0.13 }

/** How far into the eat clip the head is (0 resting … 1 in the branch) and how hard it is pulling (0 … 1). */
export function eatPhase(t: number): { up: number; tug: number } {
  const u = ((t % EAT) + EAT) % EAT
  const up = keyed(
    [
      [0, 0],
      [1.0, 1],
      [3.9, 1],
      [4.8, 0.35],
      [6.8, 0.35],
      [7.5, 0],
    ],
    u,
  )
  let tug = 0
  for (const b of BITES) {
    const x = u - b
    if (x > 0.3 && x < 0.8) tug = Math.max(tug, smooth(0.3, 0.42, x) * (1 - smooth(0.5, 0.8, x)))
  }
  return { up, tug }
}

/** Browsing: the neck lifts and the head tips up and forward into the acacia branch in front, three bites (the jaw open
 * wide, snapped shut, a pull back tearing the leaves off), then chewing with the head half down, grinding sideways. */
export function eatPose(t: number, headYaw: number, a: JirafaAmount, fit: ClipFit): JirafaPose {
  const u = ((t % EAT) + EAT) % EAT
  const { up, tug } = eatPhase(t)
  let bite = 0
  for (const b of BITES) {
    const x = u - b
    if (x < 0 || x > 0.45) continue
    bite = Math.max(bite, x < 0.25 ? smooth(0, 0.25, x) : 1 - smooth(0.25, 0.4, x))
  }
  const chewOn = smooth(4.4, 4.7, u) * (1 - smooth(6.6, 6.9, u))
  const cp = 2 * Math.PI * 1.6 * (u - 4.4)
  const E = fit.eat
  const breath = Math.sin((2 * Math.PI * t) / 3.6)
  return {
    ...FROZEN,
    bob: a.bob * -0.004 * (1 - breath),
    breath: 1 + a.bob * 0.01 * breath,
    // reaching in as it bites, pulling back as it tugs
    neck: [a.neck * (E.neck[0] * up + 0.03 * bite - 0.07 * tug), a.neck * (E.neck[1] * up - 0.04 * tug), a.neck * E.neck[2] * up],
    nod: a.head * (E.nod * up - 0.04 * bite + 0.1 * tug),
    headYaw: headYaw * (1 - up) + a.head * 0.05 * chewOn * Math.sin(cp - 0.8),
    earBack: [a.ears * (0.1 + 0.2 * up), a.ears * (0.1 + 0.2 * up)],
    earDroop: [a.ears * 0.1 * tug, a.ears * 0.1 * tug],
    tailSwing: a.tail * 0.15 * Math.sin(2 * Math.PI * 0.7 * u),
    tailTip: a.tail * 0.2 * Math.sin(2 * Math.PI * 0.7 * u - 0.7),
    jaw: a.head * (JAW_OPEN.bite * bite + JAW_OPEN.chew * chewOn * (0.5 - 0.5 * Math.cos(cp))),
    jawSide: a.head * 0.05 * chewOn * Math.sin(cp - 0.8),
  }
}

/** one drink (s): down (fore legs splaying, knees bending, the neck arching down), four sips, back up, a pause */
export const DRINK_PERIOD = 9
/** How far down into the drink the jirafa is (0 standing … 1 at the water). */
export function drinkPhase(t: number): number {
  const u = ((t % DRINK_PERIOD) + DRINK_PERIOD) % DRINK_PERIOD
  return keyed(
    [
      [0, 0],
      [0.4, 0],
      [2.2, 1],
      [6.0, 1],
      [7.8, 0],
    ],
    u,
  )
}

/** Drinking: the fore legs splay wide and the knees bend, the body tips forward over its straight hind legs, the neck
 * arches down until the lips reach the puddle; four sips (the jaw opening a little, a small lift of the head), then
 * back up. The tail lifts a little, as it does in the photo. */
export function drinkPose(t: number, headYaw: number, a: JirafaAmount, fit: ClipFit): JirafaPose {
  const u = ((t % DRINK_PERIOD) + DRINK_PERIOD) % DRINK_PERIOD
  const k = drinkPhase(t)
  // the legs go first and come back last; the neck follows
  const legsK = smooth(0, 0.6, k)
  const neckK = smooth(0.25, 1, k)
  let sip = 0
  for (const b of [2.5, 3.4, 4.3, 5.2]) {
    const x = u - b
    if (x > 0 && x < 0.6) sip = Math.max(sip, Math.sin((Math.PI * x) / 0.6))
  }
  const D = fit.drink
  const pitch = D.pitch * legsK
  return {
    ...FROZEN,
    pitch,
    neck: [D.neck[0] * neckK * a.neck, D.neck[1] * neckK * a.neck, D.neck[2] * neckK * a.neck],
    nod: a.head * (D.nod * neckK + 0.06 * sip),
    headYaw: headYaw * (1 - k),
    earBack: [a.ears * 0.25 * k, a.ears * 0.25 * k],
    earDroop: [a.ears * 0.2 * k, a.ears * 0.2 * k],
    tailLift: a.tail * 0.2 * k,
    tailSwing: a.tail * 0.1 * Math.sin(2 * Math.PI * 0.8 * u) * k,
    tailTip: a.tail * 0.15 * Math.sin(2 * Math.PI * 0.8 * u - 0.6) * k,
    // the hind legs held upright against the pitch; the fore legs too, and swung a little forward for the bent knee
    hip: [-pitch + a.legs * (D.hipF + D.pitch) * legsK, -pitch + a.legs * (D.hipF + D.pitch) * legsK, -pitch, -pitch],
    knee: [a.legs * D.knee * legsK, a.legs * D.knee * legsK, 0, 0],
    splay: [a.legs * D.splay * legsK, a.legs * D.splay * legsK, 0, 0],
    jaw: a.head * 0.1 * sip,
  }
}
