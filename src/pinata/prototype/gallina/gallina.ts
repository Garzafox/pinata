// PROTOTYPE — la gallina, the piñata hen (the gallo's partner in the garden), built procedurally once, standing, then
// posed by bones. Started from a copy of ../gallo/gallo.ts and reshaped into a hen; the gallo itself is untouched.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a round, bottom-heavy egg body (≈ 1.6× as long as tall, a
//             full round breast forward, a fluffy belly low between the thighs), a full cape over the shoulders that
//             the short neck flows into with no step, a small head, a LOW single comb (four or five soft points,
//             tallest in the middle), small round wattles hung straight under the lower mandible, a short strong beak,
//             an upright fanned tail WEDGE (four or five straight broad feathers per side fanned 30–80° up, no sickles)
//             and two short legs under the middle of the body (a feathered drumstick, a bare shank, four toes, soles
//             cut flat on y = 0). The head (head, throat, beak, comb, wattles) is drawn in the gallo's head frame and
//             moved and scaled into the hen's (headPart), so the gallo's beak — meshed whole, cut along the gape
//             (splitBeak), the jaw hinged just behind the gape so it opens as a V — carries over unchanged.
//             Gallina space: +x forward (beak), +y up (the ground is y = 0), +z the hen's left.
//   shape   — one (S): round 1's C, the user's pick — the real backyard hen a touch heavier and lower, a fuller, more
//             upright tail of five feathers, a four-point comb.
//   variant — the colours (PALETTES), the two kept variants and a build argument, so each bakes on its own: CA criolla
//             (chestnut-rust, gold-laced cape, cream breast, near-black tail tipped marigold) · CB juguete (cream-buff,
//             a marigold and orange cape, turquoise and fuchsia wing bands and tail). Body, a lighter breast, a
//             two-band cape, a dark tail with a bright tip, three bands across the folded wing; markings sit on the
//             parts' own frames and on tile rows counted from the part.
//   skin    — 16 bones (root, body, two neck bones, head, jaw, two (unused) wing bones, tail, a thigh, shank and foot per
//             leg, the wattles) weighted by nearness to each group of parts; the jaw takes the lower mandible, split
//             from the head exactly along the beak's cut, and the wattles' tops.
//   wings   — rigid hinged pieces meshed on their own (the gallo's arm + hand: wingPieces / wingRig), folded onto the
//             flank at rest, opened and beaten by the flap clip.
//   flaps   — tile-sized paper sheets at the silhouette only, sparse: the cape, the top of the back, the tail's root.
import * as THREE from 'three'
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'

/** Paper tile size — the fox's paper (the gallina is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size (the gallo's): the comb's points are three cells thick and the beak's cut stays a hairline. */
const MESH_H = 0.008
/** The body's simplification, the gallo's two passes (see simplifyGallina): the tail and the bare shanks and feet on
 * their own, light, first; then the rest at half a cell with the normals weighed 3 (the vaca's), the beak's ink pinned. */
export interface GallinaSimplify {
  body: SimplifySettings
  light: SimplifySettings
}
export const MESH_SIMPLIFY: GallinaSimplify = {
  body: { error: 0.004, weights: { normal: 3, planeBias: 4, shade: 4, ink: 3 } },
  light: { error: 0.006, weights: { normal: 0.5, shade: 1 } },
}
/** Vertices this close to ink (the beak and its gape, the ear lobes) keep the fine mesh's spacing. */
const INK_KEEP = 0.0135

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
/** A tail feather: [a0 its starting angle (deg up from straight back), turn (deg it bends down over its last part),
 * len, off (its root from the tail's root, x y), z (out from the middle), spread (how much further out its tip leans),
 * w (its widest half-width)] */
interface Feather {
  a0: number
  turn: number
  len: number
  off: [number, number]
  z: number
  spread: number
  w: number
}

/** The hen's shape. The head (headR, comb, wattle) is in the GALLO's head units (see headPart): moved to headC and
 * scaled by hs. */
interface Shape {
  bodyC: V3
  bodyR: V3
  bodyTilt: number
  breastC: V3
  breastR: V3
  rumpC: V3
  rumpR: V3
  rumpTilt: number
  bellyC: V3
  bellyR: V3
  capeC: V3
  capeR: V3
  neck: V3[]
  neckR: number[]
  headC: V3
  /** the head's scale against the gallo's (so the gallo's beak, gape and mouth fit it) */
  hs: number
  headR: V3
  /** the beak's length from its root (× the gallo's) */
  beakLen: number
  comb: { lobes: [number, number][]; from: number; to: number; body: number; r: [number, number]; th: [number, number] }
  wattle: { top: V3; bottom: V3; r: [number, number]; flat: number }
  tailRoot: V3
  tailBaseC: V3
  tailBaseR: V3
  tailBaseTilt: number
  feathers: Feather[]
  /** where along a feather the bright tip band starts */
  tipAt: number
  hip: [number, number]
  hock: [number, number]
  ankle: [number, number]
  legZ: { hip: number; hock: number; ankle: number }
  thighR: [number, number, number]
  shankR: [number, number]
  toes: [number, number][]
  toeR: [number, number]
  /** where the drumstick's feathers end (y): a tile row's edge */
  cuffY: number
  /** the folded wing's root (x, y) and the open wing's root at the shoulder */
  wingAt: [number, number]
  wingRoot: V3
  /** the peck's reach: the body's pitch, the neck's bends and the head's nod (see eatPose) */
  peck: { pitch: number; neck: [number, number]; nod: number }
}

const HEN_TOES: [number, number][] = [
  [0, 0.13],
  [0.5, 0.105],
  [-0.5, 0.105],
  [Math.PI, 0.085],
]

// Gallina pinta's build (round 1's C, the user's pick): the real backyard hen (Rhode Island Red / Altsteirer) a touch
// heavier and lower (a deeper, wider egg on shorter legs), a fuller tail of five feathers held more upright, a
// four-point comb; legs under the middle of the body
const S: Shape = {
  bodyC: [-0.04, 0.4, 0],
  bodyR: [0.305, 0.195, 0.235],
  bodyTilt: 0.06,
  breastC: [0.12, 0.42, 0],
  breastR: [0.19, 0.19, 0.23],
  rumpC: [-0.25, 0.45, 0],
  rumpR: [0.15, 0.125, 0.16],
  rumpTilt: -0.6,
  bellyC: [-0.05, 0.27, 0],
  bellyR: [0.16, 0.09, 0.17],
  capeC: [0.07, 0.56, 0],
  capeR: [0.165, 0.09, 0.19],
  neck: [
    [0.09, 0.51, 0],
    [0.15, 0.61, 0],
    [0.19, 0.69, 0],
    [0.23, 0.745, 0],
  ],
  neckR: [0.125, 0.1, 0.086, 0.077],
  headC: [0.27, 0.78, 0],
  hs: 0.82,
  headR: [0.122, 0.108, 0.1],
  beakLen: 0.9,
  comb: {
    lobes: [
      [0.72, 0.04],
      [1.1, 0.058],
      [1.48, 0.056],
      [1.86, 0.04],
    ],
    from: 0.44,
    to: 2.2,
    body: 0.03,
    r: [0.034, 0.012],
    th: [0.02, 0.0155],
  },
  wattle: { top: [0.416, 0.852, 0.016], bottom: [0.414, 0.806, 0.022], r: [0.016, 0.025], flat: 0.72 },
  tailRoot: [-0.29, 0.48, 0],
  tailBaseC: [-0.3, 0.5, 0],
  tailBaseR: [0.105, 0.09, 0.11],
  tailBaseTilt: 2.0,
  feathers: [
    { a0: 80, turn: 14, len: 0.31, off: [0, 0], z: 0.02, spread: 0.03, w: 0.05 },
    { a0: 68, turn: 13, len: 0.3, off: [0.004, -0.018], z: 0.038, spread: 0.04, w: 0.05 },
    { a0: 56, turn: 11, len: 0.28, off: [0.008, -0.034], z: 0.055, spread: 0.045, w: 0.05 },
    { a0: 44, turn: 9, len: 0.25, off: [0.014, -0.05], z: 0.07, spread: 0.045, w: 0.048 },
    { a0: 32, turn: 7, len: 0.21, off: [0.022, -0.064], z: 0.085, spread: 0.04, w: 0.045 },
  ],
  tipAt: 0.78,
  hip: [-0.01, 0.3],
  hock: [-0.07, 0.16],
  ankle: [0.0, 0.04],
  legZ: { hip: 0.105, hock: 0.09, ankle: 0.09 },
  thighR: [0.07, 0.072, 0.027],
  shankR: [0.03, 0.026],
  toes: HEN_TOES,
  toeR: [0.02, 0.0155],
  cuffY: 0.15,
  wingAt: [-0.21, 0.53],
  wingRoot: [0.05, 0.56, 0.13],
  peck: { pitch: -0.87, neck: [-1.1, -0.4], nod: 0.52 },
}

// ── the head frame ──────────────────────────────────────────────────────────
/** the gallo's head centre: the head's parts are drawn round it in the gallo's units, then moved to the hen's */
const GH: V3 = [0.31, 0.915, 0]
/** gallina space → the gallo's head units, and back (for the shape `s`) */
const toGs = (s: Shape, p: V3): V3 => [GH[0] + (p[0] - s.headC[0]) / s.hs, GH[1] + (p[1] - s.headC[1]) / s.hs, GH[2] + (p[2] - s.headC[2]) / s.hs]
const fromGs = (s: Shape, g: V3): V3 => [s.headC[0] + (g[0] - GH[0]) * s.hs, s.headC[1] + (g[1] - GH[1]) * s.hs, s.headC[2] + (g[2] - GH[2]) * s.hs]
const toG = (p: V3) => toGs(S, p)
const fromG = (g: V3) => fromGs(S, g)
/** head-local (gallo units) → gallina space */
const hat = (l: V3): V3 => fromG(add(GH, l))

/** A part drawn in the gallo's head units, moved and scaled into the hen's head. */
function headPart(q: Part): Part {
  const hs = S.hs
  const s = S
  return {
    name: q.name,
    k: q.k * hs,
    bc: fromGs(s, q.bc),
    br: q.br * hs,
    dist: (x, y, z) => q.dist(...toGs(s, [x, y, z])) * hs,
    info(x, y, z, out) {
      q.info(...toGs(s, [x, y, z]), out)
      out.r *= hs
    },
  }
}

