// PROTOTYPE — la libélula: a piñata dragonfly, built procedurally once, in a rest pose, then posed by bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a head that is almost all eye (two glossy domes blended
//             into a small core, the frons and labrum below them), a neck pinch, a stout thorax tilted back, a long
//             abdomen of ten segments (a groove at each joint) and six thin legs folded into a basket under the thorax.
//             A mouth pocket is carved in under the labrum. Space: +x forward (head), +y up, +z the dragonfly's left.
//             Built at its real size beside the fox (no model scale), so the tiles are the fox's.
//   eyes    — the eye domes are part of the body's surface: their triangles are sorted last in the index (`eyeStart`)
//             and drawn with a glossy material of their own (the stage), so the eyes are sculpted, never stuck on.
//   mouth   — the mandibles (left, right) and the labium are small pieces meshed on their own, hinged on the head: in
//             the eat clip the mandibles part sideways and the labium drops, showing the dark pocket behind them.
//   wings   — four thin paper cards (fore and hind, per side), each meshed on its own and hinged at the thorax (the
//             right ones the left mirrored), drawn as translucent tissue with inked veins and a pterostigma (WING_INK).
//   paint   — a 3D grid of regions (thorax, stripes, face, legs, wings); the abdomen's segments are rows of tiles laid
//             round its own axis (tileMaterial's TileFrame, `frame`), so every ring is a whole row, stepped per segment.
//   skin    — root (thorax and legs), head (neck pivot) and a chain of four abdomen bones, so the abdomen bends
//             smoothly along its length (the obelisk pose).
//   variants — the user's picks (`variant`): the damselfly (shape C: hammer head, needle abdomen, stalked wings folded
//             over the back at rest) in each of the three colour sets, CA green darner, CB pastel, CC fiesta flame.
import * as THREE from 'three'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type V3, ellipsoid, fieldOf, hitSurface, smin, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, TileFrame, Tiles } from '../paper/tileMaterial'

/** The kept variants (the user's picks): shape C, the damselfly, then the colours it wears. */
export const VARIANTS = ['CA', 'CB', 'CC'] as const
export type Variant = (typeof VARIANTS)[number]
type Colours = 'A' | 'B' | 'C'
const coloursOf = (v: Variant) => v[1] as Colours

/** the fox's paper tile */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** region grid cell */
export const VOX = 0.02
/** the body's simplification: half a mesher cell, the normals weighed 3, the abdomen's tile frame 2 */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.005, weights: { normal: 3, tileFrame: 2 } }
/** the wings': nearly flat cards, so a looser fit; the veins' ink weighs 3 (triangles line up along each ink edge) */
const WING_SIMPLIFY: SimplifySettings = { error: 0.004, weights: { normal: 1.5, ink: 40 } }
const WING_MESH_H = 0.005
const MOUTH_MESH_H = 0.0055

