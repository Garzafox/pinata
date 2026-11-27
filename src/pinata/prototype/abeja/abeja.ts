// PROTOTYPE — la abeja: a piñata bee, built procedurally once, in a rest pose (standing), then posed by bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a head (a tilted ellipsoid and the clypeus below its
//             front, a rounded inverted triangle head-on) with the two compound eyes blended into its sides as low
//             kidney domes, a soft neck pinch, a fuzzy round thorax, a soft waist and a striped teardrop abdomen, six
//             jointed legs (hip → knee → ankle → toe tubes, unioned with a tiny blend, then blended on) and the orange
//             pollen loads on the hind tibiae. A mouth pocket is carved under the clypeus. Space: +x forward (head),
//             +y up, +z the bee's left; built at its real size beside the fox (no model scale), so its tiles are the fox's.
//   eyes    — the eye domes are part of the body's surface: their triangles are sorted last in the index (`eyeStart`)
//             and drawn with a glossy material of their own (the stage), so the eyes are sculpted, never stuck on.
//   mouth   — the two mandibles under the clypeus and the proboscis are small pieces meshed on their own, hinged on
//             the head: eating, the mandibles part sideways over the dark pocket and the proboscis swings out between
//             them and laps.
//   antennae— elbowed: a scape and a flagellum per side, meshed apart, hinged on the head and at the elbow.
//   wings   — four thin paper cards (fore and hind, per side), each meshed on its own and hinged at the thorax's top
//             (the right ones the left mirrored), drawn as translucent tissue with a few inked veins (the libélula's).
//   paint   — a 3D grid of regions: the abdomen's bands by its own axis (for the cells by the waist; its tiles take the
//             frame's rings), legs, pollen, head, face, wings.
//   skin    — root (thorax), head (neck pivot), two abdomen bones (waist, mid: the waggle) and a femur and tibia bone
//             per leg (16 bones).
//   the bee — the user's pick (pass 2): a bumblebee's shape (a big furry barrel, a short blunt abdomen in three wide
//             bands, a broad head, short wings) in the honeybee's real colours (gold-brown fuzz, amber and near-black
//             bands, a dark head and legs, clear wings).
//   bands   — the abdomen's tiles are laid round it in rings (../paper/tileMaterial.ts TileFrame), so each band is whole
//             rows of tiles with a straight edge along its own axis.
import * as THREE from 'three'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type V3, ellipsoid, fieldOf, hitSurface, smin, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, TileFrame, Tiles } from '../paper/tileMaterial'

/** the fox's paper tile */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** region grid cell */
export const VOX = 0.02
/** the body's simplification: half a mesher cell, the normals weighed 3 */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.005, weights: { normal: 3 } }
/** the wings': nearly flat cards; the veins' ink weighs heavily (triangles line up along each ink edge) */
const WING_SIMPLIFY: SimplifySettings = { error: 0.004, weights: { normal: 1.5, ink: 40 } }
const WING_MESH_H = 0.005
const PIECE_MESH_H = 0.0045
/** the ground under the hovering bee (model units below the thorax's centre) and the paper flower's height */
export const GROUND = -0.62
export const FLOWER_H = 0.36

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
const mirror = (p: V3): V3 => [p[0], p[1], -p[2]]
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

// ── the shapes ──────────────────────────────────────────────────────────────
interface WingShape {
  /** where the hinge sits along the body (x) and out from the midline (z); its height is found on the thorax */
  x: number
  z: number
  /** the outline, in (u forward along the chord, s outward along the span) from the hinge: a closed loop */
  outline: P2[]
  /** half the card's thickness */
  half: number
}

interface LegShape {
  /** hip (sunk in the thorax), knee, ankle, toe (left side; the right mirrors z), and the radius at each */
  pts: [V3, V3, V3, V3]
  r: [number, number, number, number]
}

/** A wing's pose: raised (+ = tip up), swept (+ = forward, − = back over the body), twisted (+ = leading edge up). */
export interface WingPose {
  elev: number
  sweep: number
  twist: number
}

interface Shape {
  meshH: number
  /** the head: a tilted ellipsoid (pitch about z, − = the face turned down), the clypeus below its front */
  head: { c: V3; r: V3; pitch: number; taper: number }
  face: { c: V3; r: V3 }
  /** the compound eye (left): placed on the head's surface along `dir` (from the head's centre), its radii (along,
   * up, out), how far it stands proud of the head, its lean (rad about its outward axis, + = top back) */
  eye: { dir: V3; r: V3; proud: number; lean: number; k: number }
  neck: { a: V3; b: V3; r: number }
  /** where the head bone turns (between thorax and head) */
  neckPivot: V3
  thorax: { c: V3; r: V3 }
  /** the abdomen: straight from `from` along `dir`, `len` long, radius by fraction of the length; where its paint's
   * bands meet (fractions of the length: base, dark, base… from the waist; with an even count the tip band is dark);
   * its blend into the thorax, and how far its tip rounds off past the profile */
  abd: { from: V3; dir: V3; len: number; r: [number, number][]; bands: number[]; k: number; tip: number }
  /** front, mid, hind */
  legs: [LegShape, LegShape, LegShape]
  /** the pollen load on the hind tibia: how far along it (knee → ankle) and its radii */
  pollen: { at: number; r: V3 }
  fore: WingShape
  hind: WingShape
  /** the wings' veins: chord fractions, how far out along the span they run, the crossveins' spacing and reach */
  veins: number[]
  veinEnd: number
  cross: number
  crossEnd: number
  /** the folded wings' pose at rest (lying back over the abdomen in a narrow V) */
  fold: { fore: WingPose; hind: WingPose }
  /** the antenna (left): its root on the head along `dir` from the head's centre, the scape's direction and length,
   * the flagellum's, the radius, and a club at its tip (× the radius; 1 = none) */
  antenna: { dir: V3; scape: V3; scapeLen: number; flag: V3; flagLen: number; r: number; club: number }
  /** the proboscis's length and radius */
  prob: { len: number; r: number }
  /** the share of sampled outline flaps kept (fuzz), on the thorax and head; on the abdomen's front up to `abdFuzz` */
  fuzz: number
  abdFuzz: number
}

/** a honeybee forewing: a near-straight leading edge, a rounded tip, the trailing edge swelling behind */
const FOREWING: P2[] = [
  [0.012, 0.0],
  [0.026, 0.08],
  [0.04, 0.2],
  [0.046, 0.32],
  [0.04, 0.42],
  [0.016, 0.49],
  [-0.025, 0.505],
  [-0.068, 0.47],
  [-0.1, 0.37],
  [-0.112, 0.24],
  [-0.088, 0.11],
  [-0.045, 0.035],
  [-0.014, 0.0],
]
/** the hind wing: smaller, slimmer, more even */
const HINDWING: P2[] = [
  [0.01, 0.0],
  [0.02, 0.1],
  [0.022, 0.2],
  [0.012, 0.29],
  [-0.015, 0.33],
  [-0.05, 0.31],
  [-0.072, 0.22],
  [-0.068, 0.1],
  [-0.035, 0.03],
  [-0.012, 0.0],
]
const scaled2 = (o: P2[], ku: number, ks: number): P2[] => o.map(([u, s]) => [u * ku, s * ks])