/** the gallo's beak (its units): one short cone, and a ridge along its top (the culmen) curving down into a small
 * hook; the hen's is shortened from its root by beakLen */
const BEAK_G: V3[] = [
  [0.39, 0.878, 0],
  [0.44, 0.878, 0],
  [0.486, 0.8785, 0],
  [0.518, 0.879, 0],
]
const BEAK_R = [0.042, 0.028, 0.0145, 0.005]
const CULMEN_G: V3[] = [
  [0.4, 0.9, 0],
  [0.455, 0.898, 0],
  [0.5, 0.889, 0],
  [0.527, 0.881, 0],
  [0.535, 0.872, 0],
]
const CULMEN_R = [0.025, 0.017, 0.01, 0.0055, 0.0038]
const BEAK_FLAT = 0.76
const BEAK_FACE_X = 0.433
const beakPts = (pts: V3[]): V3[] => pts.map((p) => [0.39 + (p[0] - 0.39) * S.beakLen, p[1], p[2]])

/** the soft throat under the head (gallo units) */
const THROAT_C: V3 = [0.32, 0.845, 0]
const THROAT_R: V3 = [0.05, 0.034, 0.048]

function bodyParts(): Part[] {
  const parts: Part[] = []
  parts.push(ellipsoid('torso', S.bodyC, S.bodyR, 0, tilted(S.bodyTilt)))
  parts.push(ellipsoid('breast', S.breastC, S.breastR, 0.1))
  parts.push(ellipsoid('rump', S.rumpC, S.rumpR, 0.09, tilted(S.rumpTilt)))
  // the belly's fluff, low and wide between the thighs: the bottom-heavy egg
  parts.push(ellipsoid('belly', S.bellyC, S.bellyR, 0.08))
  // the cape: a soft shawl over the shoulders the neck flows into (the hackles run into the back with no step)
  parts.push(ellipsoid('cape', S.capeC, S.capeR, 0.1, tilted(-0.15)))
  parts.push(ellipsoid('tailBase', S.tailBaseC, S.tailBaseR, 0.07, tilted(S.tailBaseTilt)))
  parts.push(tube('neck', S.neck, S.neckR, 0.08))
  parts.push(headPart(ellipsoid('head', GH, S.headR, 0.07)))
  parts.push(headPart(ellipsoid('throat', THROAT_C, THROAT_R, 0.05)))
  const beakMid: V3 = [0.45, 0.88, 0]
  parts.push(headPart(squashed(tube('beak', beakPts(BEAK_G), BEAK_R, 0.024), beakMid, [0, 0, 1], BEAK_FLAT)))
  parts.push(headPart(squashed(tube('culmen', beakPts(CULMEN_G), CULMEN_R, 0.012), beakMid, [0, 0, 1], BEAK_FLAT)))
  // the wattles: small round lobes, a narrow top under the lower mandible and a round bottom
  const W = S.wattle
  for (const side of [1, -1]) {
    const top: V3 = [W.top[0], W.top[1], W.top[2] * side]
    const bottom: V3 = [W.bottom[0], W.bottom[1], W.bottom[2] * side]
    parts.push(headPart(squashed(tube('wattle', [top, bottom], W.r, 0.012), add(top, sub(bottom, top), 0.5), [0, 0, 1], W.flat)))
  }
  parts.push(headPart(combPart()))
  return parts
}

/** a point on the crown (head-local, gallo units) at angle `a` over it, `lift` out from it, and its outward normal */
const crownAt = (a: number, lift: number): { p: [number, number]; n: [number, number] } => {
  const R = S.headR
  const n = norm([Math.cos(a) / R[0], Math.sin(a) / R[1], 0])
  return { p: [R[0] * Math.cos(a) + n[0] * lift, R[1] * Math.sin(a) + n[1] * lift], n: [n[0], n[1]] }
}

/**
 * The comb (the gallo's, low): a 2D shape in the head's middle plane — a capsule per lobe from the blade out along the
 * crown's normal, tapering to a round tip, plus a low base ridge along the crown — extruded side to side, thin (a
 * blade, never a wedge as wide as the skull), flaring a little at the root. In gallo head units (see headPart).
 */
function combPart(): Part {
  const C = S.comb
  const caps: { a: [number, number]; b: [number, number]; ra: number; rb: number }[] = []
  for (const [ang, h] of C.lobes) {
    const root = crownAt(ang, 0.6 * C.body * Math.sin(Math.PI * ((ang - C.from) / (C.to - C.from))) ** 0.6 - 0.01)
    const tip = crownAt(ang, h - C.r[1])
    caps.push({ a: root.p, b: tip.p, ra: C.r[0], rb: C.r[1] })
  }
  const N = 10
  for (let i = 0; i < N; i++) {
    const a0 = C.from + ((C.to - C.from) * i) / N
    const a1 = C.from + ((C.to - C.from) * (i + 1)) / N
    const lift = (u: number) => C.body * Math.sin(Math.PI * u) ** 0.6 - 0.02
    caps.push({ a: crownAt(a0, lift(i / N)).p, b: crownAt(a1, lift((i + 1) / N)).p, ra: 0.022, rb: 0.022 })
  }
  const d2 = (x: number, y: number) => {
    let d = 1e9
    for (const c of caps) {
      const abx = c.b[0] - c.a[0]
      const aby = c.b[1] - c.a[1]
      const u = Math.min(1, Math.max(0, ((x - c.a[0]) * abx + (y - c.a[1]) * aby) / (abx * abx + aby * aby || 1)))
      d = smin(d, Math.hypot(x - c.a[0] - abx * u, y - c.a[1] - aby * u) - (c.ra + (c.rb - c.ra) * u), 0.014)
    }
    return d
  }
  const R = S.headR
  const dist = (x: number, y: number, z: number) => {
    const lx = x - GH[0]
    const ly = y - GH[1]
    const h = (Math.hypot(lx / R[0], ly / R[1]) - 1) * 0.11
    const th = C.th[0] + (C.th[1] - C.th[0]) * smooth(-0.012, 0.03, h)
    const r = Math.min(0.8 * th, 0.016)
    const a = d2(lx, ly) + r
    const b = Math.abs(z) - th + r
    return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r
  }
  return {
    name: 'comb',
    k: 0.013,
    bc: add(GH, [0, 0.09, 0]),
    br: 0.17,
    dist,
    info(x, y, z, out) {
      out.t = 0
      out.a = 0
      out.r = dist(x, y, z)
    },
  }
}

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
  for (const s of segs) cum.push(cum[cum.length - 1]! + s.len)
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

/** points along a feather in the side plane (x, y), root to tip, and its heading there (rad, 0 = straight back, + = up):
 * straight, bending down by `turn` over its last half */
function featherPath(s: Feather, n: number): { pts: [number, number][]; heading: number[] } {
  let x = S.tailRoot[0] + s.off[0]
  let y = S.tailRoot[1] + s.off[1]
  const pts: [number, number][] = [[x, y]]
  const heading: number[] = [(s.a0 * Math.PI) / 180]
  for (let i = 1; i <= n; i++) {
    const a = ((s.a0 - s.turn * smooth(0.4, 1, (i - 0.5) / n)) * Math.PI) / 180
    x -= (Math.cos(a) * s.len) / n
    y += (Math.sin(a) * s.len) / n
    pts.push([x, y])
    heading.push(a)
  }
  return { pts, heading }
}
/** a feather's half-width along it (× its widest): a narrower root, full through the middle, a round blunt tip (a hen's
 * tail feathers are broad and rounded, not the gallo's pointed sickles) */
const FEATHER_W: [number, number][] = [
  [0, 0.55],
  [0.15, 0.9],
  [0.6, 1],
  [0.85, 0.9],
  [0.96, 0.62],
  [1, 0.3],
]
/** a feather's half-thickness: three mesh cells through; its edges rounded by FEATHER_EDGE */
const FEATHER_TH = 0.012
const FEATHER_EDGE = 0.006
/** how far each feather's flat faces turn out and up (rad): a tent from behind, a wedge from the side */
const FEATHER_LEAN: [number, number] = [0.3, 0.45]
const PLUME_K = 0.006
const SEAM = { dark: 0.4, reach: 0.024 }

/** The tail wedge: every feather, both sides, blended a little into one fan, blended onto the rump. info: `t` along the
 * nearest feather, `a` its index. */
function plumePart(): Part & { seam: (p: V3) => number } {
  const locks: { part: Part; i: number; side: number }[] = []
  S.feathers.forEach((s, i) => {
    const { pts: flat, heading } = featherPath(s, 16)
    const n = flat.length - 1
    const w = flat.map((_, j) => s.w * lerpTable(FEATHER_W, j / n))
    for (const side of [1, -1]) {
      const pts = flat.map(([x, y], j) => [x, y, side * (s.z + s.spread * (j / n) ** 1.5)] as V3)
      const normals = heading.map((a, j): V3 => {
        const l = FEATHER_LEAN[0] + (FEATHER_LEAN[1] - FEATHER_LEAN[0]) * smooth(0.25, 1, j / n)
        return [Math.sin(a) * Math.sin(l), Math.cos(a) * Math.sin(l), side * Math.cos(l)]
      })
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
    k: 0.035,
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
    /** darker along the edge of every feather lying over the one a point is on: a soft seam between the feathers */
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
        if (l.side !== best.side || l.i <= best.i) continue
        if (dist3(...p, l.part.bc) - l.part.br > SEAM.reach) continue
        lit = Math.min(lit, smooth(0.002, SEAM.reach, l.part.dist(...p)))
      }
      return 1 - SEAM.dark * (1 - lit)
    },
  }
}

/** leg sub-parts (PartInfo.a of a leg) */
const LEG_SUB = { thigh: 0, shank: 1, toe: 2, horn: 3, tuft: 4 } as const

/** One leg (side +1 = left): the feathered drumstick down and back to the hock, the bare shank forward and down to the
 * ankle, four toes flat on the ground with a claw each (no spur: a hen's). The sole is cut flat on y = 0. */