// ── helpers ─────────────────────────────────────────────────────────────────
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const norm = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const lerpTable = (tab: [number, number][], t: number) => {
  if (t <= tab[0]![0]) return tab[0]![1]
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
type P2 = [number, number]

// ── the body ────────────────────────────────────────────────────────────────
interface WingShape {
  /** where the hinge sits along the body (x) and out from the midline (z); its height is found on the thorax */
  x: number
  z: number
  /** the outline, in (u forward along the chord, s outward along the span) from the hinge: a closed loop */
  outline: P2[]
  /** half the card's thickness */
  half: number
}

interface Shape {
  /** the mesher's cell (the damselfly's needle abdomen and thin legs need a finer one) */
  meshH: number
  /** the head's core (behind and between the eyes), the eye domes (centre: x, y, ±z; radius), frons and labrum */
  core: { c: V3; r: V3 }
  eye: { c: V3; r: V3 }
  /** the eyes' blend into the head: wider on the damselfly's hammer, so its eyes grow out of the bar's ends */
  eyeK: number
  frons: { c: V3; r: V3 }
  labrum: { c: V3; r: V3 }
  neck: V3
  neckR: number
  /** the thorax: a tube from the front-low end (legs) to the back-high end (wings) */
  thorax: { pts: V3[]; radii: number[] }
  /** the abdomen: straight from `from` along `dir`, `segs` segments of `segRows` tile rows; radius by segment index
   * (fractional: 0 at the waist → segs at the end) */
  abd: { from: V3; dir: V3; segs: number; segRows: number; r: [number, number][]; tip: number; groove: number }
  /** the legs, per pair (left; the right mirrors z): hip, knee, foot; radius at hip and foot */
  legs: V3[][]
  legR: [number, number]
  fore: WingShape
  hind: WingShape
  /** the wings' paired chord fractions of the longitudinal veins, and the crossveins' spacing along the span */
  veins: number[]
  cross: number
  /** the pterostigma: from/to as fractions of the span, its depth as a fraction of the chord from the leading edge */
  stigma: [number, number, number]
}

/** the damselfly's: a thin stalk (petiole), then a long narrow oval */
const STALKED: P2[] = [
  [0.012, 0.0],
  [0.016, 0.13],
  [0.03, 0.22],
  [0.045, 0.36],
  [0.047, 0.52],
  [0.036, 0.63],
  [0.004, 0.69],
  [-0.035, 0.68],
  [-0.062, 0.6],
  [-0.068, 0.44],
  [-0.052, 0.28],
  [-0.025, 0.15],
  [-0.012, 0.0],
]
const scaled2 = (o: P2[], ku: number, ks: number): P2[] => o.map(([u, s]) => [u * ku, s * ks])

// the damselfly (the American rubyspot): a small hammer head with the eyes on its ends, a slender thorax, a needle
// abdomen ≈ 0.75 of the length, long thin legs, four equal stalked wings folded together over the back at rest
const SHAPE: Shape = {
  meshH: 0.0085,
  core: { c: [0.36, 0.0, 0], r: [0.055, 0.06, 0.125] },
  eye: { c: [0.365, 0.018, 0.128], r: [0.068, 0.07, 0.066] },
  eyeK: 0.045,
  frons: { c: [0.405, -0.022, 0], r: [0.04, 0.048, 0.06] },
  labrum: { c: [0.42, -0.062, 0], r: [0.028, 0.024, 0.045] },
  neck: [0.29, 0.0, 0],
  neckR: 0.032,
  thorax: {
    pts: [
      [0.255, -0.035, 0],
      [0.17, 0.0, 0],
      [0.07, 0.04, 0],
    ],
    radii: [0.058, 0.072, 0.062],
  },
  abd: {
    from: [0.02, 0.045, 0],
    dir: norm([-1, 0.0, 0]),
    segs: 10,
    segRows: 5,
    r: [
      [-0.6, 0.05],
      [0.3, 0.042],
      [1.4, 0.036],
      [2.5, 0.031],
      [8.0, 0.031],
      [9.3, 0.036],
      [10, 0.032],
    ],
    tip: 0.03,
    groove: 0.12,
  },
  legs: [
    [
      [0.23, -0.04, 0.022],
      [0.29, -0.13, 0.075],
      [0.31, -0.24, 0.06],
    ],
    [
      [0.18, -0.045, 0.028],
      [0.2, -0.15, 0.095],
      [0.24, -0.25, 0.08],
    ],
    [
      [0.12, -0.03, 0.03],
      [0.09, -0.15, 0.105],
      [0.14, -0.26, 0.09],
    ],
  ],
  legR: [0.015, 0.0115],
  fore: { x: 0.17, z: 0.026, outline: STALKED, half: 0.0095 },
  hind: { x: 0.045, z: 0.026, outline: scaled2(STALKED, 1, 0.95), half: 0.0095 },
  veins: [0.15, 0.42, 0.72],
  cross: 0.055,
  stigma: [0.86, 0.93, 0.3],
}

/** the shape's parts' derived numbers */
function derived() {
  const S = SHAPE
  const seg = S.abd.segRows * TILE_H
  const abdLen = S.abd.segs * seg
  const headAxis = norm(sub(S.core.c, S.neck))
  // the abdomen's bones: the waist and then along it (their pivots, along the axis)
  const abdBones = [0, 0.22, 0.46, 0.7].map((f) => add(S.abd.from, S.abd.dir, f * abdLen))
  return { S, seg, abdLen, headAxis, abdBones }
}

// ── parts ───────────────────────────────────────────────────────────────────
/** the abdomen's radius at s (along the axis from the waist), with a groove at each joint */
function abdRadius(S: Shape, seg: number, s: number) {
  const k = s / seg
  let r = lerpTable(S.abd.r, k)
  const j = Math.round(k)
  if (j >= 1 && j < S.abd.segs) r *= 1 - S.abd.groove * Math.exp(-(((s - j * seg) / 0.014) ** 2))
  return r
}

/** the abdomen: a straight round tube with its own radius profile (cheaper and exacter than a tube of many cones) */
function abdomenPart(): Part {
  const { S, seg, abdLen } = derived()
  const A0 = S.abd.from
  const D = S.abd.dir
  const up: V3 = norm(sub([0, 1, 0], mul(D, D[1])))
  const side = cross(D, up)
  const s0 = -0.6 * seg
  const s1 = abdLen + S.abd.tip * 0.3
  const rEnd = abdRadius(S, seg, abdLen)
  const tip = add(A0, D, s1)
  return {
    name: 'abdomen',
    k: 0.05,
    bc: add(A0, D, (s0 + s1) / 2),
    br: (s1 - s0) / 2 + 0.15,
    dist(x, y, z) {
      const q: V3 = [x - A0[0], y - A0[1], z - A0[2]]
      const s = dot(q, D)
      if (s > s1) return Math.hypot(x - tip[0], y - tip[1], z - tip[2]) - rEnd * 0.4
      const sc = Math.max(s0, s)
      const perp = Math.hypot(q[0] - D[0] * s, q[1] - D[1] * s, q[2] - D[2] * s)
      const r = s > abdLen ? rEnd * Math.sqrt(Math.max(0.16, 1 - ((s - abdLen) / (s1 - abdLen + 1e-6)) ** 2)) : abdRadius(S, seg, sc)
      // a flat cap at s0 (buried in the thorax)
      const cap = s0 - s
      return Math.hypot(Math.max(0, perp - r), Math.max(0, cap)) + Math.min(0, Math.max(perp - r, cap))
    },
    info(x, y, z, out) {
      const q: V3 = [x - A0[0], y - A0[1], z - A0[2]]
      const s = dot(q, D)
      const r: V3 = sub(q, mul(D, s))
      out.t = s / abdLen
      out.a = Math.atan2(dot(r, side), dot(r, up))
      out.r = Math.hypot(...r)
    },
  }
}

/** the legs, unioned with each other with a tiny blend (no webs), then blended onto the body */
const LEG_UNION_K = 0.006
function legsPart(S: Shape): Part {
  const legs: Part[] = []
  for (const pair of S.legs)
    for (const side of [1, -1]) {
      const ctrl = pair.map((p): V3 => [p[0], p[1], p[2] * side])
      const lens = ctrl.slice(1).map((b, i) => Math.hypot(...sub(b, ctrl[i]!)))
      const total = lens.reduce((a, b) => a + b, 0)
      const pts: V3[] = []
      const radii: number[] = []
      for (let i = 0; i <= 10; i++) {
        let d = (i / 10) * total
        let k = 0
        while (k < lens.length - 1 && d > lens[k]!) d -= lens[k++]!
        pts.push(add(ctrl[k]!, sub(ctrl[k + 1]!, ctrl[k]!), Math.min(1, d / lens[k]!)))
        radii.push(S.legR[0] + (S.legR[1] - S.legR[0]) * smooth(0, 0.6, i / 10))
      }
      legs.push(tube('leg', pts, radii, 0))
    }
  let lo: V3 = [Infinity, Infinity, Infinity]
  let hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const l of legs)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i]!, l.bc[i]! - l.br)
      hi[i] = Math.max(hi[i]!, l.bc[i]! + l.br)
    }
  const bc = mul(add(lo, hi), 0.5)
  lo = sub(hi, lo)
  return {
    name: 'legs',
    k: 0.02,
    bc,
    br: Math.hypot(...lo) / 2,
    dist(x, y, z) {
      let d = 1e9
      for (const l of legs) {
        const lb = Math.hypot(x - l.bc[0], y - l.bc[1], z - l.bc[2]) - l.br
        if (lb > d + LEG_UNION_K) continue
        d = smin(d, l.dist(x, y, z), LEG_UNION_K)
      }
      return d
    },
    info(_x, _y, _z, out) {
      out.t = 0
      out.a = 0
      out.r = 0
    },
  }
}

function bodyParts(): Part[] {
  const { S } = derived()
  const neckFront = add(S.neck, [0.03, 0, 0])
  const neckBack = add(S.neck, [-0.05, 0, 0])
  return [
    tube('thorax', S.thorax.pts, S.thorax.radii, 0, [0, 1, 0]),
    tube('neck', [neckBack, neckFront], [S.neckR * 1.15, S.neckR], 0.03),
    ellipsoid('core', S.core.c, S.core.r, 0.03),
    ellipsoid('eyeL', S.eye.c, S.eye.r, S.eyeK),
    ellipsoid('eyeR', [S.eye.c[0], S.eye.c[1], -S.eye.c[2]], S.eye.r, S.eyeK),
    ellipsoid('frons', S.frons.c, S.frons.r, 0.035),
    ellipsoid('labrum', S.labrum.c, S.labrum.r, 0.022),
    abdomenPart(),
    legsPart(S),
  ]
}
const HEAD_PARTS = ['core', 'eyeL', 'eyeR', 'frons', 'labrum', 'neck']

// ── mouth ───────────────────────────────────────────────────────────────────
/** the mouthparts, from the labrum: the two mandibles under it meeting in the middle, the labium under them; the
 * pocket carved in behind; each piece's hinge (the mandibles' at their outer back corner, the labium's at its back) */
function mouthLayout(S: Shape) {
  const L = S.labrum
  const mr: V3 = [L.r[0] * 0.95, L.r[1] * 0.85, L.r[2] * 0.5]
  const mand = [1, -1].map((side) => {
    const c: V3 = [L.c[0] - L.r[0] * 0.12, L.c[1] - L.r[1] * 0.95, mr[2] * 0.95 * side]
    return { c, r: mr, hinge: [c[0] - mr[0] * 0.75, c[1] + mr[1] * 0.4, c[2] + mr[2] * 0.85 * side] as V3, side }
  })
  const lr: V3 = [L.r[0] * 1.3, L.r[1] * 0.55, L.r[2] * 0.95]
  const labC: V3 = [L.c[0] - L.r[0] * 0.6, L.c[1] - L.r[1] * 1.7, 0]
  const labium = { c: labC, r: lr, hinge: [labC[0] - lr[0] * 0.85, labC[1] + lr[1] * 0.6, 0] as V3 }
  const pocket = { c: [L.c[0] - L.r[0] * 0.3, L.c[1] - L.r[1] * 1.05, 0] as V3, r: L.r[2] * 0.95 }
  // where food goes: held low between the parted mandibles, over the dropped labium
  const at: V3 = [L.c[0] + L.r[0] * 0.35, L.c[1] - L.r[1] * 1.9, 0]
  return { mand, labium, pocket, at }
}

