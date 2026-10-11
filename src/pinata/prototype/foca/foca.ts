// PROTOTYPE — la foca, a seal hauled out on the garden lawn (the harbor seal of Baja California, Phoca vitulina
// richardii), built procedurally once, lying, then posed by bones. One build argument, the variant: the user's six
// kept pairings (AA, AB, AC, BA, BB, BC), a shape then the colours it wears, each baked separately:
//   shape   — A: the real harbor seal (docs/reference/animals/foca: a plump spindle lying low, thickest at the chest
//             and tapering to the hips, a round head on almost no neck, a short dog-like muzzle with fat whisker pads,
//             no ear flaps, small clawed fore flippers lying on the flanks, the hind flippers trailing straight back
//             together as a fan). B: a toy seal pup (a very round body, a big head with huge eyes and a tiny snout,
//             stubby flippers, a sparse fluffy outline).
//   colours — A: real (silver grey, dark grey ring spots over the back, a pale cream belly). B: a white-coat harp seal
//             pup (snowy white, a pale lilac saddle, a pink nose). C: caramel fiesta (a turquoise and marigold collar,
//             fuchsia flipper tips). Every marking is laid from the parts (the spine's own angle, the neck's axis, a
//             flipper's length, points found on the surface from the spine), so each colouring sits on both shapes.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): the torso a tube along a curved spine (wider than tall,
//             its underside cut flat on the ground), the neck tube, the head (a round cranium, the brow, cheeks, the
//             short muzzle, two fat whisker pads, the nose, the lower jaw and chin), the fore
//             flippers as flat ribbons with small claws, the hind flippers as fans of two lobes each. Eye sockets, the
//             ear holes and comma nostrils are carved or inked in.
//             Foca space: +x forward (the nose), +y up (the ground is y = 0), +z the seal's left; world units (the
//             fox's).
//   mouth   — the lobo's recipe for a wide gape: the lower jaw (the lower lips, the chin) is cut off the head along the
//             mouth's surface, which runs under the whisker pads and rises to the corner under the eye, and meshed as a
//             solid of its own on the jaw bone; closed the two meet flush and the seam is an inked line; open, the cut
//             faces are a palate and a floor with a tongue darkening to the throat, and small ivory teeth sit in both
//             jaws under the lips.
//   skin    — 13 bones (root, chest, neck, head, jaw, hips, the hind end, an upper and a lower bone per fore flipper,
//             each hind flipper); softmax weights over part groups, the torso split along the spine.
//   flaps   — sparse outline flaps along the back (the pup's more); the whiskers are thin paper cards fanned from the
//             pads.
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
/** Mesher cell size: the flippers' blades stay ≥ 3 cells thick. */
const MESH_H = 0.011
/** The body's simplification: about half a mesher cell, the normals weighed 3; only the jaw's cut rim, the mouth's
 * line and the nostrils are pinned (see buildFoca). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0055, weights: { normal: 3, planeBias: 4, ink: 3, shade: 3 } }

/** the shapes (A harbor seal, B toy pup) and the colourings (A silver, B harp pup, C caramel fiesta) */
type FocaShape = 'A' | 'B'
type FocaColours = 'A' | 'B' | 'C'
/** The kept variants (the user's picks, ?variant=): a shape, then the colours it wears. */
export const VARIANTS = ['AA', 'AB', 'AC', 'BA', 'BB', 'BC'] as const
export type FocaVariant = (typeof VARIANTS)[number]
const shapeOf = (v: FocaVariant) => v[0] as FocaShape
const coloursOf = (v: FocaVariant) => v[1] as FocaColours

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
const lerp3 = (a: V3, b: V3, t: number): V3 => add(mul(a, 1 - t), b, t)
/** a with its component along unit n removed */
const tangent = (a: V3, n: V3) => sub(a, mul(n, dot(a, n)))
const dist3 = (x: number, y: number, z: number, c: V3) => Math.hypot(x - c[0], y - c[1], z - c[2])
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)
const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}
type N3 = [number, number, number]

/**
 * A ribbon (the cabra's): a tube whose cross-section is an ellipse, flattened (× `flat`) along a normal that turns
 * along it — a flipper's blade. info: t along (0 root … 1 tip), a the side of the blade (+ the normal's face), r the
 * distance off the centre line.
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
  pts.forEach((p, i) => (br = Math.max(br, len(sub(p, bc)) + radii[i]!)))
  /** the nearest segment's point: [distance, t along the whole ribbon, the offset along the normal, off the line] */
  const near = (p: V3): [number, number, number, number] => {
    let best = Infinity
    let bt = 0
    let bon = 0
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
        bon = on
        bo = len(o)
      }
    }
    return [best, bt, bon, bo]
  }
  return {
    name,
    k,
    bc,
    br,
    dist: (x, y, z) => near([x, y, z])[0],
    info(x, y, z, out) {
      const [, t, on, r] = near([x, y, z])
      out.t = t
      out.a = on
      out.r = r
    },
  }
}

/** Several parts as one (a flipper's blade and claws): blended with `k`, the info of the nearest. */
function union(name: string, parts: Part[], k: number): Part {
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i]!, p.bc[i]! - p.br)
      hi[i] = Math.max(hi[i]!, p.bc[i]! + p.br)
    }
  const bc: V3 = mul(add(lo, hi), 0.5)
  return {
    name,
    k: 0,
    bc,
    br: len(sub(hi, bc)),
    dist(x, y, z) {
      let d = Infinity
      for (const p of parts) d = smin(d, p.dist(x, y, z), k)
      return d
    },
    info(x, y, z, out) {
      let best = Infinity
      let part = parts[0]!
      for (const p of parts) {
        const d = p.dist(x, y, z)
        if (d < best) (best = d), (part = p)
      }
      part.info(x, y, z, out)
    },
  }
}

// ── the two shapes ──────────────────────────────────────────────────────────
/** A fore flipper (the left one, z > 0; mirrored for the right): shoulder (inside the body) → elbow → wrist → tip, the
 * blade's half-widths, the flat face's normal at each point (outward/up: the back of the hand), its flatness. */
interface Fore {
  pts: V3[]
  r: number[]
  n: V3[]
  flat: number
  /** where the wrist is (index into pts): the lower bone's share starts there */
  wrist: number
  claws: number
}
/** A hind flipper (the left one): root → ankle along `pts`, then the fan, two lobes from the ankle `lobe` long, splayed
 * `spread` apart in the blade's plane; the flat face's normal; radii root, ankle, lobe middle, lobe tip. */
interface Hind {
  pts: V3[]
  r: number[]
  n: V3
  lobe: number
  spread: number
  lobeR: [number, number, number]
  flat: number
}
interface Shape {
  /** the torso's centre line, the hind end → the neck's base: [x, y, half-width] */
  spine: N3[]
  /** the torso's height over its width */
  tall: number
  /** the neck: [x, y, radius], its base on the spine's front to the back of the head */
  neck: N3[]
  /** the head: the cranium's centre, its scale (head-local → world), its pitch (+ = nose up) */
  head: V3
  headK: number
  pitch: number
  /** the muzzle's stretch past the stop, the whisker pads' size, the cranium's roundness */
  muzzle: number
  pads: number
  dome: number
  /** the eyes' scale (× the head's) and how far round to the side they look (× EYE_DIR's sideways) */
  eye: number
  eyeSide: number
  fore: Fore
  hind: Hind
  /** the eat clip's lunge: how much the chest dips per unit of the neck's bend (the reach solved by FK) */
  dip: number
  /** the body's middle (for the root's pitch and roll) */
  centre: V3
}

const SHAPES0: Record<FocaShape, Shape> = {
  // the harbor seal (side-lying.jpg, side-lying-banana.jpg): a spindle ~3.3 long lying low, thickest at the chest
  // (back ≈ 0.66), the head held up on almost no neck, small fore flippers along the flanks with the hands on the
  // ground, the hind flippers trailing straight back pressed together (a fan from the side)
  A: {
    spine: [
      [-1.36, 0.14, 0.1],
      [-1.14, 0.18, 0.2],
      [-0.78, 0.25, 0.31],
      [-0.32, 0.3, 0.38],
      [0.08, 0.31, 0.395],
      [0.4, 0.36, 0.33],
    ],
    tall: 0.86,
    neck: [
      [0.4, 0.36, 0.3],
      [0.62, 0.5, 0.235],
    ],
    head: [0.84, 0.64, 0],
    headK: 1.08,
    pitch: 0.06,
    muzzle: 1,
    pads: 1,
    dome: 1,
    eye: 1.2,
    eyeSide: 1,
    fore: {
      pts: [
        [0.24, 0.28, 0.2],
        [0.12, 0.19, 0.335],
        [-0.03, 0.09, 0.4],
        [-0.2, 0.035, 0.425],
      ],
      r: [0.085, 0.07, 0.068, 0.04],
      n: [
        [0, 0.2, 1],
        [0, 0.3, 1],
        [0, 0.4, 1],
        [0, 0.5, 1],
      ],
      flat: 0.42,
      wrist: 2,
      claws: 4,
    },
    hind: {
      pts: [
        [-1.22, 0.15, 0.045],
        [-1.44, 0.155, 0.055],
      ],
      r: [0.08, 0.06],
      n: [0, 0, 1],
      lobe: 0.32,
      spread: 0.17,
      lobeR: [0.055, 0.05, 0.034],
      flat: 0.36,
    },
    dip: 0.35,
    centre: [-0.3, 0.3, 0],
  },
  // the toy pup: a very round body ~2.2 long, a 1.45× head with huge eyes and a tiny snout, stubby flippers
  B: {
    spine: [
      [-0.86, 0.16, 0.13],
      [-0.66, 0.26, 0.3],
      [-0.32, 0.37, 0.45],
      [0.06, 0.39, 0.475],
      [0.34, 0.4, 0.38],
    ],
    tall: 0.88,
    neck: [
      [0.34, 0.42, 0.34],
      [0.5, 0.62, 0.3],
    ],
    head: [0.7, 0.86, 0],
    headK: 1.5,
    pitch: 0.1,
    muzzle: 0.7,
    pads: 0.85,
    dome: 1.06,
    eye: 1.42,
    eyeSide: 1.75,
    fore: {
      pts: [
        [0.16, 0.3, 0.27],
        [0.08, 0.2, 0.4],
        [-0.02, 0.11, 0.47],
        [-0.13, 0.05, 0.5],
      ],
      r: [0.085, 0.075, 0.07, 0.045],
      n: [
        [0, 0.2, 1],
        [0, 0.3, 1],
        [0, 0.4, 1],
        [0, 0.5, 1],
      ],
      flat: 0.45,
      wrist: 2,
      claws: 3,
    },
    hind: {
      pts: [
        [-0.76, 0.17, 0.05],
        [-0.92, 0.17, 0.06],
      ],
      r: [0.08, 0.065],
      n: [0, 0, 1],
      lobe: 0.2,
      spread: 0.13,
      lobeR: [0.058, 0.052, 0.04],
      flat: 0.4,
    },
    dip: 0.3,
    centre: [-0.2, 0.36, 0],
  },
}

