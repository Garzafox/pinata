// PROTOTYPE — el armadillo, the nine-banded armadillo of Nuevo León's scrub as a piñata garden digger, built
// procedurally once, standing, then posed by bones. Three shapes in one set of colours (round 1's B, the peach and
// lilac toy), kept by the user as permanent variants — a build argument each, so each bakes on its own:
//   CB Bolita     — C's three-banded (Tolypeutes) shape: a shorter snout, a knobbly shell, three wide bands, a stubby
//                   armoured tail; it rolls into a ball (the bolita clip, shared by all) — the default
//   AB Nueve bandas — A's real proportions: a long tapering snout, tall ears, a long ringed tail, nine bands
//   BB Juguete    — B's toy: a 1.3× head, a round high dome, short legs, a stubby tail, bigger ears, 7 bands
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a soft body under an arched shell. The shell is a dome
//             (an egg-shaped ellipsoid) thickened into plates: a front (scapular) shield, the bands and a rear (pelvic)
//             shield, each a wedge that rises from under the plate in front of it to its own rear rim, which leans back
//             over the next one with a small undercut (real ridges, not painted stripes). The whole shell is cut flat
//             underneath with a smooth max against a plane, so its lip overhangs the soft legs and belly. The head is a
//             cranium and a long tapering snout with a raised head shield on top, a lower jaw under it, tall cupped
//             ears, short legs with digging claws, and a tapering tail ringed with ridges.
//             Armadillo space: +x forward (the snout), +y up (the ground is y = 0), +z the armadillo's left.
//   face    — small eyes in sockets flush under the head shield's rim, comma nostrils at the snout's tip, and the mouth:
//             a slab cut right through the snout between the upper lip and the lower jaw (the vaca's slit through),
//             closed at rest by sliding the jaw up (JAW_SHUT) and opened in the eat clip; its walls are inked dark.
//   regions — a 3D grid of regions painted per part (each band its own colour, studs on the shields, a head shield,
//             bare pink-tan skin, tail rings); ../paper/tileMaterial.ts lays paper tiles over it.
//   skin    — weighted to 18 bones (a root, two spine bones across the bands so the shell can flex, the head, jaw,
//             ears, three tail bones, an upper and a lower bone per leg).
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** the shapes (round 1's variants) */
export type ArmadilloShape = 'A' | 'B' | 'C'
/** The kept variants (the user's picks: a shape in B's colours), a build argument each. */
export type ArmadilloVariant = 'CB' | 'AB' | 'BB'
/** a variant's shape */
export const SHAPE_OF: Record<ArmadilloVariant, ArmadilloShape> = { CB: 'C', AB: 'A', BB: 'B' }

/** Paper tile size — the fox's paper (built in fox units, standing on y = 0). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell (finer than the burro's: the bands are two tiles wide). */
export const VOX = 0.016
/** Mesher cell size (the burro's). */
const MESH_H = 0.011
/** The body's simplification per variant: the shell's ridged bands keep most of the triangles, so the normals weigh
 * less than the cerdo's (3 kept ~56k triangles on A, 0.6 ~28k and looks the same); the nine-banded and the toy shells
 * thin a little further to stay in the ~25k budget. The shell's cut rim and the mouth's lips are pinned (see the lock
 * in buildArmadillo). */
export const MESH_SIMPLIFY: Record<ArmadilloVariant, SimplifySettings> = {
  CB: { error: 0.007, weights: { normal: 0.6, shade: 1, ink: 3 } },
  AB: { error: 0.0095, weights: { normal: 0.5, shade: 1, ink: 3 } },
  BB: { error: 0.009, weights: { normal: 0.5, shade: 1, ink: 3 } },
}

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

// ── shapes ──────────────────────────────────────────────────────────────────
/** Everything a variant changes about the shape (armadillo space unless said head-local). */
interface Shape {
  /** the dome: centre, half-lengths forward / back, half-height and half-width; the flat cut under it (y), raised at
   * the front over the neck and at the back over the tail's root */
  shell: { c: V3; rxF: number; rxB: number; ry: number; rz: number; rim: number; frontLift: number; backLift: number }
  /** the bands: how many, each one's width along x, and the scapular shield's rear rim (x) where the first starts */
  bands: { n: number; w: number; from: number }
  /** the plates' thickness over the dome, and how far each rim leans back per unit out (its overhang = lean · T) */
  T: number
  lean: number
  /** C: raised round studs on the shields */
  knobs: boolean
  /** the soft body under the shell */
  body: { c: V3; r: V3 }
  neck: { a: V3; b: V3; r: [number, number] }
  /** the head's frame (centre, pitch, scale) and head-local sizes: the cranium's radii, the snout's tip (x) and its
   * radii at the root and the tip, the nose pad's radius */
  head: { c: V3; pitch: number; K: number; cranium: V3; tip: number; snoutR: [number, number]; noseR: number }
  /** the ears: length and width (head-local), root (head-local, +z side) */
  ears: { len: number; w: number; base: V3 }
  /** the legs: fore and hind x, z offset, hip and knee heights, radii hip → knee → ankle */
  legs: { fx: number; bx: number; z: number; hip: number; knee: number; r: [number, number, number] }
  /** the tail's centre line [x, y] and radii, and its rings' spacing along it */
  tail: { pts: [number, number][]; r: number[]; ring: number }
}

const SHAPES: Record<ArmadilloShape, Shape> = {
  // the real proportions (docs/reference/animals/armadillo): back ≈ 0.65 of the shell's length, the scapular shield
  // ≈ 0.32 of it, nine bands, the head from the ears to the nose ≈ 0.4 of the shell, ears ≈ 0.5 of the head, a tail
  // ≈ 0.8 of the shell, the shell's lip at about knee height
  A: {
    shell: { c: [-0.06, 0.25, 0], rxF: 0.6, rxB: 0.56, ry: 0.35, rz: 0.3, rim: 0.16, frontLift: 0.1, backLift: 0.04 },
    bands: { n: 9, w: 0.06, from: 0.17 },
    T: 0.028,
    lean: 0.9,
    knobs: false,
    body: { c: [-0.05, 0.25, 0], r: [0.52, 0.15, 0.24] },
    neck: { a: [0.36, 0.25, 0], b: [0.52, 0.3, 0], r: [0.12, 0.095] },
    head: { c: [0.6, 0.31, 0], pitch: -0.32, K: 1, cranium: [0.12, 0.1, 0.095], tip: 0.34, snoutR: [0.068, 0.03], noseR: 0.03 },
    ears: { len: 0.2, w: 0.05, base: [-0.07, 0.065, 0.045] },
    legs: { fx: 0.3, bx: -0.33, z: 0.14, hip: 0.2, knee: 0.1, r: [0.07, 0.055, 0.048] },
    tail: {
      pts: [
        [-0.56, 0.21],
        [-0.8, 0.16],
        [-1.05, 0.1],
        [-1.3, 0.055],
        [-1.5, 0.026],
      ],
      r: [0.075, 0.058, 0.042, 0.027, 0.014],
      ring: 0.062,
    },
  },
  // a toy: a bigger head, a round high dome, short legs, a stubby tail, bigger ears
  B: {
    shell: { c: [-0.04, 0.26, 0], rxF: 0.48, rxB: 0.46, ry: 0.37, rz: 0.33, rim: 0.13, frontLift: 0.11, backLift: 0.04 },
    bands: { n: 7, w: 0.06, from: 0.15 },
    T: 0.028,
    lean: 0.9,
    knobs: false,
    body: { c: [-0.04, 0.23, 0], r: [0.42, 0.14, 0.26] },
    neck: { a: [0.28, 0.24, 0], b: [0.42, 0.29, 0], r: [0.12, 0.1] },
    head: { c: [0.52, 0.32, 0], pitch: -0.22, K: 1.3, cranium: [0.13, 0.11, 0.105], tip: 0.29, snoutR: [0.07, 0.034], noseR: 0.034 },
    ears: { len: 0.24, w: 0.06, base: [-0.07, 0.07, 0.05] },
    legs: { fx: 0.24, bx: -0.27, z: 0.15, hip: 0.17, knee: 0.085, r: [0.075, 0.06, 0.054] },
    tail: {
      pts: [
        [-0.46, 0.2],
        [-0.62, 0.15],
        [-0.78, 0.09],
        [-0.88, 0.052],
      ],
      r: [0.085, 0.065, 0.045, 0.026],
      ring: 0.062,
    },
  },
  // the three-banded armadillo: a round short shell reaching lower, three wide bands, knobbly shields, a shorter snout,
  // a stubby armoured tail
  C: {
    shell: { c: [-0.04, 0.27, 0], rxF: 0.5, rxB: 0.48, ry: 0.34, rz: 0.33, rim: 0.12, frontLift: 0.12, backLift: 0.03 },
    bands: { n: 3, w: 0.085, from: 0.06 },
    T: 0.03,
    lean: 0.9,
    knobs: true,
    body: { c: [-0.04, 0.23, 0], r: [0.44, 0.14, 0.26] },
    neck: { a: [0.3, 0.24, 0], b: [0.44, 0.29, 0], r: [0.12, 0.098] },
    head: { c: [0.53, 0.3, 0], pitch: -0.25, K: 1.08, cranium: [0.12, 0.105, 0.1], tip: 0.24, snoutR: [0.07, 0.036], noseR: 0.032 },
    ears: { len: 0.17, w: 0.048, base: [-0.07, 0.065, 0.045] },
    legs: { fx: 0.27, bx: -0.3, z: 0.15, hip: 0.17, knee: 0.085, r: [0.072, 0.058, 0.05] },
    tail: {
      pts: [
        [-0.5, 0.17],
        [-0.62, 0.12],
        [-0.72, 0.075],
      ],
      r: [0.075, 0.062, 0.05],
      ring: 0.05,
    },
  },
}

/** the mouth's slab: half-height (≥ 1.5 mesher cells, or the lips fuse into a curtain when it opens) */
const SLIT_H = 1.5 * MESH_H
/** how deep the slab's walls darken (ink per unit depth under the plain surface; see MOUTH_INK) */
const SLIT_INK = 4
/** the head shield's thickness over the head */
const SHIELD_T = 0.011
/** the knobs (C): radius and how far each stands proud of the plate */
const KNOB = { r: 0.042, out: 0.02, k: 0.012 }
/** studs (painted on every shape's shields, raised on C's): spacing along x and round the dome */
const STUD = { dx: 0.15, da: 0.17, r: 0.064 }

/** The shape with its derived frames and fields. */
function design(S: Shape) {
  const H = S.head
  const HC = Math.cos(H.pitch)
  const HS = Math.sin(H.pitch)
  /** head-local (x along the snout, y up, z left) → armadillo space */
  const hdir = (l: V3): V3 => [l[0] * HC - l[1] * HS, l[0] * HS + l[1] * HC, l[2]]
  const hat = (l: V3): V3 => add(H.c, hdir(l), H.K)
  const hr = (r: V3): V3 => mul(r, H.K)
  const hlocal = (p: V3): V3 => {
    const q = mul(sub(p, H.c), 1 / H.K)
    return [q[0] * HC + q[1] * HS, -q[0] * HS + q[1] * HC, q[2]]
  }
  const axes: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
  const sh = S.shell
  const front = sh.c[0] + sh.rxF
  const back = sh.c[0] - sh.rxB
  /** the shell's cut (y) at x */
  const rimY = (x: number) => sh.rim + sh.frontLift * smooth(front - 0.24, front, x) + sh.backLift * smooth(back + 0.16, back, x)
  /** the rims (x at the dome's base level): the scapular shield's, then each band's */
  const rims = Array.from({ length: S.bands.n + 1 }, (_, i) => S.bands.from - i * S.bands.w)
  /** the head-local mouth: corners (x), the slab's mid-height, and the slab's half-height there */
  // (the corners well forward of the eyes: an armadillo's mouth is small, at the front of the snout; hinged at the eye,
  // the jaw opened down the whole snout like a crocodile's)
  const mouth = { back: 0.15 * (H.tip / 0.34) + 0.005, y: -0.055, h: SLIT_H / H.K }
  return { S, hdir, hat, hr, hlocal, axes, front, back, rimY, rims, mouth }
}
type Design = ReturnType<typeof design>

/** The dome's (inner) surface: an egg (longer forward than back), negative inside. */
function domeDist(D: Design, x: number, y: number, z: number) {
  const sh = D.S.shell
  const dx = x - sh.c[0]
  const rx = dx > 0 ? sh.rxF : sh.rxB
  const lx = dx / rx
  const ly = (y - sh.c[1]) / sh.ry
  const lz = z / sh.rz
  const k0 = Math.hypot(lx, ly, lz)
  const k1 = Math.hypot(lx / rx, ly / sh.ry, lz / sh.rz)
  return k1 < 1e-9 ? -sh.ry : (k0 * (k0 - 1)) / k1
}

/** How thick a plate stands at x, as a fraction of T: each band is a shingle rising from under the rim in front of it
 * (−0.6, in its groove) across nearly its whole width to its own full height at its rear rim, so each catches the light
 * at its own slope and steps down at the next rim (a sawtooth). (Rising over only the first 40%, the bands read as
 * one smooth dome with a hairline notch at each rim.) The pelvic shield rises the same way at its front, then stays
 * full. Plate `i`: 0 the scapular shield, 1…n the bands, n + 1 the pelvic shield. */
function plateProfile(D: Design, i: number, x: number) {
  if (i === 0) return 1
  const F = D.rims[i - 1]!
  const w = D.S.bands.w
  const u = Math.min(1, Math.max(0, (F - x) / (0.9 * w)))
  return -0.6 + 1.6 * (u * (2 - u))
}

/** which plate the outer surface at x belongs to (its rims lean back by lean·T at the outside) */
function plateAt(D: Design, x: number) {
  const o = D.S.lean * D.S.T
  for (let i = 0; i < D.rims.length; i++) if (x > D.rims[i]! - o) return i
  return D.rims.length
}

/** The shell's studs: centres on the plates' outer surface over both shields, in rows across x and round the dome. */
function studs(D: Design): V3[] {
  const sh = D.S.shell
  const out: V3[] = []
  const rows: number[] = []
  // the scapular shield from just in front of its rim forward, the pelvic from just behind the last band back
  for (let x = D.rims[0]! + 0.07; x < D.front - 0.1; x += STUD.dx) rows.push(x)
  for (let x = D.rims[D.rims.length - 1]! - D.S.lean * D.S.T - 0.08; x > D.back + 0.1; x -= STUD.dx) rows.push(x)
  rows.forEach((x, ri) => {
    const dx = x - sh.c[0]
    const rx = dx > 0 ? sh.rxF : sh.rxB
    const s = Math.sqrt(Math.max(0, 1 - (dx / rx) ** 2))
    // round the dome from the top down each side, to a little over the cut
    const ry = sh.ry * s + D.S.T
    const rz = sh.rz * s + D.S.T
    const arc = (Math.PI / 2) * (ry + rz) * 0.5
    const n = Math.max(1, Math.floor(arc / STUD.da))
    for (let j = -n; j <= n; j++) {
      const a = ((j + (ri % 2 ? 0.5 : 0)) / (n + 0.5)) * (Math.PI / 2) * 0.98
      const p: V3 = [x, sh.c[1] + ry * Math.cos(a), rz * Math.sin(a)]
      if (p[1] < D.rimY(x) + STUD.r + 0.02) continue
      out.push(p)
    }
  })
  return out
}

/** The shell: the plates over the dome, cut flat underneath (a smooth max against the rim's plane); C's studs raised. */
function shellField(D: Design, knobs: V3[]): Field {
  const { T, lean } = D.S
  const n = D.rims.length
  const sh = D.S.shell
  const lim = Math.max(sh.rxF, sh.rxB, sh.ry, sh.rz) + 0.12
  const rimK = 0.004
  return (x, y, z) => {
    const d0 = domeDist(D, x, y, z)
    if (d0 > 0.1) return d0 - T
    const lean0 = lean * Math.max(d0, -T)
    let d = Infinity
    for (let i = 0; i <= n; i++) {
      // the plate: the dome thickened by its profile, behind its front (under the plate in front) and in front of its
      // rear rim, which leans back over the next plate
      let q = d0 - T * plateProfile(D, i, x)
      if (i > 0) q = Math.max(q, x - (D.rims[i - 1]! + 0.03))
      if (i < n) q = smax(q, (D.rims[i]! - lean0 - x) / 1.35, rimK)
      d = Math.min(d, q)
    }
    // a solid core deep inside (the plates' cut planes leave only thin overlaps there)
    d = Math.min(d, d0 + 0.03)
    for (const k of knobs) {
      const kd = Math.hypot(x - k[0], y - k[1], z - k[2]) - KNOB.r
      if (kd < KNOB.k) d = smin(d, kd, KNOB.k)
    }
    // cut flat underneath: the lip overhangs the soft body with a real undercut
    d = smax(d, D.rimY(x) - y, 0.008)
    return Math.abs(x - sh.c[0]) > lim ? Math.max(d, 0.01) : d
  }
}

// ── parts ───────────────────────────────────────────────────────────────────
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
/** hip → knee → ankle */
const legPts = (D: Design, k: LegKey): V3[] => {
  const L = D.S.legs
  const x = k[0] === 'F' ? L.fx : L.bx
  const z = L.z * legSide(k)
  return [
    [x, L.hip, z],
    [x + 0.01, L.knee, z * 1.04],
    [x + 0.018, 0.045, z * 1.06],
  ]
}
/** the ear's radius along its length (× width): a broad leaf, fullest low, with a soft rounded point */
const EAR_R: [number, number][] = [
  [0, 0.62],
  [0.2, 0.92],
  [0.45, 1],
  [0.7, 0.82],
  [0.9, 0.48],
  [1, 0.22],
]
const EAR_FLAT = 0.55
const EAR_CUP = { r: 0.66, depth: 0.6 }
const earCupEnv = (u: number) => smooth(0.05, 0.3, u) * (1 - smooth(0.75, 0.96, u))

interface Ear {
  part: Part
  solid: Part
  base: V3
  dir: V3
  face: V3
}

/** One ear: a cone chain standing up from the back of the head, close to its partner, flattened front to back, its
 * face cupped (the burro's ear, smaller and more upright). */
function earPart(D: Design, side: 1 | -1): Ear {
  const E = D.S.ears
  const K = D.S.head.K
  const base = D.hat([E.base[0], E.base[1], E.base[2] * side])
  const d = norm([-0.12, 1, 0.22 * side])
  const fv = norm(tangent(norm([0.9, 0, 0.45 * side]), d))
  const n = 10
  const pts: V3[] = []
  const radii: number[] = []
  for (let s = 0; s <= n; s++) {
    const u = s / n
    pts.push(add(base, d, E.len * K * u))
    radii.push(lerpTable(EAR_R, u) * E.w * K)
  }
  const solid = squashed(tube(side === 1 ? 'earL' : 'earR', pts, radii, 0.03, fv), base, fv, EAR_FLAT)
  const cupR = radii.map((R) => R * EAR_CUP.r)
  const cupPts = pts.map((p, s): V3 => add(p, fv, radii[s]! * EAR_FLAT + cupR[s]! - radii[s]! * EAR_CUP.depth * earCupEnv(s / n)))
  const cup = tube('cup', cupPts, cupR, 0)
  return { part: { ...solid, dist: (x, y, z) => -smin(-solid.dist(x, y, z), cup.dist(x, y, z), 0.008) }, solid, base, dir: d, face: fv }
}

/** The tail: a tapering tube from under the shell's rear, its rings raised as low ridges, each leaning back. */
function tailPart(D: Design): Part {
  const T = D.S.tail
  const pts = T.pts.map(([x, y]): V3 => [x, y, 0])
  const t = tube('tail', pts, T.r, 0.04)
  let len = 0
  for (let i = 1; i < pts.length; i++) len += Math.hypot(...sub(pts[i]!, pts[i - 1]!))
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  return {
    ...t,
    dist(x, y, z) {
      const d = t.dist(x, y, z)
      if (d > 0.03) return d
      t.info(x, y, z, info)
      // a sawtooth along the tail: each ring swells to its rear edge, then drops (the ring behind tucks under it)
      const s = (info.t * len) / T.ring
      const f = s - Math.floor(s)
      const ridge = 0.009 * (1 - info.t * 0.6) * smooth(0, 0.8, f) * (1 - smooth(0.9, 1, f))
      return d - ridge
    },
  }
}

/** a leg's foot and claws: fore feet with three long curved digging claws, hind feet with five short ones */
function footParts(D: Design, k: LegKey): Part[] {
  const ankle = legPts(D, k)[2]!
  const fore = k[0] === 'F'
  const r = D.S.legs.r[2]
  const out: Part[] = []
  const foot = ellipsoid(`foot${k}`, [ankle[0] + 0.025, 0.028, ankle[2]], [r * 1.25, 0.03, r * 1.05], 0.03)
  out.push({ ...foot, dist: (x, y, z) => smax(foot.dist(x, y, z), -y, 0.008) })
  const count = fore ? 3 : 5
  for (let i = 0; i < count; i++) {
    const w = i / (count - 1) - 0.5
    const len = fore ? (i === 1 ? 0.085 : 0.068) : 0.04
    const z0 = ankle[2] + w * r * 1.5
    const x0 = ankle[0] + 0.025 + r * 0.95 - Math.abs(w) * 0.02
    const spread = w * (fore ? 0.35 : 0.6)
    const claw = tube(
      `claw${k}`,
      [
        [x0 - 0.01, 0.026, z0],
        [x0 + len * 0.55, 0.022, z0 + spread * len * 0.55],
        [x0 + len, 0.006, z0 + spread * len],
      ],
      fore ? [0.013, 0.009, 0.0035] : [0.011, 0.007, 0.003],
      0.006,
    )
    out.push({ ...claw, dist: (x, y, z) => smax(claw.dist(x, y, z), -y, 0.003) })
  }
  return out
}

/** the head-local mouth slab's mid-height at head-local x (a little lower toward the corners) */
const slitMid = (D: Design, lx: number) => D.mouth.y - 0.006 * (1 - smooth(D.mouth.back, D.mouth.back + 0.1, lx))
/** where the head shield's lower edge runs (head-local y at x): over the eye, down the snout's sides */
const shieldEdge = (D: Design, lx: number) => 0.03 - 0.17 * Math.max(0, lx) + 0.25 * Math.min(0, lx)

interface Parts {
  soft: Part[]
  legs: Part[][]
  head: Part[]
  ears: [Ear, Ear]
  tail: Part
}

function buildParts(D: Design): Parts {
  const S = D.S
  const H = S.head
  const soft: Part[] = []
  soft.push(ellipsoid('body', S.body.c, S.body.r, 0))
  soft.push(tube('neck', [S.neck.a, S.neck.b], S.neck.r, 0.05))
  const tail = tailPart(D)
  soft.push(tail)
  const legs = LEGS.map((k) => [tube(`leg${k}`, legPts(D, k), S.legs.r, 0), ...footParts(D, k)])
  const head: Part[] = []
  head.push(ellipsoid('cranium', D.hat([0, 0, 0]), D.hr(H.cranium), 0, D.axes))
  // the snout: from the cranium's front to the nose, tapering, dipping a little
  head.push(tube('snout', [D.hat([0.04, -0.012, 0]), D.hat([H.tip - 0.03, -0.035, 0])], [H.snoutR[0] * H.K, H.snoutR[1] * H.K], 0.05, D.hdir([0, 1, 0])))
  head.push(ellipsoid('nose', D.hat([H.tip - 0.022, -0.033, 0]), D.hr([0.03, H.noseR, H.noseR * 1.06]), 0.02, D.axes))
  // the lower jaw: under the snout from the cheeks, ending well short of the nose
  head.push(tube('jaw', [D.hat([0.0, -0.07, 0]), D.hat([H.tip - 0.085, -0.07, 0])], [0.058 * H.K, 0.026 * H.K], 0.04, D.hdir([0, 1, 0])))
  const ears: [Ear, Ear] = [earPart(D, 1), earPart(D, -1)]
  return { soft, legs, head, ears, tail }
}

/** soft parts blended in order (each part's k), then the legs (each leg its own union), the head and the ears */
function bodyFields(D: Design, P: Parts, knobs: V3[]) {
  const near = (p: Part, x: number, y: number, z: number, m: number) => Math.hypot(x - p.bc[0], y - p.bc[1], z - p.bc[2]) - p.br < m
  const blend = (list: Part[], x: number, y: number, z: number) => {
    let d = 1e9
    for (const p of list) {
      if (!near(p, x, y, z, d + p.k)) continue
      d = smin(d, p.dist(x, y, z), p.k)
    }
    return d
  }
  /** the head without its shield */
  const headPlain: Field = (x, y, z) => blend(P.head, x, y, z)
  /** the head shield: the head thickened by SHIELD_T over the top, from behind the eyes to short of the nose */
  const shield: Field = (x, y, z) => {
    const h = headPlain(x, y, z)
    if (h > 0.05) return h
    const l = D.hlocal([x, y, z])
    let s = h - SHIELD_T
    s = smax(s, shieldEdge(D, l[0]) - l[1], 0.004)
    s = smax(s, l[0] - (D.S.head.tip - 0.06), 0.012)
    s = smax(s, -0.06 - l[0], 0.01)
    return s
  }
  const head: Field = (x, y, z) => {
    let d = smin(headPlain(x, y, z), shield(x, y, z), 0.003)
    for (const e of P.ears) if (near(e.part, x, y, z, d + 0.03)) d = smin(d, e.part.dist(x, y, z), 0.03)
    return d
  }
  const shell = shellField(D, knobs)
  const legs: Field = (x, y, z) => {
    let d = 1e9
    for (const leg of P.legs) {
      let l = 1e9
      for (const p of leg) if (near(p, x, y, z, Math.min(l, d) + 0.05)) l = smin(l, p.dist(x, y, z), p.k)
      d = Math.min(d, l)
    }
    return d
  }
  const soft: Field = (x, y, z) => {
    let d = blend(P.soft, x, y, z)
    d = smin(d, legs(x, y, z), 0.035)
    return smin(d, head(x, y, z), 0.05)
  }
  const all: Field = (x, y, z) => smin(soft(x, y, z), shell(x, y, z), 0.014)
  return { all, soft, shell, shield, headPlain, legs }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['shell', 'shellAlt', 'light', 'skin', 'band1', 'band2', 'band3', 'claw', 'under', 'nose'] as const
export type Region = (typeof REGIONS)[number]
/** regions without paper (plain colour): the claws and the nose pad */
export const BARE_REGIONS: Region[] = ['claw', 'nose']

/**
 * A colouring: its colours and where they go, all relative to the parts so it suits any shape:
 * - band(i, n): each band's colour (i from 0, n bands on the shape);
 * - shields: the scapular and pelvic shields' ground; studs: the studs' colours, dealt so neighbours differ;
 * - head: the head shield; tail: the rings, cycled from the root;
 * - lip: a trim two tile rows tall along the shell's lower edge (or none).
 */
export interface ArmadilloPalette {
  colors: Record<Region, Rgb>
  band: (i: number, n: number) => Region
  shields: Region
  studs: Region[]
  head: Region
  tail: Region[]
  lip: Region | null
}

const cycle = (list: Region[], i: number) => list[((i % list.length) + list.length) % list.length]!

/** The colours (round 1's B, a peach and lilac toy with pastel rims): lilac and pastel bands alternating on a peach
 * shell, lilac studs. */
export const PALETTE: ArmadilloPalette = {
  colors: {
    shell: [0xf8, 0xbe, 0x9a],
    shellAlt: [0xbc, 0xa2, 0xe8],
    light: [0xfd, 0xe4, 0xcc],
    skin: [0xf8, 0xc8, 0xca],
    band1: [0x9c, 0xe4, 0xc8],
    band2: [0xfa, 0xe2, 0x8a],
    band3: [0xa4, 0xd0, 0xf6],
    claw: [0x86, 0x62, 0x74],
    under: [0xfa, 0xd8, 0xc4],
    nose: [0xf2, 0x9a, 0xb0],
  },
  band: (i) => (i % 2 ? cycle(['band1', 'band2', 'band3'], (i - 1) / 2) : 'shellAlt'),
  shields: 'shell',
  studs: ['shellAlt'],
  head: 'light',
  tail: ['shellAlt', 'shell', 'band1', 'shell'],
  lip: null,
}

export const armadilloPaper = (): Paper => ({
  colors: REGIONS.map((r) => PALETTE.colors[r]),
  tileW: TILE_W,
  tileH: TILE_H,
  vox: VOX,
})

const HEAD_NAMES = new Set(['cranium', 'snout', 'nose', 'jaw', 'shield'])

interface Painter {
  D: Design
  pal: ArmadilloPalette
  studs: V3[]
  studColor: Region[]
  shieldF: Field
  tailLen: number
  tail: Part
}

/** Deals the studs' colours so that no stud shares its colour with a near neighbour (where the list allows). */
function dealStuds(list: V3[], colors: Region[]): Region[] {
  const out: Region[] = []
  list.forEach((p, i) => {
    const used = new Map<Region, number>()
    for (let j = 0; j < i; j++) {
      const d = Math.hypot(...sub(p, list[j]!))
      if (d < STUD.dx * 1.6) used.set(out[j]!, (used.get(out[j]!) ?? 0) + 1 / (d + 0.01))
    }
    let best = colors[0]!
    let bw = Infinity
    colors.forEach((c, k) => {
      const w = (used.get(c) ?? 0) + k * 1e-3
      if (w < bw) {
        bw = w
        best = c
      }
    })
    out.push(best)
  })
  return out
}

function regionOf(P: Painter, name: string, info: PartInfo, p: V3): Region {
  const { D, pal } = P
  const [x, y] = p
  if (name.startsWith('claw')) return 'claw'
  if (name === 'shell') {
    if (y < D.rimY(x) + 0.006) return 'under'
    // the trim: whole tile rows over the cut (rows are TILE_H tall from y = 0)
    if (pal.lip && y < (Math.floor(D.rimY(x) / TILE_H) + 2) * TILE_H + 0.002) return pal.lip
    const i = plateAt(D, x)
    if (i === 0 || i > D.S.bands.n) {
      if (pal.studs.length) for (let s = 0; s < P.studs.length; s++) if (Math.hypot(...sub(p, P.studs[s]!)) < STUD.r) return P.studColor[s]!
      return pal.shields
    }
    return pal.band(i - 1, D.S.bands.n)
  }
  if (name === 'tail') {
    // rings stepped along the tail from its root, each one ring long (the ridges' spacing)
    const s = (info.t * P.tailLen) / D.S.tail.ring
    return cycle(pal.tail, Math.floor(s))
  }
  if (name === 'nose') {
    const l = D.hlocal(p)
    return l[0] > D.S.head.tip - 0.05 ? 'nose' : 'skin'
  }
  if (name === 'shield') return pal.head
  return 'skin'
}

function paint(P: Painter, parts: Part[], min: V3, dims: V3): Tiles {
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
          if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > best) continue
          const d = q.dist(...p)
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part) continue
        part.info(...p, info)
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(P, part.name, info, p))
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
/** root · spine1 (mid shell) · spine2 (front shell) · head · jaw · ears · tail chain · upper legs · lower legs */
export const BONES = [
  'root',
  'spine1',
  'spine2',
  'head',
  'jaw',
  'earL',
  'earR',
  'tail0',
  'tail1',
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
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 3, 3, 3, 0, 7, 8, 2, 2, 0, 0, 10, 11, 12, 13]
export const SPINE1 = 1
export const SPINE2 = 2
export const HEAD_BONE = 3
export const JAW_BONE = 4
export const TAIL_BONE = 7
const GROUPS = 8