// ── wings ───────────────────────────────────────────────────────────────────
/** iq's polygon SDF in 2D (negative inside) */
function polygonSdf(v: P2[], px: number, pz: number) {
  let d = Infinity
  let sgn = 1
  for (let i = 0, j = v.length - 1; i < v.length; j = i, i++) {
    const [vix, viz] = v[i]!
    const [vjx, vjz] = v[j]!
    const ex = vjx - vix
    const ez = vjz - viz
    const wx = px - vix
    const wz = pz - viz
    const h = Math.min(1, Math.max(0, (wx * ex + wz * ez) / (ex * ex + ez * ez)))
    const bx = wx - ex * h
    const bz = wz - ez * h
    d = Math.min(d, bx * bx + bz * bz)
    const c1 = pz >= viz
    const c2 = pz < vjz
    const c3 = ex * wz > ez * wx
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) sgn = -sgn
  }
  return sgn * Math.sqrt(d)
}
/** a closed Catmull–Rom loop through the control points */
function loop(ctrl: P2[], per: number): P2[] {
  const n = ctrl.length
  const at = (i: number) => ctrl[((i % n) + n) % n]!
  const out: P2[] = []
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    for (let k = 0; k < per; k++) {
      const t = k / per
      const c = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t)
      out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  return out
}
function segDist(px: number, ps: number, a: P2, b: P2) {
  const ex = b[0] - a[0]
  const es = b[1] - a[1]
  const h = Math.min(1, Math.max(0, ((px - a[0]) * ex + (ps - a[1]) * es) / (ex * ex + es * es || 1)))
  return Math.hypot(px - a[0] - ex * h, ps - a[1] - es * h)
}

/** the veins' inked half-widths: the longitudinal ones, the crossveins (finer), the rim (the costa thicker) */
const VEIN_W = 0.0048
const CROSS_W = 0.0034
const RIM_W = 0.0045
const COSTA_W = 0.0075
const INK_CLAMP = 0.01
/** the ink inside the pterostigma: deeper than the veins' (its own band, see wingInk) */
const STIGMA_INK = -0.03

/** one wing's 2D fields rasterised: the outline's SDF, the veins' ink and the leading/trailing edges per span */
interface WingMap {
  span: number
  at: (a: Float32Array, u: number, s: number) => number
  d: Float32Array
  ink: Float32Array
}
const WG = { u0: -0.26, s0: -0.03, step: 0.0035 }

function wingMap(w: WingShape, S: Shape): WingMap {
  const outline = loop(w.outline, 8)
  const span = Math.max(...w.outline.map((p) => p[1]))
  const nu = Math.ceil((0.1 - WG.u0) / WG.step) + 1
  const ns = Math.ceil((span + 0.06 - WG.s0) / WG.step) + 1
  const d = new Float32Array(nu * ns)
  const ink = new Float32Array(nu * ns)
  for (let j = 0; j < ns; j++)
    for (let i = 0; i < nu; i++) d[i + nu * j] = polygonSdf(outline, WG.u0 + i * WG.step, WG.s0 + j * WG.step)
  // the leading (max u) and trailing (min u) edges along the span, from the raster
  const lead: number[] = []
  const trail: number[] = []
  for (let j = 0; j < ns; j++) {
    let lo = Infinity
    let hi = -Infinity
    for (let i = 0; i < nu; i++)
      if (d[i + nu * j]! < 0) {
        const u = WG.u0 + i * WG.step
        lo = Math.min(lo, u)
        hi = Math.max(hi, u)
      }
    lead.push(hi)
    trail.push(lo)
  }
  const sAt = (j: number) => WG.s0 + j * WG.step
  const valid = (j: number) => lead[j]! > trail[j]!
  // the longitudinal veins: curves at fixed fractions of the chord, root to tip (stopping short of the tip, where the
  // chord closes)
  const longs: P2[][] = S.veins.map((f) => {
    const pts: P2[] = []
    for (let j = 0; j < ns; j += 3) if (valid(j) && sAt(j) > 0.01 && sAt(j) < span * (0.985 - 0.06 * Math.abs(f - 0.5))) pts.push([lead[j]! + (trail[j]! - lead[j]!) * f, sAt(j)])
    return pts
  })
  // the crossveins: rungs between neighbouring veins (and the edges), staggered row by row, finer toward the tip
  const rungs: [P2, P2][] = []
  const fr = [0, ...S.veins, 1]
  for (let k = 0; k + 1 < fr.length; k++) {
    const off = (k % 2) * 0.5
    for (let s = S.cross * (0.8 + off); s < span * 0.95; s += S.cross * (s > span * 0.6 ? 0.8 : 1)) {
      const j = Math.round((s - WG.s0) / WG.step)
      if (j < 0 || j >= ns || !valid(j)) continue
      const c = lead[j]! - trail[j]!
      const a: P2 = [lead[j]! - c * fr[k]!, s]
      const b: P2 = [lead[j]! - c * fr[k + 1]!, s + S.cross * 0.12]
      rungs.push([a, b])
    }
  }
  const [st0, st1, stDepth] = S.stigma
  for (let j = 0; j < ns; j++)
    for (let i = 0; i < nu; i++) {
      const u = WG.u0 + i * WG.step
      const s = WG.s0 + j * WG.step
      const k = i + nu * j
      const inset = -d[k]!
      let v = Infinity
      for (const l of longs) for (let q = 1; q < l.length; q++) v = Math.min(v, segDist(u, s, l[q - 1]!, l[q]!) - VEIN_W)
      for (const [a, b] of rungs) v = Math.min(v, segDist(u, s, a, b) - CROSS_W)
      // the rim, the costa (the leading edge) thicker
      const jj = Math.max(0, Math.min(ns - 1, j))
      const nearLead = valid(jj) ? smooth(0.4, 0.15, (lead[jj]! - u) / Math.max(0.01, lead[jj]! - trail[jj]!)) : 0
      v = Math.min(v, inset - (RIM_W + (COSTA_W - RIM_W) * nearLead))
      let inkV = Math.max(-INK_CLAMP, Math.min(INK_CLAMP, v))
      // the pterostigma: a dark cell on the leading edge near the tip, framed by the veins
      if (valid(jj) && s > span * st0 - 0.02 && s < span * st1 + 0.02) {
        const c = lead[jj]! - trail[jj]!
        const du = Math.max(lead[jj]! - c * stDepth - u, u - lead[jj]!)
        const ds = Math.max(span * st0 - s, s - span * st1)
        const sd = Math.max(du, ds)
        const si = sd * 2 - 0.02
        if (si < inkV) inkV = Math.max(STIGMA_INK, si)
      }
      ink[k] = inkV
    }
  const at = (a: Float32Array, u: number, s: number) => {
    const fu = (u - WG.u0) / WG.step
    const fs = (s - WG.s0) / WG.step
    if (fu < 0 || fs < 0 || fu > nu - 1 || fs > ns - 1) return 1
    const i = Math.min(nu - 2, Math.floor(fu))
    const j = Math.min(ns - 2, Math.floor(fs))
    const x = fu - i
    const y = fs - j
    const k = i + nu * j
    return (a[k]! * (1 - x) + a[k + 1]! * x) * (1 - y) + (a[k + nu]! * (1 - x) + a[k + nu + 1]! * x) * y
  }
  return { span, at, d, ink }
}

