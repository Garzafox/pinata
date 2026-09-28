// PROTOTYPE — el elefante, the piñata elephant (the biggest animal in the garden), built procedurally once, standing,
// then posed by bones. Three shapes (?variant) and three colourings (?palette, default the variant's own), each pairing
// baked on its own:
//   A 'Sabana'            — the African savanna elephant: big Africa-shaped ears hanging to the throat, one domed head
//                           with a sloping forehead, a saddle back highest at the shoulder, medium tusks, the trunk
//                           nearly to the ground with a forward curl, long straight column legs (african-side.jpg).
//   B 'Elefantito'        — a toy calf: a bigger round head, a short chubby trunk ending at knee height, a rounder
//                           barrel on shorter columns with big round feet, broad round ears, tusk nubs.
//   C 'Asiático de fiesta'— the Asian elephant: a twin-domed head with a dent between, small D ears with the top edge
//                           folded forward, an arched back highest mid-body, short tusks, the trunk to the ground.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): shoulder, withers, barrel, rump and chest masses, a short
//             neck, the head's parts (cranium, dome or twin domes, face, cheeks, tusk sheaths), the trunk (a tapered
//             tube of 16 segments along a spline, its tip a flattened disc with finger lips), the lower lip and chin,
//             the tusks, a rope tail with a tassel, four columns (unioned with each other with a tiny blend) on round
//             feet cut flat with three toenail pads each. Eye sockets, the nostrils at the trunk's tip and the mouth
//             (a slit right through under the trunk's root, in front of the corners; the jaw's rest pose presses the
//             lips shut) are carved in.
//             Elefante space: +x forward (trunk), +y up (the ground is y = 0), +z its left; world units (the fox's).
//   ears    — rigid pieces meshed on their own (a rounded plate cupped toward the head, a rolled rim, hung from a
//             cylinder along the hinge sunk into the head, so it stays seated at any swing) merged into the body's
//             geometry, each weighted wholly to its ear bone, which turns about the root line.
//   regions — a 3D grid of regions painted per part (the palette: body, a light underside and inner ear, three band
//             colours, a mark colour, the bare tusks, toenails and soles); ../paper/tileMaterial.ts lays paper tiles
//             over it, one region per tile. The mouth and nostrils are ink (per fragment).
//   skin    — 23 bones (root, neck, head, jaw, both ears, a 7-bone trunk chain, two tail bones, an upper and a lower
//             bone per leg); softmax weights over part groups, the nearest leg only, the trunk split along its length.
//   flaps   — sparse tile-sized paper flaps at the silhouette only: the back line and rump, the ears' rims, the tassel.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (a bigger animal gets more tiles, never bigger ones). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size: the burro's 0.011 at the elephant's size (the vaca meshes at 0.011 × 1.5; this is ~1.6×). */
const MESH_H = 0.018
/** The body's simplification: about half a mesher cell, the normals weighed 3 (the cerdo's, the vaca's); only the
 * lips' rim is pinned (see lock in buildElefante). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.009, weights: { normal: 3, ink: 3 } }

export type ElefanteVariant = 'A' | 'B' | 'C'
export const ELEFANTE_VARIANTS: { key: ElefanteVariant; label: string }[] = [
  { key: 'A', label: 'A · Sabana' },
  { key: 'B', label: 'B · Elefantito' },
  { key: 'C', label: 'C · Asiático de fiesta' },
]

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
/** distance from p to segment ab, and where along it (0…1) */
function segDist(p: V3, a: V3, b: V3): { d: number; t: number } {
  const ab = sub(b, a)
  const t = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
  return { d: len(sub(p, add(a, ab, t))), t }
}
/** Catmull-Rom through pts, `n` samples (with radii interpolated the same way) */
function spline(pts: [number, number, number][], n: number): { p: [number, number]; r: number }[] {
  const out: { p: [number, number]; r: number }[] = []
  const at = (i: number) => pts[Math.max(0, Math.min(pts.length - 1, i))]!
  for (let s = 0; s <= n; s++) {
    const u = (s / n) * (pts.length - 1)
    const i = Math.min(pts.length - 2, Math.floor(u))
    const t = u - i
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    const cr = (k: 0 | 1 | 2) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t * t * t)
    out.push({ p: [cr(0), cr(1)], r: p1[2] + (p2[2] - p1[2]) * t })
  }
  return out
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
interface EarShape {
  /** the root line on the head's side (head-local, left side): its top and bottom */
  top: V3
  bottom: V3
  /** the outline: discs [u back, v down, radius] (head-local units, from the root's top) blended into one shape */
  discs: N3[]
  /** how far the plate stands out per unit back (it lies along the neck, which is wider than the head) and its bow
   * (the middle bulges out, so the back is convex and the front a shallow cup) */
  out: number
  bow: number
  /** the top edge folded forward (the Asian ear): how far out, over the top `foldTo` of the height */
  fold: number
  foldTo: number
}
interface Shape {
  /** the body's masses (world), in blend order */
  masses: Mass[]
  /** the underside's line: below `under` of the barrel's half-height (from its centre) the belly is the light colour */
  barrel: { c: V3; r: V3 }
  neck: N3[]
  /** the head's centre (world) and its size (× the head-local numbers) */
  head: V3
  headK: number
  /** the head's own parts (head-local), after the shared face */
  cranium: { c: V3; r: V3 }
  domes: { c: V3; r: V3; k: number }[]
  /** the dent between twin domes (head-local), or null */
  dent: { c: V3; r: V3 } | null
  face: { c: V3; r: V3 }
  /** the trunk's spine (head-local [x, y, r], in the head's mid-plane) from inside the face to the tip */
  trunk: N3[]
  /** the finger lips at the trunk's tip: 2 (African) or 1 (Asian) */
  fingers: 1 | 2
  /** the tusks' spine (head-local, the left one: [x, y, z, r]) from inside the sheath to the tip */
  tusk: [number, number, number, number][]
  ear: EarShape
  /** legs: fore and hind x, z, the fore leg's spine [dx, y, r] and the hind leg's (top → wrist/hock → foot), the
   * foot [radius, height] */
  foreX: number
  hindX: number
  foreZ: number
  hindZ: number
  fore: N3[]
  hind: N3[]
  foot: [number, number]
  /** the round upper arm and thigh masses (offset from the leg's top, radii) */
  arm: { at: V3; r: V3 }
  thigh: { at: V3; r: V3 }
  /** the tail's rope [x, y, r] (world) and the tassel's size */
  tail: N3[]
  tassel: V3
  /** the eye's size */
  eye: number
}

/** the shared face (head-local): cheeks and tusk sheaths, the lower jaw and the pointed lower lip */
const CHEEK = { c: [0.02, -0.26, 0.17] as V3, r: [0.28, 0.22, 0.16] as V3, k: 0.14 }
const SHEATH = { c: [0.3, -0.31, 0.23] as V3, r: [0.15, 0.1, 0.1] as V3, k: 0.1 }
const JAW_PART = { c: [0.0, -0.47, 0] as V3, r: [0.2, 0.12, 0.19] as V3, k: 0.06 }
/** the lower lip: a pointed flap under the trunk's root, tipped down at its front */
const LIP_PART = { c: [0.13, -0.55, 0] as V3, r: [0.12, 0.075, 0.09] as V3, k: 0.05, tip: -0.55 }