/** the spine bones' pivots: across the bands (a third and two thirds of the way back from the scapular rim), so the
 * shell flexes there */
function spinePivots(D: Design): [V3, V3] {
  const a = D.rims[0]!
  const b = D.rims[D.rims.length - 1]!
  const y = D.S.shell.c[1]
  return [
    [a + (b - a) * 0.72, y, 0],
    [a + (b - a) * 0.28, y, 0],
  ]
}

function pivots(D: Design, ears: [Ear, Ear]): V3[] {
  const [s1, s2] = spinePivots(D)
  const T = D.S.tail.pts
  const tp = (u: number): V3 => {
    const f = u * (T.length - 1)
    const i = Math.min(T.length - 2, Math.floor(f))
    const k = f - i
    return [T[i]![0] + (T[i + 1]![0] - T[i]![0]) * k, T[i]![1] + (T[i + 1]![1] - T[i]![1]) * k, 0]
  }
  const m = D.mouth
  return [
    [0, 0, 0],
    s1,
    s2,
    // the head turns about the neck's root, in front of the shoulders
    add(D.S.neck.a, [0.06, 0.02, 0]),
    D.hat([m.back - 0.01, slitMid(D, m.back) + 0.012, 0]),
    ears[0].base,
    ears[1].base,
    tp(0),
    tp(0.33),
    tp(0.66),
    ...LEGS.map((k) => legPts(D, k)[0]!),
    ...LEGS.map((k) => legPts(D, k)[1]!),
  ]
}