/** the wing's mid-surface: a gentle bow up toward the tip, so edge-on it reads as a card, not a plank */
const wingBow = (s: number, span: number) => 0.035 * (s / span) ** 2

/** One wing card at rest, left side; its hinge. */
function wingPart(name: string, m: WingMap, w: WingShape, hinge: V3): Part {
  return {
    name,
    k: 0,
    bc: add(hinge, [-0.05, 0, m.span / 2]),
    br: m.span / 2 + 0.25,
    dist(x, y, z) {
      const u = x - hinge[0]
      const s = z - hinge[2]
      const dy = Math.abs(y - hinge[1] - wingBow(s, m.span)) - w.half
      if (dy > 0.03) return dy
      const d2 = m.at(m.d, u, s)
      const rr = w.half * 0.85
      const w0 = d2 + rr
      const w1 = dy + rr
      return Math.min(Math.max(w0, w1), 0) + Math.hypot(Math.max(w0, 0), Math.max(w1, 0)) - rr
    },
    info(x, _y, z, out) {
      out.t = (z - hinge[2]) / m.span
      out.a = x - hinge[0]
      out.r = 0
    },
  }
}

// ── palettes ────────────────────────────────────────────────────────────────
// 'thorax' first: a tile whose centre falls in an unpainted cell reads as the thorax
export const REGIONS = ['thorax', 'stripe', 'face', 'eye', 'mouth', 'mand', 'abd', 'ring', 'ring2', 'abd1', 'leg', 'wing', 'wingBase'] as const
export type Region = (typeof REGIONS)[number]
export const BARE_REGIONS: Region[] = ['mouth', 'eye']

export interface Palette {
  colors: Record<Region, Rgb>
  /** the eyes' glossy colour (sRGB hex) */
  eye: string
  /** the wings' veins and pterostigma */
  vein: Rgb
  stigma: Rgb
  /** the abdomen's rings: tile rows at the front of each segment, and which ring colour each segment wears in turn */
  ringRows: number
  rings: Region[]
  /** the thorax's stripes: how many per side and their width (arc length) */
  stripes: number
  stripeW: number
  /** how far out the wings' tinted base runs (fraction of the span) */
  wingBase: number
}

export const PALETTES: Record<Colours, Palette> = {
  // the darner's own: a green thorax and eyes, a sky-blue abdomen with black rings, clear wings with amber veins
  A: {
    colors: {
      thorax: [0x72, 0xb4, 0x4a],
      stripe: [0x3e, 0x74, 0x36],
      face: [0xc4, 0xd8, 0x5c],
      eye: [0x3d, 0x8e, 0x6c],
      mouth: [0x1e, 0x12, 0x14],
      mand: [0x7c, 0x84, 0x36],
      abd: [0x5a, 0xb2, 0xe8],
      ring: [0x26, 0x29, 0x36],
      ring2: [0x26, 0x29, 0x36],
      abd1: [0x78, 0xba, 0x52],
      leg: [0x36, 0x30, 0x32],
      wing: [0xf2, 0xf6, 0xee],
      wingBase: [0xe8, 0xcc, 0x86],
    },
    eye: '#2f8a6a',
    vein: [0xb4, 0x7c, 0x2c],
    stigma: [0x4e, 0x32, 0x22],
    ringRows: 1,
    rings: ['ring'],
    stripes: 1,
    stripeW: 0.05,
    wingBase: 0.06,
  },
  // pastel: peach and lilac, a mint abdomen ringed peach and lilac by turns, pink-tinted wings
  B: {
    colors: {
      thorax: [0xff, 0xbe, 0x98],
      stripe: [0xc4, 0xa6, 0xee],
      face: [0xff, 0xd9, 0xbc],
      eye: [0xa9, 0x8e, 0xe0],
      mouth: [0x3a, 0x1e, 0x30],
      mand: [0xe6, 0x9c, 0x8a],
      abd: [0xa4, 0xe6, 0xc6],
      ring: [0xff, 0xae, 0x86],
      ring2: [0xbc, 0x9c, 0xec],
      abd1: [0xff, 0xbe, 0x98],
      leg: [0x8c, 0x72, 0xb4],
      wing: [0xff, 0xe6, 0xf0],
      wingBase: [0xff, 0xb4, 0xd0],
    },
    eye: '#9a7fdc',
    vein: [0xcc, 0x78, 0xa8],
    stigma: [0x8a, 0x68, 0xc8],
    ringRows: 2,
    rings: ['ring', 'ring2'],
    stripes: 2,
    stripeW: 0.055,
    wingBase: 0.42,
  },
  // fiesta: the flame skimmer's fiery orange-red, fuchsia and marigold segment bands, orange-tinted wings with
  // turquoise veins
  C: {
    colors: {
      thorax: [0xf2, 0x5c, 0x2a],
      stripe: [0xe2, 0x24, 0x82],
      face: [0xff, 0x96, 0x3e],
      eye: [0xd8, 0x38, 0x1e],
      mouth: [0x2a, 0x0c, 0x12],
      mand: [0xc4, 0x3c, 0x22],
      abd: [0xee, 0x4c, 0x24],
      ring: [0xe2, 0x24, 0x82],
      ring2: [0xff, 0xb6, 0x1c],
      abd1: [0xf2, 0x5c, 0x2a],
      leg: [0x5c, 0x22, 0x20],
      wing: [0xff, 0xe4, 0xc4],
      wingBase: [0xff, 0xa4, 0x48],
    },
    eye: '#cf3a1c',
    vein: [0x1a, 0xae, 0xac],
    stigma: [0xd2, 0x1e, 0x74],
    ringRows: 2,
    rings: ['ring', 'ring2'],
    stripes: 2,
    stripeW: 0.05,
    wingBase: 0.5,
  },
}

/** a variant's colours */
export const paletteOf = (v: Variant) => PALETTES[coloursOf(v)]
export const libelulaPaper = (v: Variant): Paper => ({
  colors: REGIONS.map((r) => paletteOf(v).colors[r]),
  tileW: TILE_W,
  tileH: TILE_H,
  vox: VOX,
})
/** The wings' ink: the veins (ink < 0), then the pterostigma over them (its deeper band). */
export const wingInk = (v: Variant): Ink => [
  { below: 0, color: paletteOf(v).vein },
  { below: -0.02, color: paletteOf(v).stigma },
]

/** The abdomen's tile frame (see TileFrame): from S2 on, each segment's rows, its front `ringRows` a ring in the
 * segment's ring colour in turn (S1 is painted in the region grid, the thorax's colour). */
export function abdomenFrame(v: Variant): TileFrame {
  const { S, abdLen } = derived()
  const P = paletteOf(v)
  const rows = S.abd.segRows
  const regions: number[] = []
  for (const ring of P.rings)
    for (let r = 0; r < rows; r++) regions.push(REGIONS.indexOf(r < Math.min(P.ringRows, rows - 1) ? ring : 'abd'))
  const rIn = lerpTable(S.abd.r, 1)
  const rOut = lerpTable(S.abd.r, S.abd.segs - 0.5)
  const around = (r: number) => Math.max(5, Math.round((2 * Math.PI * r) / TILE_W))
  return { start: rows, rows: 1, regions, around: [around(rIn), around(rOut), 5], length: abdLen }
}