const SHAPES: Record<ElefanteVariant, Shape> = {
  A: {
    masses: [
      { name: 'barrel', c: [-0.2, 1.5, 0], r: [0.95, 0.48, 0.52], k: 0 },
      { name: 'barrel', c: [-0.15, 1.24, 0], r: [0.7, 0.26, 0.46], k: 0.2 },
      { name: 'shoulder', c: [0.52, 1.6, 0], r: [0.55, 0.5, 0.5], k: 0.25 },
      { name: 'shoulder', c: [0.42, 1.9, 0], r: [0.45, 0.24, 0.3], k: 0.2 },
      { name: 'rump', c: [-0.92, 1.53, 0], r: [0.55, 0.47, 0.48], k: 0.22 },
      { name: 'chest', c: [0.92, 1.45, 0], r: [0.32, 0.42, 0.42], k: 0.2 },
    ],
    barrel: { c: [-0.2, 1.5, 0], r: [0.95, 0.52, 0.52] },
    neck: [
      [0.9, 1.72, 0.44],
      [1.18, 1.74, 0.4],
    ],
    head: [1.42, 1.76, 0],
    headK: 0.93,
    cranium: { c: [-0.05, 0.02, 0], r: [0.4, 0.42, 0.36] },
    domes: [{ c: [-0.08, 0.2, 0], r: [0.34, 0.26, 0.3], k: 0.15 }],
    dent: null,
    face: { c: [0.2, -0.12, 0], r: [0.3, 0.32, 0.28] },
    trunk: [
      [0.3, -0.06, 0.22],
      [0.46, -0.28, 0.2],
      [0.55, -0.58, 0.175],
      [0.58, -0.9, 0.15],
      [0.57, -1.25, 0.125],
      [0.54, -1.52, 0.108],
      [0.6, -1.7, 0.1],
      [0.72, -1.76, 0.095],
      [0.83, -1.7, 0.09],
    ],
    fingers: 2,
    tusk: [
      [0.3, -0.32, 0.24, 0.062],
      [0.45, -0.5, 0.27, 0.056],
      [0.6, -0.62, 0.275, 0.046],
      [0.76, -0.66, 0.25, 0.034],
      [0.88, -0.62, 0.215, 0.02],
    ],
    ear: {
      top: [-0.14, 0.4, 0.28],
      bottom: [-0.04, -0.2, 0.33],
      discs: [
        [0.4, 0.38, 0.4],
        [0.33, 0.76, 0.31],
        [0.2, 1.08, 0.15],
      ],
      out: 0.2,
      bow: 0.05,
      fold: 0,
      foldTo: 0,
    },
    foreX: 0.6,
    hindX: -0.95,
    foreZ: 0.3,
    hindZ: 0.3,
    fore: [
      [0, 1.35, 0.215],
      [0, 0.55, 0.19],
      [0.01, 0.1, 0.185],
    ],
    hind: [
      [0, 1.35, 0.225],
      [0.02, 0.55, 0.185],
      [0, 0.1, 0.18],
    ],
    foot: [0.225, 0.095],
    arm: { at: [0.0, -0.1, 0.02], r: [0.3, 0.42, 0.19] },
    thigh: { at: [0.02, -0.12, 0.03], r: [0.34, 0.45, 0.2] },
    tail: [
      [-1.45, 1.62, 0.045],
      [-1.56, 1.25, 0.036],
      [-1.6, 0.82, 0.03],
    ],
    tassel: [0.05, 0.1, 0.05],
    eye: 1.35,
  },
  B: {
    masses: [
      { name: 'barrel', c: [-0.08, 1.24, 0], r: [0.66, 0.53, 0.53], k: 0 },
      { name: 'shoulder', c: [0.38, 1.3, 0], r: [0.46, 0.47, 0.48], k: 0.25 },
      { name: 'rump', c: [-0.58, 1.27, 0], r: [0.47, 0.45, 0.47], k: 0.22 },
      { name: 'chest', c: [0.66, 1.18, 0], r: [0.28, 0.38, 0.39], k: 0.2 },
    ],
    barrel: { c: [-0.08, 1.24, 0], r: [0.66, 0.53, 0.53] },
    neck: [
      [0.64, 1.42, 0.42],
      [0.88, 1.48, 0.4],
    ],
    head: [1.18, 1.55, 0],
    headK: 1.0,
    cranium: { c: [-0.04, 0.04, 0], r: [0.46, 0.47, 0.43] },
    domes: [{ c: [-0.06, 0.22, 0], r: [0.36, 0.28, 0.34], k: 0.16 }],
    dent: null,
    face: { c: [0.2, -0.12, 0], r: [0.3, 0.32, 0.29] },
    trunk: [
      [0.3, -0.06, 0.22],
      [0.45, -0.28, 0.2],
      [0.53, -0.55, 0.172],
      [0.55, -0.8, 0.148],
      [0.57, -0.98, 0.13],
      [0.64, -1.08, 0.12],
      [0.74, -1.07, 0.114],
      [0.8, -0.99, 0.11],
    ],
    fingers: 2,
    tusk: [
      [0.3, -0.32, 0.24, 0.055],
      [0.42, -0.45, 0.26, 0.045],
      [0.48, -0.5, 0.26, 0.03],
    ],
    ear: {
      top: [-0.12, 0.38, 0.3],
      bottom: [-0.04, -0.16, 0.35],
      discs: [
        [0.38, 0.38, 0.4],
        [0.32, 0.66, 0.33],
      ],
      out: 0.2,
      bow: 0.05,
      fold: 0,
      foldTo: 0,
    },
    foreX: 0.42,
    hindX: -0.6,
    foreZ: 0.29,
    hindZ: 0.29,
    fore: [
      [0, 1.12, 0.225],
      [0, 0.45, 0.205],
      [0.01, 0.1, 0.2],
    ],
    hind: [
      [0, 1.12, 0.23],
      [0.02, 0.45, 0.2],
      [0, 0.1, 0.198],
    ],
    foot: [0.25, 0.1],
    arm: { at: [0.0, -0.08, 0.02], r: [0.3, 0.38, 0.2] },
    thigh: { at: [0.02, -0.1, 0.03], r: [0.34, 0.42, 0.21] },
    tail: [
      [-1.03, 1.36, 0.042],
      [-1.12, 1.08, 0.034],
      [-1.15, 0.8, 0.029],
    ],
    tassel: [0.05, 0.09, 0.05],
    eye: 1.6,
  },
  C: {
    masses: [
      { name: 'barrel', c: [-0.25, 1.5, 0], r: [0.95, 0.56, 0.5], k: 0 },
      { name: 'shoulder', c: [0.5, 1.52, 0], r: [0.55, 0.48, 0.48], k: 0.25 },
      { name: 'barrel', c: [-0.3, 1.8, 0], r: [0.62, 0.28, 0.34], k: 0.24 },
      { name: 'rump', c: [-0.95, 1.46, 0], r: [0.52, 0.46, 0.46], k: 0.22 },
      { name: 'chest', c: [0.9, 1.42, 0], r: [0.3, 0.4, 0.4], k: 0.2 },
    ],
    barrel: { c: [-0.25, 1.5, 0], r: [0.95, 0.56, 0.5] },
    neck: [
      [0.88, 1.7, 0.42],
      [1.14, 1.76, 0.4],
    ],
    head: [1.38, 1.8, 0],
    headK: 0.9,
    cranium: { c: [-0.05, 0.02, 0], r: [0.4, 0.42, 0.37] },
    domes: [
      { c: [-0.06, 0.26, 0.14], r: [0.3, 0.22, 0.2], k: 0.12 },
      { c: [-0.06, 0.26, -0.14], r: [0.3, 0.22, 0.2], k: 0.12 },
    ],
    dent: { c: [0.0, 0.5, 0], r: [0.34, 0.07, 0.05] },
    face: { c: [0.22, -0.1, 0], r: [0.3, 0.33, 0.28] },
    trunk: [
      [0.3, -0.06, 0.21],
      [0.44, -0.28, 0.19],
      [0.52, -0.6, 0.165],
      [0.55, -0.95, 0.142],
      [0.55, -1.3, 0.12],
      [0.54, -1.6, 0.105],
      [0.6, -1.8, 0.097],
      [0.72, -1.86, 0.092],
      [0.82, -1.81, 0.088],
    ],
    fingers: 1,
    tusk: [
      [0.3, -0.32, 0.24, 0.058],
      [0.44, -0.48, 0.265, 0.048],
      [0.56, -0.56, 0.255, 0.034],
      [0.63, -0.56, 0.24, 0.022],
    ],
    ear: {
      top: [-0.12, 0.2, 0.32],
      bottom: [-0.04, -0.2, 0.34],
      discs: [
        [0.22, 0.24, 0.25],
        [0.22, 0.46, 0.22],
      ],
      out: 0.12,
      bow: 0.03,
      fold: 0.13,
      foldTo: 0.3,
    },
    foreX: 0.58,
    hindX: -0.95,
    foreZ: 0.29,
    hindZ: 0.29,
    fore: [
      [0, 1.32, 0.22],
      [0, 0.52, 0.195],
      [0.01, 0.1, 0.19],
    ],
    hind: [
      [0, 1.3, 0.23],
      [0.02, 0.52, 0.19],
      [0, 0.1, 0.185],
    ],
    foot: [0.23, 0.095],
    arm: { at: [0.0, -0.1, 0.02], r: [0.3, 0.4, 0.19] },
    thigh: { at: [0.02, -0.12, 0.03], r: [0.34, 0.44, 0.2] },
    tail: [
      [-1.46, 1.55, 0.044],
      [-1.56, 1.2, 0.035],
      [-1.6, 0.78, 0.03],
    ],
    tassel: [0.05, 0.1, 0.05],
    eye: 1.3,
  },
}

// ── the design: every number derived from the shape ───────────────────────────────────────────────────────────
function design(v: ElefanteVariant) {
  const S = SHAPES[v]
  const HC = S.head
  const HK = S.headK
  /** head-local → elefante space */
  const hat = (l: V3): V3 => add(HC, l, HK)
  const hr = (r: V3): V3 => mul(r, HK)
  /** elefante space → head-local */
  const hlocal = (p: V3): V3 => mul(sub(p, HC), 1 / HK)
  // the trunk's spine, 16 segments along a spline through its control points (world)
  const trunkPts = spline(S.trunk, 16).map(({ p, r }) => ({ p: hat([p[0], p[1], 0]), r: r * HK }))
  const trunkCum = [0]
  for (let i = 1; i < trunkPts.length; i++) trunkCum.push(trunkCum[i - 1]! + len(sub(trunkPts[i]!.p, trunkPts[i - 1]!.p)))
  const trunkLen = trunkCum[trunkCum.length - 1]!
  /** a point on the trunk's spine at arc length s (world), and the spine's direction there */
  const trunkAt = (s: number): { p: V3; d: V3 } => {
    let i = 1
    while (i < trunkPts.length - 1 && trunkCum[i]! < s) i++
    const a = trunkPts[i - 1]!.p
    const b = trunkPts[i]!.p
    const t = Math.min(1, Math.max(0, (s - trunkCum[i - 1]!) / (trunkCum[i]! - trunkCum[i - 1]! || 1)))
    return { p: add(a, sub(b, a), t), d: norm(sub(b, a)) }
  }
  /** how far along the trunk (arc length, world) the spine point nearest p is, and p's distance from the spine */
  const trunkS = (p: V3): { s: number; off: number } => {
    let best = Infinity
    let s = 0
    for (let i = 1; i < trunkPts.length; i++) {
      const { d, t } = segDist(p, trunkPts[i - 1]!.p, trunkPts[i]!.p)
      if (d < best) {
        best = d
        s = trunkCum[i - 1]! + t * (trunkCum[i]! - trunkCum[i - 1]!)
      }
    }
    return { s, off: best }
  }
  return { v, S, HC, HK, hat, hr, hlocal, trunkPts, trunkCum, trunkLen, trunkAt, trunkS }
}
type Design = ReturnType<typeof design>

// ── shape ───────────────────────────────────────────────────────────────────
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
const isFore = (k: LegKey) => k[0] === 'F'
/** the leg's spine: shoulder/hip → wrist/hock → foot (the lower bone turns at the middle point) */
function legPts(D: Design, k: LegKey): V3[] {
  const S = D.S
  const x = isFore(k) ? S.foreX : S.hindX
  const z = (isFore(k) ? S.foreZ : S.hindZ) * legSide(k)
  return (isFore(k) ? S.fore : S.hind).map(([dx, y]): V3 => [x + dx, y, z])
}
const legR = (D: Design, k: LegKey) => (isFore(k) ? D.S.fore : D.S.hind).map(([, , r]) => r)
/** legs are unioned with each other this softly (no webs), and that union is blended onto the body by LEG_K */
const LEG_UNION_K = 0.008
const LEG_K = 0.12
/** the toenails: three pads round the foot's front, at these angles (rad from straight ahead) */
const NAILS = [-0.55, 0, 0.55]

/** A leg: the column (barely tapered), the round upper arm / thigh bulging as its own volume, the round foot a little
 * wider than the column with three toenail pads round its front, the sole cut flat on y = 0. */
function legPart(D: Design, k: LegKey): { leg: Part; nails: Part[] } {
  const pts = legPts(D, k)
  const col = tube(`leg${k}`, pts, legR(D, k), 0)
  const side = legSide(k)
  const M = isFore(k) ? D.S.arm : D.S.thigh
  const mass = ellipsoid('leg', add(pts[0]!, [M.at[0], M.at[1], M.at[2] * side]), M.r, 0)
  const [fr, fh] = D.S.foot
  const f = pts[pts.length - 1]!
  const foot = ellipsoid('foot', [f[0] + 0.015, fh * 0.9, f[2]], [fr, fh, fr * 0.97], 0)
  const nails = NAILS.map((a) => ellipsoid('nail', [f[0] + 0.015 + Math.cos(a) * fr * 0.93, fh * 0.55, f[2] + Math.sin(a) * fr * 0.93], [0.03, 0.04, 0.042], 0, [[Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]]))
  const leg: Part = {
    ...col,
    br: col.br + 0.25,
    dist: (px, py, pz) => {
      let d = col.dist(px, py, pz)
      d = smin(d, mass.dist(px, py, pz), 0.14)
      d = smin(d, foot.dist(px, py, pz), 0.08)
      for (const n of nails) d = smin(d, n.dist(px, py, pz), 0.012)
      return smax(d, -py, 0.01)
    },
  }
  return { leg, nails }
}

