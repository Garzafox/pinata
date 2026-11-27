// PROTOTYPE — el bisonte, the American plains bison (Bison bison) that still roams the grasslands of northern Mexico (the
// Janos herd in Chihuahua), built procedurally once, standing, then posed by bones. Two shapes and three colourings
// from one builder, all six pairings kept as permanent options (each a build argument, each pairing baked separately):
//   variant A  'Llanero'     — the real plains bison: a huge shoulder hump over the fore legs, the head hung low in
//                             front of the chest under a woolly mop, short black horns out sideways then up, a beard,
//                             chaps of long hair on the fore legs, a much slimmer hind half sloping to narrow hips.
//   variant B  'Bisontito'   — a toy: a big round head under a fluffy mop, a round body with a soft hump, the cape
//                             worn like a scarf, short stubby legs, small round horn buds.
//   palette A  — the bison's own: a dark chocolate cape and head, a tan-brown hind body, black horns and hooves.
//   palette B  — pastel: a cocoa cape on caramel, a cream muzzle, lavender horns and hooves.
//   palette C  — alebrije: a cobalt cape on a sky-blue hind half, marigold, fuchsia and turquoise bands (behind the
//                cape, over the hooves) and coral horns.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): the cape's masses (chest, hump, brisket), a slimmer barrel
//             and rump, a short thick neck carrying the head below the shoulders, the face near vertical under a mop,
//             a sculpted beard, the fore legs' chaps, slim legs on small cloven hooves cut flat on the ground, a thin
//             tail; the horns are ribbons whose bases blend into the mop. Eye sockets, the mouth (the cabra's / vaca's
//             slit: right through the muzzle in front of the corners, rolled lips, a tongue, the jaw pressed shut at
//             rest) and two comma nostrils are carved into it.
//             Bisonte space: +x forward (the nose), +y up (the ground is y = 0), +z the bison's left; drawn units,
//             built BISONTE_SIZE times that (see below).
//   regions — a 3D grid of regions painted per part (see regionOf), every marking laid relative to the parts (the
//             cape's edge from each shape's own line, tile rows over the hoof, the nose's own dome),
//             so every shape × palette pairing is painted on purpose. Only the nose pad is bare.
//   skin    — 15 bones (root, neck, head, both ears, tail, an upper and a lower bone per leg, the jaw).
//   flaps   — sparse outline flaps on the cape only (the hump, the mop, the beard, the chaps); paper
//             cards along the cape's back edge, under the beard and on the tail's tuft.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps, seeded } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

export type BisonteVariant = 'A' | 'B'
export type BisontePalette = 'A' | 'B' | 'C'

/** Paper tile size — the fox's paper (world units; the bison stands on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/**
 * The bison is drawn in the cabra's units and built BISONTE_SIZE times that (A's hump ≈ 1.47, about 1.4 × the fox's
 * head; nose to rump ≈ 2.3): the field is scaled and meshed in world units at MESH_H × BISONTE_SIZE (so the drawn
 * cells and the slit's cells are the cabra's), and every attribute is looked up at the vertex's drawn position. Tiles,
 * region cells and flaps stay the fox's size in the world: a bigger animal gets more tiles.
 */
export const BISONTE_SIZE = 1.4
/** Mesher cell size (drawn units). */
const MESH_H = 0.01
/** The body's simplification: about half a mesher cell, the normals weighed 3 (the cerdo's and the vaca's rule). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.005, weights: { normal: 3, planeBias: 4 } }
/** Vertices this close to an ink feature (the nostrils, the mouth's ink line) keep the fine mesh. */
const INK_KEEP = 0.02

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
/** a smooth path through control rows [u, a, b, c] at u (Catmull-Rom over them by u): the row's [a, b, c] */
function pathAt(P: [number, number, number, number][], u: number): V3 {
  let i = 1
  while (i < P.length - 1 && P[i]![0] < u) i++
  const a = P[i - 1]!
  const b = P[i]!
  const t = (u - a[0]) / (b[0] - a[0] || 1)
  const p0 = P[Math.max(0, i - 2)]!
  const p3 = P[Math.min(P.length - 1, i + 1)]!
  const cr = (j: 1 | 2 | 3) => {
    const v0 = p0[j]
    const v1 = a[j]
    const v2 = b[j]
    const v3 = p3[j]
    return 0.5 * (2 * v1 + (-v0 + v2) * t + (2 * v0 - 5 * v1 + 4 * v2 - v3) * t * t + (-v0 + 3 * v1 - 3 * v2 + v3) * t * t * t)
  }
  return [cr(1), cr(2), cr(3)]
}

/**
 * A ribbon: a tube whose cross-section is an ellipse, flattened (× `flat`) along a normal that turns along it (an ear
 * flat side up). `pts` dense enough that the normal turns little per segment.
 * info: t along (0 root … 1 tip), r the distance off the centre line.
 */
function ribbon(name: string, pts: V3[], radii: number[], normals: V3[], flat: number, k: number): Part {
  const n = pts.length
  const segs = pts.slice(1).map((b, i) => {
    const a = pts[i]!
    const ab = sub(b, a)
    const l2 = dot(ab, ab) || 1e-9
    return { a, ab, l2, len: Math.sqrt(l2) }
  })
  const cum = [0]
  for (const s of segs) cum.push(cum[cum.length - 1]! + s.len)
  const total = cum[n - 1]!
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of pts)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i]!, p[i]!)
      hi[i] = Math.max(hi[i]!, p[i]!)
    }
  const bc: V3 = mul(add(lo, hi), 0.5)
  let br = 0
  pts.forEach((p, i) => (br = Math.max(br, Math.hypot(...sub(p, bc)) + radii[i]!)))
  /** the nearest segment's point: [distance, t along the whole ribbon, the offset off the centre line] */
  const near = (p: V3): [number, number, number] => {
    let best = Infinity
    let bt = 0
    let bo = 0
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i]!
      const ap = sub(p, s.a)
      const u = Math.min(1, Math.max(0, dot(ap, s.ab) / s.l2))
      const o = sub(ap, mul(s.ab, u))
      const r = radii[i]! + (radii[i + 1]! - radii[i]!) * u
      const nn = norm(tangent(add(mul(normals[i]!, 1 - u), normals[i + 1]!, u), mul(s.ab, 1 / s.len)))
      const on = dot(o, nn)
      const lat = Math.sqrt(Math.max(0, dot(o, o) - on * on))
      const d = (Math.hypot(lat, on / flat) - r) * flat
      if (d < best) {
        best = d
        bt = (cum[i]! + u * s.len) / total
        bo = Math.hypot(lat, on)
      }
    }
    return [best, bt, bo]
  }
  return {
    name,
    k,
    bc,
    br,
    dist: (x, y, z) => near([x, y, z])[0],
    info(x, y, z, out) {
      const [, t, r] = near([x, y, z])
      out.t = t
      out.a = 0
      out.r = r
    },
  }
}

// ── the two shapes ──────────────────────────────────────────────────────────
type HornKind = 'bison' | 'buds'
/** a body mass (drawn units); `pair` mirrors it to both sides */
interface Blob {
  name: string
  c: V3
  r: V3
  k: number
  pair?: boolean
}
/** a leg's [x offset, y, radius] from the hip down to the pastern */
type LegRow = [number, number, number]
interface Look {
  /** the body's masses, blended in order (the first with k 0) */
  body: Blob[]
  /** the neck: root → head (drawn), radii */
  neck: { pts: V3[]; r: number[] }
  /** the head: its centre (drawn), size (head-local units → drawn), pitch (rad, + = nose up: the face hangs steeply),
   * the cranium's roundness, the face's length and the muzzle's width */
  head: { c: V3; k: number; pitch: number; round: number; snout: number; wide: number }
  /** the mop: the woolly crown over the forehead and poll (offset from the head's centre in body axes, radii; × head.k) */
  mop: { at: V3; r: V3; k: number }
  /** the forehead's wool pad between the eyes and the mop (head-local centre, radii) */
  pad: { c: V3; r: V3; k: number }
  /** the beard: a mass hanging under the chin and throat (offset from the chin in body axes, radii; × head.k) and its
   * cards: rows down × cards across, each row this much lower (drawn) */
  beard: { at: V3; r: V3; k: number; rows: number; across: number; step: number }
  horns: HornKind
  hornSize: number
  /** the ears' length (drawn) and their root (offset from the head's centre in body axes, × head.k; z per side) */
  ear: { len: number; root: V3 }
  /** the eyes' scale (drawn, EyeStyle.scale) and where they sit: a ray from inside the head (head-local) out */
  eye: number
  eyeFrom: V3
  eyeDir: V3
  legs: Record<'F' | 'B', { x: number; z: number; rows: LegRow[] }>
  /** the hoof: its top (y), radii at the top and the sole, the toe's reach forward (drawn) */
  hoof: { top: number; rTop: number; rSole: number; toe: number }
  /** the fore legs' chaps (× their full size; 0 none) and the hind legs' thighs (× size) */
  chaps: number
  thigh: number
  tail: { pts: V3[]; r: number[] }
  /** the cape's back edge: x at height y, leaning (x per unit up: − = further back higher up) */
  cape: { x: number; y: number; lean: number }
  /** the body's centre (the pitch's and the roll's pivot) and the half-width the wallow rolls onto (drawn) */
  centre: V3
  halfW: number
  /** the belly's lowest point (drawn): the wallow lowers the body until it rests there */
  belly: number
  /** the graze: the neck lowered and the head nodded back up (rad), so the mouth's front meets a short tuft */
  graze: { neck: number; nod: number }
  /** the walk's head swing (rad): the real bison swings its low head from side to side */
  swing: number
}