/**
 * Each shape drawn at a working size and grown to its size beside the fox (a bigger animal gets more tiles, never
 * bigger ones): `x` stretches the lengths (the seal's long spindle), `r` everything across (heights, widths, radii, the
 * head). The harbor seal ≈ 1.3× the fox's length lying low (its back ≈ 0.75), the pup ≈ the fox's length.
 */
const GROW: Record<FocaShape, { x: number; r: number }> = { A: { x: 1.32, r: 1.14 }, B: { x: 1.15, r: 1.15 } }
const grow = (S: Shape, g: { x: number; r: number }): Shape => {
  const p = (q: V3): V3 => [q[0] * g.x, q[1] * g.r, q[2] * g.r]
  const n3 = (q: N3): N3 => [q[0] * g.x, q[1] * g.r, q[2] * g.r]
  return {
    ...S,
    spine: S.spine.map(n3),
    neck: S.neck.map(n3),
    head: p(S.head),
    headK: S.headK * g.r,
    fore: { ...S.fore, pts: S.fore.pts.map(p), r: S.fore.r.map((r) => r * g.r) },
    hind: { ...S.hind, pts: S.hind.pts.map(p), r: S.hind.r.map((r) => r * g.r), lobe: S.hind.lobe * g.x, spread: S.hind.spread * g.r, lobeR: S.hind.lobeR.map((r) => r * g.r) as [number, number, number] },
    centre: p(S.centre),
  }
}
const SHAPES: Record<FocaShape, Shape> = { A: grow(SHAPES0.A, GROW.A), B: grow(SHAPES0.B, GROW.B) }

// ── the head (head-local: x forward along the muzzle, y up off it, z left) ───────────────────────────────────────
/** the stop: head-local x past which the muzzle is stretched by the shape's `muzzle` */
const STOP_X = 0.08
const CRANIUM_R: V3 = [0.19, 0.175, 0.18]
/** the forehead over the stop, blended wide */
const FOREHEAD = { c: [0.07, 0.03, 0] as V3, r: [0.11, 0.1, 0.12] as V3, k: 0.07 }
/** the cheeks, filling the round face under and behind the eyes */
const CHEEK = { c: [-0.01, -0.06, 0.085] as V3, r: [0.12, 0.105, 0.085] as V3, k: 0.07 }
/** the short muzzle: a tube from the stop to the nose */
const MUZZLE: N3[] = [
  [0.06, -0.035, 0.1],
  [0.2, -0.045, 0.078],
]
const MUZZLE_K = 0.06
/** the whisker pads: two fat lobes either side of the muzzle's front, hanging a little over the lower jaw */
const PAD = { c: [0.205, -0.072, 0.052] as V3, r: [0.072, 0.06, 0.06] as V3, k: 0.03 }
/** the nose: a soft dome on the muzzle's top front, its leather inked */
const NOSE = { past: 0.03, y: -0.022, r: [0.032, 0.04, 0.05] as V3, k: 0.035 }
/** the lower jaw: a tube under the muzzle tapering to the chin under the pads */
const JAW_T: N3[] = [
  [0.0, -0.112, 0.074],
  [0.19, -0.122, 0.044],
]
const CHIN = { c: [0.195, -0.13, 0] as V3, r: [0.04, 0.03, 0.036] as V3, k: 0.03 }

/** the mouth (head-local, unstretched x): the lips' front, the low run under the pads back to `flat`, then rising to the
 * corner at (`corner`, `cornerY`) under the front of the eye */
const MOUTH = { front: 0.25, low: -0.108, flat: 0.15, corner: 0.06, cornerY: -0.084, curve: 1.6 }
/** The lower jaw's region (the lobo's): under the mouth's surface and in front of a back face through the hinge `back`
 * rad down from straight ahead; the hinge `behind` and `below` the corners; `floor` the region's bottom; cut with a
 * `fillet` (world) along the mouth, none behind the corners. */
const JAW = { behind: 0.06, below: 0.02, back: 1.2, floor: -0.22, bend: 0.03, fillet: 0.004 }
/** the throat stretches with the opening jaw (world): the jaw's share fades over `len` behind its back face */
const THROAT = { len: 0.12, depth: 0.04 }

function design(shape: FocaShape) {
  const S = SHAPES[shape]
  const HC = S.head
  const HK = S.headK
  const hc = Math.cos(S.pitch)
  const hs = Math.sin(S.pitch)
  const hdir = (l: V3): V3 => [l[0] * hc - l[1] * hs, l[0] * hs + l[1] * hc, l[2]]
  const mx = (x: number) => (x > STOP_X ? STOP_X + (x - STOP_X) * S.muzzle : x)
  /** head-local → foca space (the muzzle stretched past the stop) */
  const hat = (l: V3): V3 => add(HC, hdir([mx(l[0]), l[1], l[2]]), HK)
  const hr = (r: V3): V3 => mul(r, HK)
  /** the nose's centre: a fixed way past the muzzle tube's (stretched) end whatever the stretch */
  const noseC: V3 = add(HC, hdir([mx(MUZZLE[1]![0]) + NOSE.past, NOSE.y, 0]), HK)
  /** foca space → head-local */
  const hlocal = (p: V3): V3 => {
    const q = mul(sub(p, HC), 1 / HK)
    const x = q[0] * hc + q[1] * hs
    return [x > STOP_X ? STOP_X + (x - STOP_X) / S.muzzle : x, -q[0] * hs + q[1] * hc, q[2]]
  }
  const HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
  /** a stretched ellipsoid's radii: x radii along the muzzle scale with it */
  const mr = (r: V3): V3 => hr([r[0] * S.muzzle, r[1], r[2]])
  const M = MOUTH
  const hinge: [number, number] = [M.corner - JAW.behind, M.cornerY - JAW.below]
  /** the mouth's surface: its head-local height at head-local x */
  const slitY = (x: number) => {
    if (x >= M.flat) return M.low
    if (x >= M.corner) {
      const t = (M.flat - x) / (M.flat - M.corner)
      return M.low + (M.cornerY - M.low) * t ** M.curve
    }
    const t = Math.min(1, (M.corner - x) / (M.corner - hinge[0]))
    return M.cornerY + (hinge[1] - M.cornerY) * t
  }
  // the spine as a polyline with its length, for "how far along" (0 the hind end … 1 the neck's base)
  const spinePts = S.spine.map(([x, y]): V3 => [x, y, 0])
  const cum = [0]
  for (let i = 1; i < spinePts.length; i++) cum.push(cum[i - 1]! + len(sub(spinePts[i]!, spinePts[i - 1]!)))
  const spineLen = cum[cum.length - 1]!
  /** how far along the spine p is (0 … 1) */
  const spineS = (p: V3) => {
    let best = Infinity
    let bs = 0
    for (let i = 0; i < spinePts.length - 1; i++) {
      const a = spinePts[i]!
      const ab = sub(spinePts[i + 1]!, a)
      const l2 = dot(ab, ab)
      const u = Math.min(1, Math.max(0, (dot(sub(p, a), ab) / l2)))
      const d = len(sub(sub(p, a), mul(ab, u)))
      if (d < best) (best = d), (bs = (cum[i]! + u * Math.sqrt(l2)) / spineLen)
    }
    return bs
  }
  /** a point on the spine at s (0 … 1) */
  const spineAt = (s: number): V3 => {
    const d = s * spineLen
    for (let i = 1; i < spinePts.length; i++)
      if (d <= cum[i]! || i === spinePts.length - 1) return lerp3(spinePts[i - 1]!, spinePts[i]!, Math.min(1, (d - cum[i - 1]!) / (cum[i]! - cum[i - 1]! || 1)))
    return spinePts[spinePts.length - 1]!
  }
  const neck0: V3 = [S.neck[0]![0], S.neck[0]![1], 0]
  const neck1: V3 = [S.neck[S.neck.length - 1]![0], S.neck[S.neck.length - 1]![1], 0]
  const neckDir = norm(sub(neck1, neck0))
  const neckLen = len(sub(neck1, neck0))
  /** how far along the neck (world, from its base) */
  const neckS = (p: V3) => dot(sub(p, neck0), neckDir)
  return { S, HC, HK, hdir, mx, hat, hr, mr, noseC, hlocal, HEAD_AXES, M, hinge, slitY, spineS, spineAt, neck0, neckDir, neckLen, neckS }
}
type Design = ReturnType<typeof design>

// ── parts ─────────────────────────────────────────────────────────────────────
const HEAD_NAMES = new Set(['cranium', 'forehead', 'cheek', 'muzzle', 'pad', 'nose', 'jaw', 'chin'])

