// PROTOTYPE — el loro as a guacamaya de fiesta: a scarlet macaw in alebrije colours on the red-crowned amazon's build
// (Amazona viridigenalis, the loro tamaulipeco whose flocks roost in Monterrey's parks), a piñata garden bird built
// procedurally once, standing, then posed by bones.
// Started from the gallina's recipe (../gallina/gallina.ts: hinged wing pieces, the flap clip, the leg IK).
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a stocky egg body tipped ~50° up (a perching parrot), a
//             deep round breast, a short thick neck under a nape mass (the back line runs from the crown into the
//             folded wings with no step), a big round head with full cheeks, a long pointed streamer tail held flat
//             and short thick legs with zygodactyl feet (two toes forward, two back, a little pigeon-toed) standing
//             under the body's mass. Loro space: +x forward (the bill), +y up (the ground is y = 0), +z the bird's left.
//   bill    — two solids meshed on their own (the tortuga's way, not carved): the upper mandible (a tube arcing down
//             into the hook, cut flat along the gape, its underside the dark palate) on the head bone, and the short
//             scoop of the lower mandible (its top hollowed, a round tongue seated in it) on the jaw bone, hinged at the
//             gape's corner so it drops as a V; behind them a dark pocket carved into the face (the mouth's inside).
//             The cere and nostrils are carved and inked at the bill's root.
//   shape   — SHAPE: the amazon's head and bill, a long streamer tail, long wings, a bare white face patch.
//   colours — COLORS: scarlet, a magenta nape, yellow coverts, blue flight feathers tipped turquoise; every marking is
//             laid on a part's own frame (head-local lines, the neck's axis, the torso's axis, the leg's rows, the wing's
//             own span and chord), never on absolute coordinates.
//   skin    — 16 bones (root, body, two neck bones, head, jaw, two unused wing bones, tail, thigh, shank and foot per
//             leg, the nape ruff) weighted by nearness to each group of parts.
//   wings   — rigid hinged pieces meshed on their own (the gallo's arm + hand: wingPieces / wingRig), folded onto the
//             flank at rest along the tipped body, opened and beaten by the flap clip (red speculum, blue tips).
//   flaps   — tile-sized paper sheets at the silhouette only: the crown, the nape, the tail and the wing tips.
import * as THREE from 'three'
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'

/** Paper tile size — the fox's paper (the loro is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size: the eye sockets and the mouth pocket hold their shape at this. */
const MESH_H = 0.008
/** The bill's own mesher cell (× the head's scale): a small hard piece. */
const BILL_H = 0.0038
/** The body's simplification: half a cell, the normals weighed 3 (the vaca's); the bill thinned on its own. */
export interface LoroSimplify {
  body: SimplifySettings
  bill: SimplifySettings
}
export const MESH_SIMPLIFY: LoroSimplify = {
  body: { error: 0.004, weights: { normal: 3, planeBias: 4, shade: 4, ink: 3 } },
  bill: { error: 0.0012, weights: { normal: 2, ink: 4 } },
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
const tangent = (a: V3, n: V3) => sub(a, mul(n, dot(a, n)))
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
  /** its own extra angle (rad) below the tail's heading: the outer streamers droop */
  droop: number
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
  /** where the head is (the head and bill are drawn round HC in head units, see headPart) */
  headC: V3
  /** the bill's length (× the drawn UPPER/LOWER's) */
  bill: { len: number }
  /** the tail: its root, heading (rad below straight back) and feathers */
  tail: { root: V3; angle: number; feathers: TailFeather[]; tip: number }
  hip: [number, number]
  hock: [number, number]
  ankle: [number, number]
  legZ: { hip: number; hock: number; ankle: number }
  thighR: [number, number, number]
  shankR: [number, number]
  /** where the leg's feathered trousers end (y): a tile row's edge */
  cuffY: number
  /** the wing: the folded arm's root (x, y), the fold's tilt (rad: along the body), the open wing's root at the
   * shoulder, the arm's and hand's lengths and the chord */
  wing: { at: [number, number]; tilt: number; root: V3; arm: number; hand: number; chord: number; handFold: V3 }
  /** the eat clip's reach: the left foot raised to hold the fruit (forward, up, the toes' curl) and the head tucked down
   * to it (the body's pitch, the neck's bends, the nod; rad, down), found by forward kinematics so the open bill
   * meets the fruit */
  eat: { hold: Foot; tuck: { pitch: number; neck: [number, number]; nod: number } }
}

/** pigeon-toed zygodactyl toes: [angle out from straight forward (rad, + = toward the outside), length] */
const TOES: [number, number][] = [
  [0.14, 0.075],
  [-0.5, 0.068],
  [Math.PI - 0.55, 0.06],
  [Math.PI + 0.25, 0.052],
]

/** the head units' centre: the head and bill are drawn round it, then moved to SHAPE.headC */
const HC: V3 = [0.08, 0.625, 0]

// the guacamaya de fiesta: the amazon's photo proportions (a stocky egg tipped ~45°, a big round head ≈ 0.3 of the body,
// the bill ≈ 0.35 of the head) with a long pointed streamer tail held flatter, longer wings and a bare face patch
const SHAPE: Shape = {
  torso: { c: [-0.03, 0.32, 0], r: [0.21, 0.145, 0.15], tilt: 0.78 },
  breast: { c: [0.045, 0.34, 0], r: [0.13, 0.155, 0.14] },
  belly: { c: [-0.02, 0.23, 0], r: [0.12, 0.085, 0.13] },
  nape: { c: [-0.005, 0.55, 0], r: [0.095, 0.1, 0.098] },
  neck: [
    [0.03, 0.43, 0],
    [0.055, 0.51, 0],
    [0.072, 0.58, 0],
  ],
  neckR: [0.12, 0.104, 0.094],
  headC: [0.08, 0.635, 0],
  bill: { len: 1.05 },
  tail: {
    root: [-0.17, 0.245, 0],
    angle: 0.42,
    feathers: [
      { off: [0, 0], z: 0.012, len: 0.56, w: 0.03, point: 1, spread: 0.0, droop: 0 },
      { off: [0.01, -0.006], z: 0.034, len: 0.44, w: 0.028, point: 1, spread: 0.02, droop: 0.05 },
      { off: [0.02, -0.012], z: 0.052, len: 0.32, w: 0.026, point: 1, spread: 0.035, droop: 0.1 },
    ],
    tip: 0.7,
  },
  hip: [0.01, 0.21],
  hock: [-0.035, 0.12],
  ankle: [0.03, 0.04],
  legZ: { hip: 0.075, hock: 0.075, ankle: 0.068 },
  thighR: [0.05, 0.044, 0.026],
  shankR: [0.021, 0.019],
  cuffY: 0.1,
  wing: { at: [-0.14, 0.24], tilt: 0.8, root: [0.02, 0.46, 0.1], arm: 0.27, hand: 0.42, chord: 0.16, handFold: [-0.06, -0.03, -0.035] },
  eat: { hold: { dx: 0.14, dy: 0.25, curl: 0.7 }, tuck: { pitch: 0.14, neck: [0.45, 0.35], nod: 0.36 } },
}