/** the bison's hind leg: from the hip through the gaskin angled back to the hock, the cannon straight down */
const LOOKS: Record<BisonteVariant, Look> = {
  // the plains bison, from side.jpg: nose to rump ≈ 1.57 × the hump (1.05), the hump's peak over the fore legs, the
  // rump ≈ 0.8 of it, the muzzle at ≈ 0.48, the belly at ≈ 0.3, short slim legs
  A: {
    body: [
      { name: 'chest', c: [0.31, 0.6, 0], r: [0.3, 0.34, 0.24], k: 0 },
      { name: 'hump', c: [0.19, 0.8, 0], r: [0.36, 0.25, 0.19], k: 0.12 },
      { name: 'brisket', c: [0.36, 0.38, 0], r: [0.2, 0.14, 0.17], k: 0.1 },
      { name: 'barrel', c: [-0.18, 0.6, 0], r: [0.42, 0.26, 0.205], k: 0.14 },
      { name: 'rump', c: [-0.47, 0.63, 0], r: [0.23, 0.21, 0.165], k: 0.1 },
      { name: 'rump', c: [-0.42, 0.77, 0.095], r: [0.1, 0.07, 0.06], k: 0.06, pair: true },
    ],
    neck: {
      pts: [
        [0.42, 0.7, 0],
        [0.55, 0.68, 0],
        [0.66, 0.68, 0],
      ],
      r: [0.21, 0.18, 0.15],
    },
    head: { c: [0.8, 0.71, 0], k: 0.62, pitch: -1.1, round: 1, snout: 0.8, wide: 1.35 },
    mop: { at: [-0.04, 0.17, 0], r: [0.27, 0.24, 0.32], k: 0.07 },
    pad: { c: [0.12, 0.1, 0], r: [0.17, 0.11, 0.22], k: 0.06 },
    beard: { at: [-0.2, -0.13, 0], r: [0.26, 0.17, 0.12], k: 0.09, rows: 4, across: 5, step: 0.04 },
    horns: 'bison',
    hornSize: 1,
    ear: { len: 0.11, root: [-0.14, 0.02, 0.27] },
    eye: 0.6,
    eyeFrom: [0.1, -0.02, 0],
    eyeDir: [0.25, 0.05, 1],
    legs: {
      F: {
        x: 0.2,
        z: 0.13,
        rows: [
          [0, 0.6, 0.12],
          [0, 0.45, 0.1],
          [0.005, 0.3, 0.075],
          [0.01, 0.17, 0.056],
          [0.012, 0.11, 0.048],
          [0.014, 0.075, 0.046],
          [0.022, 0.052, 0.044],
        ],
      },
      B: {
        x: -0.5,
        z: 0.11,
        rows: [
          [0, 0.66, 0.13],
          [0.035, 0.5, 0.1],
          [0.005, 0.36, 0.068],
          [-0.065, 0.2, 0.05],
          [-0.055, 0.13, 0.045],
          [-0.045, 0.075, 0.044],
          [-0.035, 0.052, 0.042],
        ],
      },
    },
    hoof: { top: 0.055, rTop: 0.042, rSole: 0.047, toe: 0.02 },
    chaps: 1,
    thigh: 1,
    tail: {
      pts: [
        [-0.66, 0.74, 0],
        [-0.705, 0.66, 0],
        [-0.72, 0.56, 0],
        [-0.722, 0.46, 0],
      ],
      r: [0.034, 0.028, 0.024, 0.026],
    },
    cape: { x: 0.03, y: 0.6, lean: -0.25 },
    centre: [-0.05, 0.62, 0],
    halfW: 0.24,
    belly: 0.3,
    graze: { neck: -0.55, nod: 0.05 },
    swing: 0.12,
  },
  // the toy: a big round head under a fluffy mop, a round body with a soft hump, short stubby legs, horn buds
  B: {
    body: [
      { name: 'chest', c: [0.25, 0.57, 0], r: [0.3, 0.3, 0.27], k: 0 },
      { name: 'hump', c: [0.15, 0.75, 0], r: [0.3, 0.18, 0.22], k: 0.14 },
      { name: 'brisket', c: [0.32, 0.4, 0], r: [0.18, 0.13, 0.18], k: 0.1 },
      { name: 'barrel', c: [-0.07, 0.55, 0], r: [0.37, 0.31, 0.3], k: 0.15 },
      { name: 'rump', c: [-0.32, 0.55, 0], r: [0.23, 0.26, 0.26], k: 0.12 },
    ],
    neck: {
      pts: [
        [0.36, 0.64, 0],
        [0.48, 0.65, 0],
        [0.58, 0.67, 0],
      ],
      r: [0.22, 0.21, 0.19],
    },
    head: { c: [0.74, 0.76, 0], k: 0.9, pitch: -0.75, round: 1.12, snout: 0.66, wide: 1.25 },
    mop: { at: [-0.04, 0.16, 0], r: [0.25, 0.21, 0.3], k: 0.07 },
    pad: { c: [0.12, 0.1, 0], r: [0.16, 0.1, 0.2], k: 0.06 },
    beard: { at: [-0.14, -0.08, 0], r: [0.18, 0.11, 0.11], k: 0.08, rows: 2, across: 4, step: 0.035 },
    horns: 'buds',
    hornSize: 1,
    ear: { len: 0.11, root: [-0.13, 0.02, 0.31] },
    eye: 0.92,
    eyeFrom: [0.12, 0.0, 0],
    eyeDir: [0.42, 0.12, 1],
    legs: {
      F: {
        x: 0.24,
        z: 0.14,
        rows: [
          [0, 0.48, 0.12],
          [0, 0.38, 0.105],
          [0.003, 0.28, 0.09],
          [0.006, 0.18, 0.08],
          [0.008, 0.12, 0.074],
          [0.01, 0.08, 0.07],
          [0.014, 0.055, 0.068],
        ],
      },
      B: {
        x: -0.34,
        z: 0.14,
        rows: [
          [0, 0.52, 0.13],
          [0.02, 0.4, 0.11],
          [0.005, 0.3, 0.09],
          [-0.02, 0.18, 0.08],
          [-0.018, 0.12, 0.074],
          [-0.014, 0.08, 0.07],
          [-0.01, 0.055, 0.068],
        ],
      },
    },
    hoof: { top: 0.055, rTop: 0.066, rSole: 0.07, toe: 0.012 },
    chaps: 0.75,
    thigh: 0.7,
    tail: {
      pts: [
        [-0.54, 0.66, 0],
        [-0.585, 0.59, 0],
        [-0.6, 0.51, 0],
        [-0.603, 0.44, 0],
      ],
      r: [0.035, 0.03, 0.027, 0.03],
    },
    cape: { x: 0.06, y: 0.6, lean: -0.15 },
    centre: [-0.05, 0.56, 0],
    halfW: 0.29,
    belly: 0.26,
    graze: { neck: -0.55, nod: -0.05 },
    swing: 0.1,
  },
}
let LOOK: Look = LOOKS.A

// ── shape ───────────────────────────────────────────────────────────────────
let NECK_PTS: V3[] = LOOK.neck.pts
let NECK_DIR: V3 = norm(sub(NECK_PTS[2]!, NECK_PTS[0]!))
/** how far along the neck (from its root, along its axis) */
const neckS = (p: V3) => dot(sub(p, NECK_PTS[0]!), NECK_DIR)
let NECK_LEN = Math.hypot(...sub(NECK_PTS[2]!, NECK_PTS[0]!))

/** The head's frame: its centre (the cranium) and pitch (+ = nose up): the face hangs steeply under the mop. */
let HEAD_PITCH = LOOK.head.pitch
let HC = Math.cos(HEAD_PITCH)
let HS = Math.sin(HEAD_PITCH)
let HEAD_C: V3 = LOOK.head.c
let HEAD_K = LOOK.head.k
let FACE_F = 1
const FACE_X0 = 0.05
/** head-local (x forward along the face, y up off the face, z left) → bisonte space */
const hdir = (l: V3): V3 => [l[0] * HC - l[1] * HS, l[0] * HS + l[1] * HC, l[2]]
const hat = (l: V3): V3 => add(HEAD_C, hdir([l[0] > FACE_X0 ? FACE_X0 + (l[0] - FACE_X0) * FACE_F : l[0], l[1], l[2]]), HEAD_K)
const hr = (r: V3): V3 => mul(r, HEAD_K)
/** bisonte space → head-local */
const hlocal = (p: V3): V3 => {
  const q = mul(sub(p, HEAD_C), 1 / HEAD_K)
  const x = q[0] * HC + q[1] * HS
  return [x > FACE_X0 ? FACE_X0 + (x - FACE_X0) / FACE_F : x, -q[0] * HS + q[1] * HC, q[2]]
}
let HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
/** a point offset from the head's centre in body axes (× the head's size) */
const hoff = (o: V3): V3 => add(HEAD_C, o, HEAD_K)

/** the muzzle's end and the broad nose on its tip (head-local centre, radii; z × head.wide): the bare pad */
const MUZZLE_END = { c: [0.46, -0.065, 0] as V3, r: [0.09, 0.08, 0.065] as V3, k: 0.06 }
const NOSE = { c: [0.52, -0.04, 0] as V3, r: [0.05, 0.055, 0.055] as V3, k: 0.03 }
/** the lower jaw: a tapering tube under the face to the chin ([head-local x, y, radius]) */
const JAW_TUBE: [number, number, number][] = [
  [0.0, -0.12, 0.09],
  [0.44, -0.132, 0.052],
]
const CHIN = { c: [0.455, -0.152, 0] as V3, r: [0.05, 0.036, 0.048] as V3, k: 0.04 }
/** the cheeks (under and behind the eyes) */
const CHEEK = { c: [0.08, -0.07, 0.1] as V3, r: [0.16, 0.11, 0.08] as V3, k: 0.07 }
/** the brow: a soft roll over each eye, the mop's lower edge */
const BROW = { c: [0.1, 0.12, 0.16] as V3, r: [0.1, 0.035, 0.06] as V3, k: 0.035 }

/** leg keys (left legs at +z) */
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
const legEnd = (k: LegKey) => k[0] as 'F' | 'B'
/** where the knee (the hind leg's hock) and the fetlock are in a leg's rows */
const KNEE_I = 3
const FETLOCK_I = 5
const legPts = (k: LegKey): V3[] => {
  const L = LOOK.legs[legEnd(k)]
  return L.rows.map(([dx, y]): V3 => [L.x + dx, y, L.z * legSide(k)])
}
const legR = (k: LegKey) => LOOK.legs[legEnd(k)].rows.map(([, , r]) => r)
/** the knee's round front / the point of the hock behind (offset from the joint point, radii, blend) */
const JOINT: Record<'F' | 'B', { at: V3; r: V3; k: number }> = {
  F: { at: [0.008, 0, 0], r: [0.05, 0.05, 0.046], k: 0.02 },
  B: { at: [-0.024, 0.012, 0], r: [0.03, 0.045, 0.028], k: 0.02 },
}
const FETLOCK = { r: [0.044, 0.036, 0.04] as V3, k: 0.014 }
/** the hind leg's thigh (offset from the hip, z outward) down to the stifle's round front under the flank (× look.thigh) */
const THIGH = { at: [-0.03, -0.12, 0.01] as V3, r: [0.13, 0.17, 0.09] as V3, k: 0.06 }
const STIFLE = { at: [0.07, -0.22, 0.016] as V3, r: [0.055, 0.06, 0.055] as V3, k: 0.045 }
/** the chaps: long hair round the fore leg from the elbow to above the knee (offset from the hip, radii; × look.chaps) */
const CHAPS = { at: [-0.01, -0.27, 0.015] as V3, r: [0.12, 0.17, 0.1] as V3, k: 0.05 }
/** the cleft between the two toes */
const CLEFT = { w: 0.006, back: 0.006 }
/** legs are unioned with each other this softly (no webs), then blended onto the body by LEG_K */
const LEG_UNION_K = 0.008
const LEG_K = 0.055

// ── ears ──────────────────────────────────────────────────────────────────────
/**
 * The ears: short and sideways under the horns, mostly hidden in the wool (head-beard-horn.jpg): ribbons out to the
 * side, a little down and back. [u along, out, up, forward] (× the ear's length), the half-width along it.
 */
const EAR_PATH: [number, number, number, number][] = [
  [0, 0, 0, 0],
  [0.3, 0.3, -0.02, -0.02],
  [0.6, 0.6, -0.1, -0.04],
  [0.85, 0.84, -0.2, -0.04],
  [1, 0.96, -0.27, -0.03],
]
const EAR_WIDTH: [number, number][] = [
  [0, 0.12],
  [0.25, 0.22],
  [0.55, 0.26],
  [0.8, 0.22],
  [0.94, 0.13],
  [1, 0.05],
]
const EAR_STEPS = 12
const EAR_FLAT = 0.34

interface Ear {
  part: Part
  base: V3
  pts: V3[]
  radii: number[]
  normals: V3[]
}