function headParts(D: Design): Part[] {
  const { S, hat, hr, mr, HEAD_AXES, HC } = D
  const up = D.hdir([0, 1, 0])
  const parts: Part[] = []
  parts.push(ellipsoid('cranium', HC, hr(mul(CRANIUM_R, S.dome)), 0.1, HEAD_AXES))
  parts.push(ellipsoid('forehead', hat(FOREHEAD.c), hr(FOREHEAD.r), FOREHEAD.k, HEAD_AXES))
  for (const side of [1, -1]) parts.push(ellipsoid('cheek', hat([CHEEK.c[0], CHEEK.c[1], CHEEK.c[2] * side]), hr(CHEEK.r), CHEEK.k, HEAD_AXES))
  parts.push(tube('muzzle', MUZZLE.map(([x, y]) => hat([x, y, 0])), MUZZLE.map(([, , r]) => r * D.HK), MUZZLE_K, up))
  const padR: V3 = mul(PAD.r, S.pads)
  for (const side of [1, -1]) parts.push(ellipsoid('pad', hat([PAD.c[0], PAD.c[1], PAD.c[2] * side * (0.6 + 0.4 * S.pads)]), mr([padR[0] / S.muzzle ** 0.5, padR[1], padR[2]]), PAD.k, HEAD_AXES))
  parts.push(ellipsoid('nose', D.noseC, hr([NOSE.r[0], NOSE.r[1], NOSE.r[2] * (0.7 + 0.3 * S.pads)]), NOSE.k, HEAD_AXES))
  parts.push(squashed(tube('jaw', JAW_T.map(([x, y]) => hat([x, y, 0])), JAW_T.map(([, , r]) => r * D.HK), 0.05, up), hat([0.1, -0.11, 0]), [0, 0, 1], 0.88))
  parts.push(ellipsoid('chin', hat(CHIN.c), mr([CHIN.r[0] / S.muzzle, CHIN.r[1], CHIN.r[2]]), CHIN.k, HEAD_AXES))
  return parts
}

/** the torso: a tube along the spine, wider than tall (squashed about its own line), front = up for its angle */
function torsoPart(D: Design): Part {
  const S = D.S
  const pts = S.spine.map(([x, y]): V3 => [x, y, 0])
  const t = tube('torso', pts, S.spine.map(([, , r]) => r), 0, [0, 1, 0])
  const mid = D.spineAt(0.5)
  return squashed(t, mid, [0, 1, 0], S.tall)
}

function neckPart(D: Design): Part {
  const S = D.S
  return squashed(tube('neck', S.neck.map(([x, y]): V3 => [x, y, 0]), S.neck.map(([, , r]) => r), 0.12, [0, 1, 0]), D.neck0, [0, 1, 0], Math.min(1, S.tall + 0.06))
}

interface Flipper {
  part: Part
  /** the blade's centre line, t at the wrist, and its frame at the tip (dir, the flat normal, the width direction) */
  pts: V3[]
  wristT: number
  claws: Part[]
}
const mirror = (p: V3, side: number): V3 => [p[0], p[1], p[2] * side]

function forePart(D: Design, side: 1 | -1): Flipper {
  const F = D.S.fore
  const pts = F.pts.map((p) => mirror(p, side))
  const normals = F.n.map((n) => norm(mirror(n, side)))
  const blade = ribbon(side === 1 ? 'foreL' : 'foreR', pts, F.r, normals, F.flat, 0)
  let total = 0
  const segLen = pts.slice(1).map((p, i) => len(sub(p, pts[i]!)))
  for (const l of segLen) total += l
  let toWrist = 0
  for (let i = 0; i < F.wrist; i++) toWrist += segLen[i]!
  // the claws: small dark nubs on the back of the hand near its tip, across its width
  const claws: Part[] = []
  const a = pts[pts.length - 2]!
  const b = pts[pts.length - 1]!
  const dir = norm(sub(b, a))
  const nTip = norm(tangent(normals[normals.length - 1]!, dir))
  const across = norm(cross(nTip, dir))
  const rTip = F.r[F.r.length - 1]!
  for (let i = 0; i < F.claws; i++) {
    const u = F.claws === 1 ? 0 : i / (F.claws - 1) - 0.5
    const at = add(add(add(lerp3(a, b, 0.86), across, u * rTip * 1.5), nTip, rTip * F.flat * 0.75), dir, -Math.abs(u) * rTip * 0.4)
    claws.push(ellipsoid('claw', at, [0.026, 0.012, 0.013], 0, [dir, nTip, across]))
  }
  return { part: blade, pts, wristT: toWrist / total, claws }
}

function hindPart(D: Design, side: 1 | -1): Flipper {
  const H = D.S.hind
  const pts = H.pts.map((p) => mirror(p, side))
  const n = norm(mirror(H.n, side))
  const ankle = pts[pts.length - 1]!
  const dir = norm(sub(ankle, pts[0]!))
  const across = norm(cross(n, dir))
  const name = side === 1 ? 'hindL' : 'hindR'
  const blades: Part[] = [ribbon(name, pts, H.r, pts.map(() => n), H.flat, 0)]
  // the fan: two long lobes (the outer digits) from the ankle, splayed in the blade's plane, so its trailing edge is a V
  for (const s of [1, -1]) {
    const tip = add(add(ankle, dir, H.lobe), across, (s * H.spread) / 2)
    const mid = add(add(ankle, dir, H.lobe * 0.5), across, (s * H.spread) / 4)
    blades.push(ribbon(name, [add(ankle, dir, -0.02), mid, tip], [...H.lobeR], [n, n, n], H.flat, 0))
  }
  const all = [...pts, add(ankle, dir, H.lobe)]
  return { part: union(name, blades, 0.03), pts: all, wristT: 0, claws: [] }
}

/** The body's field: torso, neck and head blended in order; the flippers unioned among themselves with a tiny blend,
 * then blended on (FLIP_K); the claws; the underside cut flat on the ground. */