/** skinning groups: 0 the body (shell, soft body, neck), 1 the head, 2 / 3 the ears, 4 the tail, 5–8 the legs */
const groupOf = (name: string): number => {
  if (name === 'shell' || name === 'body' || name === 'neck') return 0
  if (HEAD_NAMES.has(name)) return 1
  if (name === 'earL') return 2
  if (name === 'earR') return 3
  if (name === 'tail') return 4
  const leg = name.slice(-2) as LegKey
  return 5 + LEGS.indexOf(leg)
}
const SKIN_TAU = 0.025

function skinner(D: Design, parts: Part[], jawShare: (p: V3) => number, tailT: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const e = new Float64Array(GROUPS)
  const [s1, s2] = spinePivots(D)
  const bw = 0.07
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = groupOf(q.name)
      if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    // the body along the spine: the root behind spine1, spine1 between, spine2 in front, blended across each pivot
    const body = e[0]! / sum
    const a1 = smooth(s1[0] - bw, s1[0] + bw, p[0])
    const a2 = smooth(s2[0] - bw, s2[0] + bw, p[0])
    w[0] = body * (1 - a1)
    w[SPINE1] = body * (a1 - a2)
    w[SPINE2] = body * a2
    // the head, split with the jaw under the mouth's slab
    const head = e[1]! / sum
    const j = jawShare(p)
    w[HEAD_BONE] = head * (1 - j)
    w[JAW_BONE] = head * j
    w[5] = e[2]! / sum
    w[6] = e[3]! / sum
    // the tail along its three bones
    const tail = e[4]! / sum
    const t = tailT(p)
    const b1 = smooth(0.25, 0.41, t)
    const b2 = smooth(0.58, 0.74, t)
    w[7] = tail * (1 - b1)
    w[8] = tail * (b1 - b2)
    w[9] = tail * b2
    // each leg split at its knee
    LEGS.forEach((k, i) => {
      const lw = e[5 + i]! / sum
      const low = smooth(D.S.legs.knee + 0.035, D.S.legs.knee - 0.035, p[1])
      w[10 + i] = lw * (1 - low)
      w[14 + i] = lw * low
    })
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
const EYE_SINK = 0.026
const SOCKET_OUT = 0.03
/** The mouth's and nostrils' ink: a plum rim just inside the lips, then near black (see the burro's MOUTH_INK). */
export const MOUTH_INK: Ink = [
  { below: 0.0028, color: [0x6e, 0x2c, 0x42] },
  { below: -0.0045, color: [0x2c, 0x10, 0x1a] },
  { below: -0.02, color: [0x0c, 0x04, 0x07] },
]
const NOSTRIL_HEAD: V3 = [0.012, 0.009, 0.013]
const NOSTRIL_TAIL: V3 = [0.018, 0.006, 0.011]

function face(D: Design, f: Field, eyeScale: number) {
  const S = eyeScale
  const H = D.S.head
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    // on the cranium's sides just under the shield's rim, turned forward enough that both show head-on
    const { p, n } = hitSurface(f, D.hat([0.03, -0.012, 0]), D.hdir([0.42, -0.04, 0.9 * side]))
    return { p: add(p, n, -EYE_SINK * S), n, up: D.hdir([0, 1, 0]), fwd: D.hdir([1, 0, 0]) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * S), r: 0.074 * S }))

  // nostrils: commas on the nose pad's front, splayed outward
  const nostrils: Part[] = []
  const tip = D.hat([H.tip - 0.022, -0.033, 0])
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, tip, D.hdir(norm([1, 0.25, 0.55 * side])))
    const along = norm(tangent(add(D.hdir([0, 1, 0]), [0, 0, side], 0.6), n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.003), NOSTRIL_HEAD, 0, [along, across, n]))
    nostrils.push(ellipsoid('nostril', add(add(p, along, 0.014), n, 0.002), NOSTRIL_TAIL, 0, [along, across, n]))
  }

  const m = D.mouth
  /** the mouth's slab, head-local: through the snout from the corners forward; negative inside */
  const slab = (p: V3) => {
    const l = D.hlocal(p)
    if (l[0] < m.back - 0.05) return 1
    const dy = Math.abs(l[1] - slitMid(D, l[0])) - m.h
    return smax(dy, m.back - l[0], 0.01) * H.K
  }
  /** the jaw's share of the head: all of it under the slab's mid-height (a hard step: the walls are separate surfaces),
   * fading out just behind the corners */
  const jawShare = (p: V3) => {
    const l = D.hlocal(p)
    return smooth(0.004, -0.004, l[1] - slitMid(D, l[0])) * smooth(m.back - 0.06, m.back + 0.01, l[0])
  }
  const near = (g: Part, p: V3, mm: number) => Math.hypot(p[0] - g.bc[0], p[1] - g.bc[1], p[2] - g.bc[2]) - g.br < mm
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      const p: V3 = [x, y, z]
      let d = base(x, y, z)
      if (Math.hypot(...sub(p, H.c)) > 0.6 * H.K) return d
      for (const s of sockets) d = -smin(-d, Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) - s.r, 0.014)
      d = smax(d, -slab(p), 0.006)
      for (const o of nostrils) if (near(o, p, 0.02)) d = -smin(-d, o.dist(x, y, z), 0.005)
      return d
    }
  /** ink: the slab's walls darken with depth under the plain surface (plum at the lips, black inside); the nostrils too */
  const inkAt = (p: V3) => {
    const depth = Math.max(0, -f(...p))
    let ink = 1
    for (const o of nostrils) if (near(o, p, 0.02)) ink = Math.min(ink, o.dist(...p) + 0.005 - 1.5 * depth)
    // (and a thin plum line right along the shut lips' seam, where the walls meet the skin: without it the seam read as
    // broken dashes)
    const sl = slab(p)
    if (sl < 0.012) ink = Math.min(ink, 0.004 - SLIT_INK * depth, 0.0012 + 0.5 * Math.max(0, sl))
    return ink
  }
  const shadeAt = (p: V3) => {
    let k = 1
    for (const o of nostrils) if (near(o, p, 0.02) && o.dist(...p) < 0.004) k = Math.min(k, 0.6)
    return k
  }
  const nose = hitSurface(f, tip, D.hdir([1, 0.1, 0])).p
  return { eyes, nose, carve, inkAt, shadeAt, jawShare, inMouth: (p: V3) => slab(p) < 0.01 }
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** sparse hairs on the soft belly and the legs' backs only, nothing on the shell or the head */
const FLAP_KEEP = 0.22