function legPart(side: 1 | -1): Part {
  const z = S.legZ.ankle * side
  const hip: V3 = [S.hip[0], S.hip[1], S.legZ.hip * side]
  const hock: V3 = [S.hock[0], S.hock[1], S.legZ.hock * side]
  const ankle: V3 = [S.ankle[0], S.ankle[1], z]
  const pieces: { part: Part; sub: number; k: number }[] = [
    { part: tube('thigh', [hip, add(hip, sub(hock, hip), 0.38), add(hock, sub(hock, hip), 0.08)], S.thighR, 0), sub: LEG_SUB.thigh, k: 0 },
    { part: tube('shank', [add(hock, [0.004, 0.02, 0]), ankle], S.shankR, 0), sub: LEG_SUB.shank, k: 0.026 },
  ]
  pieces.push({ part: tube('tuft', [add(hock, [-0.006, 0.012, 0]), add(hock, [-0.028, -0.018, 0])], [0.03, 0.012], 0), sub: LEG_SUB.tuft, k: 0.016 })
  const foot: V3 = [S.ankle[0], 0.028, z]
  for (const [a, len] of S.toes) {
    const d: V3 = [Math.cos(a), 0, Math.sin(a) * side]
    const back = a > 3
    const from: V3 = back ? [foot[0] - 0.012, 0.019, z] : foot
    const tip: V3 = [foot[0] + d[0] * len, back ? 0.013 : 0.016, z + d[2] * len]
    pieces.push({ part: tube('toe', [from, tip], back ? [S.toeR[0] * 0.85, S.toeR[1] * 0.85] : S.toeR, 0), sub: LEG_SUB.toe, k: 0.014 })
    pieces.push({ part: tube('claw', [add(tip, d, 0.007), add(add(tip, d, 0.028), [0, -0.005, 0])], [0.011, 0.005], 0), sub: LEG_SUB.horn, k: 0.006 })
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
      return -smin(-d, y, 0.004)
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
const LEG_K = 0.045

/** The whole field: the body's parts blended in order, the legs unioned with each other, then onto the body. */
function gallinaField(parts: Part[], legs: Part[]): Field {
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
  'breast',
  'cape1',
  'cape2',
  'tail',
  'tailTip',
  'wing',
  'band1',
  'band2',
  'band3',
  'red',
  'lobe',
  'beak',
  'leg',
  'horn',
] as const
export type Region = (typeof REGIONS)[number]
/** The two kept variants (the user's picks: round 1's C shape in A's colours and in B's), a build argument each. */
export type GallinaVariant = 'CA' | 'CB'

/** A variant's colours. */
export interface GallinaPalette {
  colors: Record<Region, Rgb>
  /** the page's background: a light body needs a tinted one */
  bg: string
}

export const PALETTES: Record<GallinaVariant, GallinaPalette> = {
  // CA — criolla: a chestnut-rust hen, a gold cape laced dark at its base, a near-black tail with a marigold tip, a cream
  // breast; gold, marigold and near-black tips across the wing; yellow beak and legs
  CA: {
    colors: {
      body: [0xa8, 0x45, 0x1e],
      breast: [0xf1, 0xdc, 0xb0],
      cape1: [0xf2, 0xb1, 0x2a],
      cape2: [0x3a, 0x22, 0x1a],
      tail: [0x2a, 0x22, 0x26],
      tailTip: [0xf5, 0x9e, 0x1b],
      wing: [0x8a, 0x33, 0x18],
      band1: [0xf2, 0xb1, 0x2a],
      band2: [0xf5, 0x8a, 0x1b],
      band3: [0x2a, 0x22, 0x26],
      red: [0xdc, 0x26, 0x2c],
      lobe: [0xf3, 0xea, 0xd7],
      beak: [0xea, 0xb6, 0x3e],
      leg: [0xe8, 0xb9, 0x3a],
      horn: [0xb8, 0x87, 0x2c],
    },
    bg: '#ffffff',
  },
  // CB — juguete (on a pale blue page): a warm cream-buff hen, a marigold cape, a turquoise tail with a fuchsia tip, turquoise and fuchsia bands
  // across the wing
  CB: {
    colors: {
      body: [0xf0, 0xd2, 0x9a],
      breast: [0xfb, 0xee, 0xd2],
      cape1: [0xf6, 0xa6, 0x1f],
      cape2: [0xec, 0x7a, 0x1c],
      tail: [0x1c, 0x9c, 0x95],
      tailTip: [0xe0, 0x30, 0x7e],
      wing: [0xe2, 0xb8, 0x7a],
      band1: [0x22, 0xb3, 0xaa],
      band2: [0xe0, 0x30, 0x7e],
      band3: [0x22, 0xb3, 0xaa],
      red: [0xe2, 0x2a, 0x33],
      lobe: [0xfb, 0xf3, 0xe4],
      beak: [0xf2, 0xb2, 0x3a],
      leg: [0xf2, 0xb2, 0x3a],
      horn: [0xc4, 0x8a, 0x28],
    },
    bg: '#dcebf6',
  },
}
/** no paper on the beak, legs and claws */
export const BARE_REGIONS: Region[] = ['beak', 'leg', 'horn']
export const gallinaPaper = (variant: GallinaVariant): Paper => ({ colors: REGIONS.map((r) => PALETTES[variant].colors[r]), tileW: TILE_W, tileH: TILE_H, vox: VOX })
const CAPE: Region[] = ['cape1', 'cape2']

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** the cape's bands: a distance from the head, stretched back over the shoulders (so the cape flows onto the back) and
 * pushed out at the front (so the breast under the throat keeps its colour); the bands' edges as shares of the neck's
 * length (head to its root), so they fit every shape */
const capeS = (p: V3) => {
  const c = S.headC
  const dx = p[0] - c[0]
  const n0 = S.neck[0]!
  return Math.hypot(dx < 0 ? dx * 0.72 : dx, p[1] - c[1], p[2] * 0.62) + 0.6 * Math.max(0, p[0] - n0[0] - 0.04) * smooth(n0[1] + 0.12, n0[1] + 0.02, p[1])
}
const neckLen = () => Math.hypot(S.headC[0] - S.neck[0]![0], S.headC[1] - S.neck[0]![1])
const CAPE_BANDS: [number, Region][] = [
  [0.6, 'cape1'],
  [0.9, 'cape2'],
]

/** an ear lobe: its centre on the surface, and its frame there (across, up, out) */
interface Lobe {
  c: V3
  axes: [V3, V3, V3]
}
/** the ear lobe's half-size (gallo units): a small pale oval */
const LOBE_R: [number, number] = [0.022, 0.017]
const LOBE_AT: V3 = [0.012, -0.034, 0]

interface PaintCtx {
  eyes: V3[]
}

/** where the bare horn of the beak starts (gallo units): a curved line round the beak's root, further back at the top */
const beakX = (g: V3) => BEAK_FACE_X + 0.15 * (GH[1] - 0.03 - g[1]) + 0.7 * Math.max(0, g[1] - GH[1] + 0.012) + 0.6 * g[2] * g[2]

/** the bare red face (head-local, gallo units): in front of a line slanting down and forward behind the eye and the
 * ear lobe; over the crown the line comes forward (a hen's crown behind the comb is feathered) */
const FACE = { back: [-0.03, -0.6, -0.8] as [number, number, number], crown: [0.03, -1.6] as [number, number] }

/** the cream strip under the belly reaches up to here (y, on a tile row's edge): high enough that the edge runs along
 * the flank's level rows, not across the rows curving round the belly's underside */
const BELLY_LINE = Math.round((S.bellyC[1] + 0.03) / TILE_H) * TILE_H

/**
 * Band layout. `jit` is ±half a tile per region cell, so band edges step. Bare and red parts by part; the face by
 * head-local position; the cape by its distance from the head; the breast in the breast's own frame; the tail along
 * each feather's own length.
 */
function regionOf(name: string, info: PartInfo, jit: number, p: V3, ctx: PaintCtx): Region {
  if (name === 'legL' || name === 'legR') {
    if (info.a === LEG_SUB.horn) return 'horn'
    if (info.a === LEG_SUB.toe) return 'leg'
    if (info.a === LEG_SUB.tuft) return 'breast'
    // the drumstick: cream under the belly's line, the body's colour where it meets the flank above it
    return p[1] <= S.cuffY ? 'leg' : p[1] < BELLY_LINE ? 'breast' : 'body'
  }
  if (name === 'beak' || name === 'culmen') {
    const g = toG(p)
    return g[0] > beakX(g) + 0.035 ? 'beak' : 'red'
  }
  if (name === 'comb' || name === 'wattle') return 'red'
  if (name === 'tail') {
    if (info.t < 0.08) return 'tail'
    return info.t < S.tipAt ? 'tail' : 'tailTip'
  }
  const g = toG(p)
  const l = sub(g, GH)
  if (name === 'head' || name === 'throat' || name === 'lobe') {
    const faceBack = FACE.back[0] + FACE.back[1] * l[1] + FACE.back[2] * l[1] * l[1] - FACE.crown[1] * Math.max(0, l[1] - FACE.crown[0])
    const nearEye = ctx.eyes.some((c) => Math.hypot(...sub(p, c)) < 0.045 * S.hs + 0.008)
    if (l[0] > faceBack || nearEye || name === 'lobe' || (name === 'throat' && l[0] > 0.02)) return 'red'
  }
  const s = capeS(p) / neckLen() + (jit * 0.8) / neckLen()
  for (const [hi, r] of CAPE_BANDS) if (s < hi) return r
  if (name === 'tailBase') return p[1] > S.tailRoot[1] + 0.02 ? 'tail' : 'body'
  // the lighter breast: an oval low on the front in the breast's own frame, run smoothly (smin) into a strip under the
  // belly, on whichever part of the body's shell is nearest there, so the two meet in one calm curve with no rust line
  // or stray rust tiles between them (no jitter: the edge follows the region grid, never single tiles)
  const br = sub(p, S.breastC)
  const R = S.breastR
  const oval = Math.hypot(br[0] / R[0] - 0.5, (br[1] / R[1] + 0.3) * 0.85, br[2] / R[2] / 1.3) - 0.8
  const shell = name === 'torso' || name === 'breast' || name === 'rump' || name === 'belly'
  const under = (p[1] - BELLY_LINE) / R[1]
  return (shell ? smin(oval, under, 0.45) : oval) < 0 ? 'breast' : 'body'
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
/** root · body (pivoting at the hips) · two neck bones · head · jaw · two wing bones (unused: the wings are hinged
 * pieces) · tail · thigh, shank and foot per leg · wattles */
export const BONES = ['root', 'body', 'neck1', 'neck2', 'head', 'jaw', 'wingL', 'wingR', 'tail', 'thighL', 'thighR', 'shankL', 'shankR', 'footL', 'footR', 'wattle'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 3, 4, 1, 1, 1, 1, 1, 9, 10, 11, 12, 5]
export const BODY_BONE = 1
export const HEAD_BONE = 4
export const JAW_BONE = 5
export const TAIL_BONE = 8
export const WATTLE_BONE = 15

/** the rig's pivots (rest-pose gallina space) */
function rigOf(s: Shape) {
  const n = s.neck
  const neck1: V3 = [n[0]![0] + 0.035, n[0]![1] + 0.07, 0]
  const neck2: V3 = [(n[1]![0] + n[2]![0]) / 2, (n[1]![1] + n[2]![1]) / 2, 0]
  const head = fromGs(s, [0.27, 0.85, 0])
  // the jaw's hinge just behind and below the gape's corners, so the lower mandible swings down as a wedge (a V)
  const jaw = fromGs(s, [0.405, 0.866, 0])
  const wattle = fromGs(s, [s.wattle.top[0], s.wattle.top[1] - 0.006, 0])
  const shoulder: V3 = [s.wingRoot[0], s.wingRoot[1] - 0.01, s.wingRoot[2] + 0.03]
  const tail: V3 = [s.tailRoot[0] + 0.03, s.tailRoot[1] - 0.01, 0]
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
    wattle,
  ]
  return { pivots, neck1, neck2, head }
}
/** each bone's pivot (BONES order) */
export const BONE_PIVOTS: V3[] = rigOf(S).pivots

/** skinning groups: parts that move together */
const GROUP_OF: Record<string, number> = {
  torso: 0,
  breast: 0,
  rump: 0,
  belly: 0,
  cape: 0,
  tailBase: 0,
  neck: 1,
  head: 2,
  throat: 2,
  beak: 2,
  culmen: 2,
  wattle: 8,
  comb: 2,
  lobe: 2,
  tail: 5,
  legL: 6,
  legR: 7,
}
const GROUPS = 9
const SKIN_TAU = 0.03

/** Bone weights (all 16) for a rest-pose point; `jawShare` is how much of the head's weight the jaw takes there,
 * unless the vertex's own share `jaw` is given (not NaN). */
function skinner(parts: Part[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const { neck2 } = rigOf(S)
  const neckDir = norm(sub(S.neck[2]!, S.neck[1]!))
  const W = S.wattle
  const y0 = SLIT_G.y0
  return (p: V3, jaw: number): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (dist3(...p, q.bc) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    if (d[6]! < d[7]!) d[7] = Infinity
    else d[6] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    w[1] = e[0]! / sum
    const n2 = smooth(-0.05, 0.05, dot(sub(p, neck2), neckDir))
    w[2] = (e[1]! / sum) * (1 - n2)
    w[3] = (e[1]! / sum) * n2
    const head = e[2]! / sum
    const j = head > 1e-4 ? (Number.isNaN(jaw) ? jawShare(p) : jaw) : 0
    w[4] = head * (1 - j)
    w[5] = head * j
    w[8] = e[5]! / sum
    // the wattles: their tops ride the jaw, the rest swings on their own bone (what reaches over the beak's cut stays
    // on the head)
    const gy = toG(p)[1]
    const wat = e[8]! / sum
    const hang = smooth(W.top[1] - 0.008, W.top[1] - 0.032, gy)
    const over = smooth(y0 - 0.004, y0 + 0.004, gy)
    w[4] += wat * over
    w[5] += wat * (1 - over) * (1 - hang)
    w[15] = wat * (1 - over) * hang
    for (let s = 0; s < 2; s++) {
      const lw = e[6 + s]! / sum
      if (lw < 1e-6) continue
      const shank = smooth(S.hock[1] + 0.03, S.hock[1] - 0.02, p[1])
      const foot = smooth(S.ankle[1] + 0.02, S.ankle[1] - 0.012, p[1])
      w[9 + s] = lw * (1 - shank)
      w[11 + s] = lw * (shank - foot)
      w[13 + s] = lw * foot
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
const EYE_SINK = 0.03
const SOCKET_OUT = 0.035
/** The beak's parting (gallo units): the level plane y = y0 from the gape's corners (`back`) forward (see splitBeak). */
const SLIT_G = { y0: 0.88, back: 0.437 }
/** how far forward the jaw reaches (gallo units): past the beak's tip */
const JAW_TIP_G = 0.6
/** the parting in gallina space (for the current shape) */
const slit = () => ({ y0: fromG([0, SLIT_G.y0, 0])[1], back: fromG([SLIT_G.back, 0, 0])[0], tip: fromG([JAW_TIP_G, 0, 0])[0] })
const MOUTH_DARK = -0.004
/** The face's ink (the gallo's MOUTH_INK, in this variant's colours): the ear lobe's pale oval, the beak's horn from its
 * root line, then the mouth's dark red (its inside and the gape's line). */
export const gallinaInk = (variant: GallinaVariant): Ink => [
  { below: 0.0125, color: PALETTES[variant].colors.lobe },
  { below: 0.012, color: PALETTES[variant].colors.beak },
  { below: 0.0028, color: [0x5a, 0x14, 0x20] },
]
const BEAK_LINE_W = 0.0028 - 0.0016
const LOBE_INK = 0.0125
const LOBE_INK_SLOPE = 0.025
const LOBE_REACH = 0.02
const BEAK_INK_SLOPE = 3

/** The ear lobes: behind and below each eye. */
function earLobes(f: Field): Lobe[] {
  return [1, -1].map((side) => {
    const { p, n } = hitSurface(f, hat(LOBE_AT), [-0.08, -0.06, 0.99 * side])
    const up = norm(tangent([0, 1, 0], n))
    return { c: p, axes: [cross(up, n), up, n] }
  })
}

/** The beak's outline in its parting plane (on the plain field `f`, gallina space): per x from the gape's corners
 * forward, the half-width there, and the x where the beak ends. */
function beakOutline(f: Field): { side: [number, number][]; tipX: number } {
  const sl = slit()
  const edgeZ = (x: number) => {
    let z = 0.06 * S.hs
    while (z > 0 && f(x, sl.y0, z) > 0) z -= 0.0005
    return z
  }
  const side: [number, number][] = []
  for (let x = sl.back; x < sl.tip; x += 0.004 * S.hs) {
    const z = edgeZ(x)
    if (z > 0) side.push([x, z])
  }
  let tipX = side[side.length - 1]![0]
  while (f(tipX, sl.y0, 0) < 0) tipX += 0.0005
  return { side, tipX }
}

/** Eyes and the beak's parting on the plain field `f`; `carve` cuts the sockets, `inkAt` / `lineAt` colour the beak,
 * its gape's line and the ear lobes. */
function face(f: Field, eyeScale: number, beak: Part[], lobes: Lobe[]) {
  const E = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, hat([0.02, 0.025, 0]), [0.46, 0.2, 0.86 * side])
    return { p: add(p, n, -EYE_SINK * E), n, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * E), r: 0.078 * E }))
  const wattleX = S.wattle.top[0]
  /** the jaw's share of the head's weight (in gallo units, the gallo's rule): all of it under the parting from the gape's
   * corners forward, a ramp behind them, and the wattles' tops under it */
  const jawShare = (p: V3) => {
    const g = toG(p)
    if (Math.abs(g[2]) > 0.09 || g[1] > 0.92 || g[1] < 0.7) return 0
    const below = g[0] >= SLIT_G.back ? (g[1] < SLIT_G.y0 ? 1 : 0) : smooth(-0.004, 0.004, SLIT_G.y0 - g[1])
    const lower = below * smooth(SLIT_G.back - 0.05, SLIT_G.back, g[0]) * smooth(JAW_TIP_G + 0.004, JAW_TIP_G - 0.002, g[0])
    const wattles = smooth(wattleX - 0.05, wattleX - 0.02, g[0]) * smooth(SLIT_G.y0 - 0.012, SLIT_G.y0 - 0.04, g[1])
    return Math.max(lower, wattles)
  }
  const near = (q: Part, p: V3, m: number) => dist3(...p, q.bc) - q.br < m
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      let d = base(x, y, z)
      for (const s of sockets) d = -smin(-d, dist3(x, y, z, s.c) - s.r, 0.02)
      return d
    }
  const beakInk = (p: V3) => {
    let d = 1
    for (const b of beak) if (near(b, p, 0.04)) d = Math.min(d, b.dist(...p))
    if (d > 0.03) return 1
    const g = toG(p)
    const out = Math.max((beakX(g) - g[0]) * S.hs, d - 0.012)
    return 0.012 + Math.min(0.05, Math.max(-0.0075, BEAK_INK_SLOPE * out))
  }
  const lobeR: [number, number] = [LOBE_R[0] * S.hs, LOBE_R[1] * S.hs]
  const lobeInk = (p: V3) => {
    let ink = 1
    for (const b of lobes) {
      const q = sub(p, b.c)
      if (Math.abs(dot(q, b.axes[2])) > 0.03) continue
      const e = (Math.hypot(dot(q, b.axes[0]) / lobeR[0], dot(q, b.axes[1]) / lobeR[1]) - 1) * Math.min(...lobeR)
      if (e > LOBE_REACH) continue
      ink = Math.min(ink, Math.max(0.01202, LOBE_INK + LOBE_INK_SLOPE * e))
    }
    return ink
  }
  const inkAt = (p: V3) => Math.min(beakInk(p), lobeInk(p))
  const sl = slit()
  const { side, tipX } = beakOutline(f)
  const line: V3[] = [...side.map(([x, z]): V3 => [x, sl.y0, z]), [tipX, sl.y0, 0], ...[...side].reverse().map(([x, z]): V3 => [x, sl.y0, -z])]
  const lineC: V3 = [(sl.back + tipX) / 2, sl.y0, 0]
  const lineR = (tipX - sl.back) / 2 + 0.05
  const lineAt = (p: V3): [number, number, number, number] => {
    if (dist3(...p, lineC) > lineR) return [0.1, 0, 0, 0]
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
      const fade = smooth(sl.back + 0.012 * S.hs, sl.back, a[0] + ab[0] * k)
      best = [off[0], off[1], off[2], BEAK_LINE_W + 0.006 * fade]
    }
    return best
  }
  return { eyes, carve, inkAt, lineAt, jawShare }
}