/** The ear: a rounded plate hung from a cylinder along the root line (the hinge), sunk into the head. */
interface Ear {
  part: Part
  /** the hinge: its top and bottom (on the axis), and the axis turned so + spreads the ear out and forward */
  top: V3
  bottom: V3
  axis: V3
  /** the plate's frame: u back, v down, n out (world) */
  u: V3
  vv: V3
  n: V3
  /** the plate's 2D outline distance (< 0 inside) and its mid-surface's offset along n, at (u, v) */
  d2: (u: number, v: number) => number
  mid: (u: number, v: number) => number
  /** head-local size of the plate (for freckles laid in its own frame) */
  size: { u: number; v: number }
  side: 1 | -1
}
/** the plate's half-thickness (≥ 3 mesh cells overall, a rolled rim thicker still) and the hinge cylinder's radius */
const EAR_T = { half: 0.032, rim: 0.014, rimIn: 0.08, root: 0.055, sink: 0.035, k: 0.045 }
/** the drape over the body: the gap left under the plate, the grid's step, how far out the body is looked for, and
 * where (u from the hinge) the plate starts to follow it (at the hinge it stays sunk in the head) */
const EAR_DRAPE = { gap: 0.035, step: 0.04, far: 0.45, from: [0.03, 0.2] as [number, number], pull: 0.1 }

function earOf(D: Design, f: Field, side: 1 | -1): Ear {
  const E = D.S.ear
  const K = D.HK
  // the hinge sits on the head's side, a little sunk
  const onHead = (l: V3) => {
    const from = D.hat([l[0], l[1], 0])
    const { p, n } = hitSurface(f, from, [0.05, 0, side])
    return add(p, n, -EAR_T.sink)
  }
  const top = onHead(E.top)
  const bottom = onHead(E.bottom)
  const vv = norm(sub(bottom, top))
  const u = norm(tangent([-1, 0, E.out * side], vv))
  let n = norm(cross(vv, u))
  if (n[2] * side < 0) n = mul(n, -1)
  const discs = E.discs.map(([du, dv, r]) => [du * K, dv * K, r * K] as N3)
  const d2 = (pu: number, pv: number) => {
    let d = Infinity
    for (const [cu, cv, r] of discs) d = smin(d, Math.hypot(pu - cu, pv - cv) - r, 0.15 * K)
    return d
  }
  // the bow's centre and reach: the outline's middle
  const uc = discs.reduce((a, q) => a + q[0], 0) / discs.length
  const vc = discs.reduce((a, q) => a + q[1], 0) / discs.length
  const reach = Math.max(...discs.map(([cu, cv, r]) => Math.hypot(cu - uc, cv - vc) + r))
  const vMax = Math.max(...discs.map(([, cv, r]) => cv + r))
  const design = (pu: number, pv: number) => {
    const rr = Math.min(1, Math.hypot(pu - uc, pv - vc) / reach)
    const fold = E.fold > 0 ? E.fold * K * smooth(E.foldTo * vMax, 0, pv) : 0
    return E.bow * K * (1 - rr * rr) + fold
  }
  // the plate drapes over the neck and shoulders at a small gap (it lies flat along them, standing a little off):
  // where the body would come through its inner face, its mid-surface is pushed out, on a smoothed grid over (u, v)
  const G = EAR_DRAPE.step
  const gu = Math.ceil((Math.max(...discs.map(([cu, , r]) => cu + r)) + 0.1) / G) + 1
  const gv = Math.ceil((vMax + 0.15) / G) + 1
  let need = new Float64Array(gu * gv)
  for (let j = 0; j < gv; j++)
    for (let i = 0; i < gu; i++) {
      const base = add(add(top, u, i * G), vv, j * G - 0.05)
      let wb = -1
      for (let w = EAR_DRAPE.far; w > -0.3; w -= 0.01)
        if (f(...add(base, n, w)) < 0) {
          wb = w
          break
        }
      need[i + gu * j] = wb + EAR_DRAPE.gap + EAR_T.half + EAR_T.rim
    }
  for (let pass = 0; pass < 2; pass++) {
    const next = new Float64Array(need.length)
    for (let j = 0; j < gv; j++)
      for (let i = 0; i < gu; i++) {
        let sum = 0
        let wsum = 0
        for (let dj = -1; dj <= 1; dj++)
          for (let di = -1; di <= 1; di++) {
            const ii = Math.min(gu - 1, Math.max(0, i + di))
            const jj = Math.min(gv - 1, Math.max(0, j + dj))
            // (a max-leaning blur: the pushed-out values win, so the smoothing never lets the body back through)
            const v = need[ii + gu * jj]!
            const w = Math.exp(v * 30)
            sum += v * w
            wsum += w
          }
        next[i + gu * j] = Math.max(need[i + gu * j]!, sum / wsum)
      }
    need = next
  }
  const needAt = (pu: number, pv: number) => {
    const x = Math.min(gu - 1.001, Math.max(0, pu / G))
    const y = Math.min(gv - 1.001, Math.max(0, (pv + 0.05) / G))
    const i = Math.floor(x)
    const j = Math.floor(y)
    const a = x - i
    const b = y - j
    const at = (ii: number, jj: number) => need[ii + gu * jj]!
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
  }
  const mid = (pu: number, pv: number) => {
    const d = design(pu, pv)
    // (it follows the body in a little too, where the throat falls away under it, so the lower lobe doesn't flare out)
    return d + smooth(EAR_DRAPE.from[0], EAR_DRAPE.from[1], pu) * Math.max(-EAR_DRAPE.pull, needAt(pu, pv) - d)
  }
  const local = (x: number, y: number, z: number): V3 => {
    const q: V3 = [x - top[0], y - top[1], z - top[2]]
    return [dot(q, u), dot(q, vv), dot(q, n)]
  }
  const rootLen = len(sub(bottom, top))
  const plate = (x: number, y: number, z: number) => {
    const [pu, pv, pw] = local(x, y, z)
    const dd = d2(pu, pv)
    const h = EAR_T.half + EAR_T.rim * smooth(-EAR_T.rimIn, 0, dd)
    // a rounded extrusion: the rim is a half-round
    const wx = dd + h
    const wy = Math.abs(pw - mid(pu, pv)) - h
    return Math.min(Math.max(wx, wy), 0) + Math.hypot(Math.max(wx, 0), Math.max(wy, 0)) - h
  }
  const hinge = (x: number, y: number, z: number) => segDist([x, y, z], top, bottom).d - EAR_T.root
  const size = { u: Math.max(...discs.map(([cu, , r]) => cu + r)), v: vMax }
  const bc = add(add(top, u, size.u * 0.5), vv, size.v * 0.5)
  const part: Part = {
    name: side === 1 ? 'earL' : 'earR',
    k: 0,
    bc,
    br: Math.hypot(size.u, size.v) * 0.6 + 0.12,
    dist: (x, y, z) => smin(plate(x, y, z), hinge(x, y, z), EAR_T.k),
    info: (x, y, z, out: PartInfo) => {
      const [pu, pv, pw] = local(x, y, z)
      out.t = pv / size.v
      out.a = pw - mid(pu, pv)
      out.r = -d2(pu, pv)
    },
  }
  // the hinge's axis, turned so a + turn swings the plate's middle out (toward +side z)
  let axis = norm(sub(bottom, top))
  const probe = add(bc, u, 0.2)
  const turned = new THREE.Vector3(...sub(probe, top)).applyAxisAngle(new THREE.Vector3(...axis), 0.3)
  if ((turned.z + top[2] - probe[2]) * side < 0) axis = mul(axis, -1)
  void rootLen
  return { part, top, bottom, axis, u, vv, n, d2, mid, size, side }
}

/** The head's parts (the trunk, jaw and tusks apart). */
function headParts(D: Design): Part[] {
  const { hat, hr, S } = D
  const parts: Part[] = []
  parts.push(ellipsoid('cranium', hat(S.cranium.c), hr(S.cranium.r), 0.14))
  for (const d of S.domes) parts.push(ellipsoid('cranium', hat(d.c), hr(d.r), d.k))
  parts.push(ellipsoid('face', hat(S.face.c), hr(S.face.r), 0.16))
  for (const side of [1, -1]) {
    parts.push(ellipsoid('cheek', hat([CHEEK.c[0], CHEEK.c[1], CHEEK.c[2] * side]), hr(CHEEK.r), CHEEK.k))
    parts.push(ellipsoid('sheath', hat([SHEATH.c[0], SHEATH.c[1], SHEATH.c[2] * side]), hr(SHEATH.r), SHEATH.k))
  }
  return parts
}

/** The trunk: a tapered tube along its spine (16 segments), blended into the face. */
function trunkPart(D: Design): Part {
  return tube(
    'trunk',
    D.trunkPts.map((q) => q.p),
    D.trunkPts.map((q) => q.r),
    0.14,
  )
}

/** The lower jaw and the pointed lower lip. */
function jawParts(D: Design): Part[] {
  const { hat, hr } = D
  const c = Math.cos(LIP_PART.tip)
  const s = Math.sin(LIP_PART.tip)
  return [
    ellipsoid('jaw', hat(JAW_PART.c), hr(JAW_PART.r), JAW_PART.k),
    ellipsoid('jaw', hat(LIP_PART.c), hr(LIP_PART.r), LIP_PART.k, [
      [c, s, 0],
      [-s, c, 0],
      [0, 0, 1],
    ]),
  ]
}

function tuskParts(D: Design): Part[] {
  return [1, -1].map((side) =>
    tube(
      'tusk',
      D.S.tusk.map(([x, y, z]) => D.hat([x, y, z * side])),
      D.S.tusk.map(([, , , r]) => r * D.HK),
      0.03,
    ),
  )
}

function tailParts(D: Design): Part[] {
  const T = D.S.tail
  const end = T[T.length - 1]!
  return [
    tube(
      'tail',
      T.map(([x, y]): V3 => [x, y, 0]),
      T.map(([, , r]) => r),
      0.05,
    ),
    ellipsoid('tassel', [end[0] - 0.005, end[1] - D.S.tassel[1] * 0.7, 0], D.S.tassel, 0.03),
  ]
}

/** Everything but the legs (blended on after, see elefanteField). */
function bodyParts(D: Design): { all: Part[]; trunk: Part; tusks: Part[]; jaw: Part[] } {
  const S = D.S
  const all: Part[] = []
  for (const m of S.masses) all.push(ellipsoid(m.name, m.c, m.r, m.k))
  all.push(
    tube(
      'neck',
      S.neck.map(([x, y]): V3 => [x, y, 0]),
      S.neck.map(([, , r]) => r),
      0.16,
    ),
  )
  all.push(...headParts(D))
  const trunk = trunkPart(D)
  all.push(trunk)
  const jaw = jawParts(D)
  all.push(...jaw)
  const tusks = tuskParts(D)
  all.push(...tusks)
  all.push(...tailParts(D))
  return { all, trunk, tusks, jaw }
}

/** The body's field: the body parts in order, the twin domes' dent, the legs unioned with each other (LEG_UNION_K),
 * then that union blended onto the body (LEG_K). */