function bodyFlaps(body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, pal: ArmadilloPalette, inMouth: (p: V3) => boolean, D: Design): Flap[][] {
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (regionAt(tiles, p) !== 'skin' || inMouth(p)) return null
      const b = dominant(weights(p))
      // the belly under the shell's lip only (the body bones), and the upper legs
      if (!(b <= SPINE2 || (b >= 10 && b <= 13))) return null
      if (p[1] > D.rimY(p[0]) - 0.01) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP ? pal.colors.skin : null
    },
    () => [0, -1, 0],
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) out[dominant(weights(f.p))]!.push(f)
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Armadillo {
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  flaps: Flap[][]
  /** the bones' rest pivots (BONES order) */
  pivots: V3[]
  /** the nose's tip (rest) and the head's forward and up (for the tongue and the grub) */
  nose: V3
  fwd: V3
  up: V3
  /** the tongue's root on the floor of the mouth (rest), its length and radius */
  tongue: { root: V3; len: number; r: number }
  /** the jaw's rest shut offset (up the head, model units): the slab's whole gap */
  jawShut: V3
  /** the shell's centre (bolita pivot) and radius (to sit the ball on the ground) */
  ball: { c: V3; r: number }
  /** the hind hips (the sit-up's pivot) */
  hindHip: V3
  /** a sparse sample of the rest mesh with each point's dominant bone: the stage poses them to sit a curled-up ball
   * on the ground */
  probes: { p: V3[]; bone: number[] }
}