// a bumblebee (Bombus): a big furry barrel (thorax and a short, blunt, deep abdomen nearly as broad), a broad head with
// smaller oval eyes, thick hairy legs with big pollen baskets, short wings for its bulk
const SHAPE: Shape = {
  meshH: 0.009,
  head: { c: [0.228, -0.04, 0], r: [0.07, 0.112, 0.128], pitch: -0.35, taper: 0.22 },
  face: { c: [0.27, -0.108, 0], r: [0.044, 0.06, 0.074] },
  eye: { dir: [0.3, 0.16, 1], r: [0.036, 0.072, 0.026], proud: 0.01, lean: 0.12, k: 0.015 },
  neck: { a: [0.13, -0.01, 0], b: [0.18, -0.025, 0], r: 0.075 },
  neckPivot: [0.16, -0.018, 0],
  thorax: { c: [0, 0.02, 0], r: [0.158, 0.158, 0.163] },
  abd: {
    from: [-0.12, 0.0, 0],
    dir: norm([-1, -0.18, 0]),
    len: 0.3,
    r: [
      [0, 0.12],
      [0.1, 0.152],
      [0.36, 0.168],
      [0.62, 0.158],
      [0.86, 0.12],
      [1, 0.07],
    ],
    // (a third each: four rows of tiles, the TileFrame's rings, see ABD_FRAME)
    bands: [1 / 3, 2 / 3],
    k: 0.07,
    tip: 0.05,
  },
  legs: [
    {
      pts: [
        [0.09, -0.1, 0.05],
        [0.138, -0.16, 0.16],
        [0.185, -0.262, 0.18],
        [0.225, -0.302, 0.18],
      ],
      r: [0.032, 0.03, 0.024, 0.018],
    },
    {
      pts: [
        [0.0, -0.12, 0.07],
        [0.0, -0.17, 0.19],
        [-0.02, -0.264, 0.238],
        [-0.05, -0.302, 0.258],
      ],
      r: [0.032, 0.03, 0.024, 0.018],
    },
    {
      pts: [
        [-0.08, -0.11, 0.06],
        [-0.118, -0.17, 0.18],
        [-0.215, -0.262, 0.218],
        [-0.272, -0.302, 0.228],
      ],
      r: [0.034, 0.03, 0.036, 0.019],
    },
  ],
  pollen: { at: 0.6, r: [0.052, 0.046, 0.036] },
  fore: { x: 0.05, z: 0.07, outline: scaled2(FOREWING, 1.05, 0.68), half: 0.0065 },
  hind: { x: -0.025, z: 0.065, outline: scaled2(HINDWING, 1.05, 0.68), half: 0.0065 },
  veins: [0.14, 0.42],
  veinEnd: 0.72,
  cross: 0.08,
  crossEnd: 0.6,
  fold: { fore: { elev: 0.3, sweep: -1.22, twist: 0 }, hind: { elev: 0.24, sweep: -1.12, twist: 0 } },
  antenna: { dir: [0.9, 0.3, 0.3], scape: [0.6, 0.72, 0.2], scapeLen: 0.075, flag: [0.8, -0.12, 0.32], flagLen: 0.13, r: 0.0095, club: 1 },
  prob: { len: 0.12, r: 0.012 },
  fuzz: 0.75,
  abdFuzz: 0.22,
}

// ── parts ───────────────────────────────────────────────────────────────────
/** the abdomen's radius at s (along its axis from the waist), with a faint groove at each band's front */
function abdRadius(S: Shape, s: number) {
  const t = s / S.abd.len
  let r = lerpTable(S.abd.r, t)
  for (const e of S.abd.bands) r *= 1 - 0.035 * Math.exp(-(((s - e * S.abd.len) / 0.012) ** 2))
  return r
}

/** the abdomen: a straight round tube with its own radius profile, a round cap at the tip */
function abdomenPart(S: Shape): Part {
  const A0 = S.abd.from
  const D = S.abd.dir
  const len = S.abd.len
  const up: V3 = norm(sub([0, 1, 0], mul(D, D[1])))
  const side = cross(D, up)
  const s0 = -0.04
  const rEnd = abdRadius(S, len)
  const s1 = len + S.abd.tip
  return {
    name: 'abdomen',
    k: S.abd.k,
    bc: add(A0, D, len / 2),
    br: len / 2 + 0.2,
    dist(x, y, z) {
      const q: V3 = [x - A0[0], y - A0[1], z - A0[2]]
      const s = dot(q, D)
      const perp = Math.hypot(q[0] - D[0] * s, q[1] - D[1] * s, q[2] - D[2] * s)
      if (s > s1) return Math.hypot(perp, s - s1)
      const sc = Math.max(s0, Math.min(len, s))
      // past the profile's end, the tip rounds off over `tip`
      const r = s > len ? rEnd * Math.sqrt(Math.max(0, 1 - ((s - len) / (s1 - len)) ** 2)) : abdRadius(S, sc)
      const cap = s0 - s
      return Math.hypot(Math.max(0, perp - r), Math.max(0, cap)) + Math.min(0, Math.max(perp - r, cap))
    },
    info(x, y, z, out) {
      const q: V3 = [x - A0[0], y - A0[1], z - A0[2]]
      const s = dot(q, D)
      const r: V3 = sub(q, mul(D, s))
      out.t = s / len
      out.a = Math.atan2(dot(r, side), dot(r, up))
      out.r = Math.hypot(...r)
    },
  }
}

/** one leg's tube through its four control points, resampled, radius interpolated by arc length */
function legTube(L: LegShape, side: 1 | -1): Part {
  const ctrl = L.pts.map((p): V3 => [p[0], p[1], p[2] * side])
  const pts: V3[] = []
  const radii: number[] = []
  for (let k = 0; k < 3; k++) {
    const n = 4
    for (let i = k === 0 ? 0 : 1; i <= n; i++) {
      const f = i / n
      pts.push(add(ctrl[k]!, sub(ctrl[k + 1]!, ctrl[k]!), f))
      radii.push(L.r[k]! + (L.r[k + 1]! - L.r[k]!) * f)
    }
  }
  return tube('leg', pts, radii, 0)
}

/** the pollen load (left): on the hind tibia's outer face */
function pollenCentre(S: Shape): V3 {
  const [, knee, ankle] = S.legs[2].pts
  const p = add(knee, sub(ankle, knee), S.pollen.at)
  const tib = norm(sub(ankle, knee))
  const out = norm(sub([0, 0, 1], mul(tib, tib[2])))
  return add(p, out, S.legs[2].r[2] * 0.55)
}