/** Cuts the mesh along the beak's parting (the gallo's): every beak triangle crossing y = y0 from the gape's corners
 * forward is split there, each cut edge's new vertex doubled (+1 the upper copy, −1 the lower, 0 elsewhere). */
function splitBeak(geo: THREE.BufferGeometry): { geo: THREE.BufferGeometry; cut: Int8Array } {
  const sl = slit()
  const pos = Array.from(geo.attributes.position!.array as Float32Array)
  const nrm = Array.from(geo.attributes.normal!.array as Float32Array)
  const index = Array.from(geo.index!.array)
  const cut: number[] = new Array(pos.length / 3).fill(0)
  const y = (v: number) => pos[v * 3 + 1]!
  const up = (v: number) => y(v) >= sl.y0
  const zMax = 0.06 * S.hs
  const yBand = 0.03 * S.hs
  const inBeak = (a: number, b: number, c: number) => {
    const cx = (pos[a * 3]! + pos[b * 3]! + pos[c * 3]!) / 3
    const cz = (pos[a * 3 + 2]! + pos[b * 3 + 2]! + pos[c * 3 + 2]!) / 3
    return cx >= sl.back && cx < sl.tip && Math.abs(cz) < zMax && Math.abs(y(a) - sl.y0) < yBand
  }
  const made = new Map<string, [number, number]>()
  const crossing = (a: number, b: number): [number, number] => {
    const key = a < b ? `${a},${b}` : `${b},${a}`
    const had = made.get(key)
    if (had) return had
    const t = (sl.y0 - y(a)) / (y(b) - y(a))
    const p = [0, 1, 2].map((j) => pos[a * 3 + j]! + (pos[b * 3 + j]! - pos[a * 3 + j]!) * t)
    const n = norm([0, 1, 2].map((j) => nrm[a * 3 + j]! + (nrm[b * 3 + j]! - nrm[a * 3 + j]!) * t) as V3)
    const pair: [number, number] = [pos.length / 3, pos.length / 3 + 1]
    for (const side of [1, -1]) {
      pos.push(p[0]!, sl.y0, p[2]!)
      nrm.push(...n)
      cut.push(side)
    }
    made.set(key, pair)
    return pair
  }
  const out: number[] = []
  for (let i = 0; i < index.length; i += 3) {
    const tri = [index[i]!, index[i + 1]!, index[i + 2]!]
    const ups = tri.filter(up).length
    if (ups === 0 || ups === 3 || !inBeak(tri[0]!, tri[1]!, tri[2]!)) {
      out.push(...tri)
      continue
    }
    const alone = ups === 1 ? tri.findIndex(up) : tri.findIndex((v) => !up(v))
    const [l, p, q] = [tri[alone]!, tri[(alone + 1) % 3]!, tri[(alone + 2) % 3]!]
    const x = crossing(l, p)
    const z = crossing(l, q)
    const [xl, xo] = up(l) ? x : [x[1], x[0]]
    const [zl, zo] = up(l) ? z : [z[1], z[0]]
    out.push(l, xl, zl)
    out.push(xo, p, q, xo, q, zo)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nrm), 3))
  g.setIndex(out)
  return { geo: g, cut: Int8Array.from(cut) }
}