const FLIP_K = 0.05
const FLIP_UNION_K = 0.006
function focaField(core: Part[], flippers: Part[], claws: Part[]): Field {
  const b0 = fieldOf(core)
  return (x, y, z) => {
    const b = b0(x, y, z)
    let l = Infinity
    for (const p of flippers) {
      if (dist3(x, y, z, p.bc) - p.br > Math.min(l, b + FLIP_K)) continue
      l = smin(l, p.dist(x, y, z), FLIP_UNION_K)
    }
    let d = smin(b, l, FLIP_K)
    for (const c of claws) if (dist3(x, y, z, c.bc) - c.br < d + 0.01) d = smin(d, c.dist(x, y, z), 0.006)
    return smax(d, -y, 0.03)
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['back', 'belly', 'spot', 'pad', 'shade', 'palm', 'tip', 'claw', 'band1', 'band2'] as const
export type Region = (typeof REGIONS)[number]
export const BARE_REGIONS: Region[] = ['claw']

/** A colouring: its colours and where its markings go (each laid from the parts, see regionOf). */
interface Palette {
  colors: Record<Region, Rgb>
  /** ring spots over the back and the head's top (the harbor seal's) */
  spots: boolean
  /** a saddle along the top of the torso, neck and crown (the pup's lilac shading) */
  saddle: boolean
  /** collar rings across the neck's axis */
  collar: Region[]
  /** the nose's leather, the eyes' iris and the lid */
  nose: Rgb
  iris: string
  lid: Region
}
const PALETTES: Record<FocaColours, Palette> = {
  // the harbor seal: silver grey with dark ring spots, a pale cream belly, darker flippers, the pads a shade lighter
  A: {
    colors: {
      back: [0x8e, 0x95, 0x9d],
      belly: [0xec, 0xe4, 0xd2],
      spot: [0x47, 0x4c, 0x55],
      pad: [0xc0, 0xc2, 0xc0],
      shade: [0x8e, 0x95, 0x9d],
      palm: [0x52, 0x56, 0x5e],
      tip: [0x52, 0x56, 0x5e],
      claw: [0x26, 0x22, 0x24],
      band1: [0x8e, 0x95, 0x9d],
      band2: [0x8e, 0x95, 0x9d],
    },
    spots: true,
    saddle: false,
    collar: [],
    nose: [0x4a, 0x48, 0x50],
    iris: '#2a1e1a',
    lid: 'back',
  },
  // the white-coat harp seal pup: snowy white, a pale lilac saddle and flipper backs, a pink nose
  B: {
    colors: {
      back: [0xfa, 0xf9, 0xfb],
      belly: [0xff, 0xfd, 0xf6],
      spot: [0xd8, 0xcf, 0xee],
      pad: [0xff, 0xff, 0xff],
      shade: [0xdc, 0xd3, 0xf0],
      palm: [0xc6, 0xba, 0xe2],
      tip: [0xc6, 0xba, 0xe2],
      claw: [0x6c, 0x5e, 0x80],
      band1: [0xdc, 0xd3, 0xf0],
      band2: [0xf6, 0xc4, 0xd6],
    },
    spots: false,
    saddle: true,
    collar: [],
    nose: [0xf0, 0x8c, 0xae],
    iris: '#2e2236',
    lid: 'back',
  },
  // caramel fiesta: a caramel coat, a honey belly, a turquoise and marigold collar, fuchsia flipper tips
  C: {
    colors: {
      back: [0xc2, 0x7e, 0x3e],
      belly: [0xec, 0xbf, 0x7e],
      spot: [0xc2, 0x7e, 0x3e],
      pad: [0xe6, 0xb8, 0x7c],
      shade: [0xc2, 0x7e, 0x3e],
      palm: [0x6a, 0x40, 0x26],
      tip: [0xe4, 0x2a, 0x84],
      claw: [0x2e, 0x1e, 0x18],
      band1: [0x1c, 0xb8, 0xb0],
      band2: [0xfb, 0xa8, 0x1c],
    },
    spots: false,
    saddle: false,
    collar: ['band1', 'band2', 'band1'],
    nose: [0x4e, 0x32, 0x2a],
    iris: '#2c1c14',
    lid: 'back',
  },
}
/** a variant's colours */
const paletteOf = (v: FocaVariant) => PALETTES[coloursOf(v)]
export const focaPaper = (v: FocaVariant): Paper => ({ colors: REGIONS.map((r) => paletteOf(v).colors[r]), tileW: TILE_W, tileH: TILE_H, vox: VOX })
export const focaColor = (v: FocaVariant, r: Region): Rgb => paletteOf(v).colors[r]
export const focaIris = (v: FocaVariant) => paletteOf(v).iris
export const focaLid = (v: FocaVariant): Rgb => paletteOf(v).colors[paletteOf(v).lid]

/** the belly: where the torso's (and neck's) angle from straight up passes this (rad) */
const BELLY_A = 1.95
/** the saddle: within this angle of straight up */
const SADDLE_A = 0.75
/** the collar: rings across the neck's axis from this far along it (× its length), each `band` wide (two tile rows) */
const COLLAR = { from: 0.25, band: 0.052 }
/** ring spots: outer radius, the ring's inner (the back's colour inside), how many, the minimum gap */
const SPOT = { r: 0.082, inner: 0.034, count: 30, gap: 0.22 }
/** the pads' paint: within this distance of a pad's own surface */
const PAD_PAINT = 0.012
/** the flippers' palms start this far along (the hands and the fans), and the fiesta tips */
const PALM_T = { hind: 0.12, tip: 0.93 }

interface PaintCtx {
  P: Palette
  spots: { c: V3; r: number }[]
  pads: Part[]
  fores: Flipper[]
}

function regionOf(D: Design, ctx: PaintCtx, name: string, info: PartInfo, jit: number, p: V3): Region {
  const { P } = ctx
  if (name === 'claw') return 'claw'
  if (name === 'foreL' || name === 'foreR') {
    if (info.t > PALM_T.tip + jit && P.colors.tip !== P.colors.palm) return 'tip'
    const wristT = ctx.fores[0]!.wristT
    return info.t > wristT - 0.04 + jit ? 'palm' : 'back'
  }
  if (name === 'hindL' || name === 'hindR') {
    // (t along the fan: its distance from the root along the hind end's direction)
    const H = D.S.hind
    const root = mirror(H.pts[0]!, Math.sign(p[2]) || 1)
    const ankle = mirror(H.pts[H.pts.length - 1]!, Math.sign(p[2]) || 1)
    const dir = norm(sub(ankle, root))
    const t = dot(sub(p, root), dir) / (len(sub(ankle, root)) + H.lobe)
    if (t > PALM_T.tip + jit && P.colors.tip !== P.colors.palm) return 'tip'
    return t > PALM_T.hind + jit ? 'palm' : 'back'
  }
  const spot = (): Region | null => {
    if (!P.spots) return null
    for (const s of ctx.spots) {
      const d = dist3(...p, s.c) + jit * 0.3
      if (d < s.r) return d > SPOT.inner * (s.r / SPOT.r) ? 'spot' : null
    }
    return null
  }
  if (HEAD_NAMES.has(name)) {
    const l = D.hlocal(p)
    if (name === 'jaw' || name === 'chin') return 'belly'
    for (const q of ctx.pads) if (q.dist(...p) + jit * 0.2 < PAD_PAINT) return 'pad'
    if (name === 'pad' || name === 'nose') return 'pad'
    if (name === 'ear') return 'back'
    // the face's underside pale (the throat runs on from the belly)
    if (l[1] < -0.085 + jit * 0.3) return 'belly'
    if (P.saddle && l[1] > 0.1 + jit && l[0] < 0.1) return 'shade'
    return spot() ?? 'back'
  }
  if (name === 'neck' || name === 'torso') {
    // the collar's rings across the neck's axis (on the torso too, where the neck's base blends into the chest)
    if (P.collar.length) {
      const s = D.neckS(p)
      const c = Math.floor((s - COLLAR.from * D.neckLen) / COLLAR.band)
      if (s >= COLLAR.from * D.neckLen && c < P.collar.length && (name === 'neck' || D.spineS(p) > 0.85)) return P.collar[c]!
    }
    if (Math.abs(info.a) > BELLY_A + jit * 2) return 'belly'
    if (P.saddle && Math.abs(info.a) < SADDLE_A + jit * 2) return 'shade'
    return spot() ?? 'back'
  }
  return 'back'
}

function paint(D: Design, ctx: PaintCtx, parts: Part[], min: V3, dims: V3): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        let best = VOX * 5
        let part: Part | null = null
        for (const q of parts) {
          if (dist3(...p, q.bc) - q.br > best) continue
          const d = q.dist(...p)
          if (d < best) (best = d), (part = q)
        }
        if (!part) continue
        part.info(...p, info)
        const jit = (hash(i, j, k, 1) - 0.5) * TILE_H
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(D, ctx, part.name, info, jit, p))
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

/** The ring spots, found on the plain field's surface from points along the spine (so they land on any shape): over
 * the back and the upper flanks and the neck, a minimum gap apart, off the belly. */
function placeSpots(D: Design, f: Field): { c: V3; r: number }[] {
  const out: { c: V3; r: number }[] = []
  const rand = seeded(7)
  for (let tries = 0; tries < 900 && out.length < SPOT.count; tries++) {
    const s = 0.08 + rand() * 0.92
    const from = D.spineAt(s)
    const a = (rand() * 2 - 1) * 1.55
    const dir = norm([(rand() - 0.5) * 0.4, Math.cos(a), Math.sin(a)])
    const { p } = hitSurface(f, from, dir, 1.2)
    if (out.some((q) => len(sub(p, q.c)) < SPOT.gap)) continue
    out.push({ c: p, r: SPOT.r * (0.8 + 0.4 * rand()) })
  }
  // a few over the neck and the crown
  for (const [x, y, z] of [
    [-0.08, 0.16, 0.06],
    [-0.12, 0.1, -0.12],
    [-0.02, 0.17, -0.07],
  ] as N3[]) {
    const { p } = hitSurface(f, D.HC, norm(D.hdir([x, y, z])), 1)
    if (!out.some((q) => len(sub(p, q.c)) < SPOT.gap * 0.6)) out.push({ c: p, r: SPOT.r * 0.75 })
  }
  return out
}

// ── bones ───────────────────────────────────────────────────────────────────
/** root · chest (the front half) · neck · head · jaw · hips (the back half) · tail (the hind end) · fore flippers'
 * upper (shoulder) and lower (wrist) bones · the hind flippers */
export const BONES = ['root', 'chest', 'neck', 'head', 'jaw', 'hips', 'tail', 'foreUpL', 'foreUpR', 'foreLoL', 'foreLoR', 'hindL', 'hindR'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 3, 0, 5, 1, 1, 7, 8, 6, 6]
export const CHEST_BONE = 1
export const NECK_BONE = 2
export const HEAD_BONE = 3
export const JAW_BONE = 4
export const HIPS_BONE = 5
export const TAIL_BONE = 6
export const FORE_UP = 7
export const FORE_LO = 9
export const HIND_BONE = 11

/** part groups for the weights: torso, neck, head, fore L/R, hind L/R */
const GROUP_OF: Record<string, number> = { torso: 0, neck: 1, foreL: 3, foreR: 4, hindL: 5, hindR: 6, claw: -1 }
for (const n of HEAD_NAMES) GROUP_OF[n] = 2
const GROUPS = 7
const SKIN_TAU = 0.035
/** along the spine (0 the hind end … 1 the neck's base): the hind end's, the hips' and the chest's shares */
const SPLIT = { tail: [0.2, 0.04] as [number, number], hips: [0.5, 0.3] as [number, number], chest: [0.5, 0.72] as [number, number] }
/** along the neck (× its length): the neck's share over the torso's rises over `body`, the head's over the neck's over
 * `head` */
const NECK_RAMP = { body: [-0.3, 0.45] as [number, number], head: [0.75, 1.25] as [number, number] }

function skinner(D: Design, parts: Part[], fores: Flipper[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      let g = GROUP_OF[q.name]
      if (g === undefined) continue
      // a claw goes with its flipper
      if (g < 0) g = p[2] > 0 ? 3 : 4
      if (dist3(...p, q.bc) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    // only the nearer fore and the nearer hind flipper count (no webs between them)
    if (d[3]! < d[4]!) d[4] = Infinity
    else d[3] = Infinity
    if (d[5]! < d[6]!) d[6] = Infinity
    else d[5] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    for (let g = 0; g < GROUPS; g++) e[g] = e[g]! / sum
    // the torso/neck and the neck/head shares by how far along the neck, so it bends evenly
    const s = D.neckS(p)
    const L = D.neckLen
    const tn = e[0]! + e[1]!
    const a0 = smooth(NECK_RAMP.body[0] * L, NECK_RAMP.body[1] * L, s)
    e[0] = tn * (1 - a0)
    e[1] = tn * a0
    const nh = e[1]! + e[2]!
    const a1 = smooth(NECK_RAMP.head[0] * L, NECK_RAMP.head[1] * L, s)
    e[1] = nh * (1 - a1)
    e[2] = nh * a1
    w.fill(0)
    // the torso split along the spine: the hind end, the hips, the middle (root), the chest
    const sp = D.spineS(p)
    const tailS = smooth(SPLIT.tail[0], SPLIT.tail[1], sp)
    const hipsS = smooth(SPLIT.hips[0], SPLIT.hips[1], sp) * (1 - tailS)
    const chestS = smooth(SPLIT.chest[0], SPLIT.chest[1], sp)
    w[TAIL_BONE] = e[0]! * tailS
    w[HIPS_BONE] = e[0]! * hipsS
    w[CHEST_BONE] = e[0]! * chestS
    w[0] = e[0]! * Math.max(0, 1 - tailS - hipsS - chestS)
    w[NECK_BONE] = e[1]!
    w[HEAD_BONE] = e[2]!
    for (let i = 0; i < 2; i++) {
      const f = fores[i]!
      const fw = e[3 + i]!
      if (fw < 1e-6) continue
      f.part.info(...p, info)
      const low = smooth(f.wristT - 0.08, f.wristT + 0.06, info.t)
      w[FORE_UP + i] = fw * (1 - low)
      w[FORE_LO + i] = fw * low
    }
    w[HIND_BONE] = e[5]!
    w[HIND_BONE + 1] = e[6]!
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
/** how deep the eye sits in its socket (× eye scale) and the socket round it (the vaca's seating) */
const EYE_SINK = 0.036
const SOCKET = { out: -0.0045, r: 0.0588, k: 0.01 }
/** where the eyes sit: rays from inside the head out to its front sides, turned forward so both show head-on */
const EYE_FROM: V3 = [0.03, 0.035, 0]
const EYE_DIR: V3 = [0.56, 0.3, 0.78]
/** the ear hole (no flap): a small dark dot behind the eye, along this ray from the cranium's centre */
const EAR_HOLE = { dir: [-0.42, 0.2, 0.88] as V3, r: 0.012 }
/** the nose's ink: by its distance, steep, so its edge is a clean curve with a hairline rim */
const NOSE_INK = { at: 0.0, slope: 8, floor: -0.012 }
/** the leather's patch round the nostrils (head-local radii: along the muzzle, up, across) */
const NOSE_LEATHER: V3 = [0.03, 0.035, 0.05]
/** the nostrils: commas on the nose's front, the tails slanting out and down (a seal's V), head-local sizes */
const NOSTRIL_AT: V3 = [0.75, 0.35, 0.5]
const NOSTRIL_HEAD: V3 = [0.01, 0.0072, 0.01]
const NOSTRIL_TAIL: V3 = [0.014, 0.0048, 0.0072]
/** The ink values: the mouth's inside from the lips back to the throat, the tongue, the lips' rim. */
const INK = { front: -0.33, back: -1.12, tongue: -3, lip: -0.003 }
/** how far in from the skin the cut faces stay the lips' dark (world) */
const LIP_RIM = 0.006
/** the tongue: a soft lump on the floor behind the lips (head-local, from the mouth's front and its low run) */
const TONGUE = { back: 0.11, down: 0.02, r: [0.1, 0.014, 0.026] as V3 }
/** the mouth's line: the amount added to the distance from it (see tileMaterial's `line`) */
const MOUTH_LINE = -0.0045
const MOUTH_STEPS = 96
const MOUTH_SMOOTH = 10

/** The ink bands: the mouth's line (a dark edge, a near-black core), the nose's leather (the palette's), the nostrils
 * and ear holes, the mouth's inside from a pale pink at the lips through rose to a dark plum throat, the tongue. */
export function focaInk(v: FocaVariant): Ink {
  return [
    { below: 0.0028, color: [0x3c, 0x2a, 0x2e] },
    { below: -0.002, color: [0x1c, 0x16, 0x1a] },
    { below: -0.008, color: paletteOf(v).nose },
    { below: -0.03, color: [0x0a, 0x07, 0x09] },
    { below: -0.3, color: [0xe6, 0x9e, 0xac] },
    { below: -0.45, color: [0xd8, 0x86, 0x98] },
    { below: -0.6, color: [0xc4, 0x6a, 0x80] },
    { below: -0.75, color: [0xa4, 0x4e, 0x66] },
    { below: -0.9, color: [0x76, 0x30, 0x46] },
    { below: -1.05, color: [0x3e, 0x16, 0x24] },
    { below: -2.5, color: [0xe8, 0x74, 0x8c] },
  ]
}

/** Eyes, nostrils and mouth, placed on the plain body field `f`: `whole` carves the sockets and nostrils, `head` cuts
 * the lower jaw off that, `jaw` is the lower jaw alone with the tongue; `inkAt`, `lineAt`, `shadeAt` colour them. */
function face(D: Design, f: Field, eyeScale: number) {
  const { hat, hdir, hlocal, HK, M, hinge, slitY } = D
  const Sc = eyeScale
  const R = HK * 0.45 + 0.06
  const centre = hat([0.08, -0.03, 0])
  const nearHead = (x: number, y: number, z: number) => dist3(x, y, z, centre) < R
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, hat(EYE_FROM), hdir(norm([EYE_DIR[0], EYE_DIR[1], EYE_DIR[2] * side * D.S.eyeSide])))
    return { p: add(p, n, -EYE_SINK * Sc), n, up: [0, 1, 0], fwd: norm(hdir([1, 0.05, 0])) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET.out) * Sc), r: SOCKET.r * Sc }))
  const earHoles = [1, -1].map((side) => hitSurface(f, D.HC, norm(hdir([EAR_HOLE.dir[0], EAR_HOLE.dir[1], EAR_HOLE.dir[2] * side]))).p)

  // the nose's leather (its ink) and the nostrils: commas on its front
  // (the leather: a patch round the nostrils, an ellipsoid centred on the skin at the nose's front-top)
  const noseTip = hitSurface(f, D.noseC, norm(hdir([1, 0.55, 0])), 0.4).p
  const nose = ellipsoid('nose', noseTip, D.hr(NOSE_LEATHER), 0, D.HEAD_AXES)
  const up = hdir([0, 1, 0])
  const nostrils: Part[] = []
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, D.noseC, hdir(norm([NOSTRIL_AT[0], NOSTRIL_AT[1], NOSTRIL_AT[2] * side])))
    const along = norm(tangent(add(mul(up, -0.7), [0, 0, side], 1), n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.002), mul(NOSTRIL_HEAD, HK), 0, [along, across, n]))
    nostrils.push(ellipsoid('nostril', add(add(p, along, 0.013 * HK), n, 0.002), mul(NOSTRIL_TAIL, HK), 0, [along, across, n]))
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

  const backN: [number, number] = [Math.sin(JAW.back), Math.cos(JAW.back)]
  /** how far (head-local) under the mouth's surface, and in front of the back face */
  const jawDepths = (p: V3): [number, number] => {
    const l = hlocal(p)
    return [slitY(l[0]) - l[1], (l[0] - hinge[0]) * backN[0] + (l[1] - hinge[1]) * backN[1]]
  }
  /** the lower jaw's region (signed world distance, < 0 inside) */
  const jawRegion = (p: V3) => {
    const [under, front] = jawDepths(p)
    const l = hlocal(p)
    return Math.max(-under, -front, JAW.floor - l[1]) * HK
  }
  const filletAt = (p: V3) => JAW.fillet * smooth(M.corner - 0.012, M.corner + 0.01, hlocal(p)[0])
  const tongue = ellipsoid('tongue', hat([M.front - TONGUE.back, M.low - TONGUE.down, 0]), D.hr([TONGUE.r[0] * D.S.muzzle, TONGUE.r[1], TONGUE.r[2]]), 0, D.HEAD_AXES)
  /** the head and body: the carved field with the lower jaw cut away (its cut face is the palate) */
  const head = (base: Field): Field => {
    const w = whole(base)
    return (x, y, z) => {
      const d = w(x, y, z)
      if (!nearHead(x, y, z)) return d
      const p: V3 = [x, y, z]
      return -smin(-d, jawRegion(p), filletAt(p))
    }
  }
  /** the lower jaw alone: the carved field inside the jaw's region, with the tongue on its floor */
  const jaw = (base: Field): Field => {
    const w = whole(base)
    return (x, y, z) => {
      const d = w(x, y, z)
      const p: V3 = [x, y, z]
      const j = -smin(-d, -jawRegion(p), filletAt(p))
      return Math.min(j, Math.max(tongue.dist(x, y, z), d + 0.012))
    }
  }

  // the mouth's line: along the left side from the corner to the end of the low run, round the front, back along the
  // right; each point where the mouth's surface meets the skin
  const rough: V3[] = []
  const SIDE_STEPS = 16
  const sideLine = (side: number) => {
    const out: V3[] = []
    for (let i = 0; i <= SIDE_STEPS; i++) {
      const x = M.corner + ((M.flat + 0.06 - M.corner) * i) / SIDE_STEPS
      out.push(hitSurface(f, hat([x, slitY(x), 0]), [0, 0, side], 0.6).p)
    }
    return out
  }
  rough.push(...sideLine(1))
  const FRONT_STEPS = 16
  for (let j = 1; j < FRONT_STEPS; j++) {
    const th = (Math.PI / 2) * (1 - (2 * j) / FRONT_STEPS)
    rough.push(hitSurface(f, hat([M.flat + 0.06, M.low, 0]), hdir([Math.cos(th), 0, Math.sin(th)]), 0.6).p)
  }
  rough.push(...sideLine(-1).reverse())
  const cum = [0]
  for (let i = 1; i < rough.length; i++) cum.push(cum[i - 1]! + len(sub(rough[i]!, rough[i - 1]!)))
  const total = cum[cum.length - 1]!
  let line: V3[] = []
  for (let i = 0, j = 0; i <= MOUTH_STEPS; i++) {
    const s = (i / MOUTH_STEPS) * total
    while (j < rough.length - 2 && cum[j + 1]! < s) j++
    const k = (s - cum[j]!) / (cum[j + 1]! - cum[j]! || 1)
    line.push(add(mul(rough[j]!, 1 - k), rough[j + 1]!, k))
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
  const mouthR = Math.max(...line.map((q) => len(sub(q, mouthC)))) + 0.05
  /** the mouth's ink line at p: the offset to the nearest point of the line along the surface, and its taper */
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
      const fade = 0.004 * (1 - smooth(0, 0.05, Math.min(u, 1 - u)))
      best = [t[0], t[1], t[2], MOUTH_LINE + fade]
    }
    return best
  }

  /** The face's ink at a vertex of the head's mesh (`jawMesh` false) or the jaw's: on the cut faces the mouth's inside,
   * paler at the lips and darker back toward the throat; the tongue; the nose's leather and the nostrils; the ear
   * holes. */
  const inkAt = (p: V3, jawMesh: boolean) => {
    if (!nearHead(...p)) return 1
    const w = wholeF(...p)
    const [under] = jawDepths(p)
    if (w < -0.003 && Math.abs(jawRegion(p)) < 0.01 && Math.abs(under) * HK < 0.01) {
      if (jawMesh && tongue.dist(...p) < 0.004) return INK.tongue
      if (w > -LIP_RIM) return INK.lip
      const l = hlocal(p)
      const back = smooth(M.front - 0.03, hinge[0] + 0.03, l[0])
      return INK.front + (INK.back - INK.front) * back ** 1.2
    }
    if (jawMesh && w < -0.004 && tongue.dist(...p) < 0.004) return INK.tongue
    const pd = dist3(...p, nose.bc) < nose.br + 0.04 ? nose.dist(...p) : 1
    let ink = Math.max(NOSE_INK.floor, (pd - NOSE_INK.at) * NOSE_INK.slope - 0.006)
    let o = 1
    for (const q of nostrils) if (dist3(...p, q.bc) < q.br + 0.03) o = Math.min(o, q.dist(...p))
    if (o < 0.03) ink = Math.min(ink, Math.max(-0.035, o * 2 - 0.004 - 2 * Math.max(0, -f(...p))))
    for (const e of earHoles) {
      const de = dist3(...p, e)
      // (one dark band only: interpolated from the skin's value it then crosses no coloured band, the nose's)
      if (de < EAR_HOLE.r * HK) ink = Math.min(ink, -0.005)
    }
    return ink < 0.01 ? ink : 1
  }
  /** a baked darkening deep in the nostrils */
  const shadeAt = (p: V3) => {
    let o = 1
    for (const q of nostrils) if (dist3(...p, q.bc) < q.br + 0.03) o = Math.min(o, q.dist(...p))
    if (o > 0.01) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / 0.01))
    return 1 - 0.45 * k * k * (3 - 2 * k)
  }
  /** on the lips' or the jaw's cut rim, the nose (pinned when simplifying) */
  const rim = (p: V3) => nearHead(...p) && ((Math.abs(jawRegion(p)) < 0.012 && wholeF(...p) > -0.02) || dist3(...p, nose.bc) < nose.br + 0.012)

  /** the jaw bone's share at a rest-pose point of the body's throat: none above the mouth's surface */
  const throatWeight = (p: V3) => {
    if (!nearHead(...p)) return 0
    const [under, front] = jawDepths(p)
    return smooth(-THROAT.len, 0, front * HK) * smooth(0, THROAT.depth, under * HK)
  }
  /** the jaw bone's share at a rest-pose point of the lower jaw */
  const jawWeight = (p: V3) => {
    const [under, front] = jawDepths(p)
    return Math.max(smooth(0, JAW.bend, front * HK), smooth(0, THROAT.depth, under * HK))
  }
  /** the box the lower jaw lies in (world) */
  const jawBox = (): { min: V3; max: V3 } => {
    const corners: V3[] = []
    for (const x of [hinge[0] - 0.12, M.front + 0.1]) for (const y of [JAW.floor - 0.03, M.cornerY + 0.05]) for (const z of [-0.26, 0.26]) corners.push(hat([x, y, z]))
    return { min: [0, 1, 2].map((a) => Math.min(...corners.map((c) => c[a]!))) as V3, max: [0, 1, 2].map((a) => Math.max(...corners.map((c) => c[a]!))) as V3 }
  }
  // the front of the mouth (between the lips): the bite point
  const bite = hat([M.front - 0.02, M.low, 0])
  return { eyes, whole, head, jaw, inkAt, lineAt, shadeAt, rim, throatWeight, jawWeight, jawBox, bite, hinge: hat([hinge[0], hinge[1], 0]), nearHead }
}