function elefanteField(D: Design, body: Part[], legs: Part[]): Field {
  const b0 = fieldOf(body)
  const dent = D.S.dent ? ellipsoid('dent', D.hat(D.S.dent.c), D.hr(D.S.dent.r), 0) : null
  return (x, y, z) => {
    let b = b0(x, y, z)
    if (dent && dist3(x, y, z, dent.bc) < dent.br + 0.1) b = smax(b, -dent.dist(x, y, z), 0.09)
    let l = Infinity
    for (const p of legs) {
      if (dist3(x, y, z, p.bc) - p.br > Math.min(l, b + LEG_K)) continue
      l = smin(l, p.dist(x, y, z), LEG_UNION_K)
    }
    return smin(b, l, LEG_K)
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['body', 'light', 'band1', 'band2', 'band3', 'mark', 'tusk', 'nail', 'sole'] as const
export type Region = (typeof REGIONS)[number]
/** the palettes: A slate periwinkle with fuchsia, marigold and turquoise; B bubblegum pink with cream, turquoise and
 * marigold, violet cuffs; C a turquoise alebrije with a marigold diamond, fuchsia scallops and cream freckles */
const PALETTES: Record<ElefanteVariant, Record<Region, Rgb>> = {
  A: {
    body: [0x74, 0x7b, 0xa3],
    light: [0xc6, 0xc0, 0xdc],
    band1: [0xe8, 0x2a, 0x8a],
    band2: [0xfb, 0xb0, 0x1e],
    band3: [0x1c, 0xbd, 0xbd],
    mark: [0xf4, 0xe9, 0xd0],
    tusk: [0xf6, 0xee, 0xd8],
    nail: [0xef, 0xe2, 0xc4],
    sole: [0x3a, 0x33, 0x44],
  },
  B: {
    body: [0xf4, 0x8f, 0xba],
    light: [0xfb, 0xee, 0xd8],
    band1: [0x1c, 0xbd, 0xc4],
    band2: [0xfb, 0xb0, 0x1e],
    band3: [0x86, 0x52, 0xcc],
    mark: [0xfb, 0xee, 0xd8],
    tusk: [0xf6, 0xee, 0xd8],
    nail: [0xfb, 0xee, 0xd8],
    sole: [0x5a, 0x34, 0x52],
  },
  C: {
    body: [0x17, 0xa8, 0xa6],
    light: [0x9d, 0xde, 0xd6],
    band1: [0xfb, 0xb0, 0x1e],
    band2: [0xe8, 0x2a, 0x8a],
    band3: [0xfb, 0xb0, 0x1e],
    mark: [0xf8, 0xe4, 0xc6],
    tusk: [0xf6, 0xee, 0xd8],
    nail: [0xf3, 0xe4, 0xc2],
    sole: [0x24, 0x3c, 0x44],
  },
}
export const elefantePalette = (p: ElefanteVariant) => PALETTES[p]
/** regions without paper (plain colour): the tusks, the toenails, the soles */
export const BARE_REGIONS: Region[] = ['tusk', 'nail', 'sole']
export const elefantePaper = (p: ElefanteVariant): Paper => ({
  colors: REGIONS.map((r) => PALETTES[p][r]),
  tileW: TILE_W,
  tileH: TILE_H,
  vox: VOX,
})

/**
 * Where each palette puts its markings, all relative to the parts (so any shape wears any palette):
 * - trunk rings: `rings` bands along the trunk's own length, each `rows` tile rows long, from `from` of the way down,
 *   a `gap` between them;
 * - the ear's rim band (by the plate's own outline distance), `scallop` its inner edge's scallops (C);
 * - the cuffs above the feet: whole rings on tile rows from `from` (rows from y = 0), each band `rows` tall;
 * - the forehead's motif in the head's frame: A a zig-zag, B a chevron, C a diamond running down the trunk's root;
 * - the light underside, and cream freckles on the ears and cheeks (C).
 */
interface Marks {
  rings: { colors: Region[]; rows: number; gap: number; from: number; count: number }
  rim: { colors: Region[]; rows: number; scallop: number }
  cuffs: { colors: Region[]; from: number; rows: number }
  /** a band round the foot itself (the nails show through it), or null */
  toe: Region | null
  forehead: 'zigzag' | 'chevron' | 'diamond'
  underside: boolean
  freckles: boolean
  tassel: Region
}
const MARKS: Record<ElefanteVariant, Marks> = {
  A: {
    rings: { colors: ['band1', 'band2', 'band3'], rows: 2, gap: 3, from: 0.2, count: 9 },
    rim: { colors: ['band1', 'band2'], rows: 2, scallop: 0 },
    cuffs: { colors: ['band2', 'band1', 'band3'], from: 8, rows: 2 },
    toe: null,
    forehead: 'zigzag',
    underside: true,
    freckles: false,
    tassel: 'band1',
  },
  B: {
    rings: { colors: ['band1', 'band2'], rows: 3, gap: 3, from: 0.25, count: 6 },
    rim: { colors: ['band1'], rows: 3, scallop: 0 },
    cuffs: { colors: ['band2', 'band1'], from: 6, rows: 2 },
    toe: 'band3',
    forehead: 'chevron',
    underside: true,
    freckles: false,
    tassel: 'band2',
  },
  C: {
    rings: { colors: ['band1', 'band2'], rows: 2, gap: 3, from: 0.3, count: 9 },
    rim: { colors: ['band2'], rows: 2, scallop: 1 },
    cuffs: { colors: ['band2', 'band1'], from: 8, rows: 2 },
    toe: null,
    forehead: 'diamond',
    underside: false,
    freckles: true,
    tassel: 'band2',
  },
}

const HEAD_NAMES = new Set(['cranium', 'face', 'cheek', 'sheath', 'jaw', 'trunk'])
/** above this head-local height the trunk's root is the face (painted as the head: the brow's motif runs over it) */
const TRUNK_FACE = -0.08
/** the forehead's motif (head-local): its centre height, half-height, the zig-zag's period and amplitude */
const BROW = { y: 0.22, half: 0.03, period: 0.2, amp: 0.045, front: 0.1 }
/** the diamond (C): centre (head-local), half-width, half-height, and its fuchsia outline's width */
const DIAMOND = { c: [0.34, 0.02] as [number, number], w: 0.2, h: 0.34, line: 0.22 }
/** freckles: cream spots (radius, world) in a seeded scatter with a minimum gap */
const FRECKLE = { r: 0.08, gap: 0.12 }

/** The freckles' centres on the ears (in each ear's normalised u, v) and on the cheeks (head-local), seeded. */
function freckleSpots(): { ear: [number, number][]; cheek: V3[] } {
  let seed = 5
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const ear: [number, number][] = []
  for (let i = 0; i < 400 && ear.length < 4; i++) {
    // the ear's front-lower part (the depigmented edge of an Asian ear)
    const u = 0.08 + rand() * 0.5
    const v = 0.35 + rand() * 0.6
    if (ear.every(([a, b]) => Math.hypot(a - u, b - v) > 0.34)) ear.push([u, v])
  }
  const cheek: V3[] = []
  for (let i = 0; i < 400 && cheek.length < 3; i++) {
    // (low on the face toward the trunk's root, well under the eye: a pale patch just under it read as a tear)
    const x = 0.26 + rand() * 0.2
    const y = -0.32 + rand() * 0.16
    if (cheek.every((c) => Math.hypot(c[0] - x, c[1] - y) > 0.2)) cheek.push([x, y, 0])
  }
  return { ear, cheek }
}

/** Region layout. `jit` is ±half a tile per region cell, for the edges that step. */
function regionOf(D: Design, M: Marks, part: Part, p: V3, jit: number, ears: readonly [Ear, Ear], spots: ReturnType<typeof freckleSpots>, sheathNear: (p: V3) => boolean): Region {
  const name = part.name
  const [x, y, z] = p
  // (the tusk's root runs on inside the sheath: the sheath's skin stays skin)
  if (name === 'tusk') return sheathNear(p) ? 'body' : 'tusk'
  if (name === 'nail') return 'nail'
  if (name.startsWith('leg') || name === 'foot' || name === 'leg') {
    if (y < 0.022) return 'sole'
    if (M.toe && y < M.cuffs.from * TILE_H - 2 * TILE_H) return M.toe
    const row = Math.floor((y / TILE_H - M.cuffs.from) / M.cuffs.rows)
    if (y >= M.cuffs.from * TILE_H && row < M.cuffs.colors.length) return M.cuffs.colors[row]!
    return 'body'
  }
  if (name === 'earL' || name === 'earR') {
    const e = ears[name === 'earL' ? 0 : 1]
    const info: PartInfo = { t: 0, a: 0, r: 0 }
    part.info(x, y, z, info)
    const q: V3 = sub(p, e.top)
    const pu = dot(q, e.u)
    const pv = dot(q, e.vv)
    // the rim band, 1–2 tile rows in from the edge (scalloped inside for C)
    const rows = M.rim.rows * TILE_H
    let inner = rows * M.rim.colors.length
    if (M.rim.scallop) {
      const th = Math.atan2(pv - e.size.v * 0.5, pu - e.size.u * 0.5)
      inner = rows + 0.035 * Math.abs(Math.sin(th * 4.5))
    }
    const dIn = info.r
    const hinge = segDist(p, e.top, e.bottom).d < EAR_T.root + 0.02
    if (!hinge && dIn < inner) {
      const i = Math.max(0, Math.min(M.rim.colors.length - 1, Math.floor(dIn / rows)))
      return M.rim.colors[i]!
    }
    if (M.freckles && info.a > 0) {
      const nu = pu / e.size.u
      const nv = pv / e.size.v
      for (const [su, sv] of spots.ear) if (Math.hypot((nu - su) * e.size.u, (nv - sv) * e.size.v) < FRECKLE.r) return 'mark'
    }
    // the folded-over top edge (C) shows its underside: the rim's colour, so the fold reads as the ear's edge
    const E = D.S.ear
    if (E.fold > 0 && info.a < -0.004 && pv < E.foldTo * e.size.v * 0.85) return M.rim.colors[0]!
    // the cup (the face toward the head) in the light colour
    return info.a < -0.004 ? 'light' : 'body'
  }
  if (name === 'tail') return 'body'
  if (name === 'tassel') return M.tassel
  const l = D.hlocal(p)
  if (name === 'trunk' && l[1] < TRUNK_FACE) {
    const { s } = D.trunkS(p)
    // C's diamond runs down onto the trunk's root
    if (M.forehead === 'diamond') {
      const r = diamond(l)
      if (r) return r
    }
    const R = M.rings
    const s0 = R.from * D.trunkLen
    const band = R.rows * TILE_H
    const step = (R.rows + R.gap) * TILE_H
    if (s >= s0) {
      const i = Math.floor((s - s0) / step)
      if (i < R.count && s - s0 - i * step < band) return R.colors[i % R.colors.length]!
    }
    return 'body'
  }
  if (HEAD_NAMES.has(name)) {
    if (name !== 'jaw') {
      if (M.forehead === 'diamond') {
        const r = diamond(l)
        if (r) return r
      } else if (l[0] > BROW.front && Math.abs(l[2]) < 0.26) {
        // a zig-zag (A) or a chevron pointing down (B) across the forehead, two tile rows tall
        const half = Math.max(BROW.half, TILE_H * 1.05) / D.HK
        const zz = M.forehead === 'zigzag' ? BROW.amp * (Math.abs(((((l[2] / BROW.period + 0.25) % 1) + 1) % 1) * 2 - 1) * 2 - 1) : -0.45 * (0.3 - Math.abs(l[2])) + 0.07
        const off = l[1] - (BROW.y + zz)
        if (Math.abs(off) < half) return 'band2'
        if (M.forehead === 'zigzag' && Math.abs(off - 2.2 * half) < half * 0.9) return 'band3'
        if (M.forehead === 'chevron' && Math.abs(off - 2.2 * half) < half * 0.9) return 'band1'
      }
      if (M.freckles && Math.abs(l[2]) > 0.18) for (const c of spots.cheek) if (Math.hypot(l[0] - c[0], l[1] - c[1]) * D.HK < FRECKLE.r) return 'mark'
    }
    return 'body'
  }
  // the light underside: the barrel's lowest part, and on to the chest's
  if (M.underside && (name === 'barrel' || name === 'chest' || name === 'shoulder' || name === 'rump')) {
    const B = D.S.barrel
    if (y + jit * 0.3 < B.c[1] - B.r[1] * 0.8 && x < D.S.foreX + 0.2 && x > D.S.hindX + 0.1) return 'light'
  }
  return 'body'
}

/** C's forehead diamond (head-local), with a fuchsia outline; null outside it */
function diamond(l: V3): Region | null {
  if (l[0] < 0.05) return null
  const d = Math.abs(l[2]) / DIAMOND.w + Math.abs(l[1] - DIAMOND.c[1]) / DIAMOND.h
  if (d < 1) return 'band1'
  if (d < 1 + DIAMOND.line) return 'band2'
  return null
}

function paint(D: Design, M: Marks, f: Field, parts: Part[], ears: readonly [Ear, Ear], min: V3, dims: V3): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const spots = freckleSpots()
  const all = [...parts, ears[0].part, ears[1].part]
  const sheaths = parts.filter((q) => (q.name !== 'tusk' && GROUP_OF[q.name] === 2) || q.name === 'trunk')
  const sheathNear = (p: V3) => sheaths.some((q) => q.dist(...p) < 0.012)
  // blocks of B³ cells far from every surface are skipped (the grid is big: the field is sampled once per block)
  const B = 4
  const reach = VOX * 5 + VOX * B * 0.87
  const near = new Uint8Array(Math.ceil(ni / B) * Math.ceil(nj / B) * Math.ceil(nk / B))
  const bi = Math.ceil(ni / B)
  const bj = Math.ceil(nj / B)
  for (let k = 0; k < nk; k += B)
    for (let j = 0; j < nj; j += B)
      for (let i = 0; i < ni; i += B) {
        const p: V3 = [min[0] + (i + B / 2) * VOX, min[1] + (j + B / 2) * VOX, min[2] + (k + B / 2) * VOX]
        const d = Math.min(Math.abs(f(...p)), ears[0].part.dist(...p), ears[1].part.dist(...p))
        near[i / B + bi * (j / B + bj * (k / B))] = d < reach ? 1 : 0
      }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        if (!near[Math.floor(i / B) + bi * (Math.floor(j / B) + bj * Math.floor(k / B))]) continue
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        // (cells a little way off the surface are painted too: a tile's centre laid back on its plane can land there)
        let best = VOX * 5
        let part: Part | null = null
        // the ears hang just off the neck: a cell counts as an ear's only where it's nearer the ear than the body's
        // surface (else the neck under the ear took the ear's colours)
        const fb = Math.abs(f(...p))
        const list = Math.min(ears[0].part.dist(...p), ears[1].part.dist(...p)) < fb ? all : parts
        for (const q of list) {
          if (dist3(...p, q.bc) - q.br > best) continue
          const d = q.dist(...p)
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part) continue
        const jit = (hash(i, j, k, 1) - 0.5) * TILE_H
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(D, M, part, p, jit, ears, spots, sheathNear))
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
/** root · neck · head · jaw · ears · the trunk's chain (7) · tail (2) · upper legs · lower legs (wrists / hocks) */
export const BONES = [
  'root',
  'neck',
  'head',
  'jaw',
  'earL',
  'earR',
  'trunk0',
  'trunk1',
  'trunk2',
  'trunk3',
  'trunk4',
  'trunk5',
  'trunk6',
  'tail',
  'tail2',
  'upFL',
  'upFR',
  'upBL',
  'upBR',
  'lowFL',
  'lowFR',
  'lowBL',
  'lowBR',
] as const
export const NECK_BONE = 1
export const HEAD_BONE = 2
export const JAW_BONE = 3
export const EAR_BONES = [4, 5] as const
export const TRUNK_BONE = 6
export const TRUNK_BONES = 7
export const TAIL_BONE = 13
export const UP_BONE = 15
export const LOW_BONE = 19
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 2, 2, 2, 6, 7, 8, 9, 10, 11, 0, 13, 0, 0, 0, 0, 15, 16, 17, 18]
/** the trunk's joints: where each of its bones starts, as a fraction of the trunk's length (the tip curls on more) */
export const TRUNK_JOINTS = [0.03, 0.17, 0.32, 0.47, 0.61, 0.74, 0.86]
/** how wide the trunk's weights blend across a joint (world) */
const TRUNK_BLEND = 0.1
/** the neck's pivot (in the shoulders) and the head's (the poll, behind the skull at the ears' height) */
const NECK_PIVOT = (D: Design): V3 => [D.S.neck[0]![0] - 0.1, D.S.neck[0]![1], 0]
const POLL = (D: Design): V3 => D.hat([-0.3, 0.02, 0])