interface MouthPiece {
  pos: number[]
  nrm: number[]
  idx: number[]
  jaw: number[]
}

/**
 * The mouth's inside (the gallo's), hidden in the closed beak: the roof (on the head) and the floor (on the jaw) on the
 * cut, a dark sheet in the beak's middle plane whose rows fan from the head to the jaw, notched so the dark stays in
 * the throat of the V, and a wall across the back of the mouth.
 */
const MOUTH_SHEET = { x0: 0.428, half: 0.004, cols: 18, rows: 11, gap: 0.0006, notch: 0.45 }
function mouthParts(side: [number, number][], tipX: number): MouthPiece {
  const sl = slit()
  const m: MouthPiece = { pos: [], nrm: [], idx: [], jaw: [] }
  const vert = (p: V3, n: V3, jaw: number) => {
    m.pos.push(...p)
    m.nrm.push(...n)
    m.jaw.push(jaw)
    return m.jaw.length - 1
  }
  const tri = (a: number, b: number, c: number, n: V3) => {
    const P = (i: number): V3 => [m.pos[i * 3]!, m.pos[i * 3 + 1]!, m.pos[i * 3 + 2]!]
    const f = cross(sub(P(b), P(a)), sub(P(c), P(a)))
    if (dot(f, n) >= 0) m.idx.push(a, b, c)
    else m.idx.push(a, c, b)
  }
  const grid = (rows: number, cols: number, at: (r: number, c: number) => V3, n: V3, jaw: (r: number) => number) => {
    const base = m.jaw.length
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) vert(at(r, c), n, jaw(r))
    for (let r = 0; r < rows - 1; r++)
      for (let c = 0; c < cols - 1; c++) {
        const a = base + r * cols + c
        tri(a, a + cols, a + 1, n)
        tri(a + 1, a + cols, a + cols + 1, n)
      }
  }
  const outline: [number, number][] = [...side, [tipX - 0.002, 0]]
  for (const [n, jaw] of [
    [[0, -1, 0], 0],
    [[0, 1, 0], 1],
  ] as [V3, number][])
    grid(3, outline.length, (r, c) => [outline[c]![0], sl.y0, outline[c]![1] * 0.94 * (1 - r)], n, () => jaw)
  const { cols, rows, notch } = MOUTH_SHEET
  const x0 = fromG([MOUTH_SHEET.x0, 0, 0])[0]
  const half0 = MOUTH_SHEET.half * S.hs
  const x1 = tipX - 0.004
  const xMid = x0 + notch * (x1 - x0)
  for (const s of [1, -1])
    grid(
      rows,
      cols,
      (r, c) => {
        const v = Math.abs(1 - (2 * r) / (rows - 1))
        const xEnd = xMid + (x1 - xMid) * v ** 1.6
        const x = x0 + ((xEnd - x0) * c) / (cols - 1)
        const half = half0 * Math.min(1, (x1 + 0.002 - x) / 0.02)
        return [x, sl.y0 + half * (1 - (2 * r) / (rows - 1)), s * MOUTH_SHEET.gap]
      },
      [0, 0, s],
      (r) => r / (rows - 1),
    )
  const zb = side[0]![1] * 0.94
  grid(rows, 9, (r, c) => [sl.back + 0.002, sl.y0 + half0 * (1 - (2 * r) / (rows - 1)), zb * (c / 4 - 1)], [1, 0, 0], (r) => r / (rows - 1))
  return m
}

function withMouth(geo: THREE.BufferGeometry, m: MouthPiece): THREE.BufferGeometry {
  const p0 = geo.attributes.position!.array as Float32Array
  const n0 = geo.attributes.normal!.array as Float32Array
  const count = p0.length / 3
  const join = (a: Float32Array, b: number[]) => {
    const o = new Float32Array(a.length + b.length)
    o.set(a)
    o.set(b, a.length)
    return o
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(join(p0, m.pos), 3))
  out.setAttribute('normal', new THREE.BufferAttribute(join(n0, m.nrm), 3))
  out.setIndex([...Array.from(geo.index!.array), ...m.idx.map((i) => i + count)])
  return out
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept, per bone (BONES order): a sparse fringe on the cape, the back and the tail's root */
const FLAP_KEEP = [0, 0.22, 0.3, 0.26, 0, 0, 0, 0, 0.3, 0, 0, 0, 0, 0, 0, 0]

/** Silhouette flaps: only on the cape's bands, the top of the back and round the tail's root; never on the face, comb,
 * beak, legs or the breast and belly underneath. */
function bodyFlaps(body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[], palette: GallinaPalette): Flap[][] {
  const toward = norm([-0.55, -1, 0])
  const backY = S.bodyC[1] + 0.55 * S.bodyR[1]
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => dist3(...p, a.p) < a.r)) return null
      const r = regionAt(tiles, p)
      const b = dominant(weights(p))
      const ok = CAPE.includes(r) || (r === 'body' && p[1] > backY) || (b === TAIL_BONE && r === 'tail' && dist3(...p, S.tailRoot) < 0.16)
      if (!ok) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? palette.colors[r] : null
    },
    (p) => (dominant(weights(p)) === TAIL_BONE ? norm(sub(p, S.tailRoot)) : toward),
    29,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    if (f.n[1] > 0.6) {
      f.scale *= 0.7
      f.lift *= 0.5
    }
    out[dominant(weights(f.p))]!.push(f)
  }
  return out
}

// ── wings ───────────────────────────────────────────────────────────────────
/**
 * Each wing is two rigid pieces meshed on their own and hinged (the gallo's): the arm (the coverts and secondaries,
 * the shield on the flank) and the hand (the primaries). Both drawn in the wing's own frame, open: span along +z from
 * the arm's root, the leading edge toward +x, the upper face toward +y.
 */
export const WING_ARM = 0.33
const WING_HAND = 0.3
const HAND_TUCK = 0.07
const WING_TH = 0.011
const WING_RIM = 0.008
const WING_H = 0.006
const WING_SIMPLIFY: SimplifySettings = { error: 0.003, weights: { normal: 2 } }
const WING_TILT = 0.1
const X_AXIS = new THREE.Vector3(1, 0, 0)
const Y_AXIS = new THREE.Vector3(0, 1, 0)
const Z_AXIS = new THREE.Vector3(0, 0, 1)
export const WING_FOLD_Q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), WING_TILT).multiply(new THREE.Quaternion(0.5, 0.5, 0.5, 0.5))
const WING_SWEEP = -0.22
const WING_TWIST = 0.55
const HAND_FOLD: V3 = [-0.13, -0.04, -0.12]
const HAND_OPEN_Y = -0.013
const HAND_FOLD_IN = -0.14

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
 * edge; a hen's broad, rounded shield. */
function armOutline(): [number, number][] {
  const R = 0.11
  const zc = WING_ARM - R
  const le = (z: number) => 0.022 + (0.02 * z) / zc
  const xc = le(zc) - R
  const te = feathered((z) => -0.21 + (xc - R + 0.21) * (z / zc), zc, 0.036, 0.013)
  const pts: [number, number][] = []
  for (let z = 0.012; z < zc; z += 0.01) pts.push([le(z), z])
  for (let i = 0; i <= 16; i++) pts.push([xc + R * Math.cos((Math.PI * i) / 16), zc + R * Math.sin((Math.PI * i) / 16)])
  for (let z = zc; z > 0.03; z -= 0.003) pts.push([te(z), z])
  pts.push([-0.195, 0.012], [-0.1, 0], [0, 0], [0.016, 0.004])
  return pts
}