// ── teeth ───────────────────────────────────────────────────────────────────
/** A tooth (head-local, unstretched x): from its root (buried in its jaw) through a bend to its tip, its root radius,
 * which jaw. Small conical canines and incisors, all inboard of the lips: shut, the pads hide them. */
interface ToothSpec {
  root: V3
  bend: V3
  tip: V3
  r: number
  lower: boolean
}
const TEETH: ToothSpec[] = [
  { root: [0.19, -0.08, 0.026], bend: [0.193, -0.095, 0.026], tip: [0.196, -0.114, 0.024], r: 0.0072, lower: false },
  { root: [0.198, -0.14, 0.021], bend: [0.2, -0.124, 0.021], tip: [0.198, -0.106, 0.021], r: 0.0064, lower: true },
  { root: [0.212, -0.084, 0.009], bend: [0.214, -0.097, 0.009], tip: [0.216, -0.11, 0.009], r: 0.004, lower: false },
  { root: [0.205, -0.138, 0.009], bend: [0.206, -0.125, 0.009], tip: [0.206, -0.111, 0.009], r: 0.0038, lower: true },
]
const TOOTH_SIDES = 7
const TOOTH_RINGS = 5

function teethGeometry(D: Design): THREE.BufferGeometry {
  const pos: number[] = []
  const idx: number[] = []
  const bone: number[] = []
  for (const t of TEETH)
    for (const side of [1, -1]) {
      const place = (q: V3): V3 => D.hat([q[0], q[1], q[2] * side])
      const p0 = place(t.root)
      const p1 = place(t.bend)
      const p2 = place(t.tip)
      const rad = t.r * D.HK
      const at = (u: number): V3 => add(add(mul(p0, (1 - u) ** 2), p1, 2 * u * (1 - u)), p2, u * u)
      const base = pos.length / 3
      for (let i = 0; i <= TOOTH_RINGS; i++) {
        const u = i / TOOTH_RINGS
        const c = at(u)
        const d = norm(sub(at(Math.min(1, u + 0.02)), at(Math.max(0, u - 0.02))))
        const a = norm(cross(d, Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]))
        const b = cross(d, a)
        const r = i === TOOTH_RINGS ? 0 : rad * (1 - u ** 1.6 * 0.85)
        for (let s = 0; s < TOOTH_SIDES; s++) {
          const th = (2 * Math.PI * s) / TOOTH_SIDES
          pos.push(...add(add(c, a, Math.cos(th) * r), b, Math.sin(th) * r))
          bone.push(t.lower ? JAW_BONE : HEAD_BONE)
        }
      }
      for (let i = 0; i < TOOTH_RINGS; i++)
        for (let s = 0; s < TOOTH_SIDES; s++) {
          const a0 = base + i * TOOTH_SIDES + s
          const a1 = base + i * TOOTH_SIDES + ((s + 1) % TOOTH_SIDES)
          idx.push(a0, a1, a1 + TOOTH_SIDES, a0, a1 + TOOTH_SIDES, a0 + TOOTH_SIDES)
        }
    }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bone.flatMap((b) => [b, 0, 0, 0]), 4))
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(bone.flatMap(() => [1, 0, 0, 0]), 4))
  return geo
}