/** skinning groups: parts that move together */
const GROUP_OF: Record<string, number> = {
  barrel: 0,
  shoulder: 0,
  rump: 0,
  chest: 0,
  neck: 1,
  cranium: 2,
  face: 2,
  cheek: 2,
  sheath: 2,
  jaw: 2,
  tusk: 2,
  trunk: 3,
  tail: 4,
  tassel: 4,
  ...Object.fromEntries(LEGS.map((k, i) => [`leg${k}`, 5 + i] as const)),
}
const GROUPS = 9
const SKIN_TAU = 0.05

/** Bone weights for a rest-pose point on the body (the ears are rigid, see buildElefante); `jawShare` is how much of
 * the head's weight the jaw takes there. */
function skinner(D: Design, parts: Part[], legs: Part[], jawShare: (p: V3) => number) {
  const tusks = parts.filter((q) => q.name === 'tusk')
  const tuskDist = (p: V3) => Math.min(...tusks.map((t) => (dist3(...p, t.bc) - t.br > 0.1 ? 1 : t.dist(...p))))
  const d = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const e = new Float64Array(GROUPS)
  const a = NECK_PIVOT(D)
  const b = POLL(D)
  const ndir = norm(sub(b, a))
  const nlen = len(sub(b, a))
  const knees = LEGS.map((k) => legPts(D, k)[1]![1])
  const joints = TRUNK_JOINTS.map((t) => t * D.trunkLen)
  const tailMid = D.S.tail[1]![1]
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (dist3(...p, q.bc) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    for (const [i, q] of legs.entries()) d[5 + i] = dist3(...p, q.bc) - q.br > 0.3 ? Infinity : q.dist(...p)
    // only the nearest leg counts (no webs between legs)
    let leg = 5
    for (let g = 6; g < 9; g++) if (d[g]! < d[leg]!) leg = g
    for (let g = 5; g < 9; g++) if (g !== leg) d[g] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    for (let g = 0; g < GROUPS; g++) e[g] = e[g]! / sum
    // the body's, the neck's and the head's shares by how far along the neck the point is
    const bnh = e[0]! + e[1]! + e[2]!
    const s = dot(sub(p, a), ndir) / nlen
    const toNeck = smooth(-0.1, 0.35, s)
    const headOwn = e[2]! / (bnh || 1)
    const head = Math.max(smooth(0.95, 1.15, s), headOwn * smooth(0.6, 0.9, s))
    w.fill(0)
    w[0] = bnh * (1 - toNeck) * (1 - head)
    w[NECK_BONE] = bnh * toNeck * (1 - head)
    w[HEAD_BONE] = bnh * head
    // the trunk: its share split along its length between the chain's bones (none on or round the tusks: they ride the
    // head, and a tusk's root pulled along by the trunk's root tore its sheath open as the trunk curled)
    const off = smooth(0.012, 0.045, tuskDist(p))
    w[HEAD_BONE] = w[HEAD_BONE]! + e[3]! * (1 - off)
    const tw = e[3]! * off
    if (tw > 1e-4) {
      const { s: ts } = D.trunkS(p)
      let prev = 1
      for (let i = 0; i < TRUNK_BONES; i++) {
        const next = i + 1 < TRUNK_BONES ? smooth(joints[i + 1]! - TRUNK_BLEND, joints[i + 1]! + TRUNK_BLEND, ts) : 0
        w[TRUNK_BONE + i] = tw * (prev - next)
        prev = next
      }
      // the root's first stretch stays the head's
      const root = 1 - smooth(joints[0]! - 0.05, joints[0]! + 0.12, ts)
      w[HEAD_BONE] = w[HEAD_BONE]! + w[TRUNK_BONE]! * root
      w[TRUNK_BONE] = w[TRUNK_BONE]! * (1 - root)
    }
    // the tail: its lower half on the second bone
    const tl = e[4]!
    const low = smooth(tailMid + 0.1, tailMid - 0.1, p[1])
    w[TAIL_BONE] = tl * (1 - low)
    w[TAIL_BONE + 1] = tl * low
    // each leg splits between its upper and lower bone at the wrist / hock
    for (let i = 0; i < 4; i++) {
      const lw = e[5 + i]!
      const ky = knees[i]!
      const lo = smooth(ky + 0.08, ky - 0.08, p[1])
      w[UP_BONE + i] = lw * (1 - lo)
      w[LOW_BONE + i] = lw * lo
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
function skinOf(pos: THREE.BufferAttribute, weights: (p: V3, i: number) => Float64Array) {
  const idx = new Uint16Array(pos.count * 4)
  const wt = new Float32Array(pos.count * 4)
  const order = BONES.map((_, i) => i)
  for (let v = 0; v < pos.count; v++) {
    const w = weights([pos.getX(v), pos.getY(v), pos.getZ(v)], v)
    order.sort((a, b) => w[b]! - w[a]!)
    let s = 0
    for (let j = 0; j < 4; j++) s += w[order[j]!]!
    for (let j = 0; j < 4; j++) {
      idx[v * 4 + j] = order[j]!
      wt[v * 4 + j] = w[order[j]!]! / s
    }
  }
  return { idx, wt }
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
/** where the eyes sit: rays from inside the head out to its sides below the dome, a little forward, in front of the
 * ears' root and above the tusk sheaths */
const EYE_FROM: V3 = [0.12, -0.02, 0]
const EYE_DIR: V3 = [0.5, 0.14, 0.85]
/**
 * The mouth: a slit (a slab) carved right through under the trunk's root in front of the corners, so the lower jaw
 * and the pointed lower lip come apart from the head there and, opened, the camera sees through the gap from the side
 * (the vaca's `through`). Its mid-surface (head-local) runs at `y` at x = `x0`, rising `rise` per unit back to the
 * corners at `back`; it stops at `front` and within `side` of the midline. Its half-height is ≥ 1.5 mesher cells (or
 * the lips fuse into a curtain as it opens). The trunk and the tusks are kept whole (`keep`).
 */
const SLIT_CELLS = 1.5
const MOUTH = { y: -0.425, x0: 0.1, rise: 0.25, back: -0.02, front: 0.42, side: 0.45, round: 0.05, keep: 0.02 }
const SLIT_H = SLIT_CELLS * MESH_H
/** the jaw's hinge (head-local): at the mouth's corners, a little above the slit */
const JAW_HINGE: V3 = [MOUTH.back + 0.02, -0.37, 0]
/** the jaw's rest: slid up (world) by the slit's whole gap, so the lips press shut; the clips open it from there */
const JAW_SHUT = 2 * SLIT_H
/** The mouth's and nostrils' ink bands: a plum rim just inside the lips, dark deeper, near black at the back (drawn
 * flat by the stage). */
export const MOUTH_INK: Ink = [
  { below: 0.004, color: [0x6a, 0x2c, 0x44] },
  { below: -0.008, color: [0x2e, 0x12, 0x1c] },
  { below: -0.026, color: [0x10, 0x06, 0x09] },
]
/** the nostrils: commas in the trunk tip's end, either side of its middle */
const NOSTRIL = { off: 0.36, r: [0.024, 0.02, 0.034] as V3, tail: 0.02 }

/** Eyes, nostrils and mouth, placed on the plain body field `f`; `carve` cuts them in, `inkAt` colours them. */
function face(D: Design, f: Field, eyeScale: number, trunk: Part, tusks: Part[]) {
  const { hat, hlocal, HK } = D
  const S = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, hat(EYE_FROM), [EYE_DIR[0], EYE_DIR[1], EYE_DIR[2] * side])
    return { p: add(p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: norm([1, 0.05, 0]) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET.out) * S), r: SOCKET.r * S }))

  // the trunk's tip: a flat end disc with two comma nostrils, and the finger lips on its rim
  const last = D.trunkPts[D.trunkPts.length - 1]!
  const prev = D.trunkPts[D.trunkPts.length - 3]!
  const tipDir = norm(sub(last.p, prev.p))
  const tipUp = norm(cross([0, 0, 1], tipDir))
  const endC = add(last.p, tipDir, last.r * 0.45)
  const nostrils: Part[] = []
  for (const side of [1, -1]) {
    const c = add(add(endC, [0, 0, 1], side * NOSTRIL.off * last.r), tipDir, -0.004)
    const axes: [V3, V3, V3] = [tipUp, [0, 0, 1], tipDir]
    nostrils.push(ellipsoid('nostril', c, NOSTRIL.r, 0, axes))
    nostrils.push(ellipsoid('nostril', add(add(c, tipUp, -NOSTRIL.tail), [0, 0, 1], side * 0.008), mul(NOSTRIL.r, 0.7), 0, axes))
  }
  const fingers: Part[] = (D.S.fingers === 2 ? [1, -1] : [1]).map((s) => ellipsoid('trunk', add(add(endC, tipUp, s * last.r * 0.78), tipDir, 0.005), [0.03, 0.028, 0.04], 0, [tipUp, tipDir, [0, 0, 1]]))

  // the slit's mid-surface (head-local height at head-local x)
  const slitY = (x: number) => MOUTH.y + MOUTH.rise * (MOUTH.x0 - x)
  const h = SLIT_H / HK
  const tuskDist = (p: V3) => Math.min(...tusks.map((t) => (dist3(...p, t.bc) - t.br > 0.1 ? 1 : t.dist(...p))))
  const trunkDist = (p: V3) => (dist3(...p, trunk.bc) - trunk.br > 0.1 ? 1 : trunk.dist(...p))
  const inBox = (l: V3) => l[0] > MOUTH.back - 0.1 && l[0] < MOUTH.front + 0.1 && Math.abs(l[2]) < MOUTH.side + 0.1 && Math.abs(l[1] - slitY(l[0])) < 0.2
  /** the slit: negative inside (world units) */
  const slit = (p: V3) => {
    const l = hlocal(p)
    if (!inBox(l)) return 1
    const off = Math.abs(l[1] - slitY(l[0]))
    const dy = (off - h) * HK
    // the back edge rounds off toward the slab's faces, so the corners close softly
    const back = (MOUTH.back + MOUTH.round * (off / (h * 3)) ** 2 - l[0]) * HK
    const front = (l[0] - MOUTH.front) * HK
    const sideE = (Math.abs(l[2]) - MOUTH.side) * HK
    let d = Math.max(dy, back, front, sideE)
    // the trunk and the tusks stay whole
    d = Math.max(d, MOUTH.keep - trunkDist(p), MOUTH.keep - tuskDist(p))
    return d
  }
  /** how much of the head's weight at p the jaw takes: all of it under the slit, none over it */
  const jawShare = (p: V3) => {
    const l = hlocal(p)
    if (l[0] < MOUTH.back - 0.08 || l[0] > MOUTH.front + 0.1 || Math.abs(l[2]) > MOUTH.side + 0.05) return 0
    const below = (slitY(l[0]) - l[1]) * HK
    const keep = smooth(0.015, 0.05, trunkDist(p)) * smooth(0.015, 0.05, tuskDist(p))
    return smooth(-0.004, 0.004, below) * smooth(MOUTH.back - 0.07, MOUTH.back + 0.02, l[0]) * keep
  }

  /** the face carved into a field */
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      const p: V3 = [x, y, z]
      let d = base(x, y, z)
      for (const s of sockets) if (dist3(x, y, z, s.c) < s.r + 0.05) d = smax(d, -(dist3(x, y, z, s.c) - s.r), SOCKET.k)
      if (dist3(x, y, z, endC) < last.r * 2.2) {
        // the tip cut flat, the finger lips on its rim, the nostrils in it
        d = smax(d, dot(sub(p, endC), tipDir), 0.02)
        for (const fg of fingers) d = smin(d, fg.dist(x, y, z), 0.02)
        for (const o of nostrils) d = smax(d, -o.dist(x, y, z), 0.006)
      }
      const s = slit(p)
      if (s < 0.05) d = smax(d, -s, 0.006)
      return d
    }
  /** The ink: the slit's walls by depth (a plum rim just inside the lips, dark deeper), the nostrils likewise. */
  const inkAt = (p: V3) => {
    const depth = Math.max(0, -f(...p))
    let k = 1
    if (dist3(...p, endC) < last.r * 1.6) {
      let o = 1
      for (const q of nostrils) o = Math.min(o, q.dist(...p))
      if (o < 0.012) k = Math.min(k, 0.006 - depth * 1.6 + Math.max(0, o) * 0.5)
    }
    if (slit(p) < 0.012) k = Math.min(k, 0.012 - depth * 1.4)
    return k
  }
  /** is p on the lips' rim (pinned when simplifying) */
  const lipRim = (p: V3) => {
    const l = hlocal(p)
    if (!inBox(l)) return false
    return Math.abs(slit(p)) < 0.03 && -f(...p) < 0.04
  }
  // the front of the mouth, between the lips (head-local → world): where the trunk feeds it
  const bite = hat([0.2, slitY(0.2), 0])
  return { eyes, carve, inkAt, jawShare, lipRim, bite, endC, tipDir, nostrils }
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept per bone (BONES order): the back line and rump (root), the ears' rims (small and
 * flat), the tassel; none on the face, trunk, tusks, legs, feet or belly */