/** The hand's outline: out to a rounded tip, the primaries' tips scalloped deep along the trailing edge (fingers, when
 * fanned open). */
function handOutline(): [number, number][] {
  const z0 = WING_ARM - HAND_TUCK
  const zt = WING_ARM + WING_HAND
  const u = (z: number) => (z - z0) / (zt - z0)
  const le = (z: number) => 0.03 - 0.05 * u(z) ** 2
  const te = feathered((z) => -0.16 + 0.1 * u(z) ** 1.3, zt - 0.03, 0.042, 0.02)
  const pts: [number, number][] = []
  for (let z = z0; z < zt - 0.03; z += 0.01) pts.push([le(z), z])
  pts.push([le(zt - 0.03) - 0.008, zt - 0.012], [-0.03, zt], [-0.045, zt - 0.014])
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
const armMid = (x: number, z: number) => -0.026 * ((z - WING_ARM / 2) / (WING_ARM / 2)) ** 2 - 0.012 * ((x + 0.07) / 0.11) ** 2
const handMid = (_x: number, z: number) => -0.014 * Math.max(0, (z - WING_ARM) / WING_HAND) ** 2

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
        let s = 0
        while (body(x, y, s) < 0 && s < 0.4) s += 0.01
        lo = Math.max(0, s - 0.01)
        hi = s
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

/** The arm folded onto the flank (the gallo's foldedArm): turned into its folded place, each point pushed so the arm's
 * midsurface lies on the body's side there, its thickness kept. */
function foldedArm(geo: THREE.BufferGeometry, body: Field): { geo: THREE.BufferGeometry; fold: V3 } {
  const flank = flankOf(body, [-0.42, 0.22], [0.36, 0.78], 0.005)
  const pos = geo.attributes.position as THREE.BufferAttribute
  const v = new THREE.Vector3()
  const mids: number[] = []
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const h = v.y - armMid(v.x, v.z)
    v.y = 0
    v.applyQuaternion(WING_FOLD_Q)
    const x = v.x + S.wingAt[0]
    const y = v.y + S.wingAt[1]
    const mid = flank(x, y) + WING_TH - WING_SINK
    mids.push(mid)
    pos.setXYZ(i, x, y, mid + h)
  }
  geo.computeVertexNormals()
  mids.sort((a, b) => a - b)
  return { geo, fold: [S.wingAt[0], S.wingAt[1], mids[mids.length >> 1]!] }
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

/** the wing's bands, top to bottom across the folded arm, in whole tile rows counted down from its top row: the
 * shoulder coverts in the wing's colour, then three bands two rows or more each */
const WING_ROWS: [number, Region][] = [
  [2, 'wing'],
  [4, 'band1'],
  [6, 'band2'],
  [Infinity, 'band3'],
]

/** The wings' paper: the folded arm banded across in whole tile rows from its own top (it rests folded on the flank,
 * laid out as seen there), the hand (resting open in the wing's frame, far below) the wing colour at its root and the
 * last band over the primaries. */
function paintWings(min: V3, dims: V3, armTop: number): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const top = Math.floor(armTop / TILE_H)
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const y = min[1] + (j + 0.5) * VOX
        const z = Math.abs(min[2] + (k + 0.5) * VOX)
        let r: Region = 'band3'
        if (y > 0.2) {
          const row = top - Math.floor(y / TILE_H)
          for (const [below, reg] of WING_ROWS)
            if (row < below) {
              r = reg
              break
            }
        } else r = (z - WING_ARM) / WING_HAND < 0.12 ? 'wing' : 'band3'
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(r)
      }
  return { data, min, dims }
}

export interface Wings {
  /** [arm left, hand left, arm right, hand right] */
  pieces: THREE.BufferGeometry[]
  /** the left arm's folded root (the right mirrors it) */
  fold: V3
  /** the open wing's root at the shoulder (the left's) */
  root: V3
  tiles: Tiles
}

function wingPieces(body: Field, simplify: boolean): Wings {
  const arm = wingField(armOutline(), armMid)
  const hand = wingField(handOutline(), handMid)
  const { geo: armFine, fold } = foldedArm(surfaceNets(arm, [-0.24, -0.07, -0.02], [0.07, 0.03, WING_ARM + 0.02], WING_H), body)
  const handFine = surfaceNets(hand, [-0.2, -0.06, WING_ARM - HAND_TUCK - 0.02], [0.06, 0.03, WING_ARM + WING_HAND + 0.02], WING_H)
  const [armGeo, handGeo] = [armFine, handFine].map((g) => (simplify ? simplifyMesh(g, WING_SIMPLIFY) : g)) as [THREE.BufferGeometry, THREE.BufferGeometry]
  armGeo.computeBoundingBox()
  const armTop = armGeo.boundingBox!.max.y
  const pieces = [armGeo, handGeo, mirrored(armGeo), mirrored(handGeo)]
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
  return { pieces, fold, root: S.wingRoot, tiles: paintWings(min, dims, armTop) }
}

export interface WingRig {
  armPos: THREE.Vector3
  armQ: THREE.Quaternion
  handPos: THREE.Vector3
  handQ: THREE.Quaternion
}
const _open = new THREE.Quaternion()
const _turn = new THREE.Quaternion()
/**
 * The wing `side` (0 left, 1 right) for a pose (the gallo's wingRig): folded against the flank (spread 0), lifted off
 * it (`wing`), or open out to the side (spread 1) and beating (`flap`, + = up), the hand unfolding from under the arm.
 */
export function wingRig(pose: GallinaPose, side: 0 | 1, wings: { fold: V3; root: V3 }, out: WingRig) {
  const { fold, root } = wings
  const s = pose.spread[side]
  const k = 1 - s
  out.armPos.set(fold[0] + (root[0] - fold[0]) * s, fold[1] + (root[1] - fold[1]) * s, fold[2] + (root[2] - fold[2]) * s)
  _open.setFromAxisAngle(Z_AXIS, WING_TWIST)
  _turn.setFromAxisAngle(Y_AXIS, WING_SWEEP)
  _open.premultiply(_turn)
  _turn.setFromAxisAngle(X_AXIS, -pose.flap[side])
  _open.premultiply(_turn)
  out.armQ.copy(WING_FOLD_Q).slerp(_open, s)
  _turn.setFromAxisAngle(X_AXIS, pose.wing[side])
  out.armQ.premultiply(_turn)
  out.handPos.set(HAND_FOLD[0] * k, HAND_FOLD[1] * k + HAND_OPEN_Y * s, WING_ARM + HAND_FOLD[2] * k)
  out.handQ.setFromAxisAngle(Y_AXIS, -Math.PI * k)
  _turn.setFromAxisAngle(X_AXIS, HAND_FOLD_IN * k)
  out.handQ.premultiply(_turn)
  if (side === 1) {
    for (const v of [out.armPos, out.handPos]) v.z = -v.z
    for (const q of [out.armQ, out.handQ]) q.set(-q.x, -q.y, q.z, q.w)
  }
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Gallina {
  /** the whole body, skinned to BONES; it carries `ink`, `inkLine`, `planeBias` and `shade` for tileMaterial */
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
  min[1] = Math.max(min[1]!, -0.03)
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

/** `variant`: the colours (CA or CB); `simplify`: null keeps the mesher's full grid. */
export function buildGallina(variant: GallinaVariant, eyeScale: number, flapSettings: OutlineFlapSettings, simplify: GallinaSimplify | null): Gallina {
  const pal = PALETTES[variant]
  const core = bodyParts()
  const plume = plumePart()
  const parts = [...core, plume]
  const legs = [legPart(1), legPart(-1)]
  const lobes = earLobes(gallinaField(parts, legs))
  const lobeR: [number, number] = [LOBE_R[0] * S.hs, LOBE_R[1] * S.hs]
  for (const l of lobes) parts.push(ellipsoid('lobe', add(l.c, l.axes[2], -0.007), [lobeR[0] + 0.004, lobeR[1] + 0.004, 0.011], 0.01, l.axes))
  const plain = gallinaField(parts, legs)
  const { eyes, carve, inkAt, lineAt, jawShare } = face(
    plain,
    eyeScale,
    parts.filter((q) => q.name === 'beak' || q.name === 'culmen'),
    lobes,
  )
  const f = carve(plain)
  const all = [...parts, ...legs]
  const b = bounds(all, 0.03)
  const { geo: whole, cut } = splitBeak(surfaceNets(f, b.min, b.max, MESH_H))
  const { side, tipX } = beakOutline(plain)
  const mouth = mouthParts(side, tipX)
  const body = withMouth(whole, mouth)
  const jawOf = new Float32Array(body.attributes.position!.count).fill(NaN)
  cut.forEach((c, i) => c && (jawOf[i] = c > 0 ? 0 : 1))
  mouth.jaw.forEach((j, i) => (jawOf[cut.length + i] = j))
  const skin = skinner(all, jawShare)
  const weights = (p: V3) => skin(p, NaN)
  const weightsOf = (i: number, p: V3) => skin(p, jawOf[i]!)
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const bias = new Float32Array(pos.count * 3)
  const shade = new Float32Array(pos.count)
  const lock = new Uint8Array(pos.count)
  const sl = slit()
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const mouthIn = i >= cut.length
    ink[i] = mouthIn ? MOUTH_DARK : inkAt(p)
    inkLine.set(mouthIn ? [0.1, 0, 0, 0] : lineAt(p), i * 4)
    const w = weightsOf(i, p)
    bias[i * 3 + 2] = TAIL_BIAS * w[TAIL_BONE]!
    // pin only the gape's cut rim and the mouth's inside (the beak's ink is weighed, not pinned: the pato's lesson)
    lock[i] = mouthIn || cut[i] || (Math.abs(p[1] - sl.y0) < 0.012 && p[0] > sl.back - 0.01 && ink[i]! < INK_KEEP) ? 1 : 0
    shade[i] = 1
    const onHead = w[HEAD_BONE]! + w[JAW_BONE]! + w[WATTLE_BONE]!
    if (onHead < 0.9) {
      const n: V3 = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]
      let occ = 0
      for (const [h, k] of AO_STEPS) occ += (k * Math.max(0, h - f(...add(p, n, h)))) / h
      shade[i] = 1 - (1 - onHead) * Math.min(1 - AO_MIN, AO_K * occ)
      if (w[TAIL_BONE]! > 0.2) shade[i] = Math.min(shade[i]!, plume.seam(p))
    }
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  addSkin(body, weightsOf)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(all, b.min, dims, { eyes: eyes.map((e) => e.p) })
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), { p: S.headC, r: 0.17 * S.hs }]
  const flaps = bodyFlaps(body, tiles, flapSettings, weights, avoid, pal)
  return { body: simplify ? simplifyGallina(body, simplify, lock) : body, tiles, eyes, flaps, wings: wingPieces(plain, simplify !== null) }
}