// ── flaps and whiskers ──────────────────────────────────────────────────────
/** the share of sampled outline flaps kept per bone (BONES order), × the shape's fluff: a sparse fringe along the back
 * and the hind end; none on the head, jaw or flippers */
const FLAP_KEEP = [0.08, 0.08, 0.1, 0, 0, 0.08, 0.06, 0, 0, 0, 0, 0, 0]
const FLUFF: Record<FocaShape, number> = { A: 0.6, B: 3 }
/** the pup's head gets a little fringe too (its crown and cheeks' outline) */
const HEAD_FLUFF: Record<FocaShape, number> = { A: 0, B: 0.18 }

function bodyFlaps(D: Design, shape: FocaShape, body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, color: Record<Region, Rgb>, avoid: { p: V3; r: number }[]): Flap[][] {
  const toward = norm([-1, 0.1, 0])
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => dist3(...p, a.p) < a.r)) return null
      const r = regionAt(tiles, p)
      if (r === 'claw' || r === 'palm' || r === 'tip' || r === 'band1' || r === 'band2') return null
      const w = weights(p)
      const b = dominant(w)
      if (w[b]! < 0.95) return null
      // the head: only its crown and the cheeks behind the eyes
      if (b === HEAD_BONE) {
        const l = D.hlocal(p)
        if (l[0] > 0.02 || l[1] < -0.06) return null
        return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < HEAD_FLUFF[shape] ? color[r] : null
      }
      // none on the belly's underside where it lies on the ground
      if (p[1] < 0.12) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! * FLUFF[shape] ? color[r] : null
    },
    () => toward,
    19,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) out[dominant(weights(f.p))]!.push(f)
  return out
}