const FLAP_KEEP: number[] = BONES.map((b) => (b === 'root' ? 0.07 : b === 'earL' || b === 'earR' ? 0.2 : b === 'tail2' ? 0.7 : 0))

/** Silhouette flaps, grouped by the bone they ride (only where that bone holds ≥ 95% of the skin). */
function bodyFlaps(D: Design, body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, boneAt: (p: V3) => { b: number; w: number }, ears: readonly [Ear, Ear], color: Record<Region, Rgb>): Flap[][] {
  const toward = norm([-1, -0.3, 0])
  const B = D.S.barrel
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      const r = regionAt(tiles, p)
      if (r === 'light' || BARE_REGIONS.includes(r)) return null
      const { b, w } = boneAt(p)
      if (w < 0.95) return null
      if (b === 0) {
        // the back line and the rump only
        if (p[1] < B.c[1] + B.r[1] * 0.45 && p[0] > D.S.hindX) return null
        if (p[1] < B.c[1] - B.r[1] * 0.2) return null
      }
      if (b === EAR_BONES[0] || b === EAR_BONES[1]) {
        // the ear's rim, away from the hinge
        const e = ears[b - EAR_BONES[0]]!
        if (segDist(p, e.top, e.bottom).d < 0.15) return null
      }
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? color[r] : null
    },
    (p) => {
      const { b } = boneAt(p)
      return b === TAIL_BONE + 1 ? [0, -1, 0] : b === EAR_BONES[0] || b === EAR_BONES[1] ? [0, -1, 0] : toward
    },
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const { b } = boneAt(f.p)
    if (b === EAR_BONES[0] || b === EAR_BONES[1] || (b === 0 && f.n[1] > 0.7)) {
      // the ears' rims and the very top of the back: small and lying flat
      f.scale *= 0.7
      f.lift *= 0.5
    }
    out[b]!.push(f)
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Elefante {
  /** the whole body with the ears, skinned to BONES; it carries `ink` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  eyeScale: number
  flaps: Flap[][]
  /** each bone's pivot (rest pose) and the jaw's rest position under the head (slid up to shut the mouth) */
  pivots: V3[]
  jawRest: V3
  /** each ear's hinge axis (rest pose, + spreads it out and forward) */
  earAxes: V3[]
  /** the front of the mouth between the lips, and the trunk tip's end (rest pose): the eat clip's feeding points */
  bite: V3
  tip: V3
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

/** the body's mesh and the ears', concatenated (attributes by name), indices offset */
function concat(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry()
  const names = Object.keys(geos[0]!.attributes)
  for (const name of names) {
    const first = geos[0]!.attributes[name] as THREE.BufferAttribute
    const n = first.itemSize
    const total = geos.reduce((a, g) => a + (g.attributes[name] as THREE.BufferAttribute).count, 0)
    const arr = new (first.array.constructor as new (len: number) => THREE.TypedArray)(total * n)
    let o = 0
    for (const g of geos) {
      const a = g.attributes[name] as THREE.BufferAttribute
      arr.set(a.array as ArrayLike<number>, o)
      o += a.count * n
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, n))
  }
  const idx: number[] = []
  let base = 0
  for (const g of geos) {
    const ix = g.index!.array
    for (let i = 0; i < ix.length; i++) idx.push(ix[i]! + base)
    base += g.attributes.position!.count
  }
  out.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1))
  return out
}