const LEG_UNION_K = 0.006
/** all six legs (and the pollen loads), unioned with a tiny blend (no webs), then blended onto the body */
function legsPart(tubes: Part[], extra: Part[]): Part {
  const all = [...tubes, ...extra]
  let lo: V3 = [Infinity, Infinity, Infinity]
  let hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const l of all)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i]!, l.bc[i]! - l.br)
      hi[i] = Math.max(hi[i]!, l.bc[i]! + l.br)
    }
  const bc = mul(add(lo, hi), 0.5)
  lo = sub(hi, lo)
  return {
    name: 'legs',
    k: 0.022,
    bc,
    br: Math.hypot(...lo) / 2,
    dist(x, y, z) {
      let d = 1e9
      for (const l of all) {
        const lb = Math.hypot(x - l.bc[0], y - l.bc[1], z - l.bc[2]) - l.br
        if (lb > d + LEG_UNION_K) continue
        d = smin(d, l.dist(x, y, z), l.name === 'pollen' ? 0.012 : LEG_UNION_K)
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

/** the head ellipsoid's axes, pitched about z */
function headAxes(p: number): [V3, V3, V3] {
  return [
    [Math.cos(p), Math.sin(p), 0],
    [-Math.sin(p), Math.cos(p), 0],
    [0, 0, 1],
  ]
}

/** a part narrowed sideways (z) below `cy`, by up to `taper` at `ry` under it: the head's rounded inverted triangle */
function tapered(part: Part, cy: number, ry: number, taper: number): Part {
  const k = (y: number) => 1 - taper * Math.min(1, Math.max(0, (cy - y) / ry)) ** 1.5
  return {
    ...part,
    // scaled back by the narrowing: a lower bound on the true distance, near exact at the surface
    dist: (x, y, z) => part.dist(x, y, z / k(y)) * k(y),
    info: (x, y, z, out) => part.info(x, y, z / k(y), out),
  }
}

interface Layout {
  S: Shape
  /** the body without legs (head, thorax, abdomen), the legs' tubes (L0 R0 L1 R1 L2 R2), the legs union */
  core: Part[]
  tubes: Part[]
  pollen: Part[]
  legs: Part
  abdomen: Part
  eyes: Part[]
  parts: Part[]
}

function layout(S: Shape): Layout {
  const head = tapered(ellipsoid('head', S.head.c, S.head.r, 0.03, headAxes(S.head.pitch)), S.head.c[1], S.head.r[1], S.head.taper)
  const face = tapered(ellipsoid('face', S.face.c, S.face.r, 0.03), S.head.c[1], S.head.r[1], S.head.taper)
  // the eyes, flush on the head: found on the head's own surface, sunk to stand only `proud` out of it
  const headField = fieldOf([head, face])
  const eyes = [1, -1].map((side) => {
    const dir: V3 = [S.eye.dir[0], S.eye.dir[1], S.eye.dir[2] * side]
    const hit = hitSurface(headField, S.head.c, dir)
    const out = hit.n
    let up = norm(sub([0, 1, 0], mul(out, out[1])))
    // lean: the top turned back about the outward axis
    const fwd0 = cross(up, out)
    const c = Math.cos(S.eye.lean)
    const s = Math.sin(S.eye.lean) * side
    up = norm(add(mul(up, c), fwd0, s))
    const fwd = cross(up, out)
    const centre = add(hit.p, out, S.eye.proud - S.eye.r[2])
    return ellipsoid(side === 1 ? 'eyeL' : 'eyeR', centre, S.eye.r, S.eye.k, [fwd, up, out])
  })
  const thorax = ellipsoid('thorax', S.thorax.c, S.thorax.r, 0)
  const neck = tube('neck', [S.neck.a, S.neck.b], [S.neck.r, S.neck.r * 0.95], 0.035)
  const abdomen = abdomenPart(S)
  const tubes: Part[] = []
  for (const L of S.legs) for (const side of [1, -1] as const) tubes.push(legTube(L, side))
  const pc = pollenCentre(S)
  const pollen = [pc, mirror(pc)].map((c) => ellipsoid('pollen', c, S.pollen.r, 0))
  const legs = legsPart(tubes, pollen)
  const core = [thorax, neck, head, face, ...eyes, abdomen]
  return { S, core, tubes, pollen, legs, abdomen, eyes, parts: [...core, legs] }
}

// ── mouth ───────────────────────────────────────────────────────────────────
/** the mouthparts under the clypeus: two mandibles, small curved blades hanging from its lower edge with their tips
 * turned in to meet in the middle (hinged at their outer top corners, they open sideways), the pocket carved in
 * behind them (its walls inked dark), the proboscis's hinge in the pocket and its direction out (down and forward) */
function mouthLayout(S: Shape) {
  const L = S.face
  const k = L.r[2] / 0.058
  const mr: V3 = [0.02 * k, 0.036 * k, 0.014 * k]
  const mand = [1, -1].map((side) => {
    const c: V3 = [L.c[0] - L.r[0] * 0.05, L.c[1] - L.r[1] * 0.92, 0.021 * k * side]
    // the blade's long axis: down, a little forward, its tip turned in toward the middle
    const ey = norm([0.25, -1, -0.32 * side])
    const ex = norm(cross(ey, [0, 0, 1]))
    const ez = cross(ex, ey)
    const axes: [V3, V3, V3] = [mul(ex, -1), ey, mul(ez, -1)]
    const hinge = add(add(c, ey, -mr[1] * 0.85), [0, 0, 0.006 * k * side])
    return { c, r: mr, axes, hinge, side }
  })
  // (deep and forward, so the dark shows between the parted mandibles against the lighter clypeus)
  const pocket = { c: [L.c[0] - L.r[0] * 0.15, L.c[1] - L.r[1] * 0.8, 0] as V3, r: L.r[2] * 0.68 }
  const probHinge: V3 = [pocket.c[0] + pocket.r * 0.1, pocket.c[1] - pocket.r * 0.2, 0]
  const probDir = norm([0.42, -0.9, 0])
  // the mouth itself: a small dark lump between the mandibles' roots, just behind them and bulging below the clypeus,
  // hidden while they meet and showing in the gap as they part (the pocket alone opened downward, out of sight)
  const back = { c: [L.c[0] - L.r[0] * 0.36, L.c[1] - L.r[1] * 0.83, 0] as V3, r: [0.016 * k, 0.026 * k, 0.024 * k] as V3 }
  return { mand, pocket, back, probHinge, probDir }
}

// ── wings (the libélula's cards) ────────────────────────────────────────────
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

/** the veins' inked half-widths: the longitudinal ones, the crossveins, the rim (the costa, the leading edge, thicker) */
const VEIN_W = 0.0028
const CROSS_W = 0.0022
const RIM_W = 0.0022
const COSTA_W = 0.0042
const INK_CLAMP = 0.01

interface WingMap {
  span: number
  at: (a: Float32Array, u: number, s: number) => number
  d: Float32Array
  ink: Float32Array
}
const WG = { u0: -0.2, s0: -0.03, step: 0.0035 }

function wingMap(w: WingShape, S: Shape): WingMap {
  const outline = loop(w.outline, 8)
  const span = Math.max(...w.outline.map((p) => p[1]))
  const nu = Math.ceil((0.12 - WG.u0) / WG.step) + 1
  const ns = Math.ceil((span + 0.06 - WG.s0) / WG.step) + 1
  const d = new Float32Array(nu * ns)
  const ink = new Float32Array(nu * ns)
  for (let j = 0; j < ns; j++)
    for (let i = 0; i < nu; i++) d[i + nu * j] = polygonSdf(outline, WG.u0 + i * WG.step, WG.s0 + j * WG.step)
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
  // the longitudinal veins: curves at fixed fractions of the chord, from the root out to `veinEnd` of the span
  const longs: P2[][] = S.veins.map((f) => {
    const pts: P2[] = []
    for (let j = 0; j < ns; j += 3) if (valid(j) && sAt(j) > 0.01 && sAt(j) < span * S.veinEnd) pts.push([lead[j]! + (trail[j]! - lead[j]!) * f, sAt(j)])
    return pts
  })
  // a few crossveins closing the cells near the root
  const rungs: [P2, P2][] = []
  const fr = [0, ...S.veins, 1]
  for (let k = 0; k + 1 < fr.length - 1; k++) {
    const off = (k % 2) * 0.5
    for (let s = S.cross * (0.9 + off); s < span * S.crossEnd; s += S.cross) {
      const j = Math.round((s - WG.s0) / WG.step)
      if (j < 0 || j >= ns || !valid(j)) continue
      const c = lead[j]! - trail[j]!
      rungs.push([
        [lead[j]! - c * fr[k]!, s],
        [lead[j]! - c * fr[k + 1]!, s + S.cross * 0.15],
      ])
    }
  }
  for (let j = 0; j < ns; j++)
    for (let i = 0; i < nu; i++) {
      const u = WG.u0 + i * WG.step
      const s = WG.s0 + j * WG.step
      const k = i + nu * j
      const inset = -d[k]!
      let v = Infinity
      for (const l of longs) for (let q = 1; q < l.length; q++) v = Math.min(v, segDist(u, s, l[q - 1]!, l[q]!) - VEIN_W)
      for (const [a, b] of rungs) v = Math.min(v, segDist(u, s, a, b) - CROSS_W)
      const jj = Math.max(0, Math.min(ns - 1, j))
      const nearLead = valid(jj) ? smooth(0.4, 0.15, (lead[jj]! - u) / Math.max(0.01, lead[jj]! - trail[jj]!)) : 0
      v = Math.min(v, inset - (RIM_W + (COSTA_W - RIM_W) * nearLead))
      ink[k] = Math.max(-INK_CLAMP, Math.min(INK_CLAMP, v))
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
const wingBow = (s: number, span: number) => 0.02 * (s / span) ** 2

/** One wing card at rest (spread flat sideways), left side. */
function wingPart(m: WingMap, w: WingShape, hinge: V3): Part {
  return {
    name: 'wing',
    k: 0,
    bc: add(hinge, [-0.04, 0, m.span / 2]),
    br: m.span / 2 + 0.2,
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

// ── colours ─────────────────────────────────────────────────────────────────
// 'thorax' first: a tile whose centre falls in an unpainted cell reads as the thorax
export const REGIONS = ['thorax', 'head', 'face', 'eye', 'mouth', 'mand', 'tongue', 'band0', 'band1', 'leg', 'pollen', 'wing', 'wingBase'] as const
export type Region = (typeof REGIONS)[number]
export const BARE_REGIONS: Region[] = ['mouth', 'eye']

export interface Colours {
  colors: Record<Region, Rgb>
  /** the eyes' glossy colour (sRGB hex) */
  eye: string
  /** the fuzz (outline flaps) on the thorax and on the head */
  fuzz: Rgb
  headFuzz: Rgb
  /** the wings' veins */
  vein: Rgb
  /** how far out the wings' tinted base runs (fraction of the span) */
  wingBase: number
  /** the wings' see-through paper: the clear tissue, the tinted base */
  wingAlpha: number
  wingBaseAlpha: number
}

// the honeybee's own colours: a gold-brown fuzzy thorax, amber and near-black bands, a dark head and legs, clear wings;
// the clypeus a lighter brown than the head, so the dark mouth reads between the parted mandibles
export const COLOURS: Colours = {
  colors: {
    thorax: [0xc4, 0x8a, 0x3c],
    head: [0x3a, 0x2c, 0x24],
    face: [0x86, 0x5e, 0x36],
    eye: [0x22, 0x1c, 0x1c],
    mouth: [0x0a, 0x04, 0x04],
    mand: [0xa0, 0x66, 0x2a],
    tongue: [0x8a, 0x5a, 0x30],
    band0: [0xe6, 0x9e, 0x34],
    band1: [0x2e, 0x24, 0x1e],
    leg: [0x36, 0x2a, 0x24],
    pollen: [0xf6, 0x9c, 0x1a],
    wing: [0xf6, 0xf4, 0xec],
    wingBase: [0xe8, 0xcc, 0x92],
  },
  eye: '#2a2224',
  fuzz: [0xd2, 0x9a, 0x4c],
  headFuzz: [0x9c, 0x74, 0x40],
  vein: [0x86, 0x6a, 0x4e],
  wingBase: 0.08,
  wingAlpha: 0.3,
  wingBaseAlpha: 0.5,
}

export const abejaPaper = (): Paper => ({
  colors: REGIONS.map((r) => COLOURS.colors[r]),
  tileW: TILE_W,
  tileH: TILE_H,
  vox: VOX,
})
/** The wings' ink: the veins (ink < 0). */
export const wingInk = (): Ink => [{ below: 0, color: COLOURS.vein }]

// ── paint ───────────────────────────────────────────────────────────────────
/** The abdomen's region at t along it: equal bands along its own axis (the first the base colour, then dark and base by
 * turns, the tip dark with an even count). The tile frame paints the same rings (ABD_FRAME); this is for the grid's
 * cells by the waist and the fuzz. */
function abdomenRegion(S: Shape, t: number): Region {
  const edges = [0, ...S.abd.bands, 1]
  const n = edges.length - 1
  let k = 0
  while (k < n - 1 && Math.max(0, t) >= edges[k + 1]!) k++
  return k % 2 === 1 || (n % 2 === 0 && k === n - 1) ? 'band1' : 'band0'
}

/** The abdomen's tile frame (see TileFrame): its rows of tiles run round it, TILE_H long along its axis from the waist
 * (s = 0), four rows to a band (base, dark, base, on past the tip); a row has 32 tiles by the waist → 20 by the tip,
 * about a tile's width round its bulge. */
export const ABD_FRAME: TileFrame = {
  start: 0,
  rows: Math.round((SHAPE.abd.len * SHAPE.abd.bands[0]!) / TILE_H),
  regions: [0, 1, 2].map((k) => REGIONS.indexOf(abdomenRegion(SHAPE, (k + 0.5) / 3))),
  around: [32, 20, 6],
  length: SHAPE.abd.len,
}

function regionOf(name: string, info: { t: number; a: number; r: number }, S: Shape, P: Colours): Region {
  switch (name) {
    case 'eyeL':
    case 'eyeR':
      return 'eye'
    case 'head':
    case 'neck':
      return 'head'
    case 'face':
      return 'face'
    case 'mand':
      return 'mand'
    case 'prob':
      return 'tongue'
    case 'pocket':
      return 'mouth'
    case 'legs':
    case 'antenna':
      return 'leg'
    case 'pollen':
      return 'pollen'
    case 'abdomen':
      return abdomenRegion(S, info.t)
    case 'wing':
      return info.t < P.wingBase ? 'wingBase' : 'wing'
    default:
      return 'thorax'
  }
}

// ── skin ────────────────────────────────────────────────────────────────────
/** bones: 0 root (thorax), 1 head, 2 abdomen (waist), 3 abdomen (mid), then per leg (L0 R0 L1 R1 L2 R2) a femur
 * (4 + 2i, at the hip) and a tibia (5 + 2i, at the knee) */
export const BONES = 16
/** the abdomen's second bone, as a fraction of its length */
const ABD_MID = 0.42

function skinner(L: Layout) {
  const S = L.S
  const body = fieldOf(L.core)
  const headAxis = norm(sub(S.head.c, S.neckPivot))
  const D = S.abd.dir
  const legs = [0, 1, 2].flatMap((pair) =>
    ([1, -1] as const).map((side) => {
      const pts = S.legs[pair]!.pts.map((p): V3 => [p[0], p[1], p[2] * side])
      const lens = pts.slice(1).map((b, i) => Math.hypot(...sub(b, pts[i]!)))
      return { pts, lens, knee: lens[0]! }
    }),
  )
  /** how far along a leg's polyline the point nearest p is */
  const along = (leg: (typeof legs)[number], p: V3) => {
    let best = Infinity
    let at = 0
    let cum = 0
    for (let i = 0; i < 3; i++) {
      const a = leg.pts[i]!
      const b = leg.pts[i + 1]!
      const ab = sub(b, a)
      const u = Math.max(0, Math.min(1, dot(sub(p, a), ab) / dot(ab, ab)))
      const d = Math.hypot(...sub(p, add(a, ab, u)))
      if (d < best) {
        best = d
        at = cum + u * leg.lens[i]!
      }
      cum += leg.lens[i]!
    }
    return at
  }
  return (p: V3): number[] => {
    const w = new Array<number>(BONES).fill(0)
    let li = 0
    let dl = Infinity
    L.tubes.forEach((t, i) => {
      const d = t.dist(...p)
      if (d < dl) {
        dl = d
        li = i
      }
    })
    // the pollen is the hind tibia's
    for (const q of L.pollen) {
      const d = q.dist(...p) - 0.004
      if (d < dl) {
        dl = d
        li = p[2] > 0 ? 4 : 5
      }
    }
    const db = body(...p)
    const wl = smooth(0.012, -0.012, dl - db)
    const leg = legs[li]!
    const tib = smooth(-0.014, 0.014, along(leg, p) - leg.knee)
    w[4 + 2 * li] = wl * (1 - tib)
    w[5 + 2 * li] = wl * tib
    const rest = 1 - wl
    const head = smooth(-0.02, 0.025, dot(sub(p, S.neckPivot), headAxis))
    const s = dot(sub(p, S.abd.from), D)
    const abd = (1 - head) * smooth(-0.05, 0.01, s)
    const mid = smooth(ABD_MID * S.abd.len - 0.06, ABD_MID * S.abd.len + 0.06, s)
    w[1] = rest * head
    w[2] = rest * abd * (1 - mid)
    w[3] = rest * abd * mid
    w[0] = Math.max(0, rest * (1 - head - abd))
    return w
  }
}

// ── flaps ───────────────────────────────────────────────────────────────────
const tint = (rgb: Rgb, k: number): Rgb => [Math.min(255, rgb[0] * k), Math.min(255, rgb[1] * k), Math.min(255, rgb[2] * k)]

// ── assemble ────────────────────────────────────────────────────────────────
export interface LegRig {
  hip: V3
  knee: V3
  /** the hip's lift axis (raising the leg out and up) and the knee's fold axis (+ = folds) */
  liftAxis: V3
  kneeAxis: V3
  side: 1 | -1
}

export interface Abeja {
  /** the skinned body (bones: see BONES); its index has the eye domes' triangles last, from `eyeStart` */
  body: THREE.BufferGeometry
  eyeStart: number
  neck: V3
  abd: [V3, V3]
  legs: LegRig[]
  /** the wings at rest (spread flat): fore left, hind left, fore right, hind right; and their hinges */
  wings: THREE.BufferGeometry[]
  hinges: V3[]
  fold: { fore: WingPose; hind: WingPose }
  /** the antennae: scape left, flagellum left, scape right, flagellum right; their hinges (root, elbow per side) */
  antennae: THREE.BufferGeometry[]
  antHinges: V3[]
  /** the mouthparts (left mandible, right mandible, proboscis) and their hinges */
  mouth: THREE.BufferGeometry[]
  mouthHinges: V3[]
  /** where the proboscis's tip reaches, extended (rest pose, on the head) */
  mouthAt: V3
  /** the lowest foot (rest pose) */
  feetY: number
  tiles: Tiles
  /** the fuzz: on the thorax (root), the head, the abdomen (its waist bone) */
  flaps: Flap[]
  headFlaps: Flap[]
  abdFlaps: Flap[]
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

/** the wing's ink attribute default */
function plainInk(g: THREE.BufferGeometry) {
  const n = (g.attributes.position as THREE.BufferAttribute).count
  g.setAttribute('ink', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1))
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

/** the small pieces' simplification: a few hundred triangles each */
const PIECE_SIMPLIFY: SimplifySettings = { error: 0.0012, weights: { normal: 2 } }
/** A small piece meshed on its own (a mandible, an antenna's segment, the proboscis). */
function pieceMesh(part: Part, simplify: boolean) {
  const pad = 0.012
  const min: V3 = [part.bc[0] - part.br - pad, part.bc[1] - part.br - pad, part.bc[2] - part.br - pad]
  const max: V3 = [part.bc[0] + part.br + pad, part.bc[1] + part.br + pad, part.bc[2] + part.br + pad]
  const g = surfaceNets(fieldOf([part]), min, max, PIECE_MESH_H)
  return offFrame(simplify ? simplifyMesh(g, PIECE_SIMPLIFY) : g)
}

/** a piece drawn with the body's material but off the abdomen's tile frame (see ABD_FRAME): the plane tiles */
function offFrame(g: THREE.BufferGeometry) {
  const n = (g.attributes.position as THREE.BufferAttribute).count
  const frame = new Float32Array(n * 4)
  const axis = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    frame.set([1, 0, -1, 0], i * 4)
    axis.set([0, 1, 0], i * 3)
  }
  g.setAttribute('tileFrame', new THREE.BufferAttribute(frame, 4))
  g.setAttribute('tileAxis', new THREE.BufferAttribute(axis, 3))
  return g
}

/** `simplify`: null keeps the mesher's full grid. */
export function buildAbeja(flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Abeja {
  const S = SHAPE
  const P = COLOURS
  const L = layout(S)
  const plain = fieldOf(L.parts)
  const M = mouthLayout(S)
  const mouthBack = ellipsoid('pocket', M.back.c, M.back.r, 0)
  // the mouth pocket, carved in under the clypeus
  const field: Field = (x, y, z) => {
    const d = plain(x, y, z)
    const q = M.pocket
    return smin(-smin(-d, Math.hypot(x - q.c[0], (y - q.c[1]) * 1.2, z - q.c[2]) - q.r, 0.012), mouthBack.dist(x, y, z), 0.006)
  }
  const b = boundsOf(L.parts, 0.03)
  const mesh = surfaceNets(field, b.min, b.max, S.meshH)
  const npos = mesh.attributes.position as THREE.BufferAttribute
  const n0 = npos.count
  const otherHead = L.core.filter((q) => q.name === 'head' || q.name === 'face' || q.name === 'neck')
  const eyeEdge = (p: V3) => Math.min(...L.eyes.map((q) => q.dist(...p))) - Math.min(...otherHead.map((q) => q.dist(...p)))
  // an eye dome's own surface: nearer the dome than the rest of the head, and on it (not a leg passing by)
  const isEye = (p: V3) => eyeEdge(p) < 0 && Math.min(...L.eyes.map((q) => q.dist(...p))) < 0.012 && p[0] > S.neckPivot[0]
  const lock = new Uint8Array(n0)
  for (let i = 0; i < n0; i++) {
    const p: V3 = [npos.getX(i), npos.getY(i), npos.getZ(i)]
    // keep the eye domes' edge fine (their own material ends there) and the mouth pocket's rim
    if (Math.abs(eyeEdge(p)) < 0.01 && p[0] > S.neckPivot[0]) lock[i] = 1
    if (Math.hypot(...sub(p, M.pocket.c)) < M.pocket.r * 1.5) lock[i] = 1
  }
  const body = simplify ? simplifyMesh(mesh, simplify, lock) : mesh

  // skin, and the eye domes' triangles sorted last
  const pos = body.attributes.position as THREE.BufferAttribute
  const skin = skinner(L)
  const idx = new Uint16Array(pos.count * 4)
  const wts = new Float32Array(pos.count * 4)
  for (let i = 0; i < pos.count; i++) {
    const w = skin([pos.getX(i), pos.getY(i), pos.getZ(i)])
    const order = w
      .map((x, k) => [x, k] as const)
      .sort((a, c) => c[0] - a[0])
      .slice(0, 4)
    const total = order.reduce((s, [x]) => s + x, 0) || 1
    order.forEach(([x, k], j) => {
      idx[i * 4 + j] = k
      wts[i * 4 + j] = x / total
    })
  }
  body.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4))
  body.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wts, 4))

  // the abdomen's tile frame (ABD_FRAME): round it and along it, on its own surface past the waist (not in the blend
  // into the thorax, nor where a hind leg passes close by)
  const frame = new Float32Array(pos.count * 4)
  const frameAxis = new Float32Array(pos.count * 3)
  const fInfo = { t: 0, a: 0, r: 0 }
  const thorax = L.core[0]!
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const da = L.abdomen.dist(...p)
    L.abdomen.info(...p, fInfo)
    const s = fInfo.t * S.abd.len
    const on = da < 0.015 && s >= 0 && da < thorax.dist(...p) - 0.004 && da < L.legs.dist(...p) - 0.01 ? 1 : 0
    frame.set([Math.cos(fInfo.a), Math.sin(fInfo.a), s, on], i * 4)
    frameAxis.set(S.abd.dir, i * 3)
  }
  body.setAttribute('tileFrame', new THREE.BufferAttribute(frame, 4))
  body.setAttribute('tileAxis', new THREE.BufferAttribute(frameAxis, 3))
  const index = body.index!
  const rest: number[] = []
  const eyeTris: number[] = []
  for (let t = 0; t < index.count; t += 3) {
    const v = [index.getX(t), index.getX(t + 1), index.getX(t + 2)]
    const c: V3 = [0, 0, 0]
    for (const k of v) {
      c[0] += pos.getX(k) / 3
      c[1] += pos.getY(k) / 3
      c[2] += pos.getZ(k) / 3
    }
    ;(isEye(c) ? eyeTris : rest).push(...v)
  }
  body.setIndex([...rest, ...eyeTris])
  const eyeStart = rest.length

  // the mouthparts: the mandibles, and the proboscis (built extended, folded back into the head at rest by its hinge)
  const mandParts = M.mand.map((m) => ellipsoid('mand', m.c, m.r, 0, m.axes))
  const probTip = add(M.probHinge, M.probDir, S.prob.len)
  const probPart = tube('prob', [M.probHinge, add(M.probHinge, M.probDir, S.prob.len * 0.55), probTip], [S.prob.r, S.prob.r * 0.85, S.prob.r * 0.6], 0)
  const mouth = [...mandParts.map((q) => pieceMesh(q, !!simplify)), pieceMesh(probPart, !!simplify)]
  const mouthHinges = [...M.mand.map((m) => m.hinge), M.probHinge]

  // the antennae: the scape from its root on the face up to the elbow, the flagellum on from the elbow
  const headField = fieldOf(L.core.filter((q) => q.name === 'head' || q.name === 'face'))
  const A = S.antenna
  const rootHit = hitSurface(headField, S.head.c, A.dir)
  const root = add(rootHit.p, rootHit.n, -0.012)
  const elbow = add(rootHit.p, norm(A.scape), A.scapeLen)
  const fd = norm(A.flag)
  const flagMid = add(add(elbow, fd, A.flagLen * 0.5), [0, 0.008, 0])
  const flagTip = add(elbow, fd, A.flagLen)
  const scapePart = tube('antenna', [root, elbow], [A.r * 1.05, A.r], 0)
  const clubR = A.r * A.club
  const flagPart = tube('antenna', [elbow, flagMid, add(flagTip, fd, -clubR * 0.4), flagTip], [A.r * 1.05, A.r, A.r * (A.club > 1 ? 1 : 1.05), clubR], 0)
  const antL = [pieceMesh(scapePart, !!simplify), pieceMesh(flagPart, !!simplify)]
  const antennae = [...antL, ...antL.map(mirrorZ)]
  const antHinges = [root, elbow, mirror(root), mirror(elbow)]
  const antParts: Part[] = [scapePart, flagPart].flatMap((q) => [
    q,
    { ...q, bc: mirror(q.bc), dist: (x: number, y: number, z: number) => q.dist(x, y, -z), info: (x: number, y: number, z: number, o: { t: number; a: number; r: number }) => q.info(x, y, -z, o) },
  ])

  // the wings: hinged on the thorax's top, their roots sunk in it
  const hingeOf = (w: WingShape, drop: number): V3 => {
    const top = hitSurface((x, y, z) => thorax.dist(x, y, z), [w.x, 0, w.z], [0, 1, 0]).p
    return [w.x, top[1] - drop, w.z]
  }
  const maps = [wingMap(S.fore, S), wingMap(S.hind, S)]
  const shapes = [S.fore, S.hind]
  // the fore pair a little higher, so folded it lies over the hind pair
  const hingesL = [hingeOf(S.fore, 0.014), hingeOf(S.hind, 0.03)]
  const wingParts: Part[] = []
  const wingsL = shapes.map((w, i) => {
    const m = maps[i]!
    const h = hingesL[i]!
    const part = wingPart(m, w, h)
    wingParts.push(part, { ...part, bc: [part.bc[0], part.bc[1], -part.bc[2]], dist: (x, y, z) => part.dist(x, y, -z), info: (x, y, z, o) => part.info(x, y, -z, o) })
    const min: V3 = [h[0] + WG.u0 - 0.01, h[1] - 0.03, h[2] - 0.02]
    const max: V3 = [h[0] + 0.12, h[1] + 0.05, h[2] + m.span + 0.02]
    const fine = plainInk(surfaceNets(fieldOf([part]), min, max, WING_MESH_H))
    const wp = fine.attributes.position as THREE.BufferAttribute
    const wi = fine.attributes.ink as THREE.BufferAttribute
    for (let k = 0; k < wp.count; k++) wi.setX(k, m.at(m.ink, wp.getX(k) - h[0], wp.getZ(k) - h[2]))
    return simplify ? simplifyMesh(fine, WING_SIMPLIFY) : fine
  })
  const wings = [...wingsL, ...wingsL.map(mirrorZ)]
  const hinges = [...hingesL, ...hingesL.map(mirror)]

  // the region grid, over the body, the mouthparts, the antennae and the wings at rest
  const pocket: Part = {
    name: 'pocket',
    k: 0,
    bc: M.pocket.c,
    br: M.pocket.r,
    dist: (x, y, z) => Math.max(-(Math.hypot(x - M.pocket.c[0], (y - M.pocket.c[1]) * 1.2, z - M.pocket.c[2]) - M.pocket.r), plain(x, y, z) - 0.03),
    info: (_x, _y, _z, o) => ((o.t = 0), (o.a = 0), (o.r = 0)),
  }
  // (the mandibles and the proboscis are drawn in plain colour by the stage, off the grid: in its coarse cells they'd
  // share the mouth's dark between them)
  // (the pollen before the legs, so it wins its own surface; the legs' tubes alone stand for the legs)
  const legsOnly: Part = { ...L.legs, dist: (x, y, z) => Math.min(...L.tubes.map((t) => t.dist(x, y, z))) }
  const all = [...L.core, ...L.pollen, legsOnly, pocket, mouthBack, ...antParts, ...wingParts]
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
          const d = q.dist(...p) - (q.name === 'mand' || q.name === 'prob' || q.name === 'pollen' ? 0.008 : 0)
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part) continue
        // the pocket's walls are dark (a cell in the cavity, under the face's skin)
        if (Math.hypot(...sub(p, M.pocket.c)) < M.pocket.r + VOX * 0.6 && p[1] < M.pocket.c[1] + M.pocket.r * 0.3 && plain(...p) > -0.025) part = pocket
        part.info(...p, info)
        data[i + dims[0] * (j + dims[1] * k)] = REGIONS.indexOf(regionOf(part.name, info, S, P))
      }
  const tiles: Tiles = { data, min: pb.min, dims }

  // the fuzz: silhouette flaps on the thorax and the head's crown and back (never the eyes, the face or the mouth, the
  // legs or the wing roots), and on the abdomen's front for the furry bumblebee
  const head = L.core.find((q) => q.name === 'head')!
  const face = L.core.find((q) => q.name === 'face')!
  const neck = L.core.find((q) => q.name === 'neck')!
  const abdInfo = { t: 0, a: 0, r: 0 }
  const all3 = outlineFlaps(
    mesh,
    flapSettings,
    (p) => {
      if (L.legs.dist(...p) < 0.025) return null
      if (Math.min(...L.eyes.map((q) => q.dist(...p))) < 0.03) return null
      if (face.dist(...p) < 0.02 || Math.hypot(...sub(p, M.pocket.c)) < M.pocket.r * 2.2) return null
      if (p[1] > hingesL[1]![1] - 0.025 && Math.abs(p[2]) < S.fore.z + 0.045 && p[0] < S.fore.x + 0.06 && p[0] > S.hind.x - 0.06) return null
      const h = hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7)
      if (h > S.fuzz) return null
      const shade = h < S.fuzz * 0.4 ? 0.9 : 1.04
      if (L.abdomen.dist(...p) < 0.012 && thorax.dist(...p) > 0.02) {
        L.abdomen.info(...p, abdInfo)
        if (abdInfo.t > S.abdFuzz || abdInfo.t < 0) return null
        return tint(P.colors[abdomenRegion(S, abdInfo.t)], shade)
      }
      if (head.dist(...p) < 0.012 || neck.dist(...p) < 0.012) {
        // the crown and the back of the head only
        if (p[1] < S.head.c[1] - 0.01 && p[0] > S.head.c[0] - 0.02) return null
        return tint(P.headFuzz, shade)
      }
      if (thorax.dist(...p) < 0.012) return tint(P.fuzz, shade)
      return null
    },
    (p) => norm([-1, p[1] < 0 ? -0.4 : 0.15, 0]),
    23,
  )
  const flaps: Flap[] = []
  const headFlaps: Flap[] = []
  const abdFlaps: Flap[] = []
  for (const f of all3) {
    if (dot(sub(f.p, S.neckPivot), norm(sub(S.head.c, S.neckPivot))) > 0) headFlaps.push(f)
    else if (dot(sub(f.p, S.abd.from), S.abd.dir) > 0) abdFlaps.push(f)
    else flaps.push(f)
  }

  // the legs' rig: the hip's lift axis (horizontal, across the femur) and the knee's fold axis
  const legs: LegRig[] = [0, 1, 2].flatMap((pair) =>
    ([1, -1] as const).map((side) => {
      const [hip, knee, ankle] = S.legs[pair]!.pts.map((p): V3 => [p[0], p[1], p[2] * side])
      const femur = norm(sub(knee!, hip!))
      const tibia = norm(sub(ankle!, knee!))
      const flat = norm([femur[0], 0, femur[2]])
      return { hip: hip!, knee: knee!, liftAxis: norm(cross(flat, [0, 1, 0])), kneeAxis: norm(cross(tibia, femur)), side }
    }),
  )
  const feetY = Math.min(...S.legs.map((l) => l.pts[3][1] - l.r[3]))
  return {
    body,
    eyeStart,
    neck: S.neckPivot,
    abd: [S.abd.from, add(S.abd.from, S.abd.dir, ABD_MID * S.abd.len)],
    legs,
    wings,
    hinges,
    fold: S.fold,
    antennae,
    antHinges,
    mouth,
    mouthHinges,
    mouthAt: probTip,
    feetY,
    tiles,
    flaps,
    headFlaps,
    abdFlaps,
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface LegPose {
  /** the hip swung forward (+) or back, the leg raised out and up (+) or let down, the knee folded (+) */
  swing: number
  lift: number
  bend: number
}
export interface AntennaPose {
  /** the scape raised (+) or lowered, spread out (+), the elbow folded down (+) */
  pitch: number
  spread: number
  elbow: number
}
export interface AbejaPose {
  /** the body's offset (forward, up, left), heading (rad about y), pitch (+ = nose up), roll */
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
  roll: number
  headYaw: number
  headPitch: number
  /** the abdomen's bend (+ = tip up) and sway (the waggle), shared between its two bones */
  abd: number
  abdYaw: number
  legs: LegPose[]
  ant: [AntennaPose, AntennaPose]
  fore: WingPose
  hind: WingPose
  /** the mandibles parted (rad), the proboscis out (0 folded … 1 extended) and its lapping swing (rad) */
  mand: number
  prob: number
  lap: number
  /** the paper flower shows (the eat clip) */
  flower: boolean
}

/** How much of each motion (1 = as designed), the wing buzz (Hz) and the clip's rate (× its speed). */
export interface AbejaAmount {
  wings: number
  buzz: number
  body: number
  head: number
  legs: number
  abdomen: number
  antennae: number
  mouth: number
  rate: number
}
export const BUZZ_HZ = 24
export const ABEJA_AMOUNT: AbejaAmount = { wings: 1, buzz: BUZZ_HZ, body: 1, head: 1, legs: 1, abdomen: 1, antennae: 1, mouth: 1, rate: 1 }

type Model = Pick<Abeja, 'fold' | 'feetY'>
const W = (elev = 0, sweep = 0, twist = 0): WingPose => ({ elev, sweep, twist })
const mixW = (a: WingPose, b: WingPose, k: number): WingPose => ({
  elev: a.elev + (b.elev - a.elev) * k,
  sweep: a.sweep + (b.sweep - a.sweep) * k,
  twist: a.twist + (b.twist - a.twist) * k,
})
const mixLeg = (a: LegPose, b: LegPose, k: number): LegPose => ({ swing: a.swing + (b.swing - a.swing) * k, lift: a.lift + (b.lift - a.lift) * k, bend: a.bend + (b.bend - a.bend) * k })
/** the open wings in flight, raised in a V, swept back a little */
const OPEN = { fore: W(0.5, -0.28, 0.08), hind: W(0.44, -0.18, 0.06) }
const STAND: LegPose = { swing: 0, lift: 0, bend: 0 }
/** legs dangling in flight: let down, swung back (the hind pair most), the tarsi tucked a little */
const DANGLE: LegPose[] = [
  { swing: 0.15, lift: -0.15, bend: 0.85 },
  { swing: 0.15, lift: -0.15, bend: 0.85 },
  { swing: -0.15, lift: -0.2, bend: 0.7 },
  { swing: -0.15, lift: -0.2, bend: 0.7 },
  { swing: -0.4, lift: -0.2, bend: 0.4 },
  { swing: -0.4, lift: -0.2, bend: 0.4 },
]
const ANT: AntennaPose = { pitch: 0, spread: 0, elbow: 0 }
const ants = (a: AntennaPose, b: AntennaPose = a): [AntennaPose, AntennaPose] => [a, b]
/** the body's height standing on the ground (or on the flower's top) */
export const landedY = (m: Model, on = GROUND) => on - m.feetY

/** a fast buzz round the open wings: a small stroke, the twist leading */
function buzz(t: number, a: AbejaAmount, amp: number) {
  const w = 2 * Math.PI * a.buzz * t
  const one = (o: WingPose, ph: number) => W(o.elev + a.wings * amp * Math.sin(ph), o.sweep + 0.04 * Math.cos(ph), o.twist - a.wings * 0.6 * amp * Math.cos(ph))
  return { fore: one(OPEN.fore, w), hind: one(OPEN.hind, w - 0.25) }
}

/** the still pose: hovering, the wings open in a V, the legs dangling */
export function frozenPose(): AbejaPose {
  return {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    pitch: 0.06,
    roll: 0,
    headYaw: 0,
    headPitch: -0.04,
    abd: -0.1,
    abdYaw: 0,
    legs: DANGLE,
    ant: ants(ANT),
    fore: OPEN.fore,
    hind: OPEN.hind,
    mand: 0,
    prob: 0,
    lap: 0,
    flower: false,
  }
}

/** Fly (the way of moving): a hover with a gentle bob and drift, the wings a fast buzz, the legs dangling. */
export function flyPose(t: number, a: AbejaAmount): AbejaPose {
  const tt = t * a.rate
  const base = frozenPose()
  const sway = (k: number) => 0.06 * Math.sin(tt * 2.1 + k)
  return {
    ...base,
    x: a.body * 0.05 * Math.sin(tt * 0.7),
    y: a.body * (0.05 * Math.sin(tt * 1.9) + 0.008 * Math.sin(2 * Math.PI * a.buzz * tt)),
    z: a.body * 0.03 * Math.sin(tt * 0.5),
    pitch: 0.06 + a.body * 0.05 * Math.sin(tt * 1.9 + 0.8),
    roll: a.body * 0.05 * Math.sin(tt * 1.1),
    headYaw: a.head * 0.12 * Math.sin(tt * 0.8),
    abd: -0.1 + a.abdomen * 0.06 * Math.sin(tt * 1.9 + 1.4),
    legs: DANGLE.map((l, i) => ({ ...l, swing: l.swing + a.legs * sway(i), bend: l.bend + a.legs * 0.5 * sway(i + 2) })),
    ant: ants({ pitch: a.antennae * 0.08 * Math.sin(tt * 1.5), spread: 0, elbow: a.antennae * 0.06 * Math.sin(tt * 2.3) }),
    ...buzz(tt, a, 0.22),
  }
}

/** the tripod gait: front-left, mid-right, hind-left together, then the other three */
const TRIPOD = [0, 1, 1, 0, 0, 1]
function walkLegs(w: number, amt: number): LegPose[] {
  return TRIPOD.map((g, i) => {
    const ph = w + g * Math.PI
    const lifted = Math.max(0, Math.cos(ph))
    const pair = i >> 1
    return { swing: amt * (pair === 2 ? 0.28 : 0.34) * Math.sin(ph), lift: amt * 0.3 * lifted, bend: amt * 0.25 * lifted }
  })
}

/** Walk: on the ground on six legs in the tripod gait, the wings folded, the antennae bobbing. */
export function walkPose(t: number, a: AbejaAmount, m: Model): AbejaPose {
  const tt = t * a.rate
  const w = 2 * Math.PI * 1.6 * tt
  return {
    ...frozenPose(),
    y: landedY(m) + a.body * 0.008 * Math.cos(2 * w),
    pitch: 0,
    roll: a.body * 0.03 * Math.sin(w),
    headYaw: a.head * 0.08 * Math.sin(w * 0.5),
    headPitch: a.head * 0.03 * Math.sin(2 * w),
    abd: a.abdomen * 0.03 * Math.sin(2 * w),
    abdYaw: a.abdomen * 0.06 * Math.sin(w),
    legs: walkLegs(w, a.legs),
    ant: ants({ pitch: a.antennae * (0.1 * Math.sin(w + 0.4) - 0.1), spread: 0.05, elbow: a.antennae * 0.1 * Math.sin(w * 0.5) }),
    fore: m.fold.fore,
    hind: m.fold.hind,
  }
}

/**
 * Idle: standing, it grooms its antennae, a front leg reaching up to one and drawing it down through its comb, then the
 * other; the abdomen pumps as it breathes.
 */
export function idlePose(t: number, a: AbejaAmount, m: Model): AbejaPose {
  const tt = t * a.rate
  const ph = tt % 4
  const sideL = ph < 2
  const k = ph % 2
  const reach = smooth(0.1, 0.45, k) * (1 - smooth(1.6, 1.95, k))
  const rub = reach * Math.sin(2 * Math.PI * 2.4 * k)
  const groom: LegPose = { swing: a.legs * reach * 0.75, lift: a.legs * (reach * 1.15 + 0.12 * rub), bend: a.legs * reach * 0.9 }
  const legs = [0, 1, 2, 3, 4, 5].map((i): LegPose => ({ ...STAND, swing: i > 1 ? a.legs * 0.04 * Math.sin(tt * 0.9 + i) : 0 }))
  legs[sideL ? 0 : 1] = groom
  const pulled: AntennaPose = { pitch: -a.antennae * reach * (0.6 + 0.12 * rub), spread: -0.15 * reach, elbow: a.antennae * reach * 0.5 }
  const other: AntennaPose = { pitch: a.antennae * 0.06 * Math.sin(tt * 1.3), spread: 0.08, elbow: 0 }
  return {
    ...frozenPose(),
    y: landedY(m),
    pitch: 0.04 * reach,
    headYaw: a.head * (sideL ? 0.14 : -0.14) * reach,
    headPitch: -a.head * 0.12 * reach,
    abd: a.abdomen * 0.05 * Math.sin(2 * Math.PI * 0.8 * tt),
    legs,
    ant: sideL ? [pulled, other] : [other, pulled],
    fore: m.fold.fore,
    hind: m.fold.hind,
  }
}

/**
 * Eat: hovers down onto a paper flower, folds its wings, dips its head, the mandibles part and the proboscis swings out
 * between them and laps at the florets, then it folds the proboscis away, shuts the mandibles and lifts off.
 */
export const EAT_PERIOD = 7.5
export function eatPose(t: number, a: AbejaAmount, m: Model): AbejaPose {
  const tt = t * a.rate
  const ph = tt % EAT_PERIOD
  const top = landedY(m, GROUND + FLOWER_H)
  const land = smooth(0.2, 1.4, ph) * (1 - smooth(6.4, 7.3, ph))
  const settled = smooth(1.3, 1.8, ph) * (1 - smooth(6.1, 6.5, ph))
  const open = smooth(1.9, 2.3, ph) * (1 - smooth(5.5, 5.9, ph))
  const out = smooth(2.1, 2.7, ph) * (1 - smooth(5.0, 5.6, ph))
  const lapping = smooth(2.7, 2.9, ph) * (1 - smooth(4.8, 5.0, ph))
  const dip = smooth(1.6, 2.2, ph) * (1 - smooth(5.6, 6.2, ph))
  const fly = flyPose(tt, a)
  const wings = { fore: mixW(fly.fore, m.fold.fore, settled), hind: mixW(fly.hind, m.fold.hind, settled) }
  return {
    ...fly,
    x: -0.12 * (1 - land),
    y: top + 0.32 * (1 - land) + (1 - land) * fly.y,
    z: 0,
    pitch: (1 - land) * fly.pitch - a.body * 0.12 * dip,
    roll: (1 - land) * fly.roll,
    headYaw: (1 - land) * fly.headYaw,
    headPitch: -a.head * 0.4 * dip,
    abd: -0.1 * (1 - land) + a.abdomen * 0.05 * Math.sin(tt * 3) * land,
    legs: fly.legs.map((l) => mixLeg(l, STAND, smooth(0.6, 1.3, ph) * (1 - smooth(6.3, 6.8, ph)))),
    ant: ants({ pitch: a.antennae * 0.12 * dip, spread: 0.18 * dip, elbow: a.antennae * 0.1 * dip }),
    ...wings,
    mand: a.mouth * open * (0.7 + 0.1 * Math.sin(2 * Math.PI * 1.6 * ph)),
    prob: out,
    lap: a.mouth * lapping * 0.22 * Math.sin(2 * Math.PI * 2.2 * ph),
    flower: true,
  }
}
/** ?clip=eat&freeze=1: the mandibles open, the proboscis out */
export const EAT_OPEN_AT = 3.3

/**
 * Flap: standing, it lifts its wings off its back, opens them, beats a few slow full strokes, then buzzes them fast
 * (a blur of small strokes), and folds them back over the abdomen.
 */
export const FLAP_HZ = 1.4
export function flapPose(t: number, a: AbejaAmount, m: Model): AbejaPose {
  const tt = t * a.rate
  const ph = tt % 5.6
  const open = smooth(0.1, 0.5, ph) * (1 - smooth(4.8, 5.4, ph))
  const slow = 1 - smooth(2.4, 2.8, ph)
  const w = 2 * Math.PI * FLAP_HZ * (ph - 0.5)
  const stroke = (o: WingPose, lag: number): WingPose => W(0.4 + a.wings * 0.7 * Math.cos(w - lag), o.sweep + 0.12 * Math.sin(w - lag), -0.35 * a.wings * Math.sin(w - lag))
  const fast = buzz(tt, a, 0.2)
  const beat = { fore: mixW(fast.fore, stroke(OPEN.fore, 0), slow), hind: mixW(fast.hind, stroke(OPEN.hind, 0.2), slow) }
  return {
    ...frozenPose(),
    y: landedY(m) + a.body * open * slow * 0.012 * Math.sin(w + 0.6),
    pitch: a.body * open * 0.03 * Math.sin(w),
    abd: a.abdomen * open * 0.05 * Math.sin(w - 0.8),
    legs: [0, 1, 2, 3, 4, 5].map(() => STAND),
    ant: ants({ pitch: 0.1 * open, spread: 0.1 * open, elbow: 0 }),
    fore: mixW(m.fold.fore, beat.fore, open),
    hind: mixW(m.fold.hind, beat.hind, open),
  }
}
/** a slow stroke's middle, the wings spread out level */
export const FLAP_WIDE_AT = 0.5 + 0.25 / FLAP_HZ + 1 / FLAP_HZ

/**
 * The waggle dance: on the ground, a straight run with the abdomen waggling side to side and the wings buzzing, then a
 * loop back round to the start on one side, the run again, a loop on the other side: a figure eight.
 */
export const WAGGLE_PERIOD = 7
const RUN = 0.5
const LOOP_R = 0.32
export function wagglePose(t: number, a: AbejaAmount, m: Model): AbejaPose {
  const tt = t * a.rate
  const ph = tt % WAGGLE_PERIOD
  const half = WAGGLE_PERIOD / 2
  const k = ph % half
  const side = ph < half ? 1 : -1
  const runT = 1.6
  let x: number
  let z: number
  let yaw: number
  let waggle = 0
  if (k < runT) {
    const u = k / runT
    x = -RUN / 2 + RUN * u
    z = 0
    yaw = 0
    waggle = Math.sin(Math.PI * u) ** 0.5
  } else {
    // a half ellipse from the run's end back to its start, out to one side
    const th = (Math.PI * (k - runT)) / (half - runT)
    x = (RUN / 2) * Math.cos(th)
    z = side * LOOP_R * Math.sin(th)
    const dx = -(RUN / 2) * Math.sin(th)
    const dz = side * LOOP_R * Math.cos(th)
    yaw = Math.atan2(-dz, dx)
  }
  const w = 2 * Math.PI * 2.2 * tt
  const shiver = buzz(tt, a, 0.08)
  return {
    ...frozenPose(),
    x: x + 0.1,
    y: landedY(m) + a.body * 0.006 * Math.cos(2 * w),
    z,
    yaw,
    pitch: 0,
    roll: a.body * waggle * 0.08 * Math.sin(2 * Math.PI * 5 * tt),
    headYaw: -a.head * waggle * 0.1 * Math.sin(2 * Math.PI * 5 * tt),
    abd: 0.04 * waggle,
    abdYaw: a.abdomen * waggle * 0.42 * Math.sin(2 * Math.PI * 5 * tt),
    legs: walkLegs(w, a.legs * (1 - 0.4 * waggle)),
    ant: ants({ pitch: a.antennae * 0.1, spread: 0.1, elbow: a.antennae * 0.05 * Math.sin(w) }),
    fore: mixW(m.fold.fore, { ...shiver.fore, elev: m.fold.fore.elev + 0.12 + (shiver.fore.elev - OPEN.fore.elev), sweep: m.fold.fore.sweep + 0.15 }, waggle),
    hind: mixW(m.fold.hind, { ...shiver.hind, elev: m.fold.hind.elev + 0.1 + (shiver.hind.elev - OPEN.hind.elev), sweep: m.fold.hind.sweep + 0.15 }, waggle),
  }
}
/** ?clip=waggle&freeze=1: mid-run, the abdomen swung to one side */
export const WAGGLE_AT = 0.85

/** the proboscis folded back under the head at rest (rad about z at its hinge) */
export const PROB_FOLD = -2.5

const _q = new THREE.Quaternion()
const Y = new THREE.Vector3(0, 1, 0)
const Xv = new THREE.Vector3(1, 0, 0)
const Z = new THREE.Vector3(0, 0, 1)
/** A wing's hinge rotation; side +1 = left (+z): sweep (about y), raise (x), twist about the span (z). */
export function wingQuaternion(p: WingPose, side: 1 | -1, out: THREE.Quaternion) {
  out.setFromAxisAngle(Y, p.sweep * side)
  out.multiply(_q.setFromAxisAngle(Xv, -p.elev * side))
  out.multiply(_q.setFromAxisAngle(Z, p.twist))
  return out
}
const _a = new THREE.Vector3()
/** A leg's hip rotation (swing about y, then lift about its own axis) and its knee's (fold about the knee's axis). */
export function legQuaternions(p: LegPose, leg: LegRig, hip: THREE.Quaternion, knee: THREE.Quaternion) {
  hip.setFromAxisAngle(Y, p.swing * leg.side)
  hip.multiply(_q.setFromAxisAngle(_a.set(...leg.liftAxis), p.lift))
  knee.setFromAxisAngle(_a.set(...leg.kneeAxis), p.bend)
}