// ── paint ───────────────────────────────────────────────────────────────────
function regionOf(name: string, info: { t: number; a: number; r: number }, P: Palette): Region {
  switch (name) {
    case 'eyeL':
    case 'eyeR':
      return 'eye'
    case 'frons':
    case 'labrum':
      return 'face'
    case 'mand':
    case 'labium':
      return 'mand'
    case 'pocket':
      return 'mouth'
    case 'legs':
      return 'leg'
    case 'abdomen':
      // (S1 is painted 'abd1' by the caller; from S2 on the tile frame rings it)
      return 'abd'
    case 'wing':
      return info.t < P.wingBase ? 'wingBase' : 'wing'
    case 'thorax': {
      // stripes slanting down the thorax's sides (by the tube's own angle round it and its length), whole tiles wide
      const r = Math.max(0.04, info.r)
      for (let k = 0; k < P.stripes; k++) {
        const a0 = 1.0 + 0.7 * k + 0.55 * (info.t - 0.5)
        if (Math.abs(Math.abs(info.a) - a0) * r < P.stripeW / 2) return 'stripe'
      }
      return 'thorax'
    }
    default:
      return 'thorax'
  }
}

// ── skin ────────────────────────────────────────────────────────────────────
/** bones: 0 root (thorax, legs), 1 head, 2–5 the abdomen's chain */
export const BONES = 6
function skinner(legs: Part) {
  const { S, headAxis, abdBones } = derived()
  const D = S.abd.dir
  const along = abdBones.map((b) => dot(sub(b, S.abd.from), D))
  const BL = 0.05
  return (p: V3): number[] => {
    const w = [0, 0, 0, 0, 0, 0]
    if (legs.dist(...p) < 0.012) {
      w[0] = 1
      return w
    }
    const head = smooth(-0.02, 0.025, dot(sub(p, S.neck), headAxis))
    const s = dot(sub(p, S.abd.from), D)
    const abd = (1 - head) * smooth(-0.07, 0.01, s)
    const b = along.map((a, i) => (i === 0 ? 1 : smooth(a - BL, a + BL, s)))
    for (let i = 0; i < 4; i++) w[2 + i] = abd * (b[i]! - (b[i + 1] ?? 0))
    w[1] = head
    w[0] = Math.max(0, 1 - head - abd)
    return w
  }
}

// ── flaps ───────────────────────────────────────────────────────────────────
const tint = (rgb: Rgb, k: number): Rgb => [Math.min(255, rgb[0] * k), Math.min(255, rgb[1] * k), Math.min(255, rgb[2] * k)]
/** the share of the thorax's sampled flaps kept: a sparse fuzz (a darner's thorax is hairy) */
const FLAP_KEEP = 0.45

// ── assemble ────────────────────────────────────────────────────────────────
export interface Libelula {
  variant: Variant
  /** the skinned body (bones: see BONES); its index has the eye domes' triangles last, from `eyeStart` */
  body: THREE.BufferGeometry
  eyeStart: number
  /** the wings at rest: fore left, hind left, fore right, hind right; and their hinges */
  wings: THREE.BufferGeometry[]
  hinges: V3[]
  /** the mouthparts at rest (left mandible, right mandible, labium) and their hinges */
  mouth: THREE.BufferGeometry[]
  mouthHinges: V3[]
  /** where food goes into the mouth (rest pose, on the head) */
  mouthAt: V3
  /** the bones' pivots: neck, then the abdomen's chain */
  neck: V3
  abdBones: V3[]
  /** where the front legs cup the prey (rest pose), and the lowest foot (the reed's top when perched) */
  basket: V3
  feet: V3
  tiles: Tiles
  flaps: Flap[]
}

function boundsOf(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  return { min, max }
}

/** constant paper attributes on a piece meshed apart: no ink, off the abdomen's tile frame */
function plainPaper(g: THREE.BufferGeometry) {
  const n = (g.attributes.position as THREE.BufferAttribute).count
  g.setAttribute('ink', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1))
  g.setAttribute('tileFrame', new THREE.BufferAttribute(new Float32Array(n * 4), 4))
  g.setAttribute('tileAxis', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
  return g
}

/** a geometry mirrored across z (winding reversed) */
function mirrorZ(g: THREE.BufferGeometry) {
  const out = g.clone()
  for (const name of ['position', 'normal']) {
    const a = out.attributes[name] as THREE.BufferAttribute
    for (let i = 0; i < a.count; i++) a.setZ(i, -a.getZ(i))
  }
  const index = out.index!
  for (let i = 0; i < index.count; i += 3) {
    const b = index.getX(i + 1)
    index.setX(i + 1, index.getX(i + 2))
    index.setX(i + 2, b)
  }
  return out
}

/** the mouthparts' simplification: small round pieces, a few hundred triangles each */
const MOUTH_SIMPLIFY: SimplifySettings = { error: 0.0015, weights: { normal: 2 } }
/** A small ellipsoid piece meshed on its own (a mandible, the labium). */
function pieceMesh(c: V3, r: V3, simplify: boolean) {
  const part = ellipsoid('piece', c, r, 0)
  const pad = 0.012
  const g = plainPaper(surfaceNets(fieldOf([part]), sub(c, add(r, [pad, pad, pad])), add(c, add(r, [pad, pad, pad])), MOUTH_MESH_H))
  return simplify ? simplifyMesh(g, MOUTH_SIMPLIFY) : g
}