function earPart(side: 1 | -1): Ear {
  const len = LOOK.ear.len
  const r0 = LOOK.ear.root
  const base = hoff([r0[0], r0[1], r0[2] * side])
  const pts: V3[] = []
  const radii: number[] = []
  const normals: V3[] = []
  for (let s = 0; s <= EAR_STEPS; s++) {
    const u = s / EAR_STEPS
    const [o, up, f] = pathAt(EAR_PATH, u)
    pts.push(add(base, [f * len, up * len, o * len * side]))
    radii.push(lerpTable(EAR_WIDTH, u) * len)
    // the flat face turns from up (at the root) to forward (the cup facing the front, so head-on the ear reads as a
    // leaf, not a stick)
    const fwd = smooth(0, 0.6, u)
    normals.push(norm([0.9 * fwd, 1 - 0.55 * fwd, -0.25 * side]))
  }
  return { part: ribbon(side === 1 ? 'earL' : 'earR', pts, radii, normals, EAR_FLAT, 0.03), base, pts, radii, normals }
}
let EARS: [Ear, Ear] = [earPart(1), earPart(-1)]
/** where on an ear a point is: u along (0 … 1) and its side (+ the flat normal's side, − the inner face) */
function earAt(e: Ear, p: V3) {
  let best = Infinity
  let bi = 0
  e.pts.forEach((q, i) => {
    const d = dist3(...p, q)
    if (d < best) (best = d), (bi = i)
  })
  const o = sub(p, e.pts[bi]!)
  return { u: bi / (e.pts.length - 1), face: dot(o, e.normals[bi]!), lat: Math.hypot(...o), r: e.radii[bi]! }
}

// ── horns ─────────────────────────────────────────────────────────────────────
/**
 * The horns, as ribbons along a path [u, out, up, forward] (× len) from a root (offset from the head's centre in body
 * axes, × head.k; z per side), radii and the flat face's normal per control row (out, up, forward):
 *   bison — head-beard-horn.jpg, front.jpg: out of the mop's side, sideways then curving up, the tip turned a little
 *           in; about a third of the head's length, round in section
 *   buds  — the toy's: short round cones turning up
 */
interface HornShape {
  len: number
  root: V3
  path: [number, number, number, number][]
  radii: [number, number][]
  normals: [number, V3][]
  flat: number
}
const HORN_SHAPES: Record<HornKind, HornShape> = {
  bison: {
    len: 0.2,
    root: [-0.08, 0.1, 0.25],
    path: [
      [0, 0, 0, 0],
      [0.3, 0.3, 0.04, 0.01],
      [0.6, 0.47, 0.3, 0.05],
      [1, 0.43, 0.72, 0.12],
    ],
    radii: [
      [0, 0.046],
      [0.4, 0.038],
      [0.8, 0.026],
      [1, 0.016],
    ],
    normals: [
      [0, [0, 1, 0]],
      [1, [1, 0, 0]],
    ],
    flat: 0.9,
  },
  buds: {
    len: 0.085,
    root: [-0.06, 0.16, 0.27],
    path: [
      [0, 0, 0, 0],
      [0.5, 0.32, 0.3, 0.02],
      [1, 0.42, 0.9, 0.06],
    ],
    radii: [
      [0, 0.05],
      [0.6, 0.042],
      [1, 0.03],
    ],
    normals: [
      [0, [0, 1, 0]],
      [1, [1, 0, 0]],
    ],
    flat: 1,
  },
}
const HORN_K = 0.014
const HORN_STEPS = 18
/** only what stands this far off the hornless skull is painted as horn (the fillet keeps the mop's paper) */
const HORN_OFF = 0.012

interface Horn {
  part: Part
  root: V3
  len: number
}
function hornPart(side: 1 | -1): Horn {
  const H = HORN_SHAPES[LOOK.horns]
  const len = H.len * LOOK.hornSize
  const root = hoff([H.root[0], H.root[1], H.root[2] * side])
  const pts: V3[] = []
  const radii: number[] = []
  const normals: V3[] = []
  const nAt = (u: number): V3 => {
    let i = 1
    while (i < H.normals.length - 1 && H.normals[i]![0] < u) i++
    const [u0, n0] = H.normals[i - 1]!
    const [u1, n1] = H.normals[i]!
    const t = smooth(u0, u1, u)
    const n = norm(add(mul(n0, 1 - t), n1, t))
    return norm([n[2], n[1], n[0] * side])
  }
  // (the first point sunk into the skull, so the base grows out of it)
  for (let s = -1; s <= HORN_STEPS; s++) {
    const u = Math.max(0, s / HORN_STEPS)
    const [o, up, f] = pathAt(H.path, u)
    const p = add(root, [f * len, up * len, o * len * side])
    pts.push(s < 0 ? add(p, [0, -1, -side * 0.6], 0.03) : p)
    radii.push(lerpTable(H.radii, u) * LOOK.hornSize ** 0.5)
    normals.push(nAt(u))
  }
  return { part: ribbon(side === 1 ? 'hornL' : 'hornR', pts, radii, normals, H.flat, HORN_K), root, len }
}
let HORNS: Horn[] = []

// ── tail ───────────────────────────────────────────────────────────────────────
const TAIL_K = 0.02
/** the tuft at the tail's end: a small soft mass (× the tail's last radius) */
const TUFT = { r: [1.25, 1.9, 1.2] as V3, drop: 0.025 }
function tailPart(): Part {
  const T = LOOK.tail
  const base = tube('tail', T.pts, T.r, TAIL_K)
  const end = T.pts[T.pts.length - 1]!
  const rEnd = T.r[T.r.length - 1]!
  const tuft = ellipsoid('tail', add(end, [0, -TUFT.drop, 0]), mul(TUFT.r, rEnd), 0)
  return { ...base, br: base.br + 0.1, dist: (x, y, z) => smin(base.dist(x, y, z), tuft.dist(x, y, z), 0.03) }
}

/** A leg: the tapered tube with its knee (hock), the fore leg's chaps, the hind leg's thigh and stifle, the fetlock and
 * the cloven hoof, the sole cut flat (one part, so the union between legs stays tiny). */
function legPart(k: LegKey): Part {
  const pts = legPts(k)
  const leg = tube(`leg${k}`, pts, legR(k), LEG_K)
  const j = JOINT[legEnd(k)]
  const knee = ellipsoid('knee', add(pts[KNEE_I]!, j.at), j.r, 0)
  const hind = legEnd(k) === 'B'
  const side = legSide(k)
  const H = LOOK.hoof
  const th = LOOK.thigh
  const thigh = hind && th > 0 ? ellipsoid('thigh', add(pts[0]!, [THIGH.at[0], THIGH.at[1], THIGH.at[2] * side]), mul(THIGH.r, th), 0) : null
  const stifle = hind && th > 0 ? ellipsoid('stifle', add(pts[0]!, [STIFLE.at[0], STIFLE.at[1], STIFLE.at[2] * side]), mul(STIFLE.r, th), 0) : null
  const ch = LOOK.chaps
  const chaps = !hind && ch > 0 ? ellipsoid('chaps', add(pts[0]!, [CHAPS.at[0], CHAPS.at[1], CHAPS.at[2] * side]), mul(CHAPS.r, ch), 0) : null
  const fetlock = ellipsoid('fetlock', pts[FETLOCK_I]!, mul(FETLOCK.r, legR(k)[FETLOCK_I]! / 0.046), 0)
  const [x, , z] = pts[pts.length - 1]!
  const hoof = tube('hoof', [[x + H.toe, 0.012, z], [x, H.top, z]], [H.rSole, H.rTop], 0)
  const toeX = x + H.toe + H.rSole
  return {
    ...leg,
    br: leg.br + 0.15,
    dist: (px, py, pz) => {
      let d = smin(leg.dist(px, py, pz), knee.dist(px, py, pz), j.k)
      if (thigh) d = smin(d, thigh.dist(px, py, pz), THIGH.k)
      if (stifle) d = smin(d, stifle.dist(px, py, pz), STIFLE.k)
      if (chaps) d = smin(d, chaps.dist(px, py, pz), CHAPS.k)
      d = smin(d, fetlock.dist(px, py, pz), FETLOCK.k)
      d = smin(d, hoof.dist(px, py, pz), 0.015)
      // the cleft between the two toes: a thin slot down the hoof's front half
      if (py < H.top - 0.01 && px > x - CLEFT.back) d = -smin(-d, Math.max(Math.abs(pz - z) - CLEFT.w, x - CLEFT.back - px, py - (H.top - 0.014), px - toeX - 0.01), 0.004)
      return -smin(-d, py, 0.006)
    },
  }
}

/** The head's parts (the horns and ears are added after). */
function headParts(): Part[] {
  const parts: Part[] = []
  const R = LOOK.head.round
  const W = LOOK.head.wide
  parts.push(ellipsoid('cranium', HEAD_C, hr([0.21, 0.19 * R, 0.2 * R]), 0.1, HEAD_AXES))
  for (const side of [1, -1]) parts.push(ellipsoid('cheek', hat([CHEEK.c[0], CHEEK.c[1], CHEEK.c[2] * side * W ** 0.5]), hr(CHEEK.r), CHEEK.k, HEAD_AXES))
  // the short broad face (a round tube widened side to side by W)
  const faceTube = tube('face', [hat([0.06, -0.02, 0]), hat([0.4, -0.055, 0])], [0.13 * HEAD_K, 0.085 * HEAD_K], 0.07, hdir([0, 1, 0]))
  parts.push(squashed(faceTube, HEAD_C, [0, 0, 1], Math.min(1, 0.8 * W)))
  if (W > 1.25) for (const side of [1, -1]) parts.push(ellipsoid('face', hat([0.32, -0.06, 0.05 * side]), hr([0.14, 0.075, 0.07]), 0.06, HEAD_AXES))
  parts.push(ellipsoid('muzzleEnd', hat(MUZZLE_END.c), hr([MUZZLE_END.r[0], MUZZLE_END.r[1], MUZZLE_END.r[2] * W]), MUZZLE_END.k, HEAD_AXES))
  parts.push(NOSE_PART)
  const jaw = tube('chin', JAW_TUBE.map(([x, y]) => hat([x, y, 0])), JAW_TUBE.map(([, , r]) => r * HEAD_K), 0.07, hdir([0, 1, 0]))
  parts.push(squashed(jaw, HEAD_C, [0, 0, 1], Math.min(1, 0.85 * W)))
  parts.push(ellipsoid('chin', hat(CHIN.c), hr([CHIN.r[0], CHIN.r[1], CHIN.r[2] * W]), CHIN.k, HEAD_AXES))
  // the forehead's wool pad and the mop over the crown, then the brows under it
  const P = LOOK.pad
  parts.push(ellipsoid('mop', hat(P.c), hr(P.r), P.k, HEAD_AXES))
  const M = LOOK.mop
  parts.push(ellipsoid('mop', hoff(M.at), hr(M.r), M.k))
  for (const side of [1, -1]) parts.push(ellipsoid('mop', hat([BROW.c[0], BROW.c[1], BROW.c[2] * side * W ** 0.5]), hr(BROW.r), BROW.k, HEAD_AXES))
  // the beard, hanging from under the chin and the throat
  const B = LOOK.beard
  parts.push(ellipsoid('beard', add(hat(CHIN.c), B.at, HEAD_K), hr(B.r), B.k))
  return parts
}
let NOSE_PART = ellipsoid('nose', hat(NOSE.c), hr(NOSE.r), NOSE.k, HEAD_AXES)