const LIGHT_BONES = new Set(['tail', 'shankL', 'shankR', 'footL', 'footR'].map((b) => BONES.indexOf(b as (typeof BONES)[number])))

function lightShare(geo: THREE.BufferGeometry) {
  const si = geo.attributes.skinIndex!.array
  const sw = geo.attributes.skinWeight!.array
  const out = new Float32Array(si.length / 4)
  for (let v = 0; v < out.length; v++) for (let j = 0; j < 4; j++) if (LIGHT_BONES.has(si[v * 4 + j]!)) out[v] = out[v]! + sw[v * 4 + j]!
  return out
}

/** The light bones thinned on their own first with the rest pinned, then the rest with them pinned; `lock` in both. */
function simplifyGallina(body: THREE.BufferGeometry, s: GallinaSimplify, lock: Uint8Array) {
  const light0 = lightShare(body)
  body.setAttribute('lock', new THREE.BufferAttribute(Float32Array.from(lock), 1))
  const first = simplifyMesh(body, s.light, lock.map((l, v) => (l || light0[v]! < 0.5 ? 1 : 0)))
  const light1 = lightShare(first)
  const locked = first.attributes.lock!.array
  const second = simplifyMesh(first, s.body, Uint8Array.from(light1, (t, v) => (t >= 0.5 || locked[v]! > 0.5 ? 1 : 0)))
  second.deleteAttribute('lock')
  return second
}

// ── pose ────────────────────────────────────────────────────────────────────
/** A foot's target: the ankle moved (dx, dy) from its rest place, and the toes curled (rad, − = toes down). */
export interface Foot {
  dx: number
  dy: number
  curl: number
}

export interface GallinaPose {
  /** the body's lift (model units), roll (rad, + = leans onto its right) and pitch (rad, + = breast up) */
  bob: number
  roll: number
  pitch: number
  /** the chest puffed out (1 = at rest) */
  puff: number
  /** the neck's two bends (rad, + = back), the head's nod (+ = beak up), turn (+ = toward her left) and tilt (+ = her
   * right eye turned down) */
  neck: [number, number]
  nod: number
  headYaw: number
  tilt: number
  /** the beak open (rad, + = the lower mandible drops) */
  jaw: number
  /** the wattles' swing (rad, + = forward) */
  wattle: number
  /** each wing [left, right]: lifted off the flank (rad), opened out (0 folded … 1 open) and its stroke (rad, + = up) */
  wing: [number, number]
  spread: [number, number]
  flap: [number, number]
  /** the whole hen moved: up off the ground and forward (model units) */
  hop: number
  lunge: number
  /** the tail lifted (rad, + = up) and swung to the side (rad) */
  tail: number
  tailSwing: number
  feet: [Foot, Foot]
}

const PLANTED: Foot = { dx: 0, dy: 0, curl: 0 }

/** Standing: square on her feet, head level. */
export const FROZEN: GallinaPose = {
  bob: 0,
  roll: 0,
  pitch: 0,
  puff: 1,
  neck: [0, 0],
  nod: 0,
  headYaw: 0,
  tilt: 0,
  jaw: 0,
  wattle: 0,
  wing: [0, 0],
  spread: [0, 0],
  flap: [0, 0],
  hop: 0,
  lunge: 0,
  tail: 0,
  tailSwing: 0,
  feet: [
    { dx: 0.03, dy: 0, curl: 0 },
    { dx: -0.025, dy: 0, curl: 0 },
  ],
}

/** How much of each motion (1 = as designed, 0 = still) and the rate (× the clip's). */
export interface GallinaAmount {
  legs: number
  head: number
  wings: number
  tail: number
  bob: number
  rate: number
}
export const GALLINA_AMOUNT: GallinaAmount = { legs: 1, head: 1, wings: 1, tail: 1, bob: 1, rate: 1 }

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

/** the neck's lever: from neck1's pivot up to the head (a turn of the neck by a moves the head by about −a × this) */
const neckArm = () => {
  const r = rigOf(S)
  return Math.hypot(r.head[0] - r.neck1[0], r.head[1] - r.neck1[1])
}

/** one full stride (s), its length, how high a foot lifts, how far its toes curl, the share of it a foot is planted: a
 * gentler, shorter waddle than the gallo's strut */
const STRIDE = { t: 1.0, len: 0.15, lift: 0.07, curl: 0.7, stance: 0.62 }
const HEAD_BOB = { reach: 0.05, hold: 0.62 }

function strideFoot(u: number, a: number): Foot {
  if (u < STRIDE.stance) return { dx: a * STRIDE.len * (0.5 - u / STRIDE.stance), dy: 0, curl: 0 }
  const v = (u - STRIDE.stance) / (1 - STRIDE.stance)
  const s = Math.sin(Math.PI * v)
  return { dx: a * STRIDE.len * (-0.5 + v * v * (3 - 2 * v)), dy: a * STRIDE.lift * s ** 0.8, curl: -a * STRIDE.curl * s ** 1.5 }
}

/**
 * The walk, on the spot: the feet alternate, the body waddles toward the planted foot and dips as the feet pass; the
 * head holds still in space then snaps forward once per step (the chicken head-bob); the wings stir, the tail bounces
 * a beat behind.
 */
export function walkPose(t: number, headYaw = 0, a: GallinaAmount = GALLINA_AMOUNT): GallinaPose {
  const u = ((((t * a.rate) / STRIDE.t) % 1) + 1) % 1
  const w = (u * 2) % 1
  const hold = w < HEAD_BOB.hold ? 1 - (2 * w) / HEAD_BOB.hold : -1 + 2 * smooth(HEAD_BOB.hold, 1, w)
  const hx = a.head * HEAD_BOB.reach * hold
  const n1 = -hx / neckArm()
  const stir = a.wings * 0.035 * (1 + Math.sin(4 * Math.PI * u))
  return {
    ...FROZEN,
    bob: -0.006 - a.bob * 0.01 * (0.5 + 0.5 * Math.cos(4 * Math.PI * (u - 0.05))),
    roll: a.bob * 0.05 * Math.sin(2 * Math.PI * u),
    pitch: -0.04,
    neck: [n1 - 0.08, 0.05],
    nod: -n1 + 0.03,
    headYaw,
    wattle: a.head * (w < HEAD_BOB.hold ? 0.15 * Math.sin((Math.PI * w) / HEAD_BOB.hold) * Math.exp(-3 * w) : -0.3 * Math.sin((Math.PI * (w - HEAD_BOB.hold)) / (1 - HEAD_BOB.hold))),
    wing: [stir, stir],
    tail: a.tail * 0.05 * Math.sin(4 * Math.PI * u - 1.3),
    tailSwing: a.tail * 0.05 * Math.sin(2 * Math.PI * u - 1),
    feet: [strideFoot(u, a.legs), strideFoot((u + 0.5) % 1, a.legs)],
  }
}

/** one idle loop (s) */
export const IDLE = 6.4
/**
 * Standing about: a slow breath; the head tilts to look at the ground with her right eye, then the left, then comes
 * back level; a soft cluck (the beak parting a little, twice, the throat bobbing); the wings stir. (The blinks are the
 * stage's, blinkAt.)
 */
export function idlePose(t: number, headYaw = 0, a: GallinaAmount = GALLINA_AMOUNT): GallinaPose {
  const u = (((t * a.rate) % IDLE) + IDLE) % IDLE
  const right = keyed(
    [
      [0.7, 0],
      [1.0, 1],
      [2.1, 1],
      [2.4, 0],
    ],
    u,
  )
  const left = keyed(
    [
      [2.6, 0],
      [2.9, 1],
      [4.0, 1],
      [4.3, 0],
    ],
    u,
  )
  const cluck = smooth(4.8, 4.9, u) * (1 - smooth(5.5, 5.65, u))
  const click = cluck * (0.5 - 0.5 * Math.cos(2 * Math.PI * 3.2 * (u - 4.8)))
  const breath = Math.sin((2 * Math.PI * t) / 2.8)
  const look = right + left
  const stir = a.wings * (0.03 + 0.02 * breath)
  return {
    ...FROZEN,
    bob: a.bob * 0.004 * breath,
    puff: 1 + a.bob * 0.012 * breath,
    pitch: a.bob * (0.01 * breath - 0.03 * look),
    neck: [a.head * (-0.02 * breath - 0.12 * look), a.head * 0.06 * look],
    nod: a.head * (-0.28 * look + 0.08 * click),
    headYaw: headYaw * (1 - look) + a.head * (0.22 * right - 0.22 * left),
    tilt: a.head * (0.6 * right - 0.6 * left),
    jaw: a.head * 0.13 * click,
    wattle: a.head * 0.15 * click,
    wing: [stir, stir],
    tail: a.tail * (0.02 * breath + 0.03 * click),
    tailSwing: a.tail * 0.03 * Math.sin((2 * Math.PI * t) / 3.1),
  }
}

/** one eat loop (s) */
export const EAT = 4.6
/** the pecks: when each starts (s) and where it aims (head turn, rad) — at scattered grain */
const PECKS: [number, number][] = [
  [0.62, 0.12],
  [1.02, -0.14],
  [1.42, 0.05],
  [1.82, -0.06],
]
/** how wide the beak opens (rad): each peck (a V), and the swallow */
const JAW_OPEN = { peck: 0.5, gulp: 0.16 }

/**
 * Pecking grain: the body tips forward and the head goes down to the ground (–0.6 s), the tail rising; four quick
 * pecks at scattered grain, each a jab down with the beak opening wide as a V and snapping shut (–2.2 s); the head
 * comes up (–2.7 s) and tips back to swallow, the beak parting a little (–3.5 s); then she stands a moment.
 */