// ── the head frame ──────────────────────────────────────────────────────────
/** loro space → head units (round HC) and back */
const toH = (s: Shape, p: V3): V3 => [HC[0] + p[0] - s.headC[0], HC[1] + p[1] - s.headC[1], HC[2] + p[2] - s.headC[2]]
const fromH = (s: Shape, g: V3): V3 => [s.headC[0] + g[0] - HC[0], s.headC[1] + g[1] - HC[1], s.headC[2] + g[2] - HC[2]]
/** head-local (head units, from HC) → loro space */
const hat = (s: Shape, l: V3): V3 => fromH(s, add(HC, l))
/** loro space → head-local (head units) */
const local = (s: Shape, p: V3): V3 => sub(toH(s, p), HC)

/** A part drawn in head units, moved into the shape's head. */
function headPart(s: Shape, q: Part): Part {
  return {
    name: q.name,
    k: q.k,
    bc: fromH(s, q.bc),
    br: q.br,
    dist: (x, y, z) => q.dist(...toH(s, [x, y, z])),
    info: (x, y, z, out) => q.info(...toH(s, [x, y, z]), out),
  }
}

/** the head's radii (head units): big and round, a little longer than tall */
const HEAD_R: V3 = [0.118, 0.11, 0.104]
/** the gape's plane (head-local y): the upper mandible's flat underside, the lower's top */
const GAPE_Y = -0.024
/** the jaw's hinge (head-local): at the gape's back corner, a hair above it */
const JAW_HINGE_L: V3 = [0.084, GAPE_Y + 0.004, 0]
/** the cere (head-local) with the nostrils in it, just over the bill's root */
const CERE_L: V3 = [0.1, 0.046, 0]
const CERE_R = 0.012
const NOSTRIL_L: V3 = [0.104, 0.044, 0.0095]
const NOSTRIL_R = 0.0048
/** the mouth's pocket carved into the face behind the bill (head-local) */
const POCKET = { c: [0.096, GAPE_Y - 0.003, 0] as V3, r: [0.03, 0.011, 0.02] as V3 }

function bodyParts(s: Shape): Part[] {
  const parts: Part[] = []
  parts.push(ellipsoid('torso', s.torso.c, s.torso.r, 0, tilted(s.torso.tilt)))
  parts.push(ellipsoid('breast', s.breast.c, s.breast.r, 0.08))
  parts.push(ellipsoid('belly', s.belly.c, s.belly.r, 0.07))
  parts.push(tube('neck', s.neck, s.neckR, 0.08))
  parts.push(ellipsoid('nape', s.nape.c, s.nape.r, 0.08))
  parts.push(headPart(s, ellipsoid('head', HC, HEAD_R, 0.07)))
  // full cheeks (the lime-green cheek patches) and a soft throat under the bill
  for (const side of [1, -1]) parts.push(headPart(s, ellipsoid('cheek', add(HC, [0.038, -0.03, 0.045 * side]), [0.068, 0.062, 0.052], 0.05)))
  parts.push(headPart(s, ellipsoid('throat', add(HC, [0.02, -0.075, 0]), [0.07, 0.05, 0.07], 0.06)))
  // the forehead runs down to the cere in one slope
  parts.push(headPart(s, ellipsoid('brow', add(HC, [0.06, 0.04, 0]), [0.06, 0.05, 0.062], 0.05)))
  return parts
}

// ── the bill ────────────────────────────────────────────────────────────────
/** the upper mandible (head-local): a tube arcing from the root down into the hook, its tip below the gape */
const UPPER: { p: [number, number]; r: number }[] = [
  { p: [0.08, 0.006], r: 0.042 },
  { p: [0.124, 0.003], r: 0.038 },
  { p: [0.157, -0.008], r: 0.029 },
  { p: [0.178, -0.027], r: 0.019 },
  { p: [0.185, -0.047], r: 0.0115 },
  { p: [0.177, -0.066], r: 0.005 },
]
/** the lower mandible: a short deep scoop under the upper, its tip tucked behind the hook */
const LOWER: { p: [number, number]; r: number }[] = [
  { p: [0.08, -0.05], r: 0.034 },
  { p: [0.114, -0.049], r: 0.031 },
  { p: [0.137, -0.042], r: 0.021 },
  { p: [0.147, -0.033], r: 0.01 },
]
/** where the hook starts: the upper's flat cut along the gape gives way to the free hook from here (head-local x) */
const HOOK_X: [number, number] = [0.145, 0.16]
/** how flat the bill is side to side */
const BILL_FLAT = 0.82

/** the bill's control points stretched by its length from the root */
const billPts = (s: Shape, pts: { p: [number, number]; r: number }[]): { p: V3; r: number }[] =>
  pts.map(({ p, r }) => ({ p: [0.08 + (p[0] - 0.08) * s.bill.len, GAPE_Y + (p[1] - GAPE_Y) * (0.5 + 0.5 * s.bill.len), 0], r }))

/** The two mandibles' fields in head-local units: the upper cut flat along the gape back of the hook; the lower
 * cut flat a hair under it, hollowed on top, the tongue seated in the hollow. `part` says which surface is which. */