/** Everything but the legs and the tail (blended on after, see bisonField). */
function bodyParts(): Part[] {
  const parts: Part[] = []
  for (const b of LOOK.body) {
    if (b.pair) for (const s of [1, -1]) parts.push(ellipsoid(b.name, [b.c[0], b.c[1], b.c[2] * s], b.r, b.k))
    else parts.push(ellipsoid(b.name, b.c, b.r, b.k))
  }
  parts.push(tube('neck', NECK_PTS, LOOK.neck.r, 0.11))
  parts.push(...headParts())
  for (const h of HORNS) parts.push(h.part)
  for (const e of EARS) parts.push(e.part)
  return parts
}

/** The body's field: the body parts blended in order, the legs unioned with each other (LEG_UNION_K), then that union
 * blended onto the body (LEG_K), then the tail (TAIL_K). */
function bisonField(body: Part[], legs: Part[], tail: Part): Field {
  const b0 = fieldOf(body)
  return (x, y, z) => {
    const b = b0(x, y, z)
    let l = Infinity
    for (const p of legs) {
      if (dist3(x, y, z, p.bc) - p.br > Math.min(l, b + LEG_K)) continue
      l = smin(l, p.dist(x, y, z), LEG_UNION_K)
    }
    let d = smin(b, l, LEG_K)
    if (dist3(x, y, z, tail.bc) - tail.br < d + tail.k) d = smin(d, tail.dist(x, y, z), tail.k)
    return d
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['cape', 'hind', 'legs', 'beard', 'muzzle', 'horn', 'hoof', 'earIn', 'tuft', 'band1', 'band2', 'band3'] as const
export type Region = (typeof REGIONS)[number]

/** A colouring: the colours and where its markings go (every one placed relative to the parts, see regionOf). */
interface Coat {
  colors: Record<Region, Rgb>
  /** rings just behind the cape's back edge (two tile columns each), from the edge back */
  edge: Region[]
  /** rings over the hooves (two tile rows each) */
  cuffs: Region[]
  /** the beard's paper strands */
  strands: Rgb
}
const COATS: Record<BisontePalette, Coat> = {
  // the bison's own: a dark chocolate cape, head and fore legs, a tan-brown hind half, darker lower legs, a near-black
  // beard, black horns and hooves, the bare nose dark
  A: {
    colors: {
      cape: [0x4e, 0x31, 0x22],
      hind: [0x97, 0x69, 0x42],
      legs: [0x3e, 0x2a, 0x20],
      beard: [0x2c, 0x1d, 0x17],
      muzzle: [0x2c, 0x25, 0x24],
      horn: [0x2a, 0x25, 0x24],
      hoof: [0x22, 0x1d, 0x1c],
      earIn: [0x6a, 0x48, 0x38],
      tuft: [0x2c, 0x1d, 0x17],
      band1: [0x4e, 0x31, 0x22],
      band2: [0x4e, 0x31, 0x22],
      band3: [0x4e, 0x31, 0x22],
    },
    edge: [],
    cuffs: [],
    strands: [0x2c, 0x1d, 0x17],
  },
  // pastel: a cocoa cape on caramel, a cream muzzle, lavender horns and hooves, pink ear hollows
  B: {
    colors: {
      cape: [0x86, 0x5a, 0x45],
      hind: [0xdc, 0xa6, 0x6c],
      legs: [0x9a, 0x6a, 0x52],
      beard: [0x6c, 0x45, 0x36],
      muzzle: [0xf6, 0xe8, 0xcc],
      horn: [0xc8, 0xb6, 0xea],
      hoof: [0xb4, 0xa0, 0xdc],
      earIn: [0xf3, 0xb8, 0xc4],
      tuft: [0x6c, 0x45, 0x36],
      band1: [0xf6, 0xe8, 0xcc],
      band2: [0xf6, 0xe8, 0xcc],
      band3: [0xf6, 0xe8, 0xcc],
    },
    edge: [],
    cuffs: ['band1'],
    strands: [0x6c, 0x45, 0x36],
  },
  // alebrije: a cobalt cape on a sky-blue hind half (a lighter blue, so the cape's edge reads), marigold, fuchsia and
  // turquoise rings behind the cape, marigold and fuchsia cuffs, a navy beard with fuchsia strands, a fuchsia tuft, coral horns, a dark
  // navy nose
  C: {
    colors: {
      cape: [0x1f, 0x3f, 0xae],
      hind: [0x7a, 0xb6, 0xf4],
      legs: [0x1f, 0x3f, 0xae],
      beard: [0x1a, 0x2c, 0x80],
      muzzle: [0x1c, 0x1a, 0x34],
      horn: [0xff, 0x7a, 0x5c],
      hoof: [0x1c, 0x1a, 0x34],
      earIn: [0xe8, 0x2a, 0x8a],
      tuft: [0xe8, 0x2a, 0x8a],
      band1: [0xfb, 0xa4, 0x1c],
      band2: [0xe8, 0x2a, 0x8a],
      band3: [0x1f, 0xc0, 0xb4],
    },
    edge: ['band1', 'band2', 'band3'],
    cuffs: ['band1', 'band2'],
    strands: [0xe8, 0x2a, 0x8a],
  },
}
let COAT: Coat = COATS.A
/** regions without paper (plain colour): the nose pad */
export const BARE_REGIONS: Region[] = ['muzzle']
export const bisontePaper = (palette: BisontePalette, tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => COATS[palette].colors[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})
/** a palette's colour for a region (the stage's lid) */
export const bisonteColor = (palette: BisontePalette, r: Region): Rgb => COATS[palette].colors[r]

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** the rings behind the cape: each two tile columns wide (world → drawn) */
const EDGE_BAND = (2 * TILE_W) / BISONTE_SIZE
/** the cuffs start on this tile row (world), the first whole row over the hoof */
const cuffRow = () => Math.ceil((LOOK.hoof.top * BISONTE_SIZE) / TILE_H)
/** the nose pad: within this distance of the nose's own dome (drawn) */
const MUZZLE_BAND = 0.045

const HEAD_PARTS = new Set(['cranium', 'cheek', 'face', 'muzzleEnd', 'nose', 'chin', 'mop'])
const BODY_PARTS = new Set(['chest', 'hump', 'brisket', 'barrel', 'rump'])
/** the cape's back edge at height y (drawn x) */
const capeEdge = (y: number) => LOOK.cape.x + LOOK.cape.lean * (y - LOOK.cape.y)

/** Region layout. `jit` is ±half a tile (drawn) per region cell, so plain edges step. */
function regionOf(name: string, info: PartInfo, jit: number, p: V3): Region {
  const [x, y] = p
  const C = COAT
  if (name.startsWith('leg')) {
    if (y < LOOK.hoof.top) return 'hoof'
    // the cuffs: whole rings, two tile rows each (world: rows are TILE_H from y = 0), from the first row over the hoof
    const c = Math.floor((y * BISONTE_SIZE) / (2 * TILE_H) - cuffRow() / 2)
    if (c >= 0 && c < C.cuffs.length) return C.cuffs[c]!
    const k = name.slice(3) as LegKey
    const knee = legPts(k)[KNEE_I]![1]
    if (y < knee + 0.03 + jit * 0.3) return 'legs'
    // the fore legs' chaps are the cape's; the hind legs the hind body's
    return legEnd(k) === 'F' ? 'cape' : 'hind'
  }
  if (name === 'hornL' || name === 'hornR') return 'horn'
  if (name === 'tail') return info.t > 0.62 + jit ? 'tuft' : 'hind'
  if (name === 'earL' || name === 'earR') {
    const a = earAt(EARS[name === 'earL' ? 0 : 1], p)
    if (a.face > 0.002 && a.u > 0.15 && a.lat < a.r * 0.82) return 'earIn'
    return 'cape'
  }
  if (name === 'beard') return 'beard'
  if (HEAD_PARTS.has(name)) {
    // the bare nose pad, following the nose's own dome
    if (hlocal(p)[0] > 0.34 && NOSE_PART.dist(...p) + jit * 0.15 < MUZZLE_BAND) return 'muzzle'
    return 'cape'
  }
  if (name === 'neck') return 'cape'
  if (BODY_PARTS.has(name)) {
    const edge = capeEdge(y)
    if (C.edge.length) {
      // a clean edge, then the rings behind it (no jitter: the rings stay whole)
      if (x > edge) return 'cape'
      const b = Math.floor((edge - x) / EDGE_BAND)
      return b < C.edge.length ? C.edge[b]! : 'hind'
    }
    return x > edge + jit * 1.2 ? 'cape' : 'hind'
  }
  return 'cape'
}

/** `bare` is the body's field without the horns: only what stands off it is horn. */
function paint(parts: Part[], min: V3, dims: V3, bare: Field): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        // (the grid is in world units, the parts in drawn ones)
        const p: V3 = mul([min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX], 1 / BISONTE_SIZE)
        let best = VOX * 5
        let part: Part | null = null
        for (const q of parts) {
          if (dist3(...p, q.bc) - q.br > best) continue
          if ((q.name === 'hornL' || q.name === 'hornR') && bare(...p) < HORN_OFF) continue
          const d = q.dist(...p)
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part) continue
        part.info(...p, info)
        const jit = ((hash(i, j, k, 1) - 0.5) * TILE_H) / BISONTE_SIZE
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
/** the jaw's hinge (head-local): partway back along the jaw, a little above the slit, so the front of the mouth opens
 * and the corners stay near shut */
const JAW_HINGE: V3 = [0.26, -0.1, 0]
/** root · neck · head · ears · tail · upper legs (at the hips) · lower legs (at the knees / hocks) · jaw */
export const BONES = ['root', 'neck', 'head', 'earL', 'earR', 'tail', 'upFL', 'upFR', 'upBL', 'upBR', 'lowFL', 'lowFR', 'lowBL', 'lowBR', 'jaw'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 2, 0, 0, 0, 0, 0, 6, 7, 8, 9, 2]
export const NECK_BONE = 1
export const HEAD_BONE = 2
export const TAIL_BONE = 5
export const JAW_BONE = 14
const pivotsNow = (): V3[] => [
  [0, 0, 0],
  [NECK_PTS[0]![0] + 0.02, NECK_PTS[0]![1] + 0.04, 0],
  hat([-0.16, -0.08, 0]),
  EARS[0].base,
  EARS[1].base,
  [LOOK.tail.pts[0]![0] + 0.02, LOOK.tail.pts[0]![1], 0],
  ...LEGS.map((k) => legPts(k)[0]!),
  ...LEGS.map((k) => legPts(k)[KNEE_I]!),
  hat(JAW_HINGE),
]

const GROUP_OF: Record<string, number> = {
  chest: 0,
  hump: 0,
  brisket: 0,
  barrel: 0,
  rump: 0,
  neck: 1,
  cranium: 2,
  cheek: 2,
  face: 2,
  muzzleEnd: 2,
  nose: 2,
  chin: 2,
  mop: 2,
  beard: 2,
  hornL: 2,
  hornR: 2,
  earL: 3,
  earR: 4,
  tail: 5,
  ...Object.fromEntries(LEGS.map((k, i) => [`leg${k}`, 6 + i] as const)),
}
const GROUPS = 10
const SKIN_TAU = 0.03
/** along the neck (neckS, × its length): the neck's share over the body's rises over `body`, the head's over the
 * neck's over `head` */
const NECK_RAMP = { body: [-0.1, 0.45] as [number, number], head: [0.75, 1.15] as [number, number] }

function skinner(parts: Part[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const e = new Float64Array(GROUPS)
  const knees = LEGS.map((k) => legPts(k)[KNEE_I]![1])
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (dist3(...p, q.bc) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    // only the nearest leg counts (no webs between legs)
    let leg = 6
    for (let g = 7; g < 10; g++) if (d[g]! < d[leg]!) leg = g
    for (let g = 6; g < 10; g++) if (g !== leg) d[g] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    // the body/neck and the neck/head shares by how far along the neck, so the neck bends evenly along its length
    const s = neckS(p)
    const bn = e[0]! + e[1]!
    const a0 = smooth(NECK_RAMP.body[0] * NECK_LEN, NECK_RAMP.body[1] * NECK_LEN, s)
    e[0] = bn * (1 - a0)
    e[1] = bn * a0
    const hn = e[1]! + e[2]!
    const a1 = smooth(NECK_RAMP.head[0] * NECK_LEN, NECK_RAMP.head[1] * NECK_LEN, s)
    e[1] = hn * (1 - a1)
    e[2] = hn * a1
    w.fill(0)
    for (let g = 0; g < 6; g++) w[g] = e[g]! / sum
    for (let i = 0; i < 4; i++) {
      const lw = e[6 + i]! / sum
      const ky = knees[i]!
      const low = smooth(ky + 0.04, ky - 0.04, p[1])
      w[6 + i] = lw * (1 - low)
      w[10 + i] = lw * low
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
const EYE_SINK = 0.04
/** the socket: a round crater round the eye (the vaca's seating: the rim just proud of its lip) */
const SOCKET = { out: -0.0045, r: 0.0588, k: 0.008 }
/**
 * The mouth, per side: [head-local x, angle below the side direction (rad), groove radius] from the corner forward
 * along the muzzle's lower sides, low under the nose (the cabra's, on the broad muzzle).
 */
const MOUTH_CTRL: [number, number, number][] = [
  [0.41, -0.66, 0.0075],
  [0.425, -0.72, 0.0085],
  [0.445, -0.72, 0.009],
  [0.465, -0.66, 0.009],
  [0.485, -0.58, 0.0085],
  [0.5, -0.5, 0.008],
]
/** the front arc under the nose: [x of the centre the rays leave from, turn each way (rad), ray drop] */
const MOUTH_FRONT = { x: 0.47, th: 1.0, drop: -0.35, steps: 10, r: 0.008 }
const MOUTH_Y = -0.09
const MOUTH_STEPS = 72
/** the mouth details at this scale of the vaca's drawn numbers (drawn) */
const ML = 0.8
const MOUTH_LINE = { side: -0.0185 * ML, front: -0.019 * ML }
const LIP = 0.0105 * ML
const LOWER_LIP = { r: 0.0115 * ML, drop: 0.004 * ML }
const ROLL = { r: 0.0125 * ML, up: 0.0145 * ML, in: 0.0065 * ML, k: 0.007 * ML }
const LOW_ROLL = { r: 0.0135 * ML, over: 0.001 * ML, in: 0.0065 * ML, k: 0.008 * ML }
/** the slit's half-height at least (mesher cells) */
const SLIT_CELLS = 1.6
/** The mouth opens (the vaca's slit, in drawn units; x values head-local): see vaca.ts's SLIT. */
const SLIT = {
  h: Math.max(0.0105 * ML, SLIT_CELLS * MESH_H),
  corner: 0.75,
  grow: 0.32,
  hMax: 0.034 * ML,
  depth: 0.045,
  depthCorner: 0.35,
  deepen: 0.08,
  back: 0.41,
  round: 0.025,
  k: 0.012 * ML,
  taper: 0.06,
  bowl: 0.45,
  front: 0.22,
  frontZ: [0.02, 0.07] as [number, number],
  through: [0.015, 0.05] as [number, number],
}
SLIT.hMax = Math.max(SLIT.hMax, SLIT.h * 1.6)
ROLL.up = SLIT.h + (0.0145 - 0.0105) * ML
const SLIT_THROUGH = 1
/** the jaw's rest turn: slid up by the slit's whole gap, so the lips press shut */
const JAW_SHUT = 2 * SLIT.h
const JAW = {
  ramp: 0.004,
  rampBack: 0.06,
  fade: [0.24, 0.35] as [number, number],
  deep: { ramp: 0.014, from: 0.02, to: 0.036 },
}
/** The ink: the lips, the mouth's walls, the tongue, then the nostrils. */
export const MOUTH_INK: Ink = [
  // the lips a dark grey-brown (shut, the mouth is one dark line under the nose)
  { below: 0.008, color: [0x3a, 0x2c, 0x2a] },
  { below: 0.0028, color: [0x2a, 0x16, 0x1c] },
  { below: -0.0045, color: [0x22, 0x0c, 0x14] },
  { below: -0.02, color: [0x1c, 0x05, 0x0b] },
  { below: -0.06, color: [0xc8, 0x56, 0x70] },
  // the nostrils' rim, and their dark inside
  { below: -0.1, color: [0x1e, 0x18, 0x18] },
  { below: -0.14, color: [0x06, 0x04, 0x04] },
]
const PAD_INK = -0.12
const NOSTRIL_INK = -0.16
const WALL_INK_MIN = -0.045
const WALL_INK = { lip: 0.005, lipTo: [0.003, 0.006] as [number, number], rim: 0.001, dark: [0.35, 0.6] as [number, number] }
let POCKET_NORMAL = norm(hdir([1, -0.4, 0]))
const LIP_INK = { value: 0.005, bead: 0.003, lower: 0.018 }
const TONGUE_INK = -0.075
const TONGUE = { from: 0.016, drop: 0.009, back: 0.445, k: 0.011 }
/** The nostrils: commas on the nose pad's front corners, splayed outward: [direction from the nose's centre
 * (head-local, z per side), radii along / across / deep (drawn)] */
const NOSTRIL_AT: V3 = [0.75, 0.2, 0.62]
const NOSTRIL_HEAD: V3 = [0.016, 0.012, 0.015]
const NOSTRIL_TAIL: V3 = [0.022, 0.009, 0.012]
const NOSTRIL_SHADE = { dark: 0.5, depth: 0.01 }

/** Eyes, nostrils and mouth, placed on the plain body field `f`; `carve` cuts them in, `inkAt` and `shadeAt` colour them. */
function face(f: Field, eyeScale: number) {
  const S = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, hat(LOOK.eyeFrom), hdir([LOOK.eyeDir[0], LOOK.eyeDir[1], LOOK.eyeDir[2] * side]))
    return { p: add(p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: norm([1, -0.3, 0]) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET.out) * S), r: SOCKET.r * S }))

  const up = hdir([0, 1, 0])
  const nostrils: Part[] = []
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, hat(NOSE.c), hdir(norm([NOSTRIL_AT[0], NOSTRIL_AT[1], NOSTRIL_AT[2] * side])))
    const along = norm(tangent(add(up, [0, 0, side], 0.8), n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.002), NOSTRIL_HEAD, 0, [along, across, n]))
    nostrils.push(ellipsoid('nostril', add(add(p, along, 0.02), n, 0.0015), NOSTRIL_TAIL, 0, [along, across, n]))
  }

  // the mouth: one narrow groove from one corner forward along the muzzle's lower side, round under the nose and back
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
      const { p } = hitSurface(f, hat([ctrl(0, t), MOUTH_Y, 0]), hdir([0, Math.sin(ang), Math.cos(ang) * side]), 0.4)
      out.push({ p, r: ctrl(2, t) })
    }
    return out
  }
  rough.push(...sideLine(1))
  for (let i = 1; i < MOUTH_FRONT.steps; i++) {
    const th = MOUTH_FRONT.th * (1 - (2 * i) / MOUTH_FRONT.steps)
    const { p } = hitSurface(f, hat([MOUTH_FRONT.x, MOUTH_Y, 0]), hdir(norm([Math.cos(th), MOUTH_FRONT.drop, Math.sin(th)])), 0.4)
    rough.push({ p, r: MOUTH_FRONT.r })
  }
  rough.push(...sideLine(-1).reverse())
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
    lower.push(add(add(P, u, -(SLIT.h + LOWER_LIP.drop)), n, r * 0.25 - LIP * 0.3))
    line[i] = add(p, u, -r * 0.45)
  })
  const lips: Part[] = [tube('lip', upper, radii.map((r) => Math.max(LIP, r * 0.8)), 0), tube('lip', lower, radii.map(() => LOWER_LIP.r), 0)]
  const rollLip = tube('lip', roll, roll.map((_, i) => ROLL.r * (0.55 + 0.45 * Math.sin((Math.PI * i) / (roll.length - 1)))), 0)
  const lowRollLip = tube('lip', lowRoll, lowRoll.map((_, i) => LOW_ROLL.r * (0.5 + 0.5 * Math.sin((Math.PI * i) / (lowRoll.length - 1)))), 0)
  const lineTaper = (t: number) => {
    const mid = Math.abs(t - 0.5) * 2
    return MOUTH_LINE.side + (MOUTH_LINE.front - MOUTH_LINE.side) * (1 - smooth(0.12, 0.34, mid)) + 0.004 * smooth(0.94, 1, mid)
  }
  const mouthC: V3 = mul(line.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / line.length)
  const mouthR = Math.max(...line.map((q) => Math.hypot(...sub(q, mouthC)))) + 0.05
  const reachAt = (l: V3) => {
    const pocket =
      SLIT.depth *
      (SLIT.front + (1 - SLIT.front) * smooth(SLIT.frontZ[0], SLIT.frontZ[1], Math.abs(l[2]))) *
      (SLIT.depthCorner + (1 - SLIT.depthCorner) * smooth(SLIT.back, SLIT.back + SLIT.deepen, l[0]))
    const t = smooth(SLIT.back + SLIT.through[0], SLIT.back + SLIT.through[1], l[0])
    return pocket + (SLIT_THROUGH - pocket) * t
  }
  const inkReachAt = (l: V3) => Math.min(SLIT.depth, reachAt(l))
  /** the slit and its pocket: negative inside */
  const slit = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 1
    const l = hlocal(p)
    const depth = -f(...p)
    const h = Math.min(SLIT.hMax, SLIT.h * (SLIT.corner + (1 - SLIT.corner) * smooth(SLIT.back, SLIT.back + SLIT.taper, l[0])) + SLIT.grow * Math.max(0, depth))
    const off = Math.abs(l[1] - slitY(l[0], l[2])) * HEAD_K
    const dy = off - h
    const bowl = 1 - SLIT.bowl * Math.min(1, off / SLIT.hMax) ** 2
    const reach = bowl * reachAt(l)
    const back = SLIT.back + SLIT.round * (off / SLIT.hMax) ** 2
    return -smin(smin(-dy, reach - depth, SLIT.k), -(back - l[0]) * HEAD_K, SLIT.k)
  }
  const tongue = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 1
    const l = hlocal(p)
    const below = (slitY(l[0], l[2]) - l[1]) * HEAD_K
    const smax = (a: number, b: number) => -smin(-a, -b, TONGUE.k)
    return smax(smax(TONGUE.drop - below, TONGUE.from + f(...p)), (TONGUE.back - l[0]) * HEAD_K)
  }
  /** how much of the head's weight at p the jaw takes: all of it under the slit, none over it */
  const jawShare = (p: V3) => {
    const l = hlocal(p)
    const ramp = JAW.ramp + (JAW.rampBack - JAW.ramp) * (1 - smooth(SLIT.back - 0.03, SLIT.back + 0.02, l[0]))
    const upR = ramp + JAW.deep.ramp * smooth(JAW.deep.from, JAW.deep.to, -f(...p))
    return smooth(-upR, ramp, (slitY(l[0], l[2]) - l[1]) * HEAD_K) * smooth(JAW.fade[0], JAW.fade[1], l[0])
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

  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      const p: V3 = [x, y, z]
      let d = base(x, y, z)
      for (const s of sockets) d = -smin(-d, dist3(x, y, z, s.c) - s.r, SOCKET.k)
      if (Math.hypot(...sub(p, mouthC)) > mouthR + 0.05) {
        for (const o of nostrils) if (near(o, p, 0.02)) d = -smin(-d, o.dist(x, y, z), 0.005)
        return d
      }
      for (const l of lips) if (near(l, p, 0.04)) d = smin(d, l.dist(x, y, z), 0.012)
      d = -smin(-d, slit(p), 0.005)
      if (near(rollLip, p, 0.02)) d = smin(d, rollLip.dist(x, y, z), ROLL.k)
      if (near(lowRollLip, p, 0.02)) d = smin(d, lowRollLip.dist(x, y, z), LOW_ROLL.k)
      if (d > -0.01) d = smin(d, tongue(p), 0.005)
      for (const o of nostrils) if (near(o, p, 0.02)) d = -smin(-d, o.dist(x, y, z), 0.005)
      return d
    }
  /** the nostrils, the lips and the slit's walls */
  const inkAt = (p: V3) => {
    const depth = Math.max(0, -f(...p))
    let nose = 1
    const o = nearest(nostrils, p, 0.02)
    if (o < 0.03) {
      const n0 = o + 0.004 - 1.5 * depth
      if (n0 < 0.002) nose = NOSTRIL_INK + (PAD_INK - NOSTRIL_INK) * smooth(-0.002, 0.002, n0)
    }
    if (slit(p) >= 0.008) {
      const low = near(lowRollLip, p, 0.02) ? lowRollLip.dist(...p) : 1
      const upD = near(rollLip, p, 0.02) ? rollLip.dist(...p) : 1
      const lowRim = lineDist(p) < LIP_INK.lower && jawShare(p) > 0.5
      return Math.min(low, upD) < LIP_INK.bead || lowRim ? Math.min(nose, LIP_INK.value) : nose
    }
    const low = near(lowRollLip, p, 0.02) ? lowRollLip.dist(...p) : 1
    const upD = near(rollLip, p, 0.02) ? rollLip.dist(...p) : 1
    const into = depth / inkReachAt(hlocal(p))
    let wall = Math.min(nose, WALL_INK.lip + (WALL_INK.rim - WALL_INK.lip) * smooth(WALL_INK.lipTo[0], WALL_INK.lipTo[1], depth))
    wall = wall + (WALL_INK_MIN - wall) * smooth(WALL_INK.dark[0], WALL_INK.dark[1], into)
    const lipD = Math.min(upD, low)
    wall = wall + (Math.max(wall, LIP_INK.value) - wall) * smooth(0.008, 0.0015, lipD)
    const l = hlocal(p)
    const below = (slitY(l[0], l[2]) - l[1]) * HEAD_K
    const onTongue = smooth(0.003, 0, tongue(p)) * smooth(0.9, 0.99, jawShare(p)) * smooth(0.003, 0.007, below)
    return Math.min(wall, WALL_INK_MIN + (TONGUE_INK - WALL_INK_MIN) * onTongue)
  }
  const shadeAt = (p: V3) => {
    if (nearest(nostrils, p, 0.02) > 0.008) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / NOSTRIL_SHADE.depth))
    return 1 - NOSTRIL_SHADE.dark * k * k * (3 - 2 * k)
  }
  const pocketAt = (p: V3) => {
    if (slit(p) >= 0.008) return 0
    const into = -f(...p) / inkReachAt(hlocal(p))
    return smooth(WALL_INK.dark[0] - 0.15, WALL_INK.dark[0], into) * smooth(-0.002, 0.004, tongue(p))
  }
  const nose = hitSurface(f, hat(NOSE.c), hdir([1, 0.1, 0])).p
  return { eyes, nose, mouth: line, carve, inkAt, lineAt, shadeAt, jawShare, pocketAt, mouthC }
}