function bounds(D: Design, ears: Ear[]): { min: V3; max: V3 } {
  const sh = D.S.shell
  const tailEnd = D.S.tail.pts[D.S.tail.pts.length - 1]!
  const noseTip = D.hat([D.S.head.tip + 0.02, 0, 0])
  let top = sh.c[1] + sh.ry + D.S.T + 0.04
  for (const e of ears) top = Math.max(top, e.solid.bc[1] + e.solid.br)
  return {
    min: [tailEnd[0] - 0.06, -0.02, -(Math.max(sh.rz, D.S.legs.z + 0.1) + D.S.T + 0.05)],
    max: [noseTip[0] + 0.06, top + 0.02, Math.max(sh.rz, D.S.legs.z + 0.1) + D.S.T + 0.05],
  }
}

/** `variant`: the kept variant (its shape); `simplify`: null keeps the mesher's full grid (?mesh=full). */
export function buildArmadillo(variant: ArmadilloVariant, eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Armadillo {
  const D = design(SHAPES[SHAPE_OF[variant]])
  const P = buildParts(D)
  const studList = studs(D)
  const knobs = D.S.knobs ? studList.map((s) => add(s, norm(sub(s, D.S.shell.c)), KNOB.out - KNOB.r)) : []
  const F = bodyFields(D, P, knobs)
  const { eyes, nose, carve, inkAt, shadeAt, jawShare, inMouth } = face(D, F.all, eyeScale)
  const f = carve(F.all)
  const b = bounds(D, P.ears)
  const body = surfaceNets(f, b.min, b.max, MESH_H)

  // parts for painting and skinning: the shell and the shield as parts of their own
  const sh = D.S.shell
  const shellPart: Part = { name: 'shell', k: 0, bc: sh.c, br: Math.max(sh.rxF, sh.rxB) + 0.1, dist: F.shell, info: (_x, _y, _z, o) => ((o.t = 0), (o.a = 0), (o.r = 0)) }
  const shieldPart: Part = { name: 'shield', k: 0, bc: D.hat([0.1, 0, 0]), br: 0.35 * D.S.head.K, dist: F.shield, info: (_x, _y, _z, o) => ((o.t = 0), (o.a = 0), (o.r = 0)) }
  const all: Part[] = [shellPart, ...P.soft, ...P.legs.flat(), ...P.head, shieldPart, P.ears[0].part, P.ears[1].part]
  const tailInfo: PartInfo = { t: 0, a: 0, r: 0 }
  const tailT = (p: V3) => {
    P.tail.info(...p, tailInfo)
    return tailInfo.t
  }
  const weights = skinner(D, all, jawShare, tailT)

  const pos = body.attributes.position as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const shade = new Float32Array(pos.count)
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    ink[i] = inkAt(p)
    let s = shadeAt(p)
    const onShell = F.shell(...p) < 0.004
    if (onShell) {
      // under the shell's lip, and in each band's groove under the rim in front of it
      const ry = D.rimY(p[0])
      if (p[1] < ry + 0.004) s = Math.min(s, 0.8)
      const pl = plateAt(D, p[0])
      if (pl > 0) s = Math.min(s, 0.62 + 0.38 * smooth(-0.5, 0.35, plateProfile(D, pl, p[0])))
      // the lip's rim keeps the fine mesh, or its underside shreds when simplified
      if (Math.abs(p[1] - ry) < 0.006) lock[i] = 1
    }
    // the ears' cups darken toward their deepest point
    for (const e of P.ears) {
      if (Math.hypot(...sub(p, e.solid.bc)) > e.solid.br) continue
      const k = Math.min(1, Math.max(0, -e.solid.dist(...p) / 0.025))
      s = Math.min(s, 1 - 0.45 * k * k * (3 - 2 * k))
    }
    shade[i] = s
    // the lips keep the fine mesh too
    if (ink[i]! < 0.006 && ink[i]! > -0.006) lock[i] = 1
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  addSkin(body, weights)

  const pal = PALETTE
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  let tailLen = 0
  const tp = D.S.tail.pts
  for (let i = 1; i < tp.length; i++) tailLen += Math.hypot(tp[i]![0] - tp[i - 1]![0], tp[i]![1] - tp[i - 1]![1])
  const painter: Painter = { D, pal, studs: studList, studColor: pal.studs.length ? dealStuds(studList, pal.studs) : [], shieldF: F.shield, tailLen, tail: P.tail }
  const tiles = paint(painter, all, b.min, dims)
  const flaps = bodyFlaps(body, tiles, flapSettings, weights, pal, inMouth, D)

  const probes: Armadillo['probes'] = { p: [], bone: [] }
  for (let i = 0; i < pos.count; i += 17) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    probes.p.push(p)
    probes.bone.push(dominant(weights(p)))
  }
  const m = D.mouth
  const H = D.S.head
  const tongueRoot = D.hat([m.back + 0.02, slitMid(D, m.back + 0.02) - m.h + 0.012, 0])
  const hip = legPts(D, 'BL')[0]!
  return {
    body: simplify ? simplifyMesh(body, simplify, lock) : body,
    tiles,
    eyes,
    flaps,
    pivots: pivots(D, P.ears),
    nose,
    fwd: D.hdir([1, 0, 0]),
    up: D.hdir([0, 1, 0]),
    tongue: { root: tongueRoot, len: (H.tip - m.back - 0.04) * H.K, r: 0.01 * H.K },
    jawShut: mul(D.hdir([0, 1, 0]), 2 * SLIT_H),
    ball: { c: sh.c, r: sh.ry + D.S.T },
    hindHip: [hip[0], hip[1], 0],
    probes,
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface ArmadilloPose {
  /** whole-body lift (model units), and the root's pitch (rad, + = front up) about `pivot` ([x, y], rest space) */
  bob: number
  pitch: number
  pivot: [number, number]
  /** a side-to-side rock (rad, about the long axis) */
  roll: number
  /** the shell's flex at spine1 and spine2 (rad, + = the front lifts; the bolita curls with −) */
  spine: [number, number]
  /** head nod (rad, + = up), turn (+ = toward the left) and tilt */
  nod: number
  headYaw: number
  headRoll: number
  /** the jaw's drop (rad) and the tongue's reach (0 in … 1 out) */
  jaw: number
  tongue: number
  /** per ear [left, right]: lean back, splay out, swivel (rad) */
  earBack: [number, number]
  earOut: [number, number]
  earTurn: [number, number]
  /** the tail's lift per bone (rad, + = up) and its sideways swing */
  tail: [number, number, number]
  tailSwing: number
  /** per leg FL, FR, BL, BR: hip swing (+ = forward) and knee bend (+ = foot back) */
  hip: [number, number, number, number]
  knee: [number, number, number, number]
}

export const FROZEN: ArmadilloPose = {
  bob: 0,
  pitch: 0,
  pivot: [0, 0],
  roll: 0,
  spine: [0, 0],
  nod: 0,
  headYaw: 0,
  headRoll: 0,
  jaw: 0,
  tongue: 0,
  earBack: [0, 0],
  earOut: [0, 0],
  earTurn: [0, 0],
  tail: [0, 0, 0],
  tailSwing: 0,
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
}

export interface ArmadilloAmount {
  legs: number
  head: number
  ears: number
  tail: number
  bob: number
  rate: number
}
export const ARMADILLO_AMOUNT: ArmadilloAmount = { legs: 1, head: 1, ears: 1, tail: 1, bob: 1, rate: 1 }

/** A keyed value: [time, value] pairs, eased between them, held before the first and after the last. */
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

/** one stride (s): a quick scurry */
const STRIDE = 0.52
const LEG_PHASE = [0, Math.PI, Math.PI, 0]

/** A quick scurrying trot on the spot: diagonal pairs, the shell rocking a little, the snout low and sniffing. */
export function walkPose(t: number, headYaw = 0, a: ArmadilloAmount = ARMADILLO_AMOUNT): ArmadilloPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const hip = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.42 : 0.38) * Math.sin(ph + o)) as ArmadilloPose['hip']
  const knee = LEG_PHASE.map((o) => a.legs * 0.9 * Math.max(0, Math.cos(ph + o)) ** 1.3) as ArmadilloPose['knee']
  const sniff = Math.sin(2 * Math.PI * 5.5 * t)
  return {
    ...FROZEN,
    bob: -a.bob * 0.008 * (1 - Math.cos(2 * ph)),
    roll: a.bob * 0.035 * Math.sin(ph),
    spine: [0.012 * a.bob * Math.sin(2 * ph), 0],
    nod: a.head * (-0.16 + 0.025 * sniff + 0.04 * Math.sin(2 * ph + 0.5)),
    headYaw: headYaw + a.head * 0.12 * Math.sin(0.5 * ph),
    earBack: [0.1 + a.ears * 0.08 * Math.sin(2 * ph), 0.1 + a.ears * 0.08 * Math.sin(2 * ph + 0.4)],
    tail: [a.tail * (0.05 + 0.03 * Math.sin(2 * ph)), 0, 0],
    tailSwing: a.tail * 0.18 * Math.sin(ph + 0.8),
    hip,
    knee,
  }
}