/** `variant`: the colours the damselfly wears (CA, CB, CC). `simplify`: null keeps the mesher's full grid. */
export function buildLibelula(variant: Variant, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Libelula {
  const { S, seg, abdLen, abdBones } = derived()
  const P = paletteOf(variant)
  const parts = bodyParts()
  const legs = parts[parts.length - 1]!
  const abdomen = parts[parts.length - 2]!
  const plain = fieldOf(parts)
  const M = mouthLayout(S)
  // the mouth pocket, carved in under the labrum
  const field: Field = (x, y, z) => {
    const d = plain(x, y, z)
    const q = M.pocket
    return -smin(-d, Math.hypot(x - q.c[0], (y - q.c[1]) * 1.2, z - q.c[2]) - q.r, 0.012)
  }
  const b = boundsOf(parts, 0.03)
  const mesh = surfaceNets(field, b.min, b.max, S.meshH)
  const npos = mesh.attributes.position as THREE.BufferAttribute
  const n0 = npos.count
  // the abdomen's tile frame per vertex: (cos a, sin a, s, on), and its axis
  const frame = new Float32Array(n0 * 4)
  const axis = new Float32Array(n0 * 3)
  const D = S.abd.dir
  const up = norm(sub([0, 1, 0], mul(D, D[1])))
  const side = cross(D, up)
  const eyeParts = parts.filter((q) => q.name.startsWith('eye'))
  const otherHead = parts.filter((q) => HEAD_PARTS.includes(q.name) && !q.name.startsWith('eye'))
  const eyeEdge = (p: V3) => Math.min(...eyeParts.map((q) => q.dist(...p))) - Math.min(...otherHead.map((q) => q.dist(...p)))
  const lock = new Uint8Array(n0)
  for (let i = 0; i < n0; i++) {
    const p: V3 = [npos.getX(i), npos.getY(i), npos.getZ(i)]
    const q = sub(p, S.abd.from)
    const s = dot(q, D)
    const onAbd = s > 0 && legs.dist(...p) > 0.02 && abdomen.dist(...p) < 0.012
    if (onAbd) {
      const r = sub(q, mul(D, s))
      const a = Math.atan2(dot(r, side), dot(r, up))
      frame.set([Math.cos(a), Math.sin(a), s, 1], i * 4)
    }
    axis.set(D, i * 3)
    // keep the eye domes' edge fine (their own material ends there) and the mouth pocket's rim
    if (Math.abs(eyeEdge(p)) < 0.012 && p[0] > S.neck[0]) lock[i] = 1
    if (Math.hypot(...sub(p, M.pocket.c)) < M.pocket.r * 1.6) lock[i] = 1
  }
  mesh.setAttribute('tileFrame', new THREE.BufferAttribute(frame, 4))
  mesh.setAttribute('tileAxis', new THREE.BufferAttribute(axis, 3))
  mesh.setAttribute('ink', new THREE.BufferAttribute(new Float32Array(n0).fill(1), 1))
  const body = simplify ? simplifyMesh(mesh, simplify, lock) : mesh

  // skin, and the eye domes' triangles sorted last
  const pos = body.attributes.position as THREE.BufferAttribute
  const skin = skinner(legs)
  const idx = new Uint16Array(pos.count * 4)
  const wts = new Float32Array(pos.count * 4)
  for (let i = 0; i < pos.count; i++) {
    const w = skin([pos.getX(i), pos.getY(i), pos.getZ(i)])
    const order = w.map((x, k) => [x, k] as const).sort((a, c) => c[0] - a[0]).slice(0, 4)
    const total = order.reduce((s, [x]) => s + x, 0) || 1
    order.forEach(([x, k], j) => {
      idx[i * 4 + j] = k
      wts[i * 4 + j] = x / total
    })
  }
  body.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4))
  body.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wts, 4))
  const index = body.index!
  const rest: number[] = []
  const eyeTris: number[] = []
  for (let t = 0; t < index.count; t += 3) {
    const v = [index.getX(t), index.getX(t + 1), index.getX(t + 2)]
    const c: V3 = [0, 0, 0]
    for (const k of v) for (let j = 0; j < 3; j++) c[j] = c[j]! + [pos.getX(k), pos.getY(k), pos.getZ(k)][j]! / 3
    ;(eyeEdge(c) < 0 && c[0] > S.neck[0] ? eyeTris : rest).push(...v)
  }
  body.setIndex([...rest, ...eyeTris])
  const eyeStart = rest.length

  // the mouthparts
  const mouth = [...M.mand.map((m) => pieceMesh(m.c, m.r, !!simplify)), pieceMesh(M.labium.c, M.labium.r, !!simplify)]
  const mouthHinges = [...M.mand.map((m) => m.hinge), M.labium.hinge]

  // the wings: hinged on the thorax's top, their roots sunk in it
  const thorax = parts[0]!
  const hingeOf = (w: WingShape): V3 => {
    const top = hitSurface((x, y, z) => thorax.dist(x, y, z), [w.x, 0, w.z], [0, 1, 0]).p
    return [w.x, top[1] - 0.022, w.z]
  }
  const maps = [wingMap(S.fore, S), wingMap(S.hind, S)]
  const shapes = [S.fore, S.hind]
  const hingesL = shapes.map(hingeOf)
  const wingParts: Part[] = []
  const wingsL = shapes.map((w, i) => {
    const m = maps[i]!
    const h = hingesL[i]!
    const part = wingPart('wing', m, w, h)
    wingParts.push(part, { ...part, name: 'wing', bc: [part.bc[0], part.bc[1], -part.bc[2]], dist: (x, y, z) => part.dist(x, y, -z), info: (x, y, z, o) => part.info(x, y, -z, o) })
    const min: V3 = [h[0] + WG.u0 - 0.01, h[1] - 0.03, h[2] - 0.02]
    const max: V3 = [h[0] + 0.1, h[1] + 0.06, h[2] + m.span + 0.02]
    const fine = plainPaper(surfaceNets(fieldOf([part]), min, max, WING_MESH_H))
    const wp = fine.attributes.position as THREE.BufferAttribute
    const wi = fine.attributes.ink as THREE.BufferAttribute
    for (let k = 0; k < wp.count; k++) wi.setX(k, m.at(m.ink, wp.getX(k) - h[0], wp.getZ(k) - h[2]))
    return simplify ? simplifyMesh(fine, WING_SIMPLIFY) : fine
  })
  const wings = [...wingsL, ...wingsL.map(mirrorZ)]
  const hinges = [...hingesL, ...hingesL.map((h): V3 => [h[0], h[1], -h[2]])]

  // the region grid, over the body, the mouthparts and the wings at rest
  const pieces: Part[] = [
    ...M.mand.map((m) => ellipsoid('mand', m.c, m.r, 0)),
    ellipsoid('labium', M.labium.c, M.labium.r, 0),
  ]
  const pocket: Part = {
    name: 'pocket',
    k: 0,
    bc: M.pocket.c,
    br: M.pocket.r,
    dist: (x, y, z) => Math.max(-(Math.hypot(x - M.pocket.c[0], (y - M.pocket.c[1]) * 1.2, z - M.pocket.c[2]) - M.pocket.r), plain(x, y, z) - 0.03),
    info: (_x, _y, _z, o) => ((o.t = 0), (o.a = 0), (o.r = 0)),
  }
  const all = [...parts, ...pieces, pocket, ...wingParts]
  const pb = boundsOf(all, 0.04)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((pb.max[i]! - pb.min[i]!) / VOX) + 1) as V3
  const data = new Uint8Array(dims[0] * dims[1] * dims[2])
  const info = { t: 0, a: 0, r: 0 }
  for (let k = 0; k < dims[2]; k++)
    for (let j = 0; j < dims[1]; j++)
      for (let i = 0; i < dims[0]; i++) {
        const p: V3 = [pb.min[0] + (i + 0.5) * VOX, pb.min[1] + (j + 0.5) * VOX, pb.min[2] + (k + 0.5) * VOX]
        let best = VOX * 3
        let part: Part | null = null
        // by the body's surface the body's own colours win (no wing tint on the thorax round the wing roots)
        const onBody = Math.abs(plain(...p)) < VOX * 1.2
        for (const q of all) {
          if (onBody && q.name === 'wing') continue
          if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > best) continue
          // (the mouthparts win their own surface over the pocket's walls round them)
          const d = q.dist(...p) - (q.name === 'mand' || q.name === 'labium' ? 0.008 : 0)
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part) continue
        // a cell by a mandible or the labium is theirs, never the pocket's dark (their tiles sample just off them)
        if (part.name === 'pocket') for (const q of pieces) if (q.dist(...p) < VOX * 1.2) part = q
        part.info(...p, info)
        const name = part.name === 'abdomen' && info.t * abdLen < seg ? 'abdS1' : part.name
        const reg: Region = name === 'abdS1' ? 'abd1' : regionOf(name, info, P)
        data[i + dims[0] * (j + dims[1] * k)] = REGIONS.indexOf(reg)
      }
  const tiles: Tiles = { data, min: pb.min, dims }

  // the thorax's fuzz: silhouette flaps on the thorax only (not by the legs, the wing roots or the neck)
  const flaps = outlineFlaps(
    mesh,
    flapSettings,
    (p) => {
      if (thorax.dist(...p) > 0.01 || legs.dist(...p) < 0.03 || abdomen.dist(...p) < 0.02) return null
      if (p[1] > hingesL[0]![1] - 0.03 && Math.abs(p[2]) < 0.09) return null
      if (p[0] > S.neck[0] - 0.04) return null
      const h = hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7)
      if (h > FLAP_KEEP) return null
      return tint(P.colors.thorax, h < FLAP_KEEP * 0.4 ? 0.9 : 1.04)
    },
    (p) => norm([-1, p[1] < 0 ? -0.4 : 0.1, 0]),
    23,
  )

  const front = S.legs[0]!
  const feetY = Math.min(...S.legs.map((l) => l[2]![1])) - S.legR[1]
  return {
    variant,
    body,
    eyeStart,
    wings,
    hinges,
    mouth,
    mouthHinges,
    mouthAt: M.at,
    neck: S.neck,
    abdBones,
    basket: [front[2]![0] - 0.02, front[2]![1] + 0.05, 0],
    feet: [(S.legs[0]![2]![0] + S.legs[2]![2]![0]) / 2, feetY + 0.025, 0],
    tiles,
    flaps,
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface WingPose {
  /** raised (+ = tip up), swept (+ = forward), twisted about the span (+ = leading edge up), folded back over the
   * body (+ = the raised wing's tip turned back toward the tail: the damselfly's rest) */
  elev: number
  sweep: number
  twist: number
  back: number
}
export interface LibelulaPose {
  /** the body's offset (forward, up), pitch (+ = nose up) and bank */
  x: number
  y: number
  pitch: number
  roll: number
  headYaw: number
  headPitch: number
  /** the abdomen's bend (+ = tip up), spread down its chain, and its sway */
  abd: number
  abdYaw: number
  fore: WingPose
  hind: WingPose
  /** the mandibles parted (rad) and the labium dropped (rad) */
  mand: number
  lab: number
  /** the paper mosquito: where (in `space`: the stage's model space, the thorax's, or the head's rest coordinates),
   * its size and whether it shows */
  prey: { at: V3; space: 'model' | 'root' | 'head'; scale: number; on: boolean }
  /** the paper reed shows (the perch) */
  reed: boolean
}

/** How much of each motion (1 = as designed), the wingbeat (Hz) and the clip's rate (× its speed). */
export interface LibelulaAmount {
  wings: number
  beat: number
  body: number
  head: number
  abdomen: number
  mouth: number
  rate: number
}
export const BEAT_HZ = 7
export const LIBELULA_AMOUNT: LibelulaAmount = { wings: 1, beat: BEAT_HZ, body: 1, head: 1, abdomen: 1, mouth: 1, rate: 1 }

const W = (elev = 0, sweep = 0, twist = 0, back = 0): WingPose => ({ elev, sweep, twist, back })
/** the damselfly's wings at rest: raised upright and turned back together over the abdomen (the hind pair a little
 * further out, so the four cards lie side by side) */
const FOLDED = { fore: W(1.52, 0, 0, 1.5), hind: W(1.4, 0, 0, 1.47) }
const mixW = (a: WingPose, b: WingPose, k: number): WingPose => ({
  elev: a.elev + (b.elev - a.elev) * k,
  sweep: a.sweep + (b.sweep - a.sweep) * k,
  twist: a.twist + (b.twist - a.twist) * k,
  back: a.back + (b.back - a.back) * k,
})
const NO_PREY = { at: [0, 0, 0] as V3, space: 'model' as const, scale: 1, on: false }

/** the still pose: hovering, the wings folded together over its back */
export function frozenPose(): LibelulaPose {
  return {
    x: 0,
    y: 0,
    pitch: 0.02,
    roll: 0,
    headYaw: 0,
    headPitch: 0,
    abd: 0.02,
    abdYaw: 0,
    fore: FOLDED.fore,
    hind: FOLDED.hind,
    mand: 0,
    lab: 0,
    prey: NO_PREY,
    reed: false,
  }
}

/** a wingbeat: elevation round `base` by `amp`, the twist leading (leading edge down on the downstroke); the hind
 * pair leads the fore pair by `lead` (rad of the stroke) */
function beat(w: number, base: number, amp: number, lead: number): { fore: WingPose; hind: WingPose } {
  const one = (ph: number) => W(base + amp * Math.cos(ph), 0.06 * Math.sin(ph), -0.45 * (amp / 0.5) * Math.sin(ph), 0)
  return { fore: one(w), hind: one(w + lead) }
}
const HIND_LEAD = 1.6
const easeInOut = (x: number) => smooth(0, 1, x)

/**
 * Hover and dart (the way of moving): hovers on the spot with the wings a blur of small fast strokes, then darts
 * forward nose-down in a burst of wider strokes, brakes and drifts back to its spot.
 */
export function hoverPose(t: number, a: LibelulaAmount = LIBELULA_AMOUNT): LibelulaPose {
  const tt = t * a.rate
  const ph = tt % 3.2
  const w = 2 * Math.PI * a.beat * tt
  const dart = smooth(1.6, 1.9, ph)
  const back = smooth(2.0, 3.15, ph)
  const burst = Math.exp(-(((ph - 1.75) / 0.18) ** 2))
  const x = a.body * 0.55 * (dart - back) + 0.02 * Math.sin(tt * 1.7)
  const st = beat(w, 0.12, a.wings * (0.36 + 0.22 * burst), HIND_LEAD)
  return {
    x,
    y: a.body * (0.025 * Math.sin(tt * 2.3) + 0.012 * Math.cos(w)),
    pitch: a.body * (-0.2 * burst + 0.08 * Math.exp(-(((ph - 2.05) / 0.15) ** 2))),
    roll: a.body * 0.04 * Math.sin(tt * 1.3),
    headYaw: a.head * 0.12 * Math.sin(tt * 0.9),
    headPitch: a.head * 0.06 * burst,
    abd: a.abdomen * (0.03 * Math.sin(tt * 2.1) + 0.08 * burst),
    abdYaw: a.abdomen * 0.03 * Math.sin(tt * 1.1),
    ...st,
    mand: 0,
    lab: 0,
    prey: NO_PREY,
    reed: false,
  }
}

/** Idle: hovering in place, the head snapping round to look about, the abdomen bobbing. */
export function idlePose(t: number, a: LibelulaAmount = LIBELULA_AMOUNT): LibelulaPose {
  const tt = t * a.rate
  const w = 2 * Math.PI * a.beat * 0.85 * tt
  const LOOKS = [0, 0.42, 0.42, -0.3, 0.12, -0.45, -0.1, 0.3]
  const k = Math.floor(tt / 1.1)
  const f = (tt / 1.1) % 1
  const from = LOOKS[((k % LOOKS.length) + LOOKS.length) % LOOKS.length]!
  const to = LOOKS[(((k + 1) % LOOKS.length) + LOOKS.length) % LOOKS.length]!
  const yaw = from + (to - from) * smooth(0.75, 0.92, f)
  const st = beat(w, 0.1, a.wings * 0.3, HIND_LEAD)
  return {
    x: 0.015 * Math.sin(tt * 0.8),
    y: a.body * (0.03 * Math.sin(tt * 1.6) + 0.01 * Math.cos(w)),
    pitch: a.body * 0.03 * Math.sin(tt * 1.6 + 1),
    roll: a.body * 0.03 * Math.sin(tt * 0.7),
    headYaw: a.head * yaw,
    headPitch: a.head * 0.08 * Math.sin(tt * 0.6),
    abd: a.abdomen * (0.09 * Math.sin(2 * Math.PI * 0.6 * tt) + 0.02),
    abdYaw: a.abdomen * 0.04 * Math.sin(tt * 0.9),
    ...st,
    mand: 0,
    lab: 0,
    prey: NO_PREY,
    reed: false,
  }
}

/**
 * Eat: hovering, it spots a paper mosquito ahead, darts at it and scoops it in the leg basket, backs off carrying it
 * up to the mouth, then the mandibles part sideways and the labium drops (the dark mouth behind them), a few chews as
 * the mosquito shrinks into it, and the mouth shuts.
 */
export const EAT_PERIOD = 6.4
export function eatPose(t: number, a: LibelulaAmount, m: Pick<Libelula, 'basket' | 'mouthAt'>): LibelulaPose {
  const tt = t * a.rate
  const ph = tt % EAT_PERIOD
  const w = 2 * Math.PI * a.beat * 0.85 * tt
  const reach = 0.6
  const dart = smooth(1.2, 1.5, ph)
  const back = smooth(1.6, 2.4, ph)
  const x = a.body * reach * (dart - back)
  const caught = ph > 1.48
  // the mosquito: ahead of the legs, then in the basket, carried up to the mouth, then into it as it is chewed
  const preyStart: V3 = [m.basket[0] + reach, m.basket[1] + 0.02 + 0.03 * Math.sin(tt * 5), 0.02 * Math.sin(tt * 3.1)]
  let prey: LibelulaPose['prey']
  const lift = smooth(1.75, 2.35, ph)
  const chewed = smooth(2.5, 4.4, ph)
  if (!caught) prey = { at: preyStart, space: 'model', scale: 1, on: true }
  else if (ph < 2.35) prey = { at: add(m.basket, sub(m.mouthAt, m.basket), lift), space: 'root', scale: 1, on: true }
  else prey = { at: add(m.mouthAt, [-0.05 * chewed, 0.02 * chewed, 0]), space: 'head', scale: 0.8 - 0.65 * chewed, on: ph < 4.6 }
  // the mouth: open wide as the prey arrives, four chews, shut
  const open = smooth(2.15, 2.4, ph) * (1 - smooth(5.0, 5.35, ph))
  const chewPh = Math.max(0, ph - 2.6)
  const chew = ph > 2.6 && ph < 5.0 ? 0.5 + 0.5 * Math.cos(2 * Math.PI * chewPh / 0.6) : 1
  const gape = open * (0.3 + 0.7 * chew)
  const st = beat(w, 0.12, a.wings * (0.3 + 0.2 * Math.exp(-(((ph - 1.35) / 0.2) ** 2))), HIND_LEAD)
  return {
    x,
    y: a.body * 0.02 * Math.sin(tt * 1.9),
    pitch: a.body * (-0.18 * Math.exp(-(((ph - 1.4) / 0.2) ** 2)) - 0.12 * lift * (1 - smooth(5.0, 5.8, ph))),
    roll: 0,
    headYaw: 0,
    headPitch: a.head * (-0.1 * smooth(0.4, 1.0, ph) * (1 - dart) - 0.22 * open),
    abd: a.abdomen * (0.05 * Math.sin(tt * 2) + 0.1 * open),
    abdYaw: 0,
    ...st,
    mand: a.mouth * 0.75 * gape,
    lab: a.mouth * 0.7 * gape,
    prey,
    reed: false,
  }
}
/** ?clip=eat&freeze=1: the mouth wide open, the mosquito at it */
export const EAT_OPEN_AT = 3.2

/**
 * Flap: the wings open off their rest and beat slowly through big strokes, fore and hind out of phase, the body
 * bobbing to them, then settle back: they open out of their fold over the back and fold again.
 */
export const FLAP_HZ = 1.5
export function flapPose(t: number, a: LibelulaAmount): LibelulaPose {
  const tt = t * a.rate
  const ph = tt % 4.4
  const rest = frozenPose()
  const open = smooth(0.15, 0.6, ph) * (1 - smooth(3.5, 4.1, ph))
  const w = 2 * Math.PI * FLAP_HZ * ph
  const st = beat(w, 0.2, a.wings * 0.85, -2.4)
  return {
    ...rest,
    y: a.body * open * 0.06 * Math.sin(w + 0.6),
    pitch: rest.pitch + a.body * open * 0.06 * Math.sin(w),
    abd: a.abdomen * open * 0.08 * Math.sin(w - 0.8),
    fore: mixW(rest.fore, st.fore, open),
    hind: mixW(rest.hind, st.hind, open),
  }
}
/** the fore wings at the top of a stroke (open fully), the hind ones low */
export const FLAP_WIDE_AT = 4 / 3

/**
 * Perch: hovers down onto the tip of a paper reed, the legs gripping it; the wings stop and fold together over its
 * back, the abdomen lifts into the obelisk pose, the head looks about, then the
 * abdomen comes down and it lifts off.
 */
export const PERCH_PERIOD = 8
export function perchPose(t: number, a: LibelulaAmount): LibelulaPose {
  const tt = t * a.rate
  const ph = tt % PERCH_PERIOD
  const land = smooth(0.2, 1.6, ph) * (1 - smooth(6.9, 7.8, ph))
  const settled = smooth(1.5, 2.3, ph) * (1 - smooth(6.6, 7.0, ph))
  const obelisk = smooth(2.4, 3.6, ph) * (1 - smooth(5.8, 6.6, ph))
  const w = 2 * Math.PI * a.beat * 0.85 * tt
  const flying = beat(w, 0.12, a.wings * 0.32, HIND_LEAD)
  const perched = FOLDED
  const look = 0.35 * Math.sin(tt * 1.4) * smooth(3.0, 3.6, ph) * (1 - smooth(5.4, 5.9, ph))
  return {
    x: -0.2 * (1 - land),
    y: 0.38 * (1 - land),
    pitch: 0.06 * (1 - land) - 0.03 * obelisk,
    roll: 0,
    headYaw: a.head * look,
    headPitch: a.head * 0.1 * obelisk,
    abd: a.abdomen * (1.15 * obelisk + 0.03 * Math.sin(tt * 2)),
    abdYaw: 0,
    fore: mixW(flying.fore, perched.fore, settled),
    hind: mixW(flying.hind, perched.hind, settled),
    mand: 0,
    lab: 0,
    prey: NO_PREY,
    reed: true,
  }
}
export const PERCH_AT = 4.6

/** how the abdomen's bend is shared down its chain (waist first) */
export const ABD_SHARE = [0.34, 0.28, 0.22, 0.16]

const _q = new THREE.Quaternion()
const X = new THREE.Vector3(1, 0, 0)
const Y = new THREE.Vector3(0, 1, 0)
const Z = new THREE.Vector3(0, 0, 1)
/** A wing's hinge rotation; side +1 = left (+z): fold back (about z), sweep (y), raise (x), twist about the span (z). */
export function wingQuaternion(p: WingPose, side: 1 | -1, out: THREE.Quaternion) {
  out.setFromAxisAngle(Z, p.back)
  out.multiply(_q.setFromAxisAngle(Y, p.sweep * side))
  out.multiply(_q.setFromAxisAngle(X, -p.elev * side))
  out.multiply(_q.setFromAxisAngle(Z, p.twist))
  return out
}