// ── flaps ───────────────────────────────────────────────────────────────────
const tint = (rgb: Rgb, k: number): Rgb => [rgb[0] * k, rgb[1] * k, rgb[2] * k]
/** the share of sampled flaps kept, per bone (BONES order): the cape's shag along the hump, the neck's crest, the mop,
 * the chaps, the beard; none on the ears, the hind legs or the lower legs */
const FLAP_KEEP = [0.12, 0.14, 0.12, 0, 0, 0.3, 0.3, 0.3, 0, 0, 0, 0, 0, 0, 0.25]
/** a flap only where one bone holds this much of the skin (shared skin stretches under a rigid flap) */
const FLAP_DOMINANT = 0.95
/** the shaggy regions (the cape and its beard) */
const SHAGGY = new Set<Region>(['cape', 'beard'])

function bodyFlaps(body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[]): Flap[][] {
  const toward = norm([-1, -0.5, 0])
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => dist3(...p, a.p) < a.r)) return null
      const d = mul(p, 1 / BISONTE_SIZE)
      const r = regionAt(tiles, p)
      if (!SHAGGY.has(r)) return null
      // nothing behind the cape's edge (the short-haired hind half)
      if (d[0] < capeEdge(d[1]) && r !== 'beard') return null
      const w = weights(p)
      const b = dominant(w)
      if (w[b]! < FLAP_DOMINANT) return null
      const keep = FLAP_KEEP[b]!
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < keep ? tint(COAT.colors[r], 0.96) : null
    },
    (p) => {
      const b = dominant(weights(p))
      if (b === TAIL_BONE) return [0, -1, 0]
      if (b === JAW_BONE || b >= 6) return [0, -1, 0]
      return toward
    },
    23,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    out[b]!.push(f)
  }
  return out
}