/** the idle's loop (s) */
const IDLE = 9
/** the sit-up's tip (rad), about the hind hips: the shell's rear lip just meets the ground */
const SIT = 0.68

/**
 * Standing about: sniffing the ground, then sitting up on the hind legs (the rear lip and tail on the ground, the fore
 * feet held up, the head level) to smell the air with the ears swivelling, and down again.
 */
export function idlePose(t: number, headYaw = 0, a: ArmadilloAmount = ARMADILLO_AMOUNT, hind: V3 = [0, 0, 0]): ArmadilloPose {
  const u = t % IDLE
  const up = keyed(
    [
      [2.2, 0],
      [3.0, 1],
      [6.0, 1],
      [6.8, 0],
    ],
    u,
  )
  const sniffing = Math.sin(2 * Math.PI * 6 * t)
  const swivel = (o: number) => 0.5 * Math.sin(2 * Math.PI * 0.45 * t + o) * Math.max(0.35, up)
  const look = keyed(
    [
      [0, 0],
      [0.6, 0.3],
      [1.4, 0.3],
      [1.9, -0.2],
      [3.4, -0.2],
      [4.2, 0.35],
      [5.4, 0.35],
      [6.2, 0],
    ],
    u,
  )
  const breath = Math.sin((2 * Math.PI * t) / 2.6)
  const sit = SIT * up
  return {
    ...FROZEN,
    bob: a.bob * 0.004 * breath,
    pitch: sit,
    pivot: [hind[0], hind[1]],
    spine: [0.06 * up, 0.08 * up],
    // the head stays level as the body rises, nose up a little, sniffing
    nod: a.head * (-0.1 * (1 - up) + 0.02 * sniffing) - sit - 0.14 * up + 0.12 * up,
    headYaw: headYaw + a.head * look,
    earTurn: [a.ears * swivel(0), a.ears * swivel(1.7)],
    earBack: [0.05, 0.05],
    // the hind legs stay planted (they counter the pitch), the fore paws fold up against the chest
    hip: [a.legs * 0.5 * up - sit - 0.14 * up, a.legs * 0.45 * up - sit - 0.14 * up, -sit, -sit],
    knee: [a.legs * 1.1 * up, a.legs * 1.0 * up, 0, 0],
    // the tail lies along the ground behind
    tail: [sit + 0.08 * up, -0.06 * up, 0],
    tailSwing: a.tail * 0.1 * Math.sin(t * 1.3),
  }
}