export function eatPose(t: number, headYaw = 0, a: GallinaAmount = GALLINA_AMOUNT): GallinaPose {
  const P = S.peck
  const u = (((t * a.rate) % EAT) + EAT) % EAT
  const down = keyed(
    [
      [0, 0],
      [0.6, 1],
      [2.2, 1],
      [2.7, 0],
    ],
    u,
  )
  let open = 0
  let jab = 0
  // the head turns to each grain a moment before the peck
  const aim = keyed(
    PECKS.flatMap(([at, yaw]): [number, number][] => [
      [at - 0.12, yaw],
      [at + 0.28, yaw],
    ]),
    u,
  )
  for (const [at] of PECKS) {
    const x = u - at
    if (x < 0 || x > 0.36) continue
    open = Math.max(open, x < 0.12 ? smooth(0, 0.12, x) : 1 - smooth(0.16, 0.24, x))
    jab = Math.max(jab, smooth(0.02, 0.14, x) * (1 - smooth(0.2, 0.36, x)))
  }
  const gulpOn = smooth(2.8, 2.95, u) * (1 - smooth(3.4, 3.6, u))
  const gulp = gulpOn * (0.5 - 0.5 * Math.cos(2 * Math.PI * 3 * (u - 2.8)))
  const breath = Math.sin((2 * Math.PI * t) / 2.8)
  const stir = a.wings * (0.05 * down + 0.02 * jab)
  return {
    ...FROZEN,
    bob: a.bob * 0.003 * breath,
    puff: 1 + a.bob * 0.008 * breath,
    pitch: a.bob * P.pitch * down,
    neck: [a.head * (P.neck[0] * down - 0.1 * jab), a.head * (P.neck[1] * down + 0.1 * gulpOn)],
    nod: a.head * (P.nod * down - 0.06 * jab + 0.4 * gulpOn),
    headYaw: headYaw * (1 - down) + a.head * aim * down,
    jaw: a.head * (JAW_OPEN.peck * open * down + JAW_OPEN.gulp * gulp),
    wing: [stir, stir],
    tail: a.tail * (0.14 * down + 0.04 * jab),
    feet: [PLANTED, PLANTED],
  }
}

/** one wing-flapping display (s) */
export const FLAP = 3.4
/**
 * Flapping: she rises onto her toes, breast up, lifts the wings off her flanks and opens them above her back (–0.55 s),
 * beats them four times, the body bobbing to each downstroke (–2.3 s), folds them away (–2.8 s) and shakes her feathers.
 */
export function flapPose(t: number, headYaw = 0, a: GallinaAmount = GALLINA_AMOUNT): GallinaPose {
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
  const stroke = 0.55 + beating * 0.75 * Math.cos(ph)
  const shake = smooth(2.75, 2.85, u) * (1 - smooth(3.15, 3.35, u)) * Math.sin(2 * Math.PI * 12 * u)
  const w = a.wings
  return {
    ...FROZEN,
    bob: a.bob * (0.02 * rise + 0.016 * beating * (1 - up)),
    pitch: a.bob * 0.18 * rise,
    puff: 1 + a.bob * 0.03 * rise,
    neck: [a.head * 0.08 * rise, a.head * -0.12 * rise],
    nod: a.head * (0.06 * rise - 0.05 * beating * up),
    headYaw: headYaw * (1 - rise),
    spread: [w * open, w * open],
    flap: [w * stroke * open, w * stroke * open],
    wing: [w * 0.06 * shake, w * 0.06 * shake],
    tail: a.tail * (0.12 * rise + 0.05 * beating * Math.cos(ph - 1)),
    tailSwing: a.tail * 0.07 * shake,
    feet: [
      { dx: 0.03, dy: 0, curl: 0 },
      { dx: -0.025, dy: 0, curl: 0 },
    ],
  }
}

/** one scratch loop (s) */
export const SCRATCH = 5.6
/** a rake (s): the foot lifts and reaches forward, comes down and drags back along the ground, then returns */
const RAKE = 0.5
function rake(x: number, a: number): Foot {
  if (x < 0 || x > RAKE) return PLANTED
  const u = x / RAKE
  if (u < 0.3) {
    const k = u / 0.3
    return { dx: a * 0.05 * smooth(0, 1, k), dy: a * 0.05 * Math.sin(Math.PI * k), curl: -a * 0.5 * Math.sin(Math.PI * k) }
  }
  if (u < 0.78) {
    const k = smooth(0.3, 0.78, u)
    return { dx: a * (0.05 - 0.15 * k), dy: 0, curl: a * 0.15 * Math.sin(Math.PI * k) }
  }
  const k = smooth(0.78, 1, u)
  return { dx: a * -0.1 * (1 - k), dy: a * 0.03 * Math.sin(Math.PI * k), curl: -a * 0.3 * Math.sin(Math.PI * k) }
}
/** a step: the foot lifts and moves from x0 to x1 (world, along the ground) over [t0, t1] */
const step = (u: number, t0: number, t1: number, x0: number, x1: number, a: number) => {
  const k = smooth(t0, t1, u)
  const lift = u > t0 && u < t1 ? Math.sin((Math.PI * (u - t0)) / (t1 - t0)) : 0
  return { x: x0 + (x1 - x0) * k, dy: a * 0.05 * lift, curl: -a * 0.5 * lift }
}

/**
 * Scratching the ground: she leans in and looks down; her left foot rakes back twice (–1.4 s), then her right twice
 * (–2.5 s), each lifting, reaching forward and dragging back through the soil; she steps back (–3.1 s) and pecks
 * twice at the scratched spot, the beak opening as a V (–4.2 s); then she comes up and steps forward again.
 */
export function scratchPose(t: number, headYaw = 0, a: GallinaAmount = GALLINA_AMOUNT): GallinaPose {
  const P = S.peck
  const u = (((t * a.rate) % SCRATCH) + SCRATCH) % SCRATCH
  const lean = keyed(
    [
      [0, 0],
      [0.3, 1],
      [2.5, 1],
      [2.8, 0.6],
    ],
    u,
  )
  // the step back and, at the end, the step forward again: the whole hen (L), and each foot in turn to its new place
  const BACK = -0.12 * a.legs
  const L = BACK * (smooth(2.55, 3.1, u) - smooth(4.75, 5.35, u))
  const fl = u < 4 ? step(u, 2.55, 2.85, 0, BACK, a.legs) : step(u, 4.75, 5.05, BACK, 0, a.legs)
  const fr = u < 4 ? step(u, 2.8, 3.1, 0, BACK, a.legs) : step(u, 5.05, 5.35, BACK, 0, a.legs)
  const leftRake = u < 0.9 ? rake(u - 0.35, a.legs) : rake(u - 0.9, a.legs)
  const rightRake = u < 2.0 ? rake(u - 1.45, a.legs) : rake(u - 2.0, a.legs)
  const feetL: Foot = { dx: 0.03 + leftRake.dx + fl.x - L, dy: leftRake.dy + fl.dy, curl: leftRake.curl + fl.curl }
  const feetR: Foot = { dx: -0.025 + rightRake.dx + fr.x - L, dy: rightRake.dy + fr.dy, curl: rightRake.curl + fr.curl }
  // pecking at the spot
  const down = keyed(
    [
      [3.1, 0],
      [3.4, 1],
      [4.2, 1],
      [4.55, 0],
    ],
    u,
  )
  let open = 0
  let jab = 0
  for (const at of [3.45, 3.85]) {
    const x = u - at
    if (x < 0 || x > 0.36) continue
    open = Math.max(open, x < 0.12 ? smooth(0, 0.12, x) : 1 - smooth(0.16, 0.24, x))
    jab = Math.max(jab, smooth(0.02, 0.14, x) * (1 - smooth(0.2, 0.36, x)))
  }
  // the rakes: the body rocks onto the standing foot and bobs with each drag
  const rakingL = u > 0.3 && u < 1.45 ? 1 : 0
  const rakingR = u > 1.4 && u < 2.55 ? 1 : 0
  const roll = a.bob * 0.06 * (smooth(0.25, 0.4, u) * (1 - smooth(1.35, 1.5, u)) - smooth(1.4, 1.55, u) * (1 - smooth(2.45, 2.6, u)))
  const drag = Math.max(-leftRake.dx * rakingL, -rightRake.dx * rakingR, 0)
  return {
    ...FROZEN,
    lunge: L,
    bob: -a.bob * (0.01 * lean + 0.04 * drag),
    roll,
    pitch: a.bob * (-0.18 * lean + P.pitch * 0.85 * down),
    neck: [a.head * (-0.25 * lean + P.neck[0] * 0.95 * down - 0.1 * jab), a.head * (0.05 * lean + P.neck[1] * down)],
    nod: a.head * (-0.3 * lean + P.nod * down - 0.06 * jab),
    headYaw: headYaw * (1 - Math.max(lean, down)) + a.head * 0.18 * Math.sin(2 * Math.PI * 0.8 * u) * lean,
    tilt: a.head * 0.25 * lean * Math.sin(2 * Math.PI * 0.45 * u),
    jaw: a.head * JAW_OPEN.peck * open * down,
    wing: [a.wings * (0.04 + 0.04 * lean), a.wings * (0.04 + 0.04 * lean)],
    tail: a.tail * (0.08 * lean + 0.12 * down),
    tailSwing: a.tail * 0.05 * Math.sin(2 * Math.PI * 2 * u) * lean,
    feet: [feetL, feetR],
  }
}

/** Two-bone IK in the side plane: the drumstick's and shank's angles that put the ankle at (x, y) from the hip, the hock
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

const WATTLE_SWING: [number, number] = [-0.45, 1.0]

/** Sets the rig's bones (BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: GallinaPose) {
  const s = S
  const [root, body, neck1, neck2, head, jaw, wingL, wingR, tail] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  root.position.set(pose.lunge, pose.hop, 0)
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
  const pitch = pose.pitch + pose.neck[0] + pose.neck[1] + pose.nod - pose.jaw
  bones[WATTLE_BONE]!.rotation.set(0, 0, Math.min(WATTLE_SWING[1], Math.max(WATTLE_SWING[0], -0.85 * pitch + pose.wattle)))
  wingL.rotation.set(-pose.wing[0], 0, 0)
  wingR.rotation.set(pose.wing[1], 0, 0)
  tail.rotation.set(pose.tailSwing, 0, -pose.tail)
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

/** the beak's tip at rest (gallina space), for placing the grain under the peck (see the stage) */
export const BEAK_TIP: V3 = fromG([0.39 + (0.535 - 0.39) * S.beakLen, 0.872, 0])

/** The blinks: every 3–4 s at uneven gaps with the odd double blink (the pato's). */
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