export function buildElefante(variant: ElefanteVariant, palette: ElefanteVariant, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Elefante {
  const D = design(variant)
  const M = MARKS[palette]
  const eyeScale = D.S.eye * D.HK
  const { all: core, trunk, tusks } = bodyParts(D)
  const legs = LEGS.map((k) => legPart(D, k))
  const legParts = legs.map((l) => l.leg)
  const parts = [...core, ...legParts, ...legs.flatMap((l) => l.nails)]
  const plain = elefanteField(D, core, legParts)
  const ears = [earOf(D, plain, 1), earOf(D, plain, -1)] as const
  const F = face(D, plain, eyeScale, trunk, tusks)
  const f = F.carve(plain)
  const b = bounds([...core, ...legParts], 0.04)
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  const weights = skinner(D, core, legParts, F.jawShare)
  // the ears: meshed on their own (a hinged piece each), rigid on their bones
  const earGeos = ears.map((e) => {
    const lo: V3 = [e.part.bc[0] - e.part.br, e.part.bc[1] - e.part.br, e.part.bc[2] - e.part.br]
    const hi: V3 = [e.part.bc[0] + e.part.br, e.part.bc[1] + e.part.br, e.part.bc[2] + e.part.br]
    return surfaceNets(e.part.dist, lo, hi, MESH_H)
  })
  const geos = [body, ...earGeos]
  const whole = new Float64Array(BONES.length)
  for (const [gi, g] of geos.entries()) {
    const pos = g.attributes.position as THREE.BufferAttribute
    const ink = new Float32Array(pos.count)
    for (let i = 0; i < pos.count; i++) ink[i] = gi === 0 ? F.inkAt([pos.getX(i), pos.getY(i), pos.getZ(i)]) : 1
    g.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
    const { idx, wt } = skinOf(pos, (p) => {
      if (gi === 0) return weights(p)
      whole.fill(0)
      whole[EAR_BONES[gi - 1]!] = 1
      return whole
    })
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4))
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wt, 4))
  }
  const merged = concat(geos)
  // pinned: only the lips' rim (the slit's edges step with the mesher's cells)
  const mpos = merged.attributes.position as THREE.BufferAttribute
  const lock = new Uint8Array(mpos.count)
  const bodyCount = body.attributes.position!.count
  for (let i = 0; i < bodyCount; i++) lock[i] = F.lipRim([mpos.getX(i), mpos.getY(i), mpos.getZ(i)]) ? 1 : 0
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]! + 0.2) / VOX) + 1) as V3
  const pmin: V3 = [b.min[0] - 0.1, b.min[1], b.min[2] - 0.1]
  const tiles = paint(D, M, f, parts, ears, pmin, dims)
  const boneAt = (p: V3) => {
    for (const [i, e] of ears.entries()) if (e.part.dist(...p) < 0.012) return { b: EAR_BONES[i]!, w: 1 }
    const w = weights(p)
    const bb = dominant(w)
    return { b: bb, w: w[bb]! }
  }
  const out = simplify ? simplifyMesh(merged, simplify, lock) : merged
  const flaps = bodyFlaps(D, out, tiles, flapSettings, boneAt, ears, PALETTES[palette])
  const joints = TRUNK_JOINTS.map((t) => D.trunkAt(t * D.trunkLen).p)
  const T = D.S.tail
  const pivots: V3[] = [
    [0, 0, 0],
    NECK_PIVOT(D),
    POLL(D),
    D.hat(JAW_HINGE),
    mul(add(ears[0].top, ears[0].bottom), 0.5),
    mul(add(ears[1].top, ears[1].bottom), 0.5),
    ...joints,
    [T[0]![0], T[0]![1], 0],
    [T[1]![0], T[1]![1], 0],
    ...LEGS.map((k) => legPts(D, k)[0]!),
    ...LEGS.map((k) => legPts(D, k)[1]!),
  ]
  const jawRest = add(sub(pivots[JAW_BONE]!, pivots[HEAD_BONE]!), [0, 1, 0], JAW_SHUT)
  return {
    body: out,
    tiles,
    eyes: F.eyes,
    eyeScale,
    flaps,
    pivots,
    jawRest,
    earAxes: ears.map((e) => e.axis),
    bite: F.bite,
    tip: F.endC,
  }
}

/** The build's inner pieces, for numeric checks (clearances, reach) run on the builder in Node. */
export function elefanteParts(variant: ElefanteVariant) {
  const D = design(variant)
  const { all: core, trunk, tusks } = bodyParts(D)
  const legs = LEGS.map((k) => legPart(D, k).leg)
  const plain = elefanteField(D, core, legs)
  const ears = [earOf(D, plain, 1), earOf(D, plain, -1)] as const
  const F = face(D, plain, D.S.eye * D.HK, trunk, tusks)
  return { D, core, legs, plain, ears, trunk, tusks, F }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface ElefantePose {
  /** whole-body bob (world units) and breath (a tiny swell about the ground) */
  bob: number
  breath: number
  /** the body's roll (rad, + = leaning to its left) and rearing about the hind hips (rad, + = the front up) */
  roll: number
  rear: number
  /** neck raise and head nod (rad, + = up), head turn (+ = toward its left) */
  neck: number
  nod: number
  headYaw: number
  /** per ear [left, right]: the spread about the root line (rad, + = out and forward) */
  ears: [number, number]
  /** per trunk joint (7): the bend (rad, + = the tip forward and up, − = back and under) and the sideways swing */
  trunk: number[]
  trunkSide: number[]
  /** the jaw: open (rad, + = the lower lip drops) and a sideways grind */
  jaw: number
  jawSide: number
  /** the tail's swing (rad): sideways and fore-aft, and the tassel's lag */
  tail: number
  tailBack: number
  tassel: number
  /** per leg FL, FR, BL, BR: swing at the shoulder / hip (+ = forward) and fold at the wrist / hock (+ = foot back) */
  hip: [number, number, number, number]
  knee: [number, number, number, number]
}

const ZERO7 = () => [0, 0, 0, 0, 0, 0, 0]
export const FROZEN: ElefantePose = {
  bob: 0,
  breath: 1,
  roll: 0,
  rear: 0,
  neck: 0,
  nod: 0,
  headYaw: 0,
  ears: [0, 0],
  trunk: ZERO7(),
  trunkSide: ZERO7(),
  jaw: 0,
  jawSide: 0,
  tail: 0,
  tailBack: 0,
  tassel: 0,
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
}

/** How much of each motion (1 = as designed) and the rate (× the clip's). */
export interface ElefanteAmount {
  legs: number
  head: number
  trunk: number
  ears: number
  tail: number
  bob: number
  rate: number
}
export const ELEFANTE_AMOUNT: ElefanteAmount = { legs: 1, head: 1, trunk: 1, ears: 1, tail: 1, bob: 1, rate: 1 }

/** one stride (s): slow and heavy */
export const STRIDE = 1.7
/** leg phases (FL, FR, BL, BR) as fractions of the stride: a lateral-sequence amble (left hind, left fore, right hind,
 * right fore, each fore leg lifting a quarter after the hind on its side), not diagonal pairs */
const LEG_PHASE = [0.25, 0.75, 0, 0.5]
/** the trunk's pendulum: each joint's share of the swing, and its lag behind the one above (rad of the stride) */
const TRUNK_SWING = [0.05, 0.06, 0.07, 0.08, 0.09, 0.1, 0.1]
const TRUNK_LAG = 0.45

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
/** a keyframed pose array: [time, values[]] */
const keyedArr = (tab: [number, number[]][], t: number, n: number) => Array.from({ length: n }, (_, i) => keyed(tab.map(([tt, v]) => [tt, v[i] ?? 0] as [number, number]), t))

/**
 * The walk on the spot: the elephant's amble. Each leg swings nearly straight from the shoulder / hip, folding a
 * little at the wrist / hock only while it swings forward (the foot lifting flat); a small bob and roll; the head
 * nodding gently; the trunk swinging like a pendulum, each joint lagging the one above; the ears flapping slowly;
 * the tail swinging.
 */
export function walkPose(t: number, headYaw = 0, a: ElefanteAmount = ELEFANTE_AMOUNT): ElefantePose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const hip = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.2 : 0.18) * Math.sin(ph - 2 * Math.PI * o)) as ElefantePose['hip']
  // the fold: only on the forward swing (the cosine's positive half), the fore wrist more than the hind hock
  const knee = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.55 : 0.4) * Math.max(0, Math.cos(ph - 2 * Math.PI * o)) ** 1.6) as ElefantePose['knee']
  const breath = Math.sin((2 * Math.PI * t) / 3.8)
  return {
    ...FROZEN,
    bob: -a.bob * 0.014 * (1 - Math.cos(2 * ph)),
    breath: 1 + 0.006 * breath,
    roll: -a.bob * 0.022 * Math.sin(ph + 0.8),
    neck: a.head * 0.02 * Math.sin(2 * ph + 1.1),
    nod: a.head * 0.045 * Math.sin(2 * ph + 0.4),
    headYaw: headYaw + a.head * 0.05 * Math.sin(ph + 0.4),
    ears: [a.ears * (0.12 + 0.1 * Math.sin(ph - 0.6)), a.ears * (0.12 + 0.1 * Math.sin(ph + Math.PI - 0.6))],
    trunk: TRUNK_SWING.map((s, i) => a.trunk * (0.06 * (i > 4 ? 1 : 0) + s * Math.sin(2 * ph - 0.9 - TRUNK_LAG * i))),
    trunkSide: TRUNK_SWING.map((s, i) => a.trunk * (i < 2 ? 0 : 0.5 * s) * Math.sin(ph - 1.2 - TRUNK_LAG * i)),
    tail: a.tail * 0.22 * Math.sin(ph + 0.6),
    tailBack: a.tail * 0.05,
    tassel: a.tail * 0.3 * Math.sin(ph - 0.3),
    hip,
    knee,
  }
}

/** Standing about (9 s, repeating): the weight shifting from foot to foot, the trunk swaying and its tip curling and
 * uncurling, slow ear fans (out 20–40° and back), the tail flicking (blinks: blinkAt). */
export function idlePose(t: number, headYaw = 0, a: ElefanteAmount = ELEFANTE_AMOUNT): ElefantePose {
  const u = t % 9
  const breath = Math.sin((2 * Math.PI * t) / 3.9)
  // the weight on one side, then the other
  const shift = Math.sin((2 * Math.PI * t) / 4.5)
  const fanL = keyed(
    [
      [0, 0],
      [1.2, 0.55],
      [2.2, 0.15],
      [3.1, 0.6],
      [4.2, 0.05],
      [6.2, 0.05],
      [7.2, 0.45],
      [8.4, 0],
    ],
    u,
  )
  const fanR = keyed(
    [
      [0, 0.05],
      [1.4, 0.5],
      [2.4, 0.12],
      [3.3, 0.55],
      [4.4, 0.05],
      [6.4, 0.08],
      [7.4, 0.5],
      [8.6, 0.05],
    ],
    u,
  )
  // the tip curls up (4–6 s) and uncurls
  const curl = keyed(
    [
      [3.5, 0],
      [4.6, 1],
      [5.8, 1],
      [6.9, 0],
    ],
    u,
  )
  const sway = Math.sin((2 * Math.PI * t) / 3.1)
  return {
    ...FROZEN,
    bob: a.bob * -0.006 * (1 - breath),
    breath: 1 + a.bob * 0.01 * breath,
    roll: a.bob * 0.018 * shift,
    neck: a.head * 0.02 * breath,
    nod: a.head * (0.03 * Math.sin((2 * Math.PI * t) / 5.3) + 0.06 * curl),
    headYaw: headYaw + a.head * 0.08 * Math.sin((2 * Math.PI * t) / 7.1),
    ears: [a.ears * fanL, a.ears * fanR],
    trunk: [0, 0.02, 0.04, 0.1, 0.22, 0.3, 0.25].map((c, i) => a.trunk * (c * curl + (i > 4 ? 0.05 : 0) + 0.03 * Math.sin((2 * Math.PI * t) / 3.1 - 0.5 * i))),
    trunkSide: [0, 0, 0.03, 0.05, 0.06, 0.06, 0.05].map((s, i) => a.trunk * s * sway * Math.cos(0.4 * i)),
    tail: a.tail * 0.18 * Math.sin((2 * Math.PI * t) / 2.3),
    tassel: a.tail * 0.25 * Math.sin((2 * Math.PI * t) / 2.3 - 0.8),
    hip: [a.legs * 0.02 * shift, a.legs * -0.02 * shift, a.legs * 0.02 * shift, a.legs * -0.02 * shift],
  }
}