/** the eat's loop (s) */
export const EAT = 6.4
/** when the grub is gone (s into the loop): the third flick takes it */
export const GRUB_GONE = 4.15

/**
 * Digging for a grub: the snout dips to the soil (–0.6 s), the fore claws dig in turn (–2.2 s), the snout pushes into
 * the hole and the mouth opens, the long sticky tongue flicking out three times at the grub (–4.3 s), then chewing
 * as the head comes back up.
 */
export function eatPose(t: number, headYaw = 0, a: ArmadilloAmount = ARMADILLO_AMOUNT): ArmadilloPose {
  const u = (t * a.rate) % EAT
  const down = keyed(
    [
      [0, 0],
      [0.6, 1],
      [4.5, 1],
      [5.2, 0],
    ],
    u,
  )
  const dig = smooth(0.5, 0.7, u) * (1 - smooth(2.1, 2.3, u))
  const dp = 2 * Math.PI * 3.2 * u
  const probe = smooth(2.2, 2.6, u) * (1 - smooth(4.3, 4.7, u))
  // three flicks, each the tongue out and back over 0.45 s, with the jaw open
  let tongue = 0
  ;[2.65, 3.2, 3.75].forEach((at) => {
    const x = u - at
    if (x > 0 && x < 0.45) tongue = Math.max(tongue, Math.sin((Math.PI * x) / 0.45))
  })
  const chew = smooth(4.4, 4.6, u) * (1 - smooth(6.0, 6.3, u))
  const chewOpen = chew * (0.5 - 0.5 * Math.cos(2 * Math.PI * 3 * (u - 4.4)))
  return {
    ...FROZEN,
    bob: -a.bob * 0.01 * down,
    pitch: -0.07 * down,
    pivot: [0, 0],
    spine: [-0.05 * down, -0.12 * down],
    nod: a.head * (-0.17 * down - 0.05 * probe + 0.03 * Math.sin(dp * 0.5) * dig),
    headYaw: headYaw * (1 - down) + a.head * 0.08 * Math.sin(dp * 0.5) * dig,
    jaw: a.head * (0.34 * probe * (0.6 + 0.4 * tongue) + 0.12 * chewOpen),
    tongue: probe * tongue,
    earBack: [0.25 * down, 0.25 * down],
    // the fore legs dig in turn (each a scrape back with the claws), kept under the dipped front
    hip: [
      0.12 * down + a.legs * dig * 0.42 * Math.sin(dp),
      0.12 * down + a.legs * dig * 0.42 * Math.sin(dp + Math.PI),
      0.07 * down,
      0.07 * down,
    ],
    knee: [a.legs * dig * 0.55 * Math.max(0, Math.cos(dp)), a.legs * dig * 0.55 * Math.max(0, Math.cos(dp + Math.PI)), 0, 0],
    tail: [a.tail * 0.12 * down, 0, 0],
    tailSwing: a.tail * 0.15 * Math.sin(2 * Math.PI * 1.1 * u) * down,
  }
}