function billFields(s: Shape) {
  const up = billPts(s, UPPER)
  const lo = billPts(s, LOWER)
  const mid: V3 = [0.12, GAPE_Y, 0]
  const upper = squashed(
    tube(
      'upper',
      up.map((q) => q.p),
      up.map((q) => q.r),
      0,
    ),
    mid,
    [0, 0, 1],
    BILL_FLAT,
  )
  const lower = squashed(
    tube(
      'lower',
      lo.map((q) => q.p),
      lo.map((q) => q.r),
      0,
    ),
    mid,
    [0, 0, 1],
    BILL_FLAT * 1.02,
  )
  const hx: [number, number] = [0.08 + (HOOK_X[0] - 0.08) * s.bill.len, 0.08 + (HOOK_X[1] - 0.08) * s.bill.len]
  const cutY = (x: number) => GAPE_Y - 0.1 * smooth(hx[0], hx[1], x)
  const loTip = lo[lo.length - 1]!.p[0]
  const scoop = { c: [0.08 + (0.114 - 0.08) * s.bill.len, GAPE_Y + 0.006, 0] as V3, r: [0.033 * s.bill.len, 0.0135, 0.016] as V3 }
  const tongue = { c: [0.08 + (0.11 - 0.08) * s.bill.len, GAPE_Y - 0.0095, 0] as V3, r: [0.024 * s.bill.len, 0.0078, 0.0128] as V3 }
  const ell = (c: V3, r: V3, x: number, y: number, z: number) => {
    const k0 = Math.hypot((x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2])
    return (k0 - 1) * Math.min(r[0], r[1], r[2])
  }
  const upperF: Field = (x, y, z) => -smin(-upper.dist(x, y, z), y - cutY(x), 0.002)
  const scoopF = (x: number, y: number, z: number) => ell(scoop.c, scoop.r, x, y, z)
  const tongueF = (x: number, y: number, z: number) => ell(tongue.c, tongue.r, x, y, z)
  const lowerShell: Field = (x, y, z) => {
    const d = -smin(-lower.dist(x, y, z), GAPE_Y - 0.0015 - y, 0.0015)
    return -smin(-d, scoopF(x, y, z), 0.003)
  }
  const lowerF: Field = (x, y, z) => smin(lowerShell(x, y, z), tongueF(x, y, z), 0.003)
  return { upperF, lowerF, scoopF, tongueF, hookX: hx, loTip }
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
const FEATHER_LEAN = 0.22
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

/** One leg (side +1 = left): the feathered thigh down and back to the hock (in the belly), the thick bare shank forward
 * and down to the ankle, four zygodactyl toes flat on the ground with a dark claw each. The sole is cut flat on y = 0. */
function legPart(s: Shape, side: 1 | -1): Part {
  const z = s.legZ.ankle * side
  const hip: V3 = [s.hip[0], s.hip[1], s.legZ.hip * side]
  const hock: V3 = [s.hock[0], s.hock[1], s.legZ.hock * side]
  const ankle: V3 = [s.ankle[0], s.ankle[1], z]
  const pieces: { part: Part; sub: number; k: number }[] = [
    { part: tube('thigh', [hip, add(hip, sub(hock, hip), 0.5), add(hock, sub(hock, hip), 0.1)], s.thighR, 0), sub: LEG_SUB.thigh, k: 0 },
    { part: tube('shank', [add(hock, [0.004, 0.012, 0]), ankle], s.shankR, 0), sub: LEG_SUB.shank, k: 0.024 },
  ]
  const foot: V3 = [s.ankle[0], 0.022, z]
  for (const [a, len] of TOES) {
    const d: V3 = [Math.cos(a), 0, Math.sin(a) * side]
    const tip: V3 = [foot[0] + d[0] * len, 0.014, z + d[2] * len]
    pieces.push({ part: tube('toe', [foot, add(foot, sub(tip, foot), 0.55), tip], [0.016, 0.0145, 0.012], 0), sub: LEG_SUB.toe, k: 0.012 })
    pieces.push({ part: tube('claw', [add(tip, d, 0.006), add(add(tip, d, 0.022), [0, -0.007, 0])], [0.009, 0.004], 0), sub: LEG_SUB.claw, k: 0.005 })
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
function loroField(parts: Part[], legs: Part[]): Field {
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
  'belly',
  'cheek',
  'crown',
  'nape',
  'wing',
  'speculum',
  'primary',
  'tipBlue',
  'tail',
  'tailTip',
  'band1',
  'band2',
  'leg',
  'claw',
] as const
export type Region = (typeof REGIONS)[number]

/** The colours and where the piñata bands go (each laid on a part's own frame). */
export interface LoroColors {
  colors: Record<Region, Rgb>
  /** the bill, the bare eye ring and cere, and the tongue (ink) */
  beak: Rgb
  ring: Rgb
  tongue: Rgb
  /** the page's background */
  bg: string
  /** girth bands round the torso: [from, to] as shares of the torso's length from its front (band1, band2 in turn) */
  girth: [number, number][]
  /** a band across the folded arm, as shares of its span (band2) */
  wingBand: [number, number]
  /** a band down each tail feather before its tip (band1), as shares of its length */
  tailBand: [number, number]
}

/** An alebrije scarlet macaw: scarlet body, a magenta nape, yellow coverts, blue flight feathers tipped turquoise, a red
 * tail tipped blue, turquoise and yellow bands, a white face; a collar round the neck's base (band1) and cuffs at the
 * bottom of the leg feathers (band2), two tile rows each. */
export const COLORS: LoroColors = {
  colors: {
    body: [0xe0, 0x22, 0x2a],
    belly: [0xf0, 0x5a, 0x2c],
    cheek: [0xf2, 0x3c, 0x34],
    crown: [0xb8, 0x14, 0x30],
    nape: [0xe2, 0x2e, 0x8c],
    wing: [0xf8, 0xc8, 0x1c],
    speculum: [0x1c, 0x58, 0xd4],
    primary: [0x1a, 0x46, 0xb4],
    tipBlue: [0x16, 0xb8, 0xc6],
    tail: [0xd8, 0x20, 0x2c],
    tailTip: [0x1c, 0x58, 0xd4],
    band1: [0x16, 0xb8, 0xc6],
    band2: [0xf8, 0xc8, 0x1c],
    leg: [0x7c, 0x78, 0x84],
    claw: [0x2e, 0x2a, 0x32],
  },
  beak: [0xf4, 0xec, 0xdc],
  ring: [0xff, 0xfc, 0xf6],
  tongue: [0x4a, 0x34, 0x3c],
  bg: '#ffffff',
  girth: [[0.7, 0.8]],
  wingBand: [0.52, 0.66],
  tailBand: [0.46, 0.58],
}
/** no paper on the legs and claws */
export const BARE_REGIONS: Region[] = ['leg', 'claw']
export const loroPaper = (): Paper => ({ colors: REGIONS.map((r) => COLORS.colors[r]), tileW: TILE_W, tileH: TILE_H, vox: VOX })

/** The face's ink (bands in order, each over the last): the pale bare eye ring and cere, the bill's horn, the mouth's
 * dark inside, the tongue. */
export const loroInk = (): Ink => [
  { below: 0.03, color: COLORS.ring },
  { below: 0.012, color: COLORS.beak },
  { below: 0.0045, color: [0x2a, 0x14, 0x1e] },
  { below: 0.002, color: COLORS.tongue },
]
const INK = { ring: 0.03, ringMin: 0.0165, beak: 0.009, dark: 0.0035, tongue: 0 }

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

interface PaintCtx {
  s: Shape
  pal: LoroColors
  /** eye centres (loro space) */
  eyes: V3[]
}

const HEADS = new Set(['head', 'cheek', 'throat', 'brow'])

/** the crown's edge (head-local): red above a line from the cere over the top of the eye to behind it */
const isCrown = (l: V3) => l[0] > -0.035 && l[1] > 0.052 - 0.3 * (l[0] - 0.03)
/** the lilac-blue band from behind the eye down the nape: a slanted strip of the head's back */
const napeU = (l: V3) => l[0] + 0.45 * l[1]

/**
 * Band layout. `jit` is ±half a tile per region cell, so band edges step. The head by head-local lines (so they move
 * with the head); the collar on the neck's axis; the girth bands on the torso's axis; the cuffs on tile rows
 * counted from the leg's own cuff line; the tail along each feather's own length.
 */
function regionOf(name: string, info: PartInfo, jit: number, p: V3, ctx: PaintCtx): Region {
  const { s, pal } = ctx
  if (name === 'legL' || name === 'legR') {
    if (info.a === LEG_SUB.claw) return 'claw'
    if (info.a === LEG_SUB.toe || info.a === LEG_SUB.shank) return 'leg'
    if (p[1] <= s.cuffY) return 'leg'
    if (p[1] < s.cuffY + 2 * TILE_H) return 'band2'
    return 'belly'
  }
  if (name === 'tail') {
    if (info.t < 0.1) return 'tail'
    if (info.t >= pal.tailBand[0] && info.t < pal.tailBand[1]) return 'band1'
    return info.t < s.tail.tip ? 'tail' : 'tailTip'
  }
  const l = local(s, p)
  const head = HEADS.has(name) || ((name === 'nape' || name === 'neck') && l[1] > -0.07)
  if (head) {
    if (isCrown(add(l, [0, jit * 0.3, 0]))) return 'crown'
    const u = napeU(l) + jit * 0.25
    if (u < 0.012 && u > -0.095 && l[0] < 0.0 && l[1] > -0.075) return 'nape'
    if (HEADS.has(name) && l[1] < 0.012 && l[0] > -0.01) return 'cheek'
  }
  // the collar: two tile rows round the neck's base, on its own axis (over every part it crosses but the head)
  if (!HEADS.has(name)) {
    const n0 = s.neck[0]!
    const dir = norm(sub(s.neck[2]!, n0))
    const t = dot(sub(p, add(n0, dir, 0.03)), dir)
    if (t > 0 && t < 2 * TILE_H) return 'band1'
  }
  // the girth bands, square across the torso's axis, counted from its front
  if (pal.girth.length && (name === 'torso' || name === 'breast' || name === 'belly')) {
    const T = s.torso
    const ax: V3 = [Math.cos(T.tilt), Math.sin(T.tilt), 0]
    const t = (T.r[0] - dot(sub(p, T.c), ax)) / (2 * T.r[0])
    for (let i = 0; i < pal.girth.length; i++) {
      const [a, b] = pal.girth[i]!
      if (t >= a && t < b) return i % 2 ? 'band1' : 'band2'
    }
  }
  // the lighter breast and belly: an oval low on the front in the breast's own frame
  const br = sub(p, s.breast.c)
  const R = s.breast.r
  const oval = Math.hypot(br[0] / R[0] - 0.55, (br[1] / R[1] + 0.25) * 0.85, br[2] / R[2] / 1.25) - 0.85
  if ((name === 'torso' || name === 'breast' || name === 'belly' || name === 'neck') && oval < 0) return 'belly'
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
 * foot per leg · the nape ruff (its flaps rise in the dance) */
export const BONES = ['root', 'body', 'neck1', 'neck2', 'head', 'jaw', 'wingL', 'wingR', 'tail', 'thighL', 'thighR', 'shankL', 'shankR', 'footL', 'footR', 'ruff'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 3, 4, 1, 1, 1, 1, 1, 9, 10, 11, 12, 3]
export const BODY_BONE = 1
export const HEAD_BONE = 4
export const JAW_BONE = 5
export const TAIL_BONE = 8
export const FOOT_BONES: [number, number] = [13, 14]
export const RUFF_BONE = 15

/** the rig's pivots (rest-pose loro space) */
function rigOf(s: Shape) {
  const n = s.neck
  const neck1: V3 = [n[0]![0] + 0.01, n[0]![1] + 0.03, 0]
  const neck2: V3 = [(n[1]![0] + n[2]![0]) / 2, (n[1]![1] + n[2]![1]) / 2, 0]
  const head = hat(s, [-0.04, -0.06, 0])
  const jaw = hat(s, JAW_HINGE_L)
  const ruff = hat(s, [-0.03, -0.09, 0])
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
    ruff,
  ]
  return { pivots, neck1, neck2, head }
}
/** each bone's pivot (BONES order) */
export const bonePivots = (): V3[] => rigOf(SHAPE).pivots

/** skinning groups: parts that move together */
const GROUP_OF: Record<string, number> = {
  torso: 0,
  breast: 0,
  belly: 0,
  nape: 1,
  neck: 1,
  head: 2,
  cheek: 2,
  throat: 2,
  brow: 2,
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
/** the bare eye ring's radius (× the eye's scale) and how fast its ink fades out */
const RING_R = 0.072
const RING_SLOPE = 0.5
/** the bare face patch (head-local): an oval from round the eye to the bill's root */
const FACE_PATCH = { c: [0.07, 0.0] as [number, number], r: [0.065, 0.05] as [number, number] }

/** Eyes, the cere's nostrils and the mouth's pocket on the plain field `f`; `carve` cuts sockets, nostrils and the
 * pocket, `inkAt` colours the eye ring, the cere and the pocket's walls. */
function face(s: Shape, f: Field, eyeScale: number) {
  const E = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, hat(s, [0.02, 0.03, 0]), norm([0.42, 0.16, 0.89 * side]))
    return { p: add(p, n, -EYE_SINK * E), n, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * E), r: 0.078 * E }))
  const nostrils = [1, -1].map((side) => ({ c: hat(s, [NOSTRIL_L[0], NOSTRIL_L[1], NOSTRIL_L[2] * side]), r: NOSTRIL_R }))
  const cere = hat(s, CERE_L)
  const pc = hat(s, POCKET.c)
  const pr = POCKET.r
  const pocket = (x: number, y: number, z: number) => {
    const k0 = Math.hypot((x - pc[0]) / pr[0], (y - pc[1]) / pr[1], (z - pc[2]) / pr[2])
    return (k0 - 1) * Math.min(pr[0], pr[1], pr[2])
  }
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      let d = base(x, y, z)
      for (const k of sockets) d = -smin(-d, dist3(x, y, z, k.c) - k.r, 0.02)
      for (const k of nostrils) if (dist3(x, y, z, k.c) < 0.03) d = -smin(-d, dist3(x, y, z, k.c) - k.r, 0.003)
      if (dist3(x, y, z, pc) < 0.08) d = -smin(-d, pocket(x, y, z), 0.005)
      return d
    }
  const ringR = RING_R * E
  const inkAt = (p: V3) => {
    let ink = 1
    for (const e of eyes) {
      const q = sub(p, e.p)
      if (Math.abs(dot(q, e.n)) > 0.05 * E) continue
      const r = Math.hypot(...tangent(q, e.n))
      ink = Math.min(ink, Math.max(INK.ringMin, INK.ring + RING_SLOPE * (r - ringR)))
    }
    const c = dist3(...p, cere) - CERE_R
    if (c < 0.03) ink = Math.min(ink, Math.max(INK.ringMin, INK.ring + RING_SLOPE * c))
    // the bare face patch, from round the eye forward to the bill: an oval on each side of the head, in the ring's ink
    const l = local(s, p)
    if (Math.abs(l[2]) > 0.012 && l[0] > -0.04) {
      const e = (Math.hypot((l[0] - FACE_PATCH.c[0]) / FACE_PATCH.r[0], (l[1] - FACE_PATCH.c[1]) / FACE_PATCH.r[1]) - 1) * FACE_PATCH.r[1]
      if (e < 0.03) ink = Math.min(ink, Math.max(INK.ringMin, INK.ring + RING_SLOPE * e))
    }
    for (const k of nostrils) if (dist3(...p, k.c) < k.r + 0.0025) ink = INK.dark
    if (dist3(...p, pc) < 0.06) {
      const d = pocket(...p)
      if (d < 0.004) ink = Math.min(ink, INK.dark + Math.max(0, d) * 2)
    }
    return ink
  }
  return { eyes, carve, inkAt, pocketC: pc }
}