/** one feed (s): reach down, grasp, curl up to the mouth, feed, chew, and the trunk back down for another bunch */
export const EAT = 7
/** the eat clip's key times (s): the tip at the tuft, grasping; the bunch lifted; at the mouth; fed in */
export const EAT_T = { reach: 1.1, grasp: 1.6, lift: 2.1, mouth: 3.0, fed: 3.5, chewTo: 5.6 }
/** the trunk's joints (rad) at the eat clip's key poses, solved by forward kinematics on the pivots (the builder's
 * check script): the tip's end at the tuft's top, curled round it, then at the front of the open mouth, the trunk
 * clear of the tusks, the head and itself throughout */
export interface EatKeys {
  reach: number[]
  grasp: number[]
  mouth: number[]
  /** the head's nod at the tuft and at the mouth */
  nod: [number, number]
}
export const EAT_KEYS: Record<ElefanteVariant, EatKeys> = {
  A: { reach: [0.1, 0.05, -0.25, 0.27, -0.02, 0.05, 0.21], grasp: [0.4, -0.25, 0.05, -0.01, -0.43, -0.14, 0.21], mouth: [0.77, 0.23, -0.5, -1, -1.1, -1.2, -0.52], nod: [-0.06, 0.08] },
  B: { reach: [0.26, -0.04, -0.28, 0.07, 0.07, -0.07, -0.18], grasp: [0.28, -0.03, -0.34, -0.01, 0, -0.12, -0.24], mouth: [0.84, 0.23, -0.47, -1, -1.1, -1.02, -1.08], nod: [-0.06, 0.08] },
  C: { reach: [0.1, 0.05, -0.25, 0.28, -0.08, 0.1, 0.25], grasp: [0.4, -0.25, 0.05, 0.07, -0.55, -0.14, 0.26], mouth: [0.82, 0.13, -0.5, -1, -1.1, -1.21, -0.54], nod: [-0.06, 0.08] },
}
/** the grass tuft's height: B's short trunk ends at its knees, so its food is brought up to it (a taller clump) */
export const TUFT_H: Record<ElefanteVariant, number> = { A: 0.34, B: 0.62, C: 0.34 }
/** how wide the jaw opens (rad): as the trunk feeds it, and chewing */
export const JAW_OPEN = { feed: 0.5, chew: 0.15 }

/**
 * Eating grass: the trunk reaches down and forward to the tuft in front of the fore feet (–1.1 s), curls its tip
 * round a bunch (–1.6 s), lifts it and curls up and under to the mouth while the jaw drops open (–3.0 s), feeds it in
 * (–3.5 s), then the jaw chews (forward-back and a little sideways) as the trunk goes back down (–5.6 s), a pause.
 */
export function eatPose(t: number, headYaw = 0, a: ElefanteAmount = ELEFANTE_AMOUNT, v: ElefanteVariant = 'A'): ElefantePose {
  const u = (t * a.rate) % EAT
  const K = EAT_KEYS[v]
  const T = EAT_T
  const rest = ZERO7()
  const trunk = keyedArr(
    [
      [0, rest],
      [T.reach, K.reach],
      [T.grasp, K.grasp],
      [T.lift, K.grasp.map((g, i) => g * 0.7 + K.mouth[i]! * 0.3)],
      [T.mouth, K.mouth],
      [T.fed, K.mouth],
      [T.chewTo, rest],
    ],
    u,
    7,
  )
  const nod = keyed(
    [
      [0, 0],
      [T.reach, K.nod[0]],
      [T.grasp, K.nod[0]],
      [T.mouth, K.nod[1]],
      [T.fed + 0.4, K.nod[1]],
      [T.chewTo, 0],
    ],
    u,
  )
  // the jaw drops as the tip comes to the mouth, shuts on the bunch, then chews
  const open = keyed(
    [
      [T.lift + 0.3, 0],
      [T.mouth - 0.1, 1],
      [T.fed, 1],
      [T.fed + 0.25, 0],
    ],
    u,
  )
  const chewOn = smooth(T.fed + 0.2, T.fed + 0.4, u) * (1 - smooth(T.chewTo - 0.3, T.chewTo, u))
  const cp = 2 * Math.PI * 1.6 * (u - T.fed - 0.2)
  const chew = chewOn * (0.5 - 0.5 * Math.cos(cp))
  const grind = chewOn * Math.sin(cp - 0.8)
  const breath = Math.sin((2 * Math.PI * t) / 3.9)
  return {
    ...FROZEN,
    bob: a.bob * -0.006 * (1 - breath),
    breath: 1 + a.bob * 0.01 * breath,
    nod: a.head * nod,
    headYaw: headYaw * (1 - smooth(0, T.reach, u) * (1 - smooth(T.fed, T.chewTo, u))),
    ears: [a.ears * (0.08 + 0.05 * chew), a.ears * (0.08 + 0.05 * chew)],
    trunk: trunk.map((x) => x * a.trunk),
    jaw: a.head * (JAW_OPEN.feed * open + JAW_OPEN.chew * chew),
    jawSide: a.head * 0.05 * grind,
    tail: a.tail * 0.12 * Math.sin((2 * Math.PI * t) / 2.3),
    tassel: a.tail * 0.2 * Math.sin((2 * Math.PI * t) / 2.3 - 0.8),
    hip: [a.legs * 0.03, a.legs * -0.02, 0, 0],
  }
}

/** one trumpet (s) */
export const TRUMPET = 5.5
/** the trumpet's trunk (rad per joint): curled up in an S, then the tip raised high */
const TRUMPET_TRUNK = { s: [0.75, 0.55, 0.45, 0.25, -0.2, -0.45, -0.3], high: [0.95, 0.6, 0.45, 0.3, 0.1, -0.15, -0.3] }

/**
 * Trumpeting: the fore body rears back a little and the head lifts (–1.0 s), the ears spread wide forward and out
 * (60–70°), the trunk curls up and back in an S and then its tip raises high (–1.8 s) while the mouth opens under it;
 * held with a shake of the ears (–3.4 s), then back down (–4.6 s).
 */
export function trumpetPose(t: number, headYaw = 0, a: ElefanteAmount = ELEFANTE_AMOUNT): ElefantePose {
  const u = (t * a.rate) % TRUMPET
  const up = keyed(
    [
      [0.2, 0],
      [1.0, 1],
      [3.4, 1],
      [4.6, 0],
    ],
    u,
  )
  const high = keyed(
    [
      [1.0, 0],
      [1.8, 1],
      [3.2, 1],
      [3.9, 0],
    ],
    u,
  )
  const blast = keyed(
    [
      [1.5, 0],
      [1.9, 1],
      [3.2, 1],
      [3.7, 0],
    ],
    u,
  )
  const shake = blast * Math.sin(2 * Math.PI * 3.2 * u) * 0.06
  const trunk = TRUMPET_TRUNK.s.map((s, i) => a.trunk * up * (s + (TRUMPET_TRUNK.high[i]! - s) * high))
  return {
    ...FROZEN,
    bob: 0,
    breath: 1 + 0.012 * blast,
    rear: a.legs * 0.05 * up,
    neck: a.head * 0.08 * up,
    nod: a.head * (0.2 * up + 0.05 * blast),
    headYaw: headYaw * (1 - up),
    ears: [a.ears * (1.15 * up + shake), a.ears * (1.15 * up - shake)],
    trunk,
    trunkSide: ZERO7(),
    jaw: a.head * 0.36 * blast,
    tail: a.tail * 0.35 * blast * Math.sin(2 * Math.PI * 1.5 * u),
    tailBack: a.tail * 0.3 * up,
    tassel: a.tail * 0.3 * blast,
    hip: [a.legs * 0.1 * up, a.legs * 0.1 * up, a.legs * -0.05 * up, a.legs * -0.05 * up],
    knee: [0, 0, 0, 0],
  }
}

/** The blinks: every 3–4 s at uneven gaps with the odd double blink, over one BLINK_PERIOD (s, repeating); each closes
 * fast, holds a moment and opens more slowly. */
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

const quat = new THREE.Quaternion()
const axisV = new THREE.Vector3()
/** Sets the rig's bones (in BONES order) to a pose; `rig` is the model's pivots, the jaw's rest and the ears' axes. */
export function applyPose(bones: THREE.Bone[], pose: ElefantePose, rig: { pivots: V3[]; jawRest: V3; earAxes: V3[] }) {
  const [root, neck, head] = bones as [THREE.Bone, THREE.Bone, THREE.Bone]
  // rearing turns the body about the hind hips (the hind legs turn back by as much, so their feet stay put)
  const hp = rig.pivots[UP_BONE + 2]!
  const c = Math.cos(pose.rear)
  const s = Math.sin(pose.rear)
  root.position.set(hp[0] - (hp[0] * c - hp[1] * s), hp[1] - (hp[0] * s + hp[1] * c) + pose.bob, 0)
  root.rotation.set(pose.roll, 0, pose.rear)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  neck.rotation.set(0, 0, pose.neck)
  head.rotation.set(0, -pose.headYaw, pose.nod, 'YZX')
  for (let i = 0; i < 2; i++) {
    const ax = rig.earAxes[i]!
    quat.setFromAxisAngle(axisV.set(ax[0], ax[1], ax[2]), pose.ears[i]!)
    bones[EAR_BONES[i]!]!.quaternion.copy(quat)
  }
  for (let i = 0; i < TRUNK_BONES; i++) bones[TRUNK_BONE + i]!.rotation.set(pose.trunkSide[i] ?? 0, 0, pose.trunk[i] ?? 0)
  bones[TAIL_BONE]!.rotation.set(pose.tail, 0, -pose.tailBack)
  bones[TAIL_BONE + 1]!.rotation.set(pose.tassel, 0, 0)
  for (let i = 0; i < 4; i++) {
    // (the hind legs turn back against the rear, so their feet stay planted)
    bones[UP_BONE + i]!.rotation.set(0, 0, pose.hip[i]! - (i >= 2 ? pose.rear : 0))
    bones[LOW_BONE + i]!.rotation.set(0, 0, -pose.knee[i]!)
  }
  bones[JAW_BONE]!.position.set(...rig.jawRest)
  bones[JAW_BONE]!.rotation.set(0, pose.jawSide, -pose.jaw, 'YZX')
}