/** the bolita's loop (s) */
const BOLITA = 6.4
/** how far each joint curls when rolled up (rad) */
const CURL = { root: 0.75, spine: 0.95, head: 1.25, tail: 0.9 }

/**
 * Bolita: it curls up into a ball (the three-banded armadillo's trick): the rear tucks under, the bands flex, the
 * head tucks into the front and the tail under the rear, the legs fold in; it rocks a moment, then unrolls and shakes.
 * `ball`: the shell's centre and radius, so the rolled-up ball sits on the ground.
 */
export function bolitaPose(t: number, headYaw = 0, a: ArmadilloAmount = ARMADILLO_AMOUNT, ball: { c: V3; r: number } = { c: [0, 0.25, 0], r: 0.33 }): ArmadilloPose {
  const u = (t * a.rate) % BOLITA
  const c = keyed(
    [
      [0.3, 0],
      [1.3, 1],
      [3.8, 1],
      [4.8, 0],
    ],
    u,
  )
  const rock = smooth(1.3, 1.6, u) * (1 - smooth(3.5, 3.8, u)) * Math.sin(2 * Math.PI * 0.9 * (u - 1.3))
  const shake = smooth(4.9, 5.1, u) * (1 - smooth(5.8, 6.1, u)) * Math.sin(2 * Math.PI * 7 * u)
  // (the stage sits the rolled-up ball on the ground: see `probes`)
  return {
    ...FROZEN,
    pitch: CURL.root * c + 0.12 * rock,
    pivot: [ball.c[0], ball.c[1]],
    roll: 0.05 * shake,
    spine: [-CURL.spine * c, -CURL.spine * c],
    nod: -CURL.head * c * a.head,
    headYaw: headYaw * (1 - c) + 0.2 * shake,
    headRoll: 0,
    earBack: [1.0 * c, 1.0 * c],
    earOut: [-0.1 * c, -0.1 * c],
    tail: [-CURL.tail * c * a.tail, -CURL.tail * c * a.tail, -CURL.tail * c * a.tail * 0.8],
    hip: [-1.1 * c * a.legs, -1.1 * c * a.legs, 1.0 * c * a.legs, 1.0 * c * a.legs],
    knee: [1.4 * c * a.legs, 1.4 * c * a.legs, 1.2 * c * a.legs, 1.2 * c * a.legs],
  }
}

/** Sets the rig's bones to a pose; `jawRest` is the jaw bone's rest offset from the head's pivot (the shut slide
 * included). */
export function applyPose(bones: THREE.Bone[], pose: ArmadilloPose, pivotsRest: V3[], jawRest: V3) {
  const [root, spine1, spine2, head, jaw, earL, earR] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  // the root pitches about its pivot (the hind hips, the shell's centre), then rises by bob
  const [px, py] = pose.pivot
  const c = Math.cos(pose.pitch)
  const s = Math.sin(pose.pitch)
  root.position.set(px - (px * c - py * s), py - (px * s + py * c) + pose.bob, 0)
  root.rotation.set(pose.roll, 0, pose.pitch, 'ZYX')
  spine1.rotation.set(0, 0, pose.spine[0])
  spine2.rotation.set(0, 0, pose.spine[1])
  head.rotation.set(pose.headRoll, -pose.headYaw, pose.nod, 'YZX')
  jaw.position.set(...jawRest)
  // − about z drops the lower jaw
  jaw.rotation.set(0, 0, -pose.jaw)
  earL.rotation.set(-pose.earOut[0], pose.earTurn[0], pose.earBack[0], 'YXZ')
  earR.rotation.set(pose.earOut[1], -pose.earTurn[1], pose.earBack[1], 'YXZ')
  // the tail points back: − about z lifts it
  bones[7]!.rotation.set(0, pose.tailSwing, -pose.tail[0])
  bones[8]!.rotation.set(0, pose.tailSwing * 0.6, -pose.tail[1])
  bones[9]!.rotation.set(0, pose.tailSwing * 0.4, -pose.tail[2])
  for (let i = 0; i < 4; i++) {
    bones[10 + i]!.rotation.set(0, 0, pose.hip[i]!)
    bones[14 + i]!.rotation.set(0, 0, -pose.knee[i]!)
  }
  void pivotsRest
}