/**
 * The paper cards: the beard's strands (rows down × cards across under the beard's mass, each riding the bone that
 * holds the skin there), the cape's ragged back edge (cards rooted on the edge, lying back over the short coat, round
 * the body from the topline to the belly) and the tuft at the tail's end. Each card's root sits just inside the skin,
 * so it grows out of it.
 */
function paperCards(f: Field, weights: (p: V3) => Float64Array): Flap[][] {
  const out: Flap[][] = BONES.map(() => [])
  const rand = seeded(31)
  const B = LOOK.beard
  const bc = add(hat(CHIN.c), B.at, HEAD_K)
  const down = norm([-0.1, -1, 0])
  const w = 0.026 * (HEAD_K / 0.62)
  const push = (p: V3, card: Omit<Flap, 'p'>) => out[dominant(weights(p))]!.push({ ...card, p })
  for (let row = 0; row < B.rows; row++)
    for (let i = 0; i < B.across; i++) {
      const a = i - (B.across - 1) / 2 + (rand() - 0.5) * 0.7
      // the rows climb the beard's front from its bottom, each strand hanging past the one below
      const climb = (row + (i % 2) * 0.45 + rand() * 0.25) * B.step
      const dirOut = norm([0.45 + rand() * 0.3, -1 + Math.min(0.9, climb / (B.r[1] * HEAD_K)), a * 0.32])
      const { p } = hitSurface(f, [bc[0] + B.r[0] * HEAD_K * 0.3, bc[1], bc[2]], dirOut, 0.5)
      const turn = (rand() - 0.5) * 2.2
      const n = norm([Math.cos(turn), 0, Math.sin(turn)])
      const dir = norm(add(down, [(rand() - 0.5) * 0.25, 0, 0.12 * a + (rand() - 0.5) * 0.2]))
      push(add(p, [-1, 0, 0], 0.006), { n, dir, lift: 0, color: tint(COAT.strands, 0.95 + rand() * 0.08), scale: (1 - row * 0.05) * (0.85 + rand() * 0.4) })
    }
  // the cape's back edge: two staggered rows of cards round the body, lying back over the short coat
  const c = LOOK.centre
  const ring = 19
  for (let row = 0; row < 2; row++)
    for (let i = 0; i < ring; i++) {
      for (const side of [1, -1]) {
        const a = (0.06 + (0.88 * (i + row * 0.5 + rand() * 0.3)) / ring) * Math.PI
        const dirOut = norm([0, Math.cos(a), Math.sin(a) * side])
        let x = capeEdge(c[1])
        let hit = hitSurface(f, [x, c[1], 0], dirOut, 0.8)
        for (let it = 0; it < 2; it++) {
          x = capeEdge(hit.p[1]) + 0.012 - row * 0.03
          hit = hitSurface(f, [x, c[1], 0], dirOut, 0.8)
        }
        const { p, n } = hit
        // skip where the edge runs under the belly
        if (n[1] < -0.75) continue
        out[0]!.push({ p: add(p, n, -0.004), n, dir: norm([-1, -0.15, (rand() - 0.5) * 0.4]), lift: 0.18 + rand() * 0.12, color: tint(COAT.colors.cape, 0.94 + rand() * 0.1), scale: 0.95 + rand() * 0.35 })
      }
    }
  // the tail's tuft: cards hanging from its end
  const T = LOOK.tail
  const tip = T.pts[T.pts.length - 1]!
  for (let i = 0; i < 5; i++) {
    const zz = (i - 2) * 0.012
    const p = add(tip, [0.0, -0.01 - (i % 2) * 0.02, zz])
    out[TAIL_BONE]!.push({ p, n: [-1, 0, 0], dir: norm([-0.15, -1, zz * 8]), lift: 0.05, color: tint(COAT.colors.tuft, 0.95 + rand() * 0.08), scale: 0.9 })
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Bisonte {
  /** the whole body, skinned to BONES; `ink` (nostrils, mouth), `inkLine` (the mouth), `shade` (nostrils) and
   * `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  /** the eyes' scale (EyeStyle.scale) */
  eyeScale: number
  flaps: Flap[][]
  cards: Flap[][]
  /** each bone's pivot, rest pose (world) */
  pivots: V3[]
  /** the jaw bone's rest offset from the head bone (slid up by JAW_SHUT) */
  jawRest: V3
  /** the eat clip's tuft: its centre on the ground (x, world) and height (its tips reach into the grazing mouth) */
  grass: { x: number; h: number }
  /** this shape's graze (eatPose) and head swing (walkPose) */
  graze: { neck: number; nod: number }
  swing: number
  /** the body's centre (the pitch's and the roll's pivot, world) and the wallow's lie: how far the body drops to rest
   * on its belly, and the half-height and half-width of the cross-section it rolls on (world) */
  centre: V3
  lie: { drop: number; a: number; b: number }
  /** the build's scale (BISONTE_SIZE): the poses' bob and lift are drawn units */
  size: number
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
  min[1] = Math.max(min[1]!, -0.02)
  min[2] = Math.max(min[2]!, -0.5)
  max[2] = Math.min(max[2]!, 0.5)
  return { min, max }
}

/** the face's tiles prefer the forward plane (the face hangs steeply: forward and down tie) from the brow down to
 * the nose (head-local x FACE_SPAN) */
const FACE_BIAS = 0.7
const FACE_SPAN: [number, number, number, number] = [-0.2, -0.08, 0.56, 0.64]
const FACE_SIDE = 0.7
const BELLY_BIAS = 0.3
const NECK_BIAS = 0.25

/** Sets the module's numbers for a shape and a colouring (the builder is synchronous; the stage only reads what the
 * build returns). */
function configure(v: BisonteVariant, palette: BisontePalette) {
  LOOK = LOOKS[v]
  COAT = COATS[palette]
  NECK_PTS = LOOK.neck.pts
  NECK_DIR = norm(sub(NECK_PTS[2]!, NECK_PTS[0]!))
  NECK_LEN = Math.hypot(...sub(NECK_PTS[2]!, NECK_PTS[0]!))
  HEAD_PITCH = LOOK.head.pitch
  HC = Math.cos(HEAD_PITCH)
  HS = Math.sin(HEAD_PITCH)
  HEAD_K = LOOK.head.k
  HEAD_C = LOOK.head.c
  FACE_F = LOOK.head.snout
  HEAD_AXES = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
  POCKET_NORMAL = norm(hdir([1, -0.4, 0]))
  NOSE_PART = ellipsoid('nose', hat(NOSE.c), hr([NOSE.r[0], NOSE.r[1], NOSE.r[2] * LOOK.head.wide]), NOSE.k, HEAD_AXES)
  EARS = [earPart(1), earPart(-1)]
  HORNS = [hornPart(1), hornPart(-1)]
}

/** Where the eat clip's tuft goes: the mouth's front carried by the graze's neck and nod (forward kinematics on the
 * pivots, as the skinned mesh moves). */
function grassAt(mouth: V3[], pivots: V3[]) {
  const rot = (p: V3, c: V3, a: number): V3 => {
    const x = p[0] - c[0]
    const y = p[1] - c[1]
    return [c[0] + x * Math.cos(a) - y * Math.sin(a), c[1] + x * Math.sin(a) + y * Math.cos(a), p[2]]
  }
  const neck = pivots[NECK_BONE]!
  const head = rot(pivots[HEAD_BONE]!, neck, LOOK.graze.neck)
  const front = mouth.reduce((a, q) => (q[0] > a[0] ? q : a), mouth[0]!)
  const lowest = mouth.reduce((a, q) => (q[1] < a[1] ? q : a), mouth[0]!)
  // (and the whole body tipped nose-down by GRAZE_PITCH about its centre)
  const c = LOOK.centre
  const at = rot(rot(rot(front, neck, LOOK.graze.neck), head, LOOK.graze.nod), c, GRAZE_PITCH)
  const low = rot(rot(rot(lowest, neck, LOOK.graze.neck), head, LOOK.graze.nod), c, GRAZE_PITCH)
  return { at, low }
}

/** `simplify`: null keeps the mesher's full grid (?mesh=full). */
export function buildBisonte(variant: BisonteVariant, palette: BisontePalette, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Bisonte {
  configure(variant, palette)
  const eyeScale = LOOK.eye
  const core = bodyParts()
  const legs = LEGS.map(legPart)
  const tail = tailPart()
  const parts = [...core, ...legs, tail]
  const plain = bisonField(core, legs, tail)
  const hornless = bisonField(
    core.filter((q) => q.name !== 'hornL' && q.name !== 'hornR'),
    legs,
    tail,
  )
  const { eyes, nose, mouth, carve, inkAt, lineAt, shadeAt, jawShare, pocketAt } = face(plain, eyeScale)
  const f = carve(plain)
  // built BISONTE_SIZE times the drawn size: the field scaled and meshed in world units, every attribute looked up at
  // the vertex's drawn position (the ink and the mouth's line stay in drawn units, so they grow with the head)
  const S = BISONTE_SIZE
  const fw: Field = (x, y, z) => S * f(x / S, y / S, z / S)
  const bd = bounds(parts, 0.03)
  const b = { min: mul(bd.min, S), max: mul(bd.max, S) }
  b.min[1] = Math.max(b.min[1]!, -0.02)
  const body = surfaceNets(fw, b.min, b.max, MESH_H * S)
  const weightsDrawn = skinner(parts, jawShare)
  const weights = (p: V3) => weightsDrawn(mul(p, 1 / S))
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const bias = new Float32Array(pos.count * 3)
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = mul([pos.getX(i), pos.getY(i), pos.getZ(i)], 1 / S)
    ink[i] = inkAt(p)
    inkLine.set(lineAt(p), i * 4)
    const sh = shadeAt(p)
    shade[i] = sh
    const w = weightsDrawn(p)
    const hx = hlocal(p)[0]
    const n: V3 = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]
    const upF = dot(n, HEAD_AXES[1])
    const faceB = FACE_BIAS * (w[HEAD_BONE]! + w[JAW_BONE]!) * smooth(FACE_SPAN[0], FACE_SPAN[1], hx) * (1 - smooth(FACE_SPAN[2], FACE_SPAN[3], hx)) * smooth(-0.35, 0.05, upF)
    bias[i * 3] = faceB
    bias[i * 3 + 2] = FACE_SIDE * faceB + BELLY_BIAS * w[0]! * smooth(LOOK.belly + 0.12, LOOK.belly + 0.04, p[1]) + NECK_BIAS * w[1]!
    const pk = pocketAt(p)
    if (pk > 0) {
      const q = norm(add(mul(n, 1 - pk), POCKET_NORMAL, pk))
      nrm.setXYZ(i, q[0], q[1], q[2])
    }
    const line = inkLine.subarray(i * 4, i * 4 + 3)
    lock[i] = ink[i]! < INK_KEEP || Math.hypot(line[0]!, line[1]!, line[2]!) < INK_KEEP || sh < 0.999 ? 1 : 0
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  addSkin(body, weights)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(parts, b.min, dims, hornless)
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), { p: nose, r: 0.1 }, ...mouth.map((p) => ({ p, r: 0.05 }))].map((a) => ({ p: mul(a.p, S), r: a.r * S }))
  const flaps = bodyFlaps(body, tiles, flapSettings, weights, avoid)
  const pivots = pivotsNow()
  const g = grassAt(mouth, pivots)
  const world = (p: V3) => mul(p, S)
  const c = LOOK.centre
  return {
    body: simplify ? simplifyMesh(body, { ...simplify, error: simplify.error * S }, lock) : body,
    tiles,
    eyes: eyes.map((e) => ({ ...e, p: world(e.p) })),
    eyeScale: eyeScale * S,
    flaps,
    cards: paperCards(plain, weightsDrawn).map((list) => list.map((cd) => ({ ...cd, p: world(cd.p) }))),
    pivots: pivots.map(world),
    jawRest: world(add(sub(pivots[JAW_BONE]!, pivots[HEAD_BONE]!), hdir([0, 1, 0]), JAW_SHUT)),
    grass: { x: g.at[0] * S, h: Math.max(0.08, g.low[1] * S + 0.05) },
    graze: LOOK.graze,
    swing: LOOK.swing,
    centre: world(c),
    lie: { drop: (LOOK.belly - 0.01) * S, a: (c[1] - LOOK.belly) * S, b: LOOK.halfW * S },
    size: S,
    mouth: mouth.map(world),
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface BisontePose {
  /** whole-body bob (drawn) and breath (a tiny swell about the ground); the pitch (rad, + = nose up) about the body's
   * centre; the roll (rad, + = toward the bison's left) about its centre too, and the lie (0 … 1: the body lowered onto
   * its belly, then held on the ground as it rolls) */
  bob: number
  breath: number
  pitch: number
  roll: number
  lie: number
  /** neck raise and head nod (rad, + = up), head turn (+ = toward the bison's left) */
  neck: number
  nod: number
  headYaw: number
  /** per ear [left, right]: swing back (rad) and droop (rad, + = the tip down) */
  earBack: [number, number]
  earDroop: [number, number]
  /** tail: swing to the side and lift back (rad) */
  tailSwing: number
  tailLift: number
  /** per leg FL, FR, BL, BR: hip swing (+ = forward) and knee bend (+ = hoof back; a hind hock flexes with −) */
  hip: [number, number, number, number]
  knee: [number, number, number, number]
  /** the jaw: open (rad) and a sideways grind (rad) */
  jaw: number
  jawSide: number
}

export const FROZEN: BisontePose = {
  bob: 0,
  breath: 1,
  pitch: 0,
  roll: 0,
  lie: 0,
  neck: 0,
  nod: 0,
  headYaw: 0,
  earBack: [0, 0],
  earDroop: [0, 0],
  tailSwing: 0,
  tailLift: 0,
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
  jaw: 0,
  jawSide: 0,
}

/** How much of each motion (1 = as designed, 0 = still) and the rate (× the clip's). */
export interface BisonteAmount {
  legs: number
  head: number
  ears: number
  tail: number
  bob: number
  rate: number
}
export const BISONTE_AMOUNT: BisonteAmount = { legs: 1, head: 1, ears: 1, tail: 1, bob: 1, rate: 1 }
/** what a clip needs from the build: the graze's reach and the walk's head swing */
export type ClipModel = Pick<Bisonte, 'graze' | 'swing'>
const DEFAULT_MODEL: ClipModel = { graze: LOOKS.A.graze, swing: LOOKS.A.swing }

/** The blinks: every 3–4 s at uneven gaps with the odd double blink, over one BLINK_PERIOD (s, repeating). */
const BLINKS = [2.1, 5.3, 8.4, 8.72, 12.2]
const BLINK_PERIOD = 14.8
const BLINK = { close: 0.07, hold: 0.05, open: 0.14 }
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

/** one stride (s): slow and heavy */
const STRIDE = 1.3
/** a lateral-sequence walk (left hind, left fore, right hind, right fore): diagonal pairs a quarter apart */
const LEG_PHASE = [-Math.PI / 2, Math.PI / 2, 0, Math.PI]

/** The walk on the spot: heavy, short steps (the knees fold on the forward swing), the front end rocking over the fore
 * legs, the low head swinging from side to side with the stride, the tail hanging. */
export function walkPose(t: number, headYaw = 0, a: BisonteAmount = BISONTE_AMOUNT, m: ClipModel = DEFAULT_MODEL): BisontePose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const hip = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.26 : 0.24) * Math.sin(ph + o)) as BisontePose['hip']
  const knee = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.9 : -0.7) * Math.max(0, Math.cos(ph + o)) ** 1.5) as BisontePose['knee']
  return {
    ...FROZEN,
    bob: -a.bob * 0.012 * (1 - Math.cos(2 * ph)),
    breath: 1 + 0.008 * Math.sin((2 * Math.PI * t) / 3.8),
    pitch: a.bob * 0.012 * Math.sin(2 * ph + 0.6),
    roll: -a.bob * 0.022 * Math.sin(ph + Math.PI / 4),
    neck: a.head * (-0.02 + 0.03 * Math.sin(2 * ph + 1.1)),
    nod: a.head * 0.05 * Math.sin(2 * ph + 0.3),
    headYaw: headYaw + a.head * m.swing * Math.sin(ph + 0.4),
    earBack: [a.ears * 0.08 * Math.sin(ph + 0.4), a.ears * 0.08 * Math.sin(ph + 2.1)],
    earDroop: [a.ears * 0.05 * Math.sin(2 * ph - 1.2), a.ears * 0.05 * Math.sin(2 * ph - 0.9)],
    tailSwing: a.tail * 0.12 * Math.sin(ph + 0.9),
    tailLift: a.tail * 0.03 * (1 + Math.sin(2 * ph)),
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
const IDLE = 7.6
/**
 * Standing: the low head swinging slowly from side to side, a slow breath, ear twitches (each ear on its own clock),
 * the tail flicking at flies, the cud worked in small sideways circles.
 */
export function idlePose(t: number, headYaw = 0, a: BisonteAmount = BISONTE_AMOUNT): BisontePose {
  const u = (t * a.rate) % IDLE
  const swing = keyed(
    [
      [0, 0],
      [1.4, 0.32],
      [2.6, 0.3],
      [4.2, -0.28],
      [5.6, -0.26],
      [7.6, 0],
    ],
    u,
  )
  const breath = Math.sin((2 * Math.PI * t) / 3.8)
  const eL = flick(u, IDLE, 0.18) + flick(u, IDLE, 0.66)
  const eR = flick(u, IDLE, 0.41) + 0.7 * flick(u, IDLE, 0.88)
  const tf = Math.max(flick(u, IDLE, 0.1), flick(u, IDLE, 0.52), flick(u, IDLE, 0.8))
  const cp = 2 * Math.PI * 1.2 * u
  return {
    ...FROZEN,
    bob: a.bob * -0.004 * (1 - breath),
    breath: 1 + a.bob * 0.012 * breath,
    neck: a.head * (0.012 * breath - 0.03 * Math.abs(swing)),
    nod: a.head * 0.04 * Math.abs(swing),
    headYaw: headYaw + a.head * swing,
    earBack: [a.ears * 0.4 * eL, a.ears * -0.35 * eR],
    earDroop: [a.ears * -0.15 * eL, a.ears * -0.15 * eR],
    tailSwing: a.tail * 0.5 * Math.sin(2 * Math.PI * u * 3.5) * tf,
    tailLift: a.tail * 0.35 * tf,
    jaw: a.head * 0.05 * (0.5 - 0.5 * Math.cos(cp)),
    jawSide: a.head * 0.06 * Math.sin(cp - 0.9),
  }
}

/** one graze (s): down, three bites tearing grass, back up a little, chewing, a pause */
const EAT = 6.8
const JAW_OPEN = { bite: 0.6, chew: 0.14 }
/** the graze tips the whole body nose-down a little (rad, about its centre), the fore legs taking the weight */
const GRAZE_PITCH = -0.05

/**
 * Grazing: the neck lowers until the mouth is at the grass (–0.9 s; the head hangs so low it nearly touches already),
 * three bites, each a wide open, a snap shut and a tug sideways and up tearing the paper grass (–2.9 s), then the head
 * comes up a little and chews with a sideways grind (–6.0 s); ears relaxed, a tail swish.
 */
export function eatPose(t: number, headYaw = 0, a: BisonteAmount = BISONTE_AMOUNT, m: ClipModel = DEFAULT_MODEL): BisontePose {
  const u = (t * a.rate) % EAT
  const down = keyed(
    [
      [0, 0],
      [0.9, 1],
      [2.95, 1],
      [3.6, 0.35],
    ],
    u,
  )
  const up = keyed(
    [
      [5.9, 0],
      [6.8, 1],
    ],
    u,
  )
  let bite = 0
  let tug = 0
  let tear = 0
  ;[0.75, 1.45, 2.15].forEach((at, i) => {
    const x = u - at
    if (x < 0 || x > 0.7) return
    bite = Math.max(bite, x < 0.3 ? smooth(0, 0.3, x) : 1 - smooth(0.3, 0.4, x))
    const k = smooth(0.35, 0.45, x) * (1 - smooth(0.45, 0.7, x))
    tug = Math.max(tug, k)
    tear += k * (i % 2 ? -1 : 1)
  })
  const chewOn = smooth(3.4, 3.7, u) * (1 - smooth(5.6, 5.9, u))
  const cp = 2 * Math.PI * 1.7 * (u - 3.4)
  const chewOpen = chewOn * (0.5 - 0.5 * Math.cos(cp))
  const grind = chewOn * Math.sin(cp - 0.8)
  const lower = down * (1 - up)
  const breath = Math.sin((2 * Math.PI * t) / 3.8)
  const wg = smooth(4.4, 4.5, u) * (1 - smooth(5.2, 5.4, u))
  return {
    ...FROZEN,
    bob: a.bob * -0.004 * (1 - breath),
    breath: 1 + a.bob * 0.012 * breath,
    pitch: a.legs * GRAZE_PITCH * lower,
    neck: a.head * (m.graze.neck * lower + 0.06 * tug),
    nod: a.head * (m.graze.nod * lower + 0.06 * tug),
    headYaw: headYaw * (1 - lower) + a.head * (0.12 * tear + 0.05 * grind),
    earBack: [a.ears * (0.1 * lower + 0.12 * tug), a.ears * (0.1 * lower + 0.12 * tug)],
    earDroop: [a.ears * 0.15 * lower, a.ears * 0.15 * lower],
    tailSwing: a.tail * 0.45 * wg * Math.sin(2 * Math.PI * 3 * u),
    tailLift: a.tail * 0.1 * wg,
    hip: [a.legs * 0.06 * lower, a.legs * -0.04 * lower, 0, 0],
    jaw: a.head * (JAW_OPEN.bite * bite + JAW_OPEN.chew * chewOpen),
    jawSide: a.head * 0.06 * grind,
  }
}

/** one wallow (s): down onto the belly, over onto the side kicking, back, up, a shake */
const WALLOW = 8
/** how far it rolls over (rad): onto its side and a little past, the hump keeps it from going over */
const ROLL_MAX = 1.5

/**
 * The dust wallow (after-wallow.jpg): the fore knees buckle and the body drops onto its belly (–1.2 s), it rolls onto
 * its side toward the camera with the legs kicking in the air (–4.6 s; the head lifted clear of the ground and the
 * near horn rubbing), rolls back onto its belly (–5.6 s), rises fore end first (–6.8 s) and shakes the dust off.
 */
export function wallowPose(t: number, headYaw = 0, a: BisonteAmount = BISONTE_AMOUNT): BisontePose {
  const u = (t * a.rate) % WALLOW
  const lie = keyed(
    [
      [0, 0],
      [0.5, 0.15],
      [1.2, 1],
      [5.6, 1],
      [6.2, 0.5],
      [6.8, 0],
    ],
    u,
  )
  const over = keyed(
    [
      [1.3, 0],
      [2.2, 1],
      [4.0, 1],
      [4.6, 0.6],
      [4.9, 0.95],
      [5.5, 0],
    ],
    u,
  )
  // the fore end goes down (and comes up) first: a pitch nose-down as it drops, nose-up as it rises
  const tipDown = keyed(
    [
      [0, 0],
      [0.6, 1],
      [1.2, 0],
    ],
    u,
  )
  const tipUp = keyed(
    [
      [5.6, 0],
      [6.2, 1],
      [6.8, 0],
    ],
    u,
  )
  const kickOn = smooth(2.0, 2.4, u) * (1 - smooth(3.9, 4.3, u))
  const k = 2 * Math.PI * 1.6 * u
  const shake = smooth(6.8, 7.0, u) * (1 - smooth(7.6, 7.9, u))
  const sh = Math.sin(2 * Math.PI * 5 * u) * shake
  // folded under the body while lying; kicking out and back while on the side
  const fold = lie * (1 - 0.6 * over)
  const kick = (o: number) => a.legs * kickOn * Math.sin(k + o)
  return {
    ...FROZEN,
    breath: 1,
    lie: lie,
    pitch: a.legs * (-0.12 * tipDown + 0.1 * tipUp),
    roll: -a.legs * ROLL_MAX * over,
    neck: a.head * (0.22 * lie + 0.1 * over - 0.1 * tipDown),
    nod: a.head * (0.25 * lie + 0.15 * over),
    headYaw: headYaw * (1 - lie) + a.head * (0.15 * over * Math.sin(k * 0.5) + 0.25 * sh),
    earBack: [a.ears * (0.3 * over + 0.3 * shake), a.ears * (0.3 * over + 0.3 * shake)],
    earDroop: [a.ears * 0.2 * sh, a.ears * -0.2 * sh],
    tailSwing: a.tail * (0.3 * Math.sin(2 * Math.PI * 2 * u) * over + 0.4 * sh),
    tailLift: a.tail * 0.25 * over,
    hip: [
      a.legs * (-0.35 * fold) + 0.45 * kick(0),
      a.legs * (-0.35 * fold) + 0.45 * kick(Math.PI),
      a.legs * (0.45 * fold) + 0.4 * kick(Math.PI / 2),
      a.legs * (0.45 * fold) + 0.4 * kick(-Math.PI / 2),
    ],
    knee: [
      a.legs * 1.9 * fold + 0.5 * Math.max(0, kick(0.8)),
      a.legs * 1.9 * fold + 0.5 * Math.max(0, kick(Math.PI + 0.8)),
      -a.legs * 1.7 * fold - 0.4 * Math.max(0, kick(Math.PI / 2 + 0.8)),
      -a.legs * 1.7 * fold - 0.4 * Math.max(0, kick(-Math.PI / 2 + 0.8)),
    ],
  }
}

const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _c = new THREE.Vector3()
const _v = new THREE.Vector3()

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: BisontePose, model: Pick<Bisonte, 'jawRest' | 'centre' | 'size' | 'lie'>) {
  const [root, neck, head, earL, earR, tail] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  // turned about the body's centre (the walk's rock, the wallow's roll), not the ground under the nose; while lying, the
  // centre comes down by the lie's drop and rides up as the body rolls onto its wider side (an elliptical
  // cross-section: half-height a, half-width b)
  const L = model.lie
  const th = pose.roll
  const rollLift = pose.lie * (Math.sqrt(L.a * L.a * Math.cos(th) ** 2 + L.b * L.b * Math.sin(th) ** 2) - L.a)
  _e.set(pose.roll, 0, pose.pitch, 'YXZ')
  _q.setFromEuler(_e)
  _c.set(...model.centre)
  _v.copy(_c).applyQuaternion(_q)
  root.position.set(_c.x - _v.x, _c.y - _v.y + pose.bob * model.size - pose.lie * L.drop + rollLift, _c.z - _v.z)
  root.quaternion.copy(_q)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  neck.rotation.set(0, 0, pose.neck)
  head.rotation.set(0, -pose.headYaw, pose.nod, 'YZX')
  // about y swings an ear forward or back, about x tips it down
  earL.rotation.set(pose.earDroop[0], -pose.earBack[0], 0)
  earR.rotation.set(-pose.earDroop[1], pose.earBack[1], 0)
  // − about z lifts the tail back and up
  tail.rotation.set(pose.tailSwing, 0, -pose.tailLift)
  for (let i = 0; i < 4; i++) {
    bones[6 + i]!.rotation.set(0, 0, pose.hip[i]!)
    bones[10 + i]!.rotation.set(0, 0, -pose.knee[i]!)
  }
  bones[JAW_BONE]!.position.set(...model.jawRest)
  bones[JAW_BONE]!.rotation.set(0, pose.jawSide, -pose.jaw, 'YZX')
}