// ── the bill's meshes ───────────────────────────────────────────────────────
interface BillMesh {
  geo: THREE.BufferGeometry
  /** 0 the upper (head), 1 the lower (jaw), per vertex */
  jaw: Uint8Array
  ink: Float32Array
}

/** Meshes both mandibles on their own (head-local fields, moved into loro space), each vertex inked: the horn, the
 * dark palate (the upper's flat underside back of the hook) and scoop, the tongue. */
function billMesh(s: Shape, simplify: SimplifySettings | null): BillMesh {
  const { upperF, lowerF, scoopF, tongueF, hookX } = billFields(s)
  const inLoro = (g: Field): Field => (x, y, z) => g(...local(s, [x, y, z]))
  const pieces: { geo: THREE.BufferGeometry; jaw: number }[] = []
  const lo = hat(s, [0.03, -0.1, -0.055])
  const hi = hat(s, [0.215, 0.06, 0.055])
  for (const [g, jaw] of [
    [upperF, 0],
    [lowerF, 1],
  ] as [Field, number][]) {
    const fine = surfaceNets(inLoro(g), lo, hi, BILL_H)
    const pos = fine.attributes.position as THREE.BufferAttribute
    const nrm = fine.attributes.normal as THREE.BufferAttribute
    const ink = new Float32Array(pos.count)
    for (let i = 0; i < pos.count; i++) {
      const l = local(s, [pos.getX(i), pos.getY(i), pos.getZ(i)])
      const ny = nrm.getY(i)
      if (jaw === 0) {
        // the palate: the flat underside back of the hook
        ink[i] = ny < -0.55 && l[1] < GAPE_Y + 0.003 && l[0] < hookX[0] + 0.004 ? INK.dark : INK.beak
      } else {
        const t = tongueF(...l)
        const sc = scoopF(...l)
        ink[i] = t < 0.0012 && t <= -sc + 0.0005 ? INK.tongue : Math.abs(sc) < 0.0016 && l[1] > GAPE_Y - 0.018 ? INK.dark : INK.beak
      }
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
  return { geo, jaw, ink: geo.attributes.ink!.array as Float32Array }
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
/** the share of sampled flaps kept, per bone (BONES order): a sparse fringe on the crown, the nape and the tail */
const FLAP_KEEP = [0, 0, 0.3, 0.3, 0.3, 0, 0, 0, 0.32, 0, 0, 0, 0, 0, 0, 0.4]

/** Silhouette flaps: only on the crown, the nape band and the tail; never on the face, bill, cheeks, eyes, belly or
 * legs. Those on the nape ride the ruff bone, so the dance can raise them. */
function bodyFlaps(s: Shape, body: THREE.BufferGeometry, tiles: Tiles, set: OutlineFlapSettings, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[], pal: LoroColors): Flap[][] {
  const tailDir = norm([-Math.cos(s.tail.angle), -Math.sin(s.tail.angle), 0])
  const back = norm([-1, -0.35, 0])
  const flaps = outlineFlaps(
    body,
    set,
    (p) => {
      if (avoid.some((a) => dist3(...p, a.p) < a.r)) return null
      const r = regionAt(tiles, p)
      const b = dominant(weights(p))
      const l = local(s, p)
      const ok = (r === 'crown' && l[0] < 0.06) || r === 'nape' || (b === TAIL_BONE && (r === 'tail' || r === 'tailTip' || r === 'band1'))
      if (!ok) return null
      const keep = r === 'nape' ? FLAP_KEEP[RUFF_BONE]! : FLAP_KEEP[b]!
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < keep ? pal.colors[r] : null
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
    const r = regionAt(tiles, f.p)
    out[r === 'nape' ? RUFF_BONE : dominant(weights(f.p))]!.push(f)
  }
  return out
}

// ── wings ───────────────────────────────────────────────────────────────────
/**
 * Each wing is two rigid pieces meshed on their own and hinged (the gallo's): the arm (the coverts and the red
 * speculum on the secondaries) and the hand (the primaries, blue-tipped). Both drawn in the wing's own frame, open:
 * span along +z from the arm's root, the leading edge toward +x, the upper face toward +y.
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
 * edge (a parrot's broad, rounded arm). */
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

/** The hand's outline: out to a rounded-pointed tip, the primaries' tips scalloped along the trailing edge. */
function handOutline(W: Shape['wing']): [number, number][] {
  const z0 = W.arm - HAND_TUCK
  const zt = W.arm + W.hand
  const u = (z: number) => (z - z0) / (zt - z0)
  const le = (z: number) => 0.03 - 0.045 * u(z) ** 2
  const te = feathered((z) => -W.chord * 0.95 + W.chord * 0.62 * u(z) ** 1.4, zt - 0.03, 0.04, 0.018)
  const pts: [number, number][] = []
  for (let z = z0; z < zt - 0.03; z += 0.01) pts.push([le(z), z])
  pts.push([le(zt - 0.03) - 0.008, zt - 0.012], [-0.025, zt], [-0.04, zt - 0.014])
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

/** The wings' paper. The folded arm (on the flank) is painted in its own frame (the fold undone): the coverts in the
 * wing colour, the band across the span, the trailing third the speculum. The hand (resting open in the
 * wing's frame, far below) the primary colour, its outer part blue. */
function paintWings(s: Shape, pal: LoroColors, min: V3, dims: V3): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const W = s.wing
  const unfold = foldQ(W.tilt).invert()
  const v = new THREE.Vector3()
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const x = min[0] + (i + 0.5) * VOX
        const y = min[1] + (j + 0.5) * VOX
        const z = Math.abs(min[2] + (k + 0.5) * VOX)
        let r: Region
        if (y < 0.1 && z > W.arm - HAND_TUCK - 0.04) {
          // the hand, open in its frame: x the chord, z the span
          const u = (z - W.arm) / W.hand
          r = u > 0.45 || (u > 0.1 && x < -W.chord * 0.8) ? 'tipBlue' : 'primary'
        } else {
          v.set(x - W.at[0], y - W.at[1], 0).applyQuaternion(unfold)
          const chord = v.x / W.chord
          const span = v.z / W.arm
          if (pal.wingBand && span >= pal.wingBand[0] && span < pal.wingBand[1] && chord > -0.58) r = 'band2'
          else r = chord < -0.58 && span > 0.1 && span < 0.6 ? 'speculum' : 'wing'
        }
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(r)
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

function wingPieces(s: Shape, pal: LoroColors, body: Field, simplify: boolean, set: OutlineFlapSettings): Wings {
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
      (p) => ((Math.abs(p[2]) - W.arm) / W.hand > 0.6 && hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), seed) < 0.35 ? pal.colors.tipBlue : null),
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
export function wingRig(pose: LoroPose, side: 0 | 1, wings: Pick<Wings, 'fold' | 'root' | 'foldQ' | 'arm' | 'handFold'>, out: WingRig) {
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
export interface Loro {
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

/** `simplify`: null keeps the mesher's full grid. */
export function buildLoro(eyeScale: number, flapSettings: OutlineFlapSettings, simplify: LoroSimplify | null): Loro {
  const s = SHAPE
  const pal = COLORS
  const core = bodyParts(s)
  const tail = tailPart(s)
  const parts = [...core, tail]
  const legs = [legPart(s, 1), legPart(s, -1)]
  const plain = loroField(parts, legs)
  const E = eyeScale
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
    // pin the mouth pocket's rim and the nostrils (their look depends on the spacing)
    lock[i] = dist3(...p, pocketC) < 0.045 && ink[i]! < 0.02 ? 1 : 0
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
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(all, b.min, dims, { s, pal, eyes: eyes.map((e) => e.p) })
  const avoid = eyes.map((e) => ({ p: e.p, r: 0.12 * E }))
  const flaps = bodyFlaps(s, thinned, tiles, flapSettings, skin, avoid, pal)
  return { body, tiles, eyes, flaps, wings: wingPieces(s, pal, plain, simplify !== null, flapSettings) }
}

// ── pose ────────────────────────────────────────────────────────────────────
/** A foot's target: the ankle moved (dx, dy) from its rest place, and the toes curled (rad, − = toes down). */
export interface Foot {
  dx: number
  dy: number
  curl: number
}

export interface LoroPose {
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
  /** the nape feathers raised (0 … 1) */
  ruff: number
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
export const FROZEN: LoroPose = {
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
  ruff: 0,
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
export interface LoroAmount {
  legs: number
  head: number
  wings: number
  tail: number
  bob: number
  rate: number
}
export const LORO_AMOUNT: LoroAmount = { legs: 1, head: 1, wings: 1, tail: 1, bob: 1, rate: 1 }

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

/** one full stride (s), its length, how high a foot lifts, the share of it a foot is planted: short, slow steps */
const STRIDE = { t: 1.1, len: 0.075, lift: 0.045, curl: 0.5, stance: 0.6 }

function strideFoot(u: number, a: number): Foot {
  if (u < STRIDE.stance) return { dx: a * STRIDE.len * (0.5 - u / STRIDE.stance), dy: 0, curl: 0 }
  const v = (u - STRIDE.stance) / (1 - STRIDE.stance)
  const sn = Math.sin(Math.PI * v)
  return { dx: a * STRIDE.len * (-0.5 + v * v * (3 - 2 * v)), dy: a * STRIDE.lift * sn ** 0.8, curl: -a * STRIDE.curl * sn ** 1.5 }
}

/**
 * The walk, on the spot: a pigeon-toed waddle, the body rolling well over onto each planted foot and swinging its
 * heading toward it, a dip as the feet pass; the head stays level against the roll; the wings stir, the tail swings.
 */
export function walkPose(t: number, headYaw = 0, a: LoroAmount = LORO_AMOUNT): LoroPose {
  const u = ((((t * a.rate) / STRIDE.t) % 1) + 1) % 1
  const sway = Math.sin(2 * Math.PI * u)
  const stir = a.wings * 0.03 * (1 + Math.sin(4 * Math.PI * u))
  const roll = a.bob * 0.13 * sway
  return {
    ...FROZEN,
    bob: -0.004 - a.bob * 0.008 * (0.5 + 0.5 * Math.cos(4 * Math.PI * (u - 0.05))),
    roll,
    yaw: a.bob * 0.1 * sway,
    pitch: -0.05,
    neck: [-0.04, 0.02],
    nod: 0.04 + a.head * 0.04 * Math.sin(4 * Math.PI * u + 0.6),
    headYaw: headYaw - a.head * 0.08 * sway,
    tilt: -0.8 * roll,
    wing: [stir, stir],
    tail: a.tail * 0.04 * Math.sin(4 * Math.PI * u - 1.3),
    tailSwing: -a.tail * 0.12 * Math.sin(2 * Math.PI * u - 0.6),
    feet: [strideFoot(u, a.legs), strideFoot((u + 0.5) % 1, a.legs)],
  }
}

/** one idle loop (s) */
export const IDLE = 7.2
/**
 * Perched about: a slow breath; the head tilts to look with its right eye, then the left (the parrot's sideways look),
 * a double bob of the head; a ruffle (it puffs every feather out, shakes, the nape lifting, and settles); the wings
 * stir. (The blinks are the stage's, blinkAt.)
 */
export function idlePose(t: number, headYaw = 0, a: LoroAmount = LORO_AMOUNT): LoroPose {
  const u = (((t * a.rate) % IDLE) + IDLE) % IDLE
  const right = keyed(
    [
      [0.6, 0],
      [0.9, 1],
      [1.9, 1],
      [2.2, 0],
    ],
    u,
  )
  const left = keyed(
    [
      [2.4, 0],
      [2.7, 1],
      [3.6, 1],
      [3.9, 0],
    ],
    u,
  )
  const bobs = smooth(4.1, 4.2, u) * (1 - smooth(4.9, 5.0, u)) * Math.sin(2 * Math.PI * 2.5 * (u - 4.1)) ** 2
  const ruffle = keyed(
    [
      [5.3, 0],
      [5.55, 1],
      [6.3, 1],
      [6.7, 0],
    ],
    u,
  )
  const shake = ruffle * Math.sin(2 * Math.PI * 9 * u) * smooth(5.6, 5.7, u) * (1 - smooth(6.1, 6.3, u))
  const breath = Math.sin((2 * Math.PI * t) / 3.0)
  const look = right + left
  const stir = a.wings * (0.025 + 0.015 * breath + 0.1 * ruffle)
  return {
    ...FROZEN,
    bob: a.bob * (0.003 * breath - 0.012 * bobs),
    puff: 1 + a.bob * (0.01 * breath + 0.06 * ruffle),
    pitch: a.bob * 0.01 * breath,
    roll: a.bob * 0.03 * shake,
    neck: [a.head * (-0.02 * breath - 0.06 * look - 0.12 * bobs), a.head * (0.04 * look + 0.1 * bobs)],
    nod: a.head * (-0.1 * look + 0.06 * bobs),
    headYaw: headYaw * (1 - look) + a.head * (0.5 * right - 0.5 * left),
    tilt: a.head * (0.55 * right - 0.55 * left + 0.15 * shake),
    ruff: a.head * ruffle,
    wing: [stir, stir],
    tail: a.tail * (0.02 * breath + 0.06 * ruffle),
    tailSwing: a.tail * (0.03 * Math.sin((2 * Math.PI * t) / 3.4) + 0.1 * shake),
    tailFan: 1 + a.tail * 0.15 * ruffle,
  }
}

/** one eat loop (s) */
export const EAT = 6.2
/** the eat clip's beats (s): the foot comes down on the fruit and grips it, lifts it, holds it at the bill */
export const EAT_GRAB = 0.75
const EAT_LIFT: [number, number] = [0.95, 1.6]
const EAT_DROP: [number, number] = [5.1, 5.8]
/** the bites (s from the loop's start): the bill opening wide, snapping shut on the fruit */
const BITES = [2.0, 2.75, 3.5]
/** reaching for the fruit on the ground in front */
const REACH: Foot = { dx: 0.06, dy: 0, curl: -0.25 }

/**
 * Eating a paper fruit held in its foot: it looks down at the fruit on the ground, steps its left foot onto it and
 * grips it (–0.75 s), shifts its weight onto the right foot and lifts the fruit up to its breast (–1.6 s), tucks its
 * head down to it and bites three times, the bill opening wide and snapping shut, chewing between (–4.4 s), then looks
 * up chewing, and puts the foot down (–5.8 s).
 */
export function eatPose(t: number, headYaw = 0, a: LoroAmount = LORO_AMOUNT): LoroPose {
  const { hold: HOLD, tuck: TUCK } = SHAPE.eat
  const u = (((t * a.rate) % EAT) + EAT) % EAT
  const lift = smooth(EAT_LIFT[0], EAT_LIFT[1], u) * (1 - smooth(EAT_DROP[0], EAT_DROP[1], u))
  const reach = smooth(0.15, 0.6, u) * (1 - smooth(EAT_LIFT[0], EAT_LIFT[0] + 0.2, u))
  const lookDown = keyed(
    [
      [0, 0],
      [0.4, 1],
      [EAT_LIFT[0], 0.6],
      [1.5, 0],
    ],
    u,
  )
  const tuck = keyed(
    [
      [1.4, 0],
      [1.85, 1],
      [4.3, 1],
      [4.7, 0.25],
      [5.2, 0],
    ],
    u,
  )
  let open = 0
  for (const at of BITES) {
    const x = u - at
    if (x < 0 || x > 0.5) continue
    open = Math.max(open, x < 0.18 ? smooth(0, 0.18, x) : 1 - smooth(0.22, 0.32, x))
  }
  const chew = smooth(4.4, 4.5, u) * (1 - smooth(5.0, 5.1, u)) * (0.5 - 0.5 * Math.cos(2 * Math.PI * 4 * (u - 4.4)))
  const foot: Foot = {
    dx: a.legs * (REACH.dx * reach + HOLD.dx * lift),
    dy: a.legs * (HOLD.dy * lift + 0.03 * Math.sin(Math.PI * smooth(0.15, 0.6, u)) * (1 - lift)),
    curl: a.legs * (REACH.curl * reach + HOLD.curl * lift),
  }
  const breath = Math.sin((2 * Math.PI * t) / 3.0)
  return {
    ...FROZEN,
    bob: a.bob * (0.003 * breath - 0.006 * lift),
    roll: -a.bob * 0.07 * lift,
    pitch: a.bob * (-0.08 * lookDown - TUCK.pitch * tuck + 0.05 * lift),
    neck: [a.head * (-0.2 * lookDown - TUCK.neck[0] * tuck), a.head * (-0.1 * lookDown - TUCK.neck[1] * tuck)],
    nod: a.head * (-0.3 * lookDown - TUCK.nod * tuck + 0.06 * open),
    headYaw: headYaw * (1 - Math.max(lookDown, tuck)) + a.head * 0.12 * tuck,
    tilt: a.head * 0.2 * tuck,
    jaw: a.head * (0.55 * open + 0.16 * chew),
    wing: [a.wings * 0.04 * lift, a.wings * 0.03],
    tail: a.tail * 0.05 * tuck,
    feet: [foot, PLANTED],
  }
}

/** one wing-flapping display (s) */
export const FLAP = 3.4
/**
 * Flapping: it rises, breast up, lifts the wings off its flanks and opens them out wide, showing the red speculum and
 * the blue primaries (–0.55 s), beats them four times, the body bobbing to each downstroke (–2.3 s), folds them away
 * (–2.8 s) and shakes its feathers.
 */
export function flapPose(t: number, headYaw = 0, a: LoroAmount = LORO_AMOUNT): LoroPose {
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

/** one squawking dance (s) */
export const DANCE = 4.8
/**
 * The squawking dance: it bobs up and down to a beat, swinging its head side to side, the nape feathers raised and the
 * tail spread; twice it throws its head up and squawks, the bill wide open, the wings flicking out a little; then it
 * settles.
 */
export function dancePose(t: number, headYaw = 0, a: LoroAmount = LORO_AMOUNT): LoroPose {
  const u = (((t * a.rate) % DANCE) + DANCE) % DANCE
  const on = keyed(
    [
      [0, 0],
      [0.3, 1],
      [4.1, 1],
      [4.6, 0],
    ],
    u,
  )
  const beat = Math.sin(2 * Math.PI * 2.2 * u)
  const squawk = Math.max(...[1.5, 3.1].map((at) => smooth(at, at + 0.12, u) * (1 - smooth(at + 0.5, at + 0.65, u))))
  const sway = Math.sin(2 * Math.PI * 1.1 * u)
  const flick = a.wings * 0.25 * squawk
  return {
    ...FROZEN,
    bob: a.bob * on * (0.022 * (0.5 + 0.5 * beat) - 0.01) + 0.01 * squawk,
    pitch: a.bob * on * (0.04 * beat + 0.12 * squawk),
    roll: a.bob * on * 0.06 * sway,
    puff: 1 + a.bob * on * 0.04,
    neck: [a.head * on * (0.12 * beat - 0.05 + 0.15 * squawk), a.head * on * (-0.14 * beat - 0.05 * squawk)],
    nod: a.head * on * (0.08 * beat + 0.42 * squawk),
    headYaw: headYaw * (1 - on) + a.head * on * 0.35 * sway * (1 - squawk),
    tilt: a.head * on * 0.25 * sway,
    jaw: a.head * 0.62 * squawk,
    ruff: on,
    wing: [flick, flick],
    tail: a.tail * on * (0.12 + 0.06 * beat),
    tailSwing: a.tail * on * 0.12 * sway,
    tailFan: 1 + a.tail * on * 0.4,
    feet: [
      { dx: 0, dy: a.legs * on * 0.02 * Math.max(0, Math.sin(2 * Math.PI * 1.1 * u)), curl: 0 },
      { dx: 0, dy: a.legs * on * 0.02 * Math.max(0, -Math.sin(2 * Math.PI * 1.1 * u)), curl: 0 },
    ],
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
export function applyPose(bones: THREE.Bone[], pose: LoroPose) {
  const s = SHAPE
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
  bones[RUFF_BONE]!.scale.setScalar(1 + 0.2 * pose.ruff)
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

/** where the left foot holds the fruit (rest-pose loro space, on the foot bone): over the forward toes */
export const gripAt = (): V3 => {
  const s = SHAPE
  return [s.ankle[0] + 0.05, 0.045, s.legZ.ankle - 0.008]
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