/** The whiskers: thin pale paper cards fanned from each whisker pad, back and out, a little down, on the head bone. */
function whiskers(D: Design, f: Field): Flap[] {
  const out: Flap[] = []
  const rand = seeded(41)
  const COUNT = 7
  for (const side of [1, -1]) {
    const c = D.hat([PAD.c[0], PAD.c[1], PAD.c[2] * side])
    for (let i = 0; i < COUNT; i++) {
      const u = i / (COUNT - 1)
      // rooted over the pad's outer face, in rows from its top front to its lower back
      const ray = norm(D.hdir([0.45 - 0.35 * u, 0.35 - 0.75 * u, side * 0.85]))
      const { p, n } = hitSurface(f, c, ray, 0.5)
      // along the face toward the back, fanned from up to down, lifted off the pad
      const dir = norm(D.hdir([-1, 0.55 - 1.1 * u, 0]))
      out.push({ p: add(p, n, -0.003), n, dir, lift: 0.5 + 0.2 * rand(), color: [0xf6, 0xf0, 0xe2], scale: 0.85 + 0.3 * rand() })
    }
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Foca {
  /** the whole body but the lower jaw, skinned to BONES; it carries `ink`, `inkLine`, `shade` and `planeBias` */
  body: THREE.BufferGeometry
  /** the lower jaw, a solid of its own (the same paper) */
  jaw: THREE.BufferGeometry
  teeth: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  eyeScale: number
  flaps: Flap[][]
  /** the whiskers (on the head bone) */
  whiskers: Flap[]
  pivots: V3[]
  /** the body's middle (the root's pitch and roll turn about it) */
  centre: V3
  /** the front of the mouth (rest pose): the bite point; the muzzle's forward and the head's up (rest pose) */
  bite: V3
  muzzle: V3
  headUp: V3
  /** the eat clip's lunge, solved by forward kinematics: the chest's dip, the neck's bend and the head's nod that bring
   * the mouth to the fish on the grass with the muzzle pointing down and forward */
  reach: { chest: number; neck: number; nod: number }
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
  min[2] = Math.max(min[2]!, -0.75)
  max[2] = Math.min(max[2]!, 0.75)
  return { min, max }
}

/** the muzzle's tiles prefer the forward plane where it faces up the head */
const FACE_BIAS = 0.6

/** rotate p about c by angle a in the x–y plane */
const turnZ = (p: V3, c: V3, a: number): V3 => {
  const co = Math.cos(a)
  const si = Math.sin(a)
  const dx = p[0] - c[0]
  const dy = p[1] - c[1]
  return [c[0] + dx * co - dy * si, c[1] + dx * si + dy * co, p[2]]
}
/** the eat clip: the muzzle points this far down from level at the bite (rad), the fish's top */
export const REACH = { muzzle: -0.75 }
export const FISH_TOP = 0.05

/** `variant`: the shape × colours pairing (AA, AB, AC, BA, BB, BC). `simplify`: null keeps the mesher's full grid. */
export function buildFoca(variant: FocaVariant, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Foca {
  const D = design(shapeOf(variant))
  const P = paletteOf(variant)
  const eyeScale = D.S.eye * D.HK
  const torso = torsoPart(D)
  const neck = neckPart(D)
  const head = headParts(D)
  const core = [torso, neck, ...head]
  const fores = [forePart(D, 1), forePart(D, -1)]
  const hinds = [hindPart(D, 1), hindPart(D, -1)]
  const flipParts = [...fores.map((f) => f.part), ...hinds.map((h) => h.part)]
  const claws = fores.flatMap((f) => f.claws)
  const parts = [...core, ...flipParts, ...claws]
  const plain = focaField(core, flipParts, claws)
  const F = face(D, plain, eyeScale)
  const f = F.head(plain)
  const b = bounds(parts, 0.04)
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  const weights = skinner(D, parts, fores, F.throatWeight)
  // the lower jaw: its own solid, on the body's grid (closed, the two meet flush along the cut)
  const jb = F.jawBox()
  const jmin = [0, 1, 2].map((a) => b.min[a]! + Math.floor((jb.min[a]! - b.min[a]!) / MESH_H) * MESH_H) as V3
  const jaw = surfaceNets(F.jaw(plain), jmin, jb.max, MESH_H)
  const jawWeights = skinner(D, parts, fores, F.jawWeight)
  const meshes = [body, jaw]
  const locks: Uint8Array[] = []
  for (const [gi, g] of meshes.entries()) {
    const pos = g.attributes.position as THREE.BufferAttribute
    const nrm = g.attributes.normal as THREE.BufferAttribute
    const ink = new Float32Array(pos.count)
    const inkLine = new Float32Array(pos.count * 4)
    const shade = new Float32Array(pos.count)
    const bias = new Float32Array(pos.count * 3)
    const lock = new Uint8Array(pos.count)
    for (let i = 0; i < pos.count; i++) {
      const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      ink[i] = F.inkAt(p, gi === 1)
      inkLine.set(F.lineAt(p), i * 4)
      shade[i] = F.shadeAt(p)
      const w = (gi === 0 ? weights : jawWeights)(p)
      const n: V3 = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]
      const l = D.hlocal(p)
      const upH = dot(n, D.HEAD_AXES[1])
      const faceB = FACE_BIAS * (w[HEAD_BONE]! + w[JAW_BONE]!) * smooth(0.02, 0.12, l[0]) * smooth(-0.35, 0.05, upH)
      bias[i * 3] = faceB
      bias[i * 3 + 2] = 0.7 * faceB + 0.25 * w[NECK_BONE]!
      const line = inkLine.subarray(i * 4, i * 4 + 3)
      lock[i] = F.rim(p) || Math.hypot(line[0]!, line[1]!, line[2]!) < 0.012 ? 1 : 0
    }
    g.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
    g.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
    g.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
    g.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
    addSkin(g, gi === 0 ? weights : jawWeights)
    locks.push(lock)
  }
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const pads = head.filter((q) => q.name === 'pad')
  const ctx: PaintCtx = { P, spots: P.spots ? placeSpots(D, plain) : [], pads, fores }
  const tiles = paint(D, ctx, parts, b.min, dims)
  const outBody = simplify ? simplifyMesh(body, simplify, locks[0]!) : body
  const outJaw = simplify ? simplifyMesh(jaw, simplify, locks[1]!) : jaw
  const avoid = [...F.eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), { p: F.bite, r: 0.12 * D.HK }]
  const flaps = bodyFlaps(D, shapeOf(variant), outBody, tiles, flapSettings, weights, P.colors, avoid)
  const pivots: V3[] = [
    [0, 0, 0],
    D.spineAt(0.55),
    D.neck0,
    D.hat([-0.1, -0.02, 0]),
    F.hinge,
    D.spineAt(0.55),
    D.spineAt(0.12),
    fores[0]!.pts[0]!,
    fores[1]!.pts[0]!,
    fores[0]!.pts[D.S.fore.wrist]!,
    fores[1]!.pts[D.S.fore.wrist]!,
    hinds[0]!.pts[0]!,
    hinds[1]!.pts[0]!,
  ]
  // the eat clip's lunge: the neck's bend u (the chest dipping `dip` × u with it) that brings the bite point to the
  // fish's top, the head nodded so the muzzle points REACH.muzzle from level (a few rounds: the nod depends on u)
  let nod = 0
  let u = 0
  for (let round = 0; round < 6; round++) {
    const at = (k: number) => turnZ(turnZ(turnZ(F.bite, pivots[HEAD_BONE]!, nod), pivots[NECK_BONE]!, k), pivots[CHEST_BONE]!, k * D.S.dip)
    let lo = -1.4
    let hi = 0.4
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2
      if (at(mid)[1] < FISH_TOP + 0.01) lo = mid
      else hi = mid
    }
    u = (lo + hi) / 2
    nod = REACH.muzzle - D.S.pitch - u * (1 + D.S.dip)
  }
  return {
    body: outBody,
    jaw: outJaw,
    teeth: teethGeometry(D),
    tiles,
    eyes: F.eyes,
    eyeScale,
    flaps,
    whiskers: whiskers(D, plain),
    pivots,
    centre: D.S.centre,
    bite: F.bite,
    muzzle: D.hdir([1, 0, 0]),
    headUp: D.hdir([0, 1, 0]),
    reach: { chest: u * D.S.dip, neck: u, nod },
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface FocaPose {
  /** whole-body bob and lift (world) and breath (a swell about the ground); pitch (+ = nose up), roll (+ = toward the
   * seal's left) and twist (rad) about the body's middle */
  bob: number
  breath: number
  pitch: number
  roll: number
  twist: number
  /** the front half (+ = the chest up) and the back half (+ = the hind end down, so with the chest down the middle
   * humps), the hind end's lift (+ = up) and swing */
  chest: number
  hips: number
  tail: number
  tailYaw: number
  /** neck raise, head nod (rad, + = up), head turn (+ = toward the seal's left) and tilt */
  neck: number
  neckYaw: number
  nod: number
  headYaw: number
  headRoll: number
  /** the jaw's opening (rad) */
  jaw: number
  /** per fore flipper [left, right]: swing (+ = forward and up), lift out from the flank (+ = out), the hand's bend
   * (+ = up) */
  foreSwing: [number, number]
  foreOut: [number, number]
  hand: [number, number]
  /** the hind flippers: spread apart (+ = open the fan) and lift (+ = up) */
  hindSpread: number
  hindLift: number
}

export const FROZEN: FocaPose = {
  bob: 0,
  breath: 1,
  pitch: 0,
  roll: 0,
  twist: 0,
  chest: 0,
  hips: 0,
  tail: 0,
  tailYaw: 0,
  neck: 0,
  neckYaw: 0,
  nod: 0,
  headYaw: 0,
  headRoll: 0,
  jaw: 0,
  foreSwing: [0, 0],
  foreOut: [0, 0],
  hand: [0, 0],
  hindSpread: 0,
  hindLift: 0,
}

/** How much of each motion (1 = as designed, 0 = still) and the rate (× the clip's). */
export interface FocaAmount {
  body: number
  head: number
  jaw: number
  flippers: number
  tail: number
  rate: number
}
export const FOCA_AMOUNT: FocaAmount = { body: 1, head: 1, jaw: 1, flippers: 1, tail: 1, rate: 1 }

/** The blinks: every 3–4 s at uneven gaps with the odd double blink. */
const BLINKS = [2.2, 5.1, 8.3, 8.62, 11.9]
const BLINK_PERIOD = 14.6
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
const breathOf = (t: number) => Math.sin((2 * Math.PI * t) / 3.6)

/** one galumph (s) */
const GALUMPH = 1.15
/**
 * The galumph, a seal's walk on land: the fore flippers reach and pull, the chest lifts and drops forward, then the
 * middle humps up like an inchworm as the hind end is drawn after it, the head riding level against the body's rock.
 */
export function walkPose(t: number, headYaw = 0, a: FocaAmount = FOCA_AMOUNT): FocaPose {
  const u = (((t * a.rate) / GALUMPH) % 1 + 1) % 1
  // the chest's lift (the pull), the hump (the hind end drawn up), the fore flippers' stroke
  const lift = keyed(
    [
      [0, 0],
      [0.25, 1],
      [0.45, 0.2],
      [0.55, 0],
      [1, 0],
    ],
    u,
  )
  const hump = keyed(
    [
      [0, 0],
      [0.35, 0],
      [0.6, 1],
      [0.85, 0.15],
      [1, 0],
    ],
    u,
  )
  const stroke = Math.sin(2 * Math.PI * (u - 0.12))
  const fs = 0.18 * stroke - 0.08
  const fo = 0.3 * Math.max(0, stroke)
  const fh = 0.35 * Math.max(0, stroke)
  const breath = breathOf(t)
  return {
    ...FROZEN,
    bob: a.body * (0.05 * hump + 0.015 * lift),
    breath: 1 + 0.006 * breath,
    chest: a.body * (0.16 * lift - 0.1 * hump),
    hips: a.body * 0.12 * hump,
    tail: a.tail * (0.12 * hump - 0.05 * lift),
    neck: a.head * (-0.1 * lift + 0.06 * hump),
    nod: a.head * (-0.06 * lift + 0.04 * hump),
    headYaw: headYaw + a.head * 0.04 * Math.sin(2 * Math.PI * u),
    // (lying, the flippers rest back along the flanks: a forward swing would take them into the ground, so they reach
    // out and a little forward, the hands lifted, and pull back)
    foreSwing: [a.flippers * fs, a.flippers * fs],
    foreOut: [a.flippers * fo, a.flippers * fo],
    hand: [a.flippers * fh, a.flippers * fh],
    hindSpread: a.tail * 0.08 * hump,
    hindLift: a.tail * 0.1 * hump,
  }
}

/** one idle loop (s) */
const IDLE = 10
/**
 * Lying about: the head turning to look round and back, a breath swelling the body, the left fore flipper scratching
 * its flank and belly (a few quick strokes, tipped onto its right side), a lazy roll onto its left side and back, the hind flippers fanning.
 */
export function idlePose(t: number, headYaw = 0, a: FocaAmount = FOCA_AMOUNT): FocaPose {
  const u = (((t * a.rate) % IDLE) + IDLE) % IDLE
  const look = keyed(
    [
      [0, 0],
      [0.6, 0.45],
      [2.2, 0.45],
      [2.8, -0.3],
      [4.2, -0.3],
      [4.8, 0],
    ],
    u,
  )
  const up = keyed(
    [
      [0, 0],
      [0.6, 0.12],
      [2.2, 0.12],
      [2.8, 0.05],
      [4.8, 0],
    ],
    u,
  )
  // the scratch: the left flipper lifts off the flank (5–7.2 s) and strokes it and the belly's edge four times
  const reach = keyed(
    [
      [5, 0],
      [5.4, 1],
      [6.8, 1],
      [7.2, 0],
    ],
    u,
  )
  const strokes = reach * Math.sin(2 * Math.PI * 3 * (u - 5.4)) * smooth(5.3, 5.5, u)
  // the lazy roll onto the right side and back (7–10 s)
  const roll = keyed(
    [
      [7, 0],
      [8, 1],
      [9.1, 1],
      [10, 0],
    ],
    u,
  )
  const breath = breathOf(t)
  return {
    ...FROZEN,
    bob: a.body * 0.004 * breath,
    breath: 1 + a.body * 0.012 * breath,
    // (the scratch tips it a little onto its right side, the left flank and the belly's edge turned up)
    roll: a.body * (0.3 * roll - 0.2 * reach),
    chest: a.body * (0.03 * up + 0.04 * roll),
    neck: a.head * (0.1 * up - 0.06 * roll),
    nod: a.head * (0.06 * up + 0.1 * roll),
    headYaw: headYaw + a.head * look,
    headRoll: a.head * -0.25 * roll,
    // the left flipper (under, as it rolls) folds in against the flank; the right one lifts with the roll
    foreSwing: [a.flippers * (0.3 * reach + 0.12 * strokes - 0.15 * roll), a.flippers * (0.1 * roll - 0.1 * reach)],
    foreOut: [a.flippers * (0.45 * reach - 0.3 * reach * Math.abs(strokes) - 0.25 * roll), a.flippers * (0.2 * roll - 0.15 * reach)],
    hand: [a.flippers * 0.5 * reach, 0],
    tail: a.tail * (0.06 + 0.05 * Math.sin((2 * Math.PI * u) / 2.5)),
    hindSpread: a.tail * (0.06 + 0.08 * Math.max(0, Math.sin((2 * Math.PI * u) / 5))),
    hindLift: a.tail * 0.06 * roll,
  }
}

/** the eat clip (s): eyeing the fish, the lunge, the catch, the lift, the toss, the swallow, back */
export const EAT = 5.2
/** the fish through the catch (clip time, s): bitten, held, tossed and turned head first, slid in */
export const FISH = { bite: 1.25, toss: [2.35, 2.75] as [number, number], slide: [2.75, 3.2] as [number, number] }
const JAW_OPEN = { lunge: 0.62, hold: 0.1, toss: 0.6 }

/**
 * Eating a paper fish lying on the grass: the seal eyes it (head cocked), lunges down and forward with the mouth wide
 * open (–1.25 s), snaps shut on it crosswise, lifts its head high (–2.3 s), tosses it up with the mouth open and
 * catches it head first, swallows it in two gulps (the neck pulsing) and settles. The fish is the stage's (see fishAt);
 * the lunge's reach is solved by forward kinematics at build (`reach`).
 */
export function eatPose(t: number, headYaw = 0, a: FocaAmount = FOCA_AMOUNT, reach: Foca['reach'] = { chest: -0.2, neck: -0.6, nod: -0.4 }): FocaPose {
  const u = (((t * a.rate) % EAT) + EAT) % EAT
  const lunge = keyed(
    [
      [0, 0],
      [0.55, -0.12],
      [0.8, -0.12],
      [1.2, 1],
      [1.45, 1],
      [2.0, -0.25],
      [3.6, -0.25],
      [4.4, 0],
    ],
    u,
  )
  const down = Math.max(0, lunge)
  const raise = Math.max(0, -lunge) / 0.25
  const open = keyed(
    [
      [0.75, 0],
      [1.05, 1],
      [1.22, 1],
      [1.3, 0],
    ],
    u,
  )
  const hold = smooth(1.25, 1.3, u) * (1 - smooth(2.3, 2.38, u))
  const toss = keyed(
    [
      [2.3, 0],
      [2.42, 1],
      [2.8, 1],
      [2.95, 0],
    ],
    u,
  )
  // the toss's flick: the head jerks up as the fish leaves, then follows it down
  const flick = keyed(
    [
      [2.25, 0],
      [2.4, 1],
      [2.6, 0.3],
      [2.8, -0.4],
      [3.0, 0],
    ],
    u,
  )
  const gulp = smooth(3.0, 3.1, u) * (1 - smooth(3.7, 3.9, u)) * Math.max(0, Math.sin(2 * Math.PI * 2.5 * (u - 3.0)))
  const breath = breathOf(t)
  const chestV = a.body * (reach.chest * down + 0.08 * raise)
  return {
    ...FROZEN,
    bob: a.body * 0.004 * breath,
    breath: 1 + a.body * 0.01 * breath,
    chest: chestV,
    neck: a.head * (reach.neck * down + 0.3 * raise + 0.08 * flick + 0.04 * gulp),
    nod: a.head * (reach.nod * down + 0.28 * raise + 0.25 * flick - 0.06 * gulp),
    headYaw: headYaw * (1 - Math.min(1, down + raise)) + a.head * 0.15 * keyed([[0.1, 0], [0.4, 1], [0.8, 0]], u),
    headRoll: a.head * 0.18 * keyed([[0.1, 0], [0.4, 1], [0.8, 0]], u),
    jaw: a.jaw * (JAW_OPEN.lunge * open + JAW_OPEN.hold * hold + JAW_OPEN.toss * toss + 0.12 * gulp),
    // the fore flippers held as they lie while the chest dips (planted, not swung into the ground)
    foreSwing: [-chestV, -chestV],
    foreOut: [a.flippers * 0.1 * down, a.flippers * 0.1 * down],
    tail: a.tail * (0.1 * down + 0.08 * raise),
    hindSpread: a.tail * 0.1 * raise,
  }
}

/** The fish at time t of the eat clip: shown (until swallowed), held (from the bite), and how far through the toss and
 * the slide. */
export function fishAt(t: number, rate = 1): { shown: boolean; held: boolean; toss: number; slide: number } {
  const u = (((t * rate) % EAT) + EAT) % EAT
  return { shown: u < FISH.slide[1], held: u >= FISH.bite, toss: smooth(FISH.toss[0], FISH.toss[1], u), slide: smooth(FISH.slide[0], FISH.slide[1], u) }
}

/** one bark (s) */
const BARK = 4
/**
 * The bark and clap: the head raised high, three barks (the mouth thrown open, the head jerking with each), then the
 * flippers: it rolls onto its left side, the belly turned up, and the right fore flipper lifts and slaps the belly three
 * times. Then it settles.
 */
export function barkPose(t: number, headYaw = 0, a: FocaAmount = FOCA_AMOUNT): FocaPose {
  const u = (((t * a.rate) % BARK) + BARK) % BARK
  const high = keyed(
    [
      [0, 0],
      [0.4, 1],
      [3.3, 1],
      [3.8, 0],
    ],
    u,
  )
  let bark = 0
  for (const at of [0.55, 0.95, 1.35]) {
    const x = u - at
    if (x < 0 || x > 0.32) continue
    bark = Math.max(bark, x < 0.08 ? smooth(0, 0.08, x) : 1 - smooth(0.12, 0.32, x))
  }
  const arms = keyed(
    [
      [1.5, 0],
      [1.8, 1],
      [3.0, 1],
      [3.4, 0],
    ],
    u,
  )
  let clap = 0
  for (const at of [1.85, 2.2, 2.55]) {
    const x = u - at
    if (x < 0 || x > 0.35) continue
    clap = Math.max(clap, Math.sin((Math.PI * x) / 0.35))
  }
  // the flippers come in to meet: apart between claps
  const apart = arms * (1 - clap)
  // lying: the roll onto the left side (the right flipper on top), the flipper lifted out and slapped down
  const roll = arms
  return {
    ...FROZEN,
    breath: 1 + 0.01 * breathOf(t),
    roll: a.body * 0.55 * roll,
    chest: a.body * (0.1 * high + 0.04 * bark),
    neck: a.head * (0.3 * high + 0.06 * bark - 0.12 * roll),
    nod: a.head * (0.4 * high + 0.12 * bark - 0.05 * roll),
    headYaw: headYaw * (1 - high),
    headRoll: a.head * -0.35 * roll,
    jaw: a.jaw * 0.55 * bark,
    foreSwing: [a.flippers * -0.2 * roll, a.flippers * (0.5 * arms - 0.25 * clap)],
    foreOut: [a.flippers * -0.2 * roll, a.flippers * (1.35 * apart - 0.1 * clap)],
    hand: [0, a.flippers * 0.4 * apart],
    tail: a.tail * (0.12 * high + 0.08 * clap),
    hindSpread: a.tail * 0.12 * clap,
  }
}

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: FocaPose, model: Pick<Foca, 'centre'>) {
  const [root, chest, neck, head, jaw, hips, tail] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  // pitched and rolled about the body's middle
  const c = model.centre
  root.rotation.set(pose.roll, pose.twist, pose.pitch, 'YXZ')
  root.updateMatrix()
  const m = new THREE.Vector3(...c).applyEuler(root.rotation)
  root.position.set(c[0] - m.x, c[1] - m.y + pose.bob, c[2] - m.z)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  chest.rotation.set(0, 0, pose.chest)
  hips.rotation.set(0, 0, pose.hips)
  tail.rotation.set(0, pose.tailYaw, pose.tail)
  neck.rotation.set(0, -pose.neckYaw, pose.neck, 'YZX')
  head.rotation.set(pose.headRoll, -pose.headYaw, pose.nod, 'YZX')
  jaw.rotation.set(0, 0, -pose.jaw)
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? 1 : -1
    // about z swings the flipper forward and up, about x lifts it out from the flank
    bones[FORE_UP + i]!.rotation.set(-side * pose.foreOut[i]!, 0, pose.foreSwing[i]!, 'XZY')
    bones[FORE_LO + i]!.rotation.set(0, 0, pose.hand[i]!)
    bones[HIND_BONE + i]!.rotation.set(0, side * pose.hindSpread, pose.hindLift)
  }
}
