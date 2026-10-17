// PROTOTYPE — el cerdo, the piñata pig (the cochinito of Mexican clay piggy banks), built procedurally once, standing,
// then posed by bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a long, deep, level barrel (a loin a touch high, a big
//             round ham at the back, round shoulders), no neck to speak of (thick jowls run from the shoulders into the
//             head), a big round head carried low, a short thick snout ending in a flat oval disc with a raised rim,
//             broad triangular ears tipping forward and out (cupped), four short tapered legs on small cloven trotters
//             (soles cut flat) and a corkscrew tail, all blended with smooth-min. Eye sockets, the two nostrils in the
//             disc and the mouth (a slit under the snout from cheek to cheek, a small upper lip over it and a thin ink
//             line along it, opening onto a dark pocket) are carved into it.
//             Cerdo space: +x forward (snout), +y up (the ground is y = 0), +z the cerdo's left.
//             The mesher's even grid is then thinned (../paper/simplify.ts) to about a third of its triangles, with
//             the mouth's and nostrils' ink and shading pinned at full resolution.
//   regions — a 3D grid of band regions painted per part (bubblegum pink body, a pale blush snout disc, cheeks and
//             belly, rose ear cups, a three-band belt behind the shoulders, hoof cuffs, a striped tail; the disc's
//             rose rim is ink);
//             ../paper/tileMaterial.ts lays paper tiles over it, one region per tile, so band edges step like cut
//             paper. The trotters stay bare.
//   skin    — body vertices are weighted to 15 bones (root, neck, head, both ears, tail, an upper and a lower bone
//             per leg, and the jaw) by how near they are to each group of parts, so joints bend smoothly; the jaw
//             takes what lies under the mouth's slit, so the lips part along it.
//   flaps   — tile-sized paper sheets at the silhouette only (../paper/flaps.ts outline mode), sparse, plus a small
//             tassel of fixed paper cards on the tail's tip.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps, seeded } from '../paper/flaps'
import { addLods, LODS } from '../paper/lods'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, TileFrame, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (the cerdo is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.0227
/** Mesher cell size. */
const MESH_H = 0.0105
/**
 * The body's simplification: the surface moves at most 0.006 (about half a mesher cell), 82k → 16k triangles. At 0.002
 * with the normals weighed 8 (the burro's) it kept 34k, and side by side the renders, the belt's edges, the face and the
 * open mouth look the same; at 0.008 (13.6k) the tiles round the brow and the ear roots start to jumble. The normals'
 * weight is what the tiles need: much lower, the paper along a band's edge picks up notches of the neighbouring plane's
 * tiles. (The locked ink features barely count: under 3.5k vertices.)
 */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.006, weights: { normal: 3, planeBias: 4 } }
/** Vertices this close to an ink feature (nostril ink, the mouth's ink line) keep the fine mesh's spacing. */
const INK_KEEP = 0.03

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
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// ── shape ───────────────────────────────────────────────────────────────────
/** the barrel: a thick capsule, chest → rump, about twice as long as it is deep, its back level at y ≈ 0.68 */
const CHEST: V3 = [0.25, 0.46, 0]
const RUMP: V3 = [-0.23, 0.47, 0]
const BARREL_R = [0.205, 0.212]

/** The head's frame: its centre (the cranium) and pitch (+ = snout up); carried low, its top about level with the
 * back, the snout pointing forward and a little down. */
export const HEAD_C: V3 = [0.65, 0.49, 0]
const HEAD_PITCH = -0.1
/** the whole head is drawn this much bigger than its head-local numbers */
const HEAD_K = 1.34
const HC = Math.cos(HEAD_PITCH)
const HS = Math.sin(HEAD_PITCH)
/** head-local (x forward along the snout, y up, z left) → cerdo space */
const hdir = (l: V3): V3 => [l[0] * HC - l[1] * HS, l[0] * HS + l[1] * HC, l[2]]
const hat = (l: V3): V3 => add(HEAD_C, hdir(l), HEAD_K)
const hr = (r: V3): V3 => mul(r, HEAD_K)
/** cerdo space → head-local */
const hlocal = (p: V3): V3 => {
  const q = mul(sub(p, HEAD_C), 1 / HEAD_K)
  return [q[0] * HC + q[1] * HS, -q[0] * HS + q[1] * HC, q[2]]
}
const HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
/**
 * The snout (head-local): a short thick oval cylinder from `x0` (its back, buried in the face) to its flat disc at `x1`,
 * its axis at height `y` and turned up `pitch` from the head's x (so the disc stands vertical though the head is carried
 * nose-down a little), half-height `ry` and half-width `rz`, its edge rounded by `round`. The disc's face is dished a
 * little (`dish` deep, over `dishR` of its radius) inside a raised ring (`rim`: at `q` of the radius, `r` thick, no
 * wider than the wall). It thickens toward the face (`root`: the extra radius at its back, easing off by `rootLen` of
 * its length), so it wedges into the face rather than standing off it like a nozzle.
 */
const SNOUT = { x0: 0.13, x1: 0.29, y: -0.056, pitch: 0.1, ry: 0.064, rz: 0.076, round: 0.012, dish: 0.003, dishR: 0.7, rim: { q: 0.9, r: 0.008 }, root: 0.3, rootLen: 0.75 }
const SNOUT_LEN = SNOUT.x1 - SNOUT.x0
const SPC = Math.cos(SNOUT.pitch)
const SPS = Math.sin(SNOUT.pitch)
/** snout-local (x along the snout from its back, y up, z left) → head-local, and back */
const snoutToHead = (s: V3): V3 => [SNOUT.x0 + s[0] * SPC - s[1] * SPS, SNOUT.y + s[0] * SPS + s[1] * SPC, s[2]]
const headToSnout = (l: V3): V3 => {
  const dx = l[0] - SNOUT.x0
  const dy = l[1] - SNOUT.y
  return [dx * SPC + dy * SPS, -dx * SPS + dy * SPC, l[2]]
}
/** the snout's axis (toward the disc), cerdo space */
const SNOUT_DIR = hdir([SPC, SPS, 0])

/**
 * The lower jaw (head-local): ONE tapering bar with an oval section, from deep in the jowls (`a`) forward under the
 * snout to just short of the disc (`b`), `ry` / `rz` its half-height and half-width at each end, blended wide (`k`) so
 * the underjaw is one smooth curve from under the disc back to the throat (a separate chin ellipsoid read as a ball
 * under the disc, a second small snout head-on, and a double lobe side-on). Its top tucks just under the snout, so the
 * mouth runs in the crease between them.
 */
const LOWER_JAW = { a: [0.03, -0.172] as [number, number], b: [0.215, -0.15] as [number, number], ry: [0.075, 0.022] as [number, number], rz: [0.13, 0.052] as [number, number], k: 0.06 }

/** the wide cheeks and jowls (head-local centre and radii), heavy under the head */
const JOWL = { c: [-0.01, -0.08, 0] as V3, r: [0.16, 0.14, 0.2] as V3 }

/** leg keys, and each leg's hip → knee → pastern (left legs at +z) */
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const LEG_X: Record<LegKey, number> = { FL: 0.34, FR: 0.34, BL: -0.32, BR: -0.32 }
const LEG_Z = 0.125
export const HIP_Y = 0.36
export const KNEE_Y = 0.165
/** the trotter: a short, slightly flared cone under each leg, its sole cut flat on the ground and its toe a little
 * forward; its top edge is where the bare plum-brown starts. A shallow notch at the front splits it in two (cloven). */
const HOOF = { top: 0.05, rTop: 0.05, rSole: 0.057, toe: 0.012, notch: 0.012 }
/** the cleft's baked shadow: how much darker its floor is (a notch in the plain plum barely shows under the lights) */
const NOTCH_SHADE = 0.5
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
/** hip → knee → the pastern just above the trotter; the hind legs come down from the ham a little forward (the stifle)
 * and angle back to the hock, then forward again to the trotter */
const legPts = (k: LegKey): V3[] => {
  const x = LEG_X[k]
  const z = LEG_Z * legSide(k)
  const hind = k[0] === 'B'
  return [
    [x + (hind ? 0.07 : 0), HIP_Y + (hind ? 0.04 : 0), z],
    [x + (hind ? -0.11 : 0.006), KNEE_Y + (hind ? 0.03 : 0), z],
    [x + (hind ? 0.012 : 0.012), 0.065, z],
  ]
}
/** a smooth taper from the thigh to the pastern (the hind legs thicker at the thigh, into the ham) */
const legR = (k: LegKey) => (k[0] === 'B' ? [0.125, 0.052, 0.048] : [0.088, 0.062, 0.051])

/**
 * The ears: broad, short triangles — a leaf with a real thickness (the base about as wide as the ear is long), set on
 * the top of the skull and standing out, up and forward from the root, the cupped face looking forward; the top third
 * tips forward (the half-lop). `len` along the spine, `w` the half-width at the root (straight to slightly hollow sides
 * closing to a soft point, `tip` their half-width before it closes), `thick` the half-thickness at the root and the tip,
 * `bury` how far the spine starts inside the skull, `bulge` how much the back swells into a round ridge down its middle.
 */
const EAR = { len: 0.27, w: 0.185, tip: 0.012, thick: [0.026, 0.013] as [number, number], bury: 0.05, bulge: 0.034 }
/** the front face's cup: a hollow `w` of the ear's half-width, sunk up to `depth` into it (deepest down its middle, none
 * at the root and the tip), leaving a raised rim all round */
const EAR_CUP = { w: 0.66, depth: 0.018 }
/** The cup is inked rose (as ink, per fragment, so the patch is a soft curve; painted tile by tile it was a stepped
 * rectangle) inside an oval in the ear's own coordinates (see earPart's PartInfo): along it from u0 − ur to u0 + ur,
 * across it `r` of the half-width (inside the cup's raised rim; the cup's depth share drew a drip down to the root).
 * Its ink holds at `rose` (in the rose band, see RIM_INK) inside, rising by `slope` per unit of the oval's share outside
 * it, to the paper. */
const EAR_CUP_INK = { u0: 0.5, ur: 0.4, r: 0.68, rose: 0.0039, slope: 0.01 }
/** the ear's rim (the outer `from`…1 of its half-width, both faces) a little darker, so its edge and thickness read
 * even from behind, where the ear is its plain back */
const EAR_RIM_SHADE = { from: 0.8, dark: 0.32 }
/** how much darker the cup's deepest point is (baked into the body's `shade`: face-on, the lights alone barely show it) */
const EAR_CUP_SHADE = { dark: 0.3, depth: 0.018 }
/** the spine's direction (head-local, the left ear; mirrored for the right): up, out and forward, so side-on the ear
 * pitches forward over the brow (upright, its tip sat behind its root and it read as a horn) and head-on it stands out
 * from the crown as a broad triangle */
const EAR_DIR: V3 = [0.1, 0.64, 0.76]
/** the cupped face's facing (made square to the spine): forward, a little down and out, so the leaf shows its full
 * triangle and cup head-on and from the three-quarter (facing out and down it was seen from its tip there, a stubby
 * tube with an oval hole), its breadth from behind, and a leaf side-on */
const EAR_FACING: V3 = [0.85, -0.3, 0.42]
/** the ears' roots: head-local z either side of the middle */
const EAR_Z = 0.12
/** how far each ear's upper part tips over (rad) `toward` (head-local, the left ear: forward and down), bending
 * between `from` and `to` along it: a gentle half-lop of the top third (folded more, its tip pointed at the front
 * camera and the ear read flat-topped head-on) */
const EAR_FLOP = { a: 0.7, from: 0.3, to: 0.75, toward: [0.5, -0.65, 0.55] as V3 }
/** and how far (rad) its upper part sweeps round in its own plane, bending between `from` and `to` along it (none
 * now: the spine's own forward lean does it) */
const EAR_SWEEP = { a: 0.0, from: 0.2, to: 0.8 }
/** the leaf is curled across its width, its edges brought forward (toward the cupped face) by this × the square of the
 * distance from its middle line: a shallow shell (curled more, it closed into a tube seen end-on) */
const EAR_CURL = 1.0

/** each ham (the left one; mirrored): centre, radii, blend. Its top is just under the back line, its back well past
 * the barrel's round end. The two overlap well past the middle and blend wide, so from behind they make one round
 * rump (set apart, they left a cleft that read as a person's buttocks). */
const HAM = { c: [-0.335, 0.43, 0.075] as V3, r: [0.2, 0.215, 0.15] as V3, k: 0.06 }

/** the tail: set high on the rump, a short thick stem rising back and up off it, then an open corkscrew (an explicit
 * helix) winding about `axis` (across the body, a little up: the piggy bank's curl), from coil radius R[0] to R[1] over
 * `turns`, `pitch` per turn (well over the tube's thickness, so the turns stand apart), the coil behind the stem and
 * clear of the rump, its turns spread either side of the middle (the stem leans to one side for it); the tube tapers
 * from r[0] to r[1] (never under three mesher cells thick). Side-on it reads as a round curl against the sky, from
 * behind as a spring standing up off the rump, and it stays under the crown's line head-on. (Round an axis pointing up
 * or back, the coil lay on the rump seen from behind, an 'S' or a ring pressed onto it; hung down, it lay on the ham.)
 * With 1.5 turns the tip ends at the back of the curl heading down, so the tassel hangs clear of the coil. */
export const TAIL_ROOT: V3 = [-0.47, 0.6, 0]
const TAIL = {
  // (a short stem: a long one stuck straight back off the rump like a stick before the coil began)
  stem: [-0.545, 0.67, -0.045] as V3,
  axis: norm([-0.4, 0.12, 1]),
  R: [0.05, 0.04] as [number, number],
  pitch: 0.064,
  turns: 1.5,
  r: [0.024, 0.018] as [number, number],
}

/** bone pivots: the neck bends at the shoulders, the head at the back of the skull */
export const NECK_PIVOT: V3 = [0.35, 0.5, 0]
export const POLL: V3 = [0.53, 0.54, 0]

/** the cup's depth along the ear (0 root … 1 tip): none at the root and the tip */
const earCupEnv = (u: number) => smooth(0.1, 0.36, u) * (1 - smooth(0.72, 0.96, u))
/** the ear's half-width and half-thickness at u (0 root … 1 tip) */
const earW = (u: number) => {
  // the last fifth closes to a soft point (a quarter-ellipse down to nothing; see earT): half-closed, the end was cut
  // off flat, a square tip seen from behind
  // (and the base's outer corners round in toward the root: at full width there, the base's straight edge hung out
  // past the skull, a square cut seen from behind)
  const b = Math.min(1, Math.max(0, (u + 0.02) / 0.24))
  return (EAR.tip + (EAR.w - EAR.tip) * Math.pow(Math.max(0, 1 - u), 1.2)) * earEnd(u) * (0.5 + 0.5 * Math.sqrt(1 - (1 - b) ** 2))
}
/**
 * The leaf's span across at u (0 root … 1 tip), `k` × its width: [its middle's offset toward the outer edge, its
 * half-width]. The outer edge is pulled in toward the root (EAR_OUTER), so from behind it runs from the point down onto
 * the side of the skull: at full width the base's outer corner hung out past the skull, a square flap.
 */
const earSpan = (u: number, k: number): [number, number] => {
  const W = earW(u) * k
  const out = W * (EAR_OUTER + (1 - EAR_OUTER) * smooth(0, 0.55, u))
  return [(out - W) / 2, (out + W) / 2]
}
/** the outer half-width at the root, × the inner */
const EAR_OUTER = 0.35
/** the tip's closing (1 … 0 over the last fifth) */
const earEnd = (u: number) => {
  const k = Math.min(1, Math.max(0, (u - 0.8) / 0.2))
  return Math.sqrt(1 - k * k)
}
/** the half-thickness thins too as the tip closes, so its end is a small round, never a flat disc */
const earT = (u: number) => (EAR.thick[0] + (EAR.thick[1] - EAR.thick[0]) * u) * (0.45 + 0.55 * earEnd(u))

interface Ear {
  part: Part
  /** the ear before its cup is carved (how deep a point sits in the cup) */
  solid: Part
  base: V3
  /** its first direction (up the ear) */
  dir: V3
  /** the spine, from the buried root to the tip */
  spine: V3[]
}

/** v turned by angle a about the unit axis k */
const rotateAbout = (v: V3, k: V3, a: number): V3 => add(add(mul(v, Math.cos(a)), cross(k, v), Math.sin(a)), k, dot(k, v) * (1 - Math.cos(a)))

/**
 * One ear: a leaf on a bent spine. A point's place on it is found from the nearest spine segment: u along the spine, v
 * across the leaf, w through it (+ = the cupped front face); its section there is a flat stadium `earW` wide and `earT`
 * thick. PartInfo: t = u (0 root … 1 tip), a = w over the half-thickness (+1 the front face), r = |v| over the half-width.
 */
function earPart(side: 1 | -1): Ear {
  // rooted on the two upper sides of the skull, well apart, behind the eyes
  const base = hat([-0.04, 0.125, EAR_Z * side])
  // the spine leans forward and a little out; the cupped face looks forward and out, a little down, square to it
  const d0 = norm(hdir([EAR_DIR[0], EAR_DIR[1], EAR_DIR[2] * side]))
  const f0 = norm(tangent(hdir([EAR_FACING[0], EAR_FACING[1], EAR_FACING[2] * side]), d0))
  // turning about k takes the spine toward the droop: the upper half tips forward and down (turning its face down a
  // little with it)
  const k = norm(cross(d0, hdir([EAR_FLOP.toward[0], EAR_FLOP.toward[1], EAR_FLOP.toward[2] * side])))
  // (32 segments: with 16 the frame turned in steps, a banding of facets down the ear's back)
  const n = 32
  const bend = (u: number) => EAR_FLOP.a * smooth(EAR_FLOP.from, EAR_FLOP.to, u)
  // (about the face: the spine turns toward the leaf's width direction, forward and in for both ears)
  const sweep = (u: number) => -side * EAR_SWEEP.a * smooth(EAR_SWEEP.from, EAR_SWEEP.to, u)
  const spineAt = (u: number) => rotateAbout(rotateAbout(d0, f0, sweep(u)), k, bend(u))
  const pts: V3[] = [add(base, d0, -EAR.bury), base]
  const L = EAR.len
  for (let s = 1; s <= n; s++) pts.push(add(pts[pts.length - 1]!, spineAt((s - 0.5) / n), L / n))
  const segs = pts.slice(1).map((b, i) => {
    const a = pts[i]!
    const ab = sub(b, a)
    const len = Math.hypot(...ab)
    const along = mul(ab, 1 / len)
    const u = i === 0 ? 0 : (i - 0.5) / n
    const f = norm(tangent(rotateAbout(f0, k, bend(u)), along))
    // (s turned so + is away from the head's middle: the leaf's outer edge)
    const sw = cross(along, f)
    return { a, ab, len, along, f, s: sw[2] * side < 0 ? mul(sw, -1) : sw, u0: i === 0 ? -EAR.bury : ((i - 1) / n) * L }
  })
  const local = (x: number, y: number, z: number) => {
    let best = segs[0]!
    let bd = Infinity
    let bh = 0
    for (const g of segs) {
      const h = ((x - g.a[0]) * g.ab[0] + (y - g.a[1]) * g.ab[1] + (z - g.a[2]) * g.ab[2]) / (g.len * g.len)
      const hc = Math.min(1, Math.max(0, h))
      const dd = Math.hypot(x - g.a[0] - g.ab[0] * hc, y - g.a[1] - g.ab[1] * hc, z - g.a[2] - g.ab[2] * hc)
      if (dd < bd) {
        bd = dd
        best = g
        bh = h
      }
    }
    const g = best
    const last = g === segs[segs.length - 1]
    const hc = Math.min(1, Math.max(0, bh))
    const u = g.u0 + (bh < 0 && g === segs[0] ? bh : bh > 1 && last ? bh : hc) * g.len
    const r: V3 = [x - g.a[0] - g.ab[0] * hc, y - g.a[1] - g.ab[1] * hc, z - g.a[2] - g.ab[2] * hc]
    const v = dot(r, g.s)
    return { u, v, w: dot(r, g.f) - EAR_CURL * v * v }
  }
  const solidDist = (x: number, y: number, z: number) => {
    const { u, v, w } = local(x, y, z)
    const uc = Math.min(1, Math.max(0, u / L))
    const T = earT(uc)
    // (the buried root narrows into the skull: at full width its edges ran on under the skin as ridges, pale folds
    // down the side of the head)
    const [c, W] = earSpan(uc, u < 0 ? 0.4 + 0.6 * smooth(-EAR.bury, 0, u) : 1)
    const e = Math.max(0, W - T)
    // the back swells into a rounded ridge down the middle (thickest at the root, none at the edges): from behind a
    // plain flat sheet read as a paper-thin fin
    const b = EAR.bulge * (1 - 0.6 * uc) * Math.max(0, 1 - ((v - c) / Math.max(W, 1e-3)) ** 2) * 0.5
    const d2 = Math.hypot(Math.max(0, Math.abs(v - c) - e), w + b) - T - b
    const dt = u - L
    const d = Math.min(Math.max(d2, dt), 0) + Math.hypot(Math.max(d2, 0), Math.max(dt, 0))
    // (the buried root stops inside the skull)
    return Math.max(d, -(u + EAR.bury)) * 0.9
  }
  const cupDist = (x: number, y: number, z: number) => {
    const { u, v, w } = local(x, y, z)
    const uc = Math.min(1, Math.max(0, u / L))
    const [c, W] = earSpan(uc, 1)
    const wc = W * EAR_CUP.w
    const depth = EAR_CUP.depth * earCupEnv(uc) * Math.max(0, 1 - ((v - c) / Math.max(wc, 1e-3)) ** 2)
    return Math.max(Math.abs(v - c) - wc, earT(uc) - depth - w, -u)
  }
  const info = (x: number, y: number, z: number, out: PartInfo) => {
    const { u, v, w } = local(x, y, z)
    const uc = Math.min(1, Math.max(0, u / L))
    out.t = uc
    out.a = w / earT(uc)
    const [c, W] = earSpan(uc, 1)
    out.r = Math.abs(v - c) / Math.max(W, 1e-3)
  }
  let bc: V3 = [0, 0, 0]
  for (const p of pts) bc = add(bc, p, 1 / pts.length)
  const br = Math.max(...pts.map((p) => Math.hypot(...sub(p, bc)))) + EAR.w + 0.02
  const name = side === 1 ? 'earL' : 'earR'
  const solid: Part = { name, k: 0.07, bc, br, dist: solidDist, info }
  return { part: { ...solid, dist: (x, y, z) => -smin(-solidDist(x, y, z), cupDist(x, y, z), 0.008) }, solid, base, dir: d0, spine: pts }
}

export const EARS = [earPart(1), earPart(-1)] as const

/** The lower jaw (see LOWER_JAW): an oval-sectioned bar tapering from `a` to `b` in the head's middle plane, its ends
 * rounded (the section's half-height carried on past them). A fair distance scaled by the smaller radius. */
function lowerJawPart(): Part {
  const { a, b, ry, rz } = LOWER_JAW
  const ax = b[0] - a[0]
  const ay = b[1] - a[1]
  const L = Math.hypot(ax, ay)
  const c = hat([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0])
  return {
    name: 'chin',
    k: LOWER_JAW.k,
    bc: c,
    br: (L / 2 + Math.max(...rz, ...ry) + 0.03) * HEAD_K,
    dist(px, py, pz) {
      const l = hlocal([px, py, pz])
      const s = ((l[0] - a[0]) * ax + (l[1] - a[1]) * ay) / L
      const t = Math.min(1, Math.max(0, s / L))
      const h = ry[0] + (ry[1] - ry[0]) * t
      const w = rz[0] + (rz[1] - rz[0]) * t
      const cy = a[1] + ay * t
      const cx = a[0] + ax * t
      // across the bar (square to it in the middle plane), round it, and past its ends
      const across = (-(l[0] - cx) * ay + (l[1] - cy) * ax) / L
      const past = s < 0 ? s : s > L ? s - L : 0
      return (Math.hypot(across / h, l[2] / w, past / h) - 1) * Math.min(h, w) * HEAD_K
    },
    info(px, py, pz, out) {
      const l = hlocal([px, py, pz])
      out.t = Math.min(1, Math.max(0, ((l[0] - a[0]) * ax + (l[1] - a[1]) * ay) / (L * L)))
      out.a = Math.atan2(l[2], -(l[1] - a[1]))
      out.r = 0
    },
  }
}

/** The snout: a rounded oval cylinder along its own axis (see SNOUT), a raised ring round its flat front disc and the
 * disc's face dished inside it. PartInfo: t along it (0 back … 1 the disc), a round it (0 = down), r its radial
 * fraction (1 = the side wall). */
function snoutPart(): Part {
  const { ry, rz, round, dish, dishR, rim } = SNOUT
  const len = SNOUT_LEN
  const rm = Math.min(ry, rz)
  // the dish: an ellipsoid just in front of the disc, reaching `dish` into it over `dishR` of its radius
  const dx = 0.034
  const drx = dx + dish
  const lat = 1 / Math.sqrt(1 - (dx / drx) ** 2)
  // thicker toward the face
  const grow = (x: number) => 1 + SNOUT.root * (1 - smooth(0, SNOUT.rootLen * len, x))
  const cyl = (s: V3) => {
    const g = grow(s[0])
    const q = Math.hypot(s[1] / (ry * g), s[2] / (rz * g))
    const dr = (q - 1) * rm + round
    const dd = Math.abs(s[0] - len / 2) - len / 2 + round
    return Math.min(Math.max(dr, dd), 0) + Math.hypot(Math.max(dr, 0), Math.max(dd, 0)) - round
  }
  // the raised rim: an (oval) ring round the disc's edge, standing a little proud of it
  const ring = (s: V3) => Math.hypot((Math.hypot(s[1] / ry, s[2] / rz) - rim.q) * rm, s[0] - (len - rim.r * 0.55)) - rim.r
  // (scaled by its smallest radius, so it is a fair distance: scaled by the dish's depth it was so weak that inside the
  // snout it outvoted the solid, and the nostrils' depth under the plain surface, which inks them, read as nothing)
  const dishD = (s: V3) => (Math.hypot((s[0] - len - dx) / drx, s[1] / (ry * dishR * lat), s[2] / (rz * dishR * lat)) - 1) * drx
  const c = hat(snoutToHead([len / 2, 0, 0]))
  return {
    name: 'snout',
    k: 0.03,
    bc: c,
    br: (len / 2 + Math.max(ry, rz) + 0.03) * HEAD_K,
    dist(px, py, pz) {
      const s = headToSnout(hlocal([px, py, pz]))
      return -smin(-smin(cyl(s), ring(s), 0.007), dishD(s), 0.005) * HEAD_K
    },
    info(px, py, pz, out) {
      const s = headToSnout(hlocal([px, py, pz]))
      out.t = s[0] / len
      out.a = Math.atan2(s[2], -s[1])
      out.r = Math.hypot(s[1] / ry, s[2] / rz)
    },
  }
}

/** The tail's centre line and radii: the stem, then the helix, ending in a soft point. */
function tailLine(): { pts: V3[]; radii: number[]; tip: V3; tipDir: V3 } {
  const { stem, axis, R, pitch, turns, r } = TAIL
  // the coil starts on the front-up side of its axis (nearest the root) and winds round it; its centre stays on z = 0
  const e1 = norm(tangent([1, 0, 0], axis))
  const e2 = cross(axis, e1)
  const c0 = sub(stem, mul(e1, R[0]))
  const pts: V3[] = [TAIL_ROOT, stem]
  const radii = [r[0] * 1.3, r[0]]
  const steps = Math.round(turns * 18)
  for (let i = 1; i <= steps; i++) {
    const u = i / steps
    const th = u * turns * 2 * Math.PI
    const Rr = R[0] + (R[1] - R[0]) * u
    pts.push(add(add(c0, add(mul(e1, Math.cos(th)), e2, Math.sin(th)), Rr), axis, (pitch * th) / (2 * Math.PI)))
    radii.push(r[0] + (r[1] - r[0]) * u)
  }
  const last = pts[pts.length - 1]!
  const tipDir = norm(sub(last, pts[pts.length - 2]!))
  return { pts, radii, tip: last, tipDir }
}
const TAIL_LINE = tailLine()

function bodyParts(): Part[] {
  const parts: Part[] = []
  parts.push(tube('torso', [CHEST, RUMP], BARREL_R, 0))
  // the round belly, a little wider than the back, and the loin lifting the back line a touch just behind the middle
  // (it ends over the hams, well inside the barrel's round end, so it neither fills the cleft nor leaves a shelf)
  parts.push(ellipsoid('belly', [0.0, 0.39, 0], [0.43, 0.245, 0.265], 0.1))
  parts.push(ellipsoid('loin', [-0.05, 0.53, 0], [0.35, 0.16, 0.17], 0.12))
  // round shoulders
  parts.push(ellipsoid('shoulder', [0.27, 0.45, 0], [0.19, 0.21, 0.235], 0.08))
  // the hams: a big round mass on each side, bulging out past the barrel and back past its round end, rounding down
  // into the hind thighs; the two merge into one round rump
  for (const side of [1, -1]) parts.push(ellipsoid(side === 1 ? 'hamL' : 'hamR', [HAM.c[0], HAM.c[1], HAM.c[2] * side], HAM.r, HAM.k))
  // no neck to speak of: the thick neck and jowls run straight from the shoulders into the head
  parts.push(tube('neck', [[0.35, 0.44, 0], [0.53, 0.44, 0]], [0.2, 0.18], 0.1))
  parts.push(ellipsoid('cranium', HEAD_C, hr([0.18, 0.175, 0.172]), 0.12, HEAD_AXES))
  // wide cheeks and jowls, heavy under the head
  parts.push(ellipsoid('jowl', hat(JOWL.c), hr(JOWL.r), 0.08, HEAD_AXES))
  // the face fills in under the eyes and ends short of the snout, which stands off it as its own cylinder
  parts.push(tube('face', [hat([0.02, -0.035, 0]), hat([0.1, -0.052, 0])], [0.135 * HEAD_K, 0.088 * HEAD_K], 0.07, hdir([0, 1, 0])))
  parts.push(snoutPart())
  parts.push(lowerJawPart())
  for (const e of EARS) parts.push(e.part)
  // the tail's stem blends into the rump; the coil (with the stem's end) stands free of it
  const tl = TAIL_LINE
  parts.push(tube('tailRoot', tl.pts.slice(0, 3), tl.radii.slice(0, 3), 0.035))
  parts.push(tube('tail', tl.pts.slice(1), tl.radii.slice(1), 0.004, TAIL.axis))
  for (const k of LEGS) {
    parts.push(tube(`leg${k}`, legPts(k), legR(k), 0.06))
    const [x, , z] = legPts(k)[2]!
    const hoof = tube(`hoof${k}`, [[x + HOOF.toe, 0.025, z], [x, HOOF.top, z]], [HOOF.rSole, HOOF.rTop], 0.02)
    // the sole cut flat on the ground (its edge just rounded), and a shallow notch up the front: the cloven toes
    parts.push({
      ...hoof,
      dist: (px, py, pz) => {
        const d = -smin(-hoof.dist(px, py, pz), py, 0.01)
        // (a V: widest where it opens at the toe, narrowing back into the trotter)
        const notch = Math.max(Math.abs(pz - z) - HOOF.notch * (0.3 + 0.7 * smooth(x + 0.01, x + 0.06, px)), x + 0.01 - px, py - HOOF.top + 0.002)
        return -smin(-d, notch, 0.004)
      },
    })
  }
  return parts
}

/**
 * The body's field: everything but the legs blended as usual; each leg with its trotter, the four joined to each other
 * with only a hair of blend (LEG_UNION_K: far too little to grow a web between the hind thighs), then blended onto the
 * body with a wide fillet (LEG_K, wider at the back, so the thigh swells into the ham with no crease where they meet).
 */
const LEG_UNION_K = 0.008
const LEG_K = { fore: 0.06, hind: 0.1 }
function cerdoField(parts: Part[]): Field {
  const isLeg = (q: Part) => q.name.startsWith('leg') || q.name.startsWith('hoof')
  const body = fieldOf(parts.filter((q) => !isLeg(q)))
  const legs = LEGS.map((k) => [parts.find((q) => q.name === `leg${k}`)!, parts.find((q) => q.name === `hoof${k}`)!] as const)
  return (x, y, z) => {
    const b = body(x, y, z)
    let l = Infinity
    for (const [leg, hoof] of legs) {
      if (Math.hypot(x - leg.bc[0], y - leg.bc[1], z - leg.bc[2]) - leg.br > 0.15) continue
      l = smin(l, smin(leg.dist(x, y, z), hoof.dist(x, y, z), hoof.k), LEG_UNION_K)
    }
    return smin(b, l, LEG_K.fore + (LEG_K.hind - LEG_K.fore) * smooth(0.1, -0.1, x))
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['pink', 'blush', 'rose', 'turquoise', 'yellow', 'orange', 'lime', 'hoof'] as const
export type Region = (typeof REGIONS)[number]
export const PALETTE: Record<Region, Rgb> = {
  // a bubblegum piñata pink, a pale blush (the snout's disc: pale, but still pink under the lights, never white) and a
  // deeper rose (ear cups, the disc's rim)
  pink: [0xff, 0xa0, 0xc6],
  blush: [0xff, 0xba, 0xd5],
  rose: [0xe8, 0x63, 0x8f],
  turquoise: [0x1c, 0xbd, 0xbd],
  yellow: [0xfb, 0xcc, 0x1e],
  orange: [0xf8, 0x92, 0x1a],
  lime: [0x9c, 0xd4, 0x2a],
  // bare plum-brown trotters
  hoof: [0x5a, 0x2e, 0x36],
}
/** regions without paper (plain colour) */
export const BARE_REGIONS: Region[] = ['hoof']
export const CERDO_PAPER = (tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTE[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})
/** the tail's stripes and its tassel, in order */
const STRIPES: Region[] = ['turquoise', 'yellow', 'orange', 'lime']
const BANDS = new Set<Region>(['turquoise', 'yellow', 'orange', 'lime'])

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** the hoof cuffs' tops: the turquoise and the yellow each end on a tile row's edge (rows are TILE_H tall from y = 0,
 * and each row's centre looks up its own region cell), so every ring is whole */
const CUFFS: [number, number] = [0.075, 0.1]
/** the belt round the barrel behind the shoulders: three bands (see RING_ROWS), from x = `from` back, round an axis
 * along x at height `y` */
const BELT = { from: 0.21, y: 0.44 }
/** the belt's own rows (its tile frame) cover it exactly; the plain mosaic's tiles, which step, only take a band colour
 * this far inside its edges, so they never show past them */
const BELT_INSET = 0.018
/** the belt runs on down over the front legs' tops to this height */
const BELT_LEG_Y = 0.2
/**
 * The ink bands (MOUTH_INK) run, from the paper down: rose, the disc's pale blush, plum, dark: the order they meet in on
 * the snout (paper wall → rose rim → blush disc → plum-edged nostrils) and in the ear cups (paper → rose), so no band
 * ever shows as a sliver between two others (with the rose under the blush, a nostril's edge passed through rose on
 * its way to plum, rose chips, and the ear cups' rose had a pale ring).
 * The disc's rim, as ink: a clean rose ring, smooth-edged per fragment (a tile-sized ring of rose tiles only mottles at
 * this size), from `t` along the snout to the disc (see snoutPart's PartInfo), so it covers the slim raised rim and the
 * wall's front edge, and inward to `r` − (the rose band) / `disc` of the radial fraction. Its value sits just under the
 * rose band's top on the ring, rises steeply (`scale` per unit of t) behind it, so the wall's paper starts at once, and
 * falls by `disc` per unit of the radial fraction inside it into the blush band, down to `discMax` under the ring.
 */
const RIM_INK = { r: 0.94, t: 0.915, scale: 4, disc: 0.01, discMax: 0.0012, ring: 0.00015 }
/** the rose band's top (see RIM_INK) */
const RIM_INK_BELOW = 0.0046
/** The disc's face inside the rim is ink too: one smooth pale blush plate (its tiles, cut by the rim's circle, left
 * white-edged slivers against it), under this (the blush band's top) and over the plum band's. */
const DISC_INK_BELOW = 0.0036

/**
 * The belt and the tail's stripes are rows of tiles running round the barrel and round the tail's tube (tileMaterial's
 * TileFrame), so each colour ring is whole rows with straight, clean edges (a world-plane mosaic's rows slide by half a
 * tile, which rags a ring's edges). One frame serves both, RING_ROWS rows to a ring: the belt's three rings from s = 0
 * (its front edge) back, then two pink rings (where its rows give way to the plain mosaic); the tail's from TAIL_RING0
 * on, far along, where a row has only the tail's few tiles round it (a pink ring where the coil leaves the stem, then
 * its stripes).
 */
const RING_ROWS = 2
const RING = RING_ROWS * TILE_H
const BELT_RINGS: Region[] = ['turquoise', 'yellow', 'orange']
/** tiles round the barrel at the belt, and round the tail */
const AROUND = { belt: 56, tail: 4 }

const BODY_PARTS = new Set(['torso', 'belly', 'loin', 'shoulder', 'hamL', 'hamR', 'neck'])

/** The cheeks' blush (head-local, mirrored in z): a round patch on the swell of each jowl, below and behind the eye,
 * beside the snout's root. */
const CHEEK_BLUSH = { on: false, c: [0.085, -0.06, 0.15] as V3, r: [0.065, 0.06, 0.08] as V3 }
/** The belly's blush: the body inside this ellipsoid (cerdo space). */
const BELLY_BLUSH = { c: [0.02, -0.05, 0] as V3, r: [0.48, 0.4, 0.36] as V3 }
/** its normalised radius at p (< 1 inside) */
const bellyQ = (p: V3) => {
  const { c, r } = BELLY_BLUSH
  return ((p[0] - c[0]) / r[0]) ** 2 + ((p[1] - c[1]) / r[1]) ** 2 + ((p[2] - c[2]) / r[2]) ** 2
}
/** a baked fill light on the pale belly (the shade multiplier inside BELLY_BLUSH, easing in over its edge), so it
 * reads as a paler pink rather than a grey one in the belly's own shadow */
const BELLY_LIFT = 0.12

/**
 * Band layout. `jit` is ±half a tile (model units) per region cell, so a soft boundary steps.
 * The barrel is painted as one piece by position; head, ears, tail and legs by their own parts and coordinates.
 */
function regionOf(name: string, info: PartInfo, jit: number, p: V3): Region {
  const [x, y] = p
  if ((name === 'legFL' || name === 'legFR') && y > BELT_LEG_Y) {
    const b = BELT.from - x
    if (b > BELT_INSET && b < 3 * RING - BELT_INSET) return BELT_RINGS[Math.floor(b / RING)]!
  }
  if (name.startsWith('hoof') || name.startsWith('leg')) {
    // a crisp line where the bare trotter starts, then a turquoise and a yellow cuff: whole tile rows (no jitter), so
    // each is a full, clean ring
    if (y < HOOF.top) return 'hoof'
    if (y < CUFFS[0]) return 'turquoise'
    if (y < CUFFS[1]) return 'yellow'
    return 'pink'
  }
  // the coil's rings (the same as its tile frame's, for the flaps and the strip paper), and the stem pink
  if (name === 'tail') return tailRing(info.t * TAIL_LEN)
  if (name === 'tailRoot') return 'pink'
  if (name === 'earL' || name === 'earR') {
    // (the cup's rose hollow is ink, see EAR_CUP_INK; under it and round it pink paper)
    return 'pink'
  }
  if (name === 'snout') {
    // the disc's face one even pale blush round the nostrils, the wall pink like the face it grows from; the rim and
    // the wall's front edge are a rose ring of ink over them (RIM_INK), which hides the tiles' stepped edge between
    // (only the disc's face itself: tiles of it on the wall's front edge showed as a pale arc behind the rose rim)
    if (info.t > 0.96) return 'blush'
    return 'pink'
  }
  if (name === 'chin') return 'pink'
  if (name === 'cranium' || name === 'jowl' || name === 'face' || name === 'chin') {
    // a soft pale blush on each cheek: the jowl inside an ellipsoid of its own (head-local), so the patch's edge is a
    // curve round the swell of the cheek, stepped tile by tile (no plane seam runs through it)
    // (off for now: stepped tile by tile, the patch read as a pasted rectangle, a bandage on the cheek)
    if (!CHEEK_BLUSH.on) return 'pink'
    const l = hlocal(p)
    const { c, r } = CHEEK_BLUSH
    const q = ((l[0] - c[0]) / r[0]) ** 2 + ((l[1] - c[1]) / r[1]) ** 2 + ((Math.abs(l[2]) - c[2]) / r[2]) ** 2
    // (the edge stepped a little per cell, so the patch is a soft round of tiles, not a tile-row rectangle)
    return q < 1 + jit / 0.05 ? 'blush' : 'pink'
  }
  if (BODY_PARTS.has(name)) {
    // the belt: three whole rings (no jitter; the same as its tile frame's)
    // (the mosaic's own tiles only take it well inside the frame's rows, so none spill past its straight edges)
    const b = BELT.from - x
    if (b > BELT_INSET && b < 3 * RING - BELT_INSET) return BELT_RINGS[Math.floor(b / RING)]!
    // the pale belly: inside an ellipsoid under the barrel, so its edge arches up the flanks mid-belly and dips
    // toward the legs (lit up a little, see BELLY_LIFT: in the belly's own shade a plain blush read grey)
    if (bellyQ(p) < 1) return 'blush'
  }
  return 'pink'
}

/** the tail coil's length (for its stripes) */
const TAIL_LEN = (() => {
  let len = 0
  const pts = TAIL_LINE.pts.slice(1)
  for (let i = 1; i < pts.length; i++) len += Math.hypot(...sub(pts[i]!, pts[i - 1]!))
  return len
})()
/** the tail's rings: pink where it leaves the stem, then its stripes */
const TAIL_RINGS = Math.ceil(TAIL_LEN / RING) + 1
const FRAME_RINGS: Region[] = [...BELT_RINGS, 'pink', 'pink', ...Array.from({ length: TAIL_RINGS }, (_, i) => STRIPES[i % STRIPES.length]!)]
const TAIL_RING0 = 4 + 2 * FRAME_RINGS.length
const TAIL_S0 = TAIL_RING0 * RING
const tailRing = (s: number): Region => FRAME_RINGS[(TAIL_RING0 + Math.floor(s / RING)) % FRAME_RINGS.length]!
/** The belt's and the tail's paper for tileMaterial (see RING_ROWS): rows round the barrel (AROUND.belt tiles each)
 * easing to rows round the tail (AROUND.tail) by the tail's first ring. */
export const CERDO_FRAME: TileFrame = {
  start: 0,
  rows: RING_ROWS,
  regions: FRAME_RINGS.map((r) => REGIONS.indexOf(r)),
  around: [AROUND.belt, AROUND.tail, AROUND.tail],
  length: TAIL_S0,
}

function paint(parts: Part[], min: V3, dims: V3): Tiles {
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
        const jit = (hash(i, j, k, 1) - 0.5) * TILE_H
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
/** the jaw's hinge (head-local): at the mouth's corners, a little above the slit, so as it drops the whole lower lip
 * swings down, the mouth opening as a wedge from the corners (shut) to under the disc (widest). (Behind the corners the
 * corners gaped as wide as the middle: a torn, square hole down the side of the snout.) */
const JAW_HINGE: V3 = [0.13, -0.1, 0]

/** The jaw's rest: lifted this far along the head's up (cerdo units: a little more than the slit's full height,
 * 2 × SLIT.h, so the lips' rounded edges press together too, leaving a fine line rather than a dark crescent) so the
 * lower lip closes the slit's gap evenly all along it; the clips turn it open about the hinge from there. (Turned shut
 * about the hinge instead, a slit reaching back to the corners stayed open there: the gap closed only in front.) */
const JAW_LIFT = 0.027

/** root · neck · head · ears · tail · upper legs (at the hips) · lower legs (at the knees) · jaw */
export const BONES = ['root', 'neck', 'head', 'earL', 'earR', 'tail', 'upFL', 'upFR', 'upBL', 'upBR', 'lowFL', 'lowFR', 'lowBL', 'lowBR', 'jaw'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 2, 0, 0, 0, 0, 0, 6, 7, 8, 9, 2]
/** each bone's pivot, in rest-pose cerdo space */
export const BONE_PIVOT: V3[] = [
  [0, 0, 0],
  NECK_PIVOT,
  POLL,
  EARS[0].base,
  EARS[1].base,
  TAIL_ROOT,
  ...LEGS.map((k) => legPts(k)[0]!),
  ...LEGS.map((k) => legPts(k)[1]!),
  hat(JAW_HINGE),
]
export const HEAD_BONE = 2
export const TAIL_BONE = 5
export const JAW_BONE = 14

/** skinning groups: parts that move together */
const GROUP_OF: Record<string, number> = {
  torso: 0,
  belly: 0,
  loin: 0,
  shoulder: 0,
  hamL: 0,
  hamR: 0,
  tailRoot: 0,
  neck: 1,
  cranium: 2,
  jowl: 2,
  face: 2,
  snout: 2,
  chin: 2,
  earL: 3,
  earR: 4,
  tail: 5,
  ...Object.fromEntries(LEGS.flatMap((k, i) => [[`leg${k}`, 6 + i] as const, [`hoof${k}`, 6 + i] as const])),
}
const GROUPS = 10
/** how quickly a vertex's weight falls off with its distance to a group, past the nearest one */
const SKIN_TAU = 0.03

/** Bone weights (all 15) for a rest-pose point on the body; `jawShare` is how much of the head's weight the jaw takes
 * there (see face). */
function skinner(parts: Part[], jawShare: (p: V3) => number) {
  const snout = parts.find((q) => q.name === 'snout')!
  const chin = parts.find((q) => q.name === 'chin')!
  const d = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    // only the nearest leg counts (no webs between them)
    let leg = 6
    for (let g = 7; g < 10; g++) if (d[g]! < d[leg]!) leg = g
    for (let g = 6; g < 10; g++) if (g !== leg) d[g] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    const e = new Float64Array(GROUPS)
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    for (let g = 0; g < 6; g++) w[g] = e[g]! / sum
    // each leg splits between its upper and lower bone at the knee
    for (let i = 0; i < 4; i++) {
      const lw = e[6 + i]! / sum
      const low = smooth(KNEE_Y + 0.04, KNEE_Y - 0.04, p[1])
      w[6 + i] = lw * (1 - low)
      w[10 + i] = lw * low
    }
    // the jaw: whatever of the head lies under the mouth's slit, except the snout's underside in front of the mouth (the
    // slit's plane runs on under the disc, and that went with the jaw: the disc's rim tore open)
    if (w[HEAD_BONE]! > 1e-4) {
      const front = smooth(JAW.snout[0], JAW.snout[1], hlocal(p)[0])
      const j = jawShare(p) * (1 - front * smooth(JAW.part, -JAW.part, snout.dist(...p) - chin.dist(...p)))
      w[JAW_BONE] = w[HEAD_BONE]! * j
      w[HEAD_BONE] = w[HEAD_BONE]! * (1 - j)
    }
    return w
  }
}

/** The four biggest weights, renormalised, as skinIndex / skinWeight. */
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
/** how deep the eye sits in its socket (the rim stays proud of the surface) */
const EYE_SINK = 0.03
/** the crater's sphere centre sits this far out from the surface (× eye scale) */
const SOCKET_OUT = 0.035
/** where the eyes sit: the ray from the cranium's centre (head-local) — high on the sides of the face, turned forward
 * enough that both show head-on, above the snout and in front of the ears */
const EYE_DIR: V3 = [0.62, 0.34, 0.7]
/**
 * The mouth is ONE gentle smile under the snout. Per side: [head-local x, angle below the side direction (rad), groove
 * radius], from a small upturned corner at the snout's root (under its outer edge, never out on the cheek) forward
 * along the crease between the snout's underside and the chin. The rays leave the snout's axis (head-local
 * y = SNOUT.y).
 */
// (the sides rise steadily to the corners, so head-on the smile's two halves sweep up from under the disc; dropping
// further round the snout's underside they sagged below its middle, a wavy moustache)
const MOUTH_CTRL: [number, number, number][] = [
  [0.125, -0.38, 0.0082],
  [0.155, -0.58, 0.0086],
  [0.19, -0.72, 0.009],
  [0.225, -0.84, 0.009],
  [0.26, -0.98, 0.009],
]
/** the smile's middle joins the two sides under the snout, at the crease just behind the disc: [head-local x of the
 * centre the rays leave from, how far round it turns (rad, each way), ray drop] */
const MOUTH_FRONT = { x: 0.245, th: 0.9, drop: -2.0, steps: 10, r: 0.0088 }
/** samples along the finished line (it is smoothed and dropped back onto the surface, so the groove never lifts off
 * it or kinks where the sides meet the front) */
const MOUTH_STEPS = 72
/** the mouth's ink line: the amount added to the distance from it (see tileMaterial's `line`; the plum band ends at
 * 0.0028, so more negative = wider), down the sides and round the front. Wide enough to band both lips' own edges
 * (they stand about 0.015 off the line, the slit's height): a plum rim along each lip, so closed they meet in one clean
 * plum smile with a dark crease, and open they are a clean rim round the dark mouth (thinner, the ink stayed inside the
 * slit, and the lips' tiles ran ragged right up to the gap) */
const MOUTH_LINE = { side: -0.022, front: -0.022 }
/** The groove and the upper lip's bead are soft bell-shaped profiles across the line (a Gaussian of the distance to
 * it; the llama's `mouthCarve`), not tubes: a tube's rim finer than the mesher's cells came out stair-stepped, a
 * zigzag of pits and dark slots that read as black spikes at the mouth's ends. The groove: `wide` × the line's radius
 * across, `depth` × it deep, fading out over the last `ends` of the line at each corner (so it ends in a soft point).
 * The ink line runs `ink` × the radius below its middle. The bead rides `lip` × the radius above the line, `bead.w` ×
 * it across and `bead.h` × it high, fading out between `lipSides` of the way from the middle to a corner. */
const GROOVE = { wide: 1.7, depth: 0.34, ends: 0.14, ink: 0, lip: 2.2, bead: { w: 1.3, h: 0.3 }, lipSides: [0.55, 0.95] as [number, number] }
/**
 * The mouth opens: a slab cut right through the snout between the two sides of the mouth line, so the upper jaw (the
 * snout) and the lower one (the chin) are apart everywhere inside the line and joined only at the corners; opened,
 * the gap between them shows what is behind the head, like a real open mouth seen from the side. (A shallow pocket
 * under the lips, its floor stretched across the open mouth, read as a dark object in there, whatever its shading.)
 * Its mid-surface runs through the line (head-local height, blended from the line's samples), so it breaks out exactly
 * along it; it covers what the line encloses seen from above (head-local x, z; the corners' chord closes it at the
 * back). `h` is its half-height at the lips (the mesher needs about two cells to keep them apart), closing over `close`
 * toward the corners at `back`, and it grows by `grow` per unit it reaches in (cerdo units), up to `hMax` into the
 * snout and `hMaxDown` into the thin chin, so the jaws part cleanly rather than fusing in places. Its edges are
 * rounded by `k`. Closed (JAW_LIFT), the lips press together and nothing shows through.
 */
const SLIT = { h: 0.0098, grow: 0.4, hMax: 0.03, hMaxDown: 0.012, back: 0.132, close: 0.025, k: 0.01 }
/** how fast the slit's walls darken with depth under the plain surface (ink per unit depth; see MOUTH_INK) */
const SLIT_INK = 3
/** the slit's walls' ink right at the lips: just clear of the first band, so the lips' skin stays paper */
const SLIT_LIP = 0.0075
/** the jaw's share of the head's weight: a step across the slit's mid-surface (head-local half-width `ramp` at the
 * slit, widening to `rampBack` behind the corners, where the cheek stretches instead of splitting), fading out
 * behind the corners from head-local x `fade[1]` back to `fade[0]` (further back it took the jowls, which swung down
 * with every bite as a hanging flap). From head-local x `snout[0]` to `snout[1]` on, whatever is nearer the snout than
 * the chin (by `part` either side) stays with the head. */
const JAW = { ramp: 0.004, rampBack: 0.06, fade: [0.1, 0.19] as [number, number], snout: [0.25, 0.28] as [number, number], part: 0.006 }
/** The mouth's and nostrils' ink: a dark crease along the groove's floor and the nostrils' insides, with a deeper
 * shade where they are sunk furthest (so the nostrils read as holes, not flat decals), smooth-edged (per fragment,
 * not per tile). */
export const MOUTH_INK: Ink = [
  // the snout disc's rose rim and the ear cups (RIM_INK, EAR_CUP_INK; a hair of it also edges the lips)
  { below: RIM_INK_BELOW, color: [0xe8, 0x63, 0x8f] },
  // the snout disc's pale face (DISC_INK_BELOW)
  { below: DISC_INK_BELOW, color: [0xfb, 0xd0, 0xdf] },
  { below: 0.0028, color: [0x6e, 0x22, 0x3c] },
  { below: -0.0045, color: [0x2c, 0x0c, 0x18] },
]
/**
 * The nostrils: two upright ovals side by side in the disc, their tops leaning out a little (commas): [head-local z of
 * each from the middle, height offset], radii along (up) / across / deep.
 */
const NOSTRIL = { z: 0.031, y: 0.003, r: [0.027, 0.0165, 0.015] as V3, lean: 0.25 }
/**
 * The nostrils' ink is drawn like the mouth's line (tileMaterial's `line`, per fragment): each vertex near a nostril
 * carries its offset to the oval's centre, squashed along the oval's long axis and scaled by `k` (a linear map of the
 * position, so it interpolates exactly and its length is the oval's distance per fragment, a smooth oval however few
 * triangles cross it), and an amount that puts MOUTH_INK's plum threshold on the oval's edge: a plum edge (the plum
 * band over `k`), then dark. Per vertex, the ink followed the triangles: a steep ramp capped by the disc's value just
 * outside the edge left ragged rose chips, and a jump made the hole a polygon.
 */
const NOSTRIL_INK = { edge: 0.0028, k: 3, reach: 0.014 }
/** a vertex whose mouth-line ink is over this takes the far default (see lineAt) */
const LINE_FAR = 0.01
/** how much darker the nostrils' insides get (baked `shade`) */
const NOSTRIL_SHADE = { dark: 0.45, depth: 0.014 }

/** Eyes, nostrils and mouth, placed on the plain body field `f`; `carve` cuts them in, `inkAt` and `shadeAt` colour them. */
function face(f: Field, eyeScale: number) {
  const S = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, hat([0.02, 0.02, 0]), hdir(norm([EYE_DIR[0], EYE_DIR[1], EYE_DIR[2] * side])))
    return { p: add(p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: hdir([1, 0, 0]) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * S), r: 0.078 * S }))

  // nostrils: in the disc, side by side, upright, their tops leaning out
  const fwd = hdir([1, 0, 0])
  const up = hdir([0, 1, 0])
  const snoutUp = hdir([-SPS, SPC, 0])
  const nostrils: Part[] = []
  /** each nostril's oval in the disc's plane: centre, its two axes and radii */
  const ovals: { c: V3; along: V3; across: V3; n: V3 }[] = []
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, hat(snoutToHead([SNOUT_LEN - 0.06, NOSTRIL.y, NOSTRIL.z * side])), SNOUT_DIR, 0.3)
    const along = norm(tangent(add(snoutUp, [0, 0, side], NOSTRIL.lean), n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.004), NOSTRIL.r, 0, [along, across, n]))
    ovals.push({ c: p, along, across, n })
  }

  // mouth: one narrow groove from a small upturned corner under one cheek, forward along the snout's lower side, under
  // it just behind the disc and back to the other corner, with the upper lip swelling just over it
  const ctrl = (k: number, t: number) => {
    const u = t * (MOUTH_CTRL.length - 1)
    const i = Math.min(MOUTH_CTRL.length - 2, Math.floor(u))
    return MOUTH_CTRL[i]![k]! + (MOUTH_CTRL[i + 1]![k]! - MOUTH_CTRL[i]![k]!) * (u - i)
  }
  const rough: { p: V3; r: number }[] = []
  const sideLine = (side: number) => {
    const out: { p: V3; r: number }[] = []
    for (let i = 0; i <= 10; i++) {
      const t = i / 10
      const ang = ctrl(1, t)
      const { p } = hitSurface(f, hat([ctrl(0, t), SNOUT.y, 0]), hdir([0, Math.sin(ang), Math.cos(ang) * side]), 0.6)
      out.push({ p, r: ctrl(2, t) })
    }
    return out
  }
  rough.push(...sideLine(1))
  for (let i = 1; i < MOUTH_FRONT.steps; i++) {
    const th = MOUTH_FRONT.th * (1 - (2 * i) / MOUTH_FRONT.steps)
    const { p } = hitSurface(f, hat([MOUTH_FRONT.x, SNOUT.y, 0]), hdir(norm([Math.cos(th), MOUTH_FRONT.drop, Math.sin(th)])), 0.6)
    rough.push({ p, r: MOUTH_FRONT.r })
  }
  rough.push(...sideLine(-1).reverse())
  // resampled evenly by length, smoothed (so the sides flow into the front arc) and dropped back onto the surface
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
  // the slit's mid-surface: the line's head-local height, blended by nearness across (x, z)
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
  const surf = line.slice()
  const normals = line.map((p) => gradient(f, ...p))
  line.forEach((p, i) => {
    const n = normals[i]!
    const r = radii[i]!
    // the upper lip is the snout's side of the line: above it down the sides, in front of it under the snout (where
    // the surface faces down and "up" has no say)
    const u = norm(tangent(add(up, fwd, 1.6 * Math.max(0, -dot(n, up))), n))
    upper.push(snap(add(p, u, r * GROOVE.lip)))
    // the ink runs a little under the groove's middle, on its lower wall
    line[i] = add(p, u, -r * GROOVE.ink)
  })
  /** the groove's and the bead's profiles at p: how far they push the surface in (+) and out (−) */
  const nearestOn = (P: V3[], p: V3): [number, number] => {
    let bd = Infinity
    let bt = 0
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i]!
      const ab = sub(P[i + 1]!, a)
      const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
      const dd = Math.hypot(...sub(add(a, ab, k), p))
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
  /** how much finer the mouth's ink line is at a point along it (0 one corner … 1 the other): a clean line down the
   * sides, finer under the snout, fading out at the corners */
  const lineTaper = (t: number) => {
    const mid = Math.abs(t - 0.5) * 2
    return MOUTH_LINE.side + (MOUTH_LINE.front - MOUTH_LINE.side) * (1 - smooth(0.2, 0.5, mid)) + 0.017 * smooth(0.8, 1, mid)
  }
  const mouthC: V3 = mul(line.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / line.length)
  const mouthR = Math.max(...line.map((q) => Math.hypot(...sub(q, mouthC)))) + 0.06
  const mouthCarve = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 0
    const [dg, tg] = nearestOn(surf, p)
    const rg = radiusAt(tg)
    const t = tg / MOUTH_STEPS
    // the groove and the lip's bead fade out at the corners
    const env = smooth(0, GROOVE.ends, t) * smooth(1, 1 - GROOVE.ends, t)
    let d = GROOVE.depth * rg * env * Math.exp(-((dg / (GROOVE.wide * rg)) ** 2))
    const [db, tb] = nearestOn(upper, p)
    const rb = radiusAt(tb)
    const lipEnv = smooth(GROOVE.lipSides[1], GROOVE.lipSides[0], Math.abs(tb / MOUTH_STEPS - 0.5) * 2) * env
    d -= GROOVE.bead.h * rb * lipEnv * Math.exp(-((db / (GROOVE.bead.w * rb)) ** 2))
    return d
  }
  /** the signed distance (head-local x, z; negative inside) to what the mouth line encloses seen from above, closed at
   * the back by the chord between the corners */
  const inside = (x: number, z: number) => {
    let d = Infinity
    let sign = 1
    const n = lineLocal.length
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const a = lineLocal[j]!
      const b = lineLocal[i]!
      const ex = b[0] - a[0]
      const ez = b[2] - a[2]
      const wx = x - a[0]
      const wz = z - a[2]
      const k = Math.min(1, Math.max(0, (wx * ex + wz * ez) / (ex * ex + ez * ez || 1)))
      d = Math.min(d, Math.hypot(wx - ex * k, wz - ez * k))
      // (crossings of a ray along +x: an odd count is inside)
      if (a[2] > z !== b[2] > z && x < a[0] + ((z - a[2]) * ex) / (ez || 1e-9)) sign = -sign
    }
    return sign * d
  }
  /** the slit: negative inside (cerdo units, roughly) */
  const slit = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 1
    const l = hlocal(p)
    const s = inside(l[0], l[2]) * HEAD_K
    const inward = Math.max(0, -s)
    // (it closes toward the corners, so they stay a fine crease rather than a gash seen into from the side)
    const lips = SLIT.h * smooth(SLIT.back, SLIT.back + SLIT.close, l[0])
    const up = (l[1] - slitY(l[0], l[2])) * HEAD_K
    const dy = Math.abs(up) - Math.min(up > 0 ? SLIT.hMax : SLIT.hMaxDown, lips + SLIT.grow * inward)
    // the larger of the two (a smooth max): inside only where both say inside
    return -smin(-dy, -s, SLIT.k)
  }
  /** how much of the head's weight at p the jaw takes: all of it under the slit, none over it */
  const jawShare = (p: V3) => {
    const l = hlocal(p)
    const ramp = JAW.ramp + (JAW.rampBack - JAW.ramp) * (1 - smooth(SLIT.back - 0.03, SLIT.back + 0.02, l[0]))
    return smooth(-ramp, ramp, slitY(l[0], l[2]) - l[1]) * smooth(JAW.fade[0], JAW.fade[1], l[0])
  }
  /** a nostril's ink at p as a line (see NOSTRIL_INK): the squashed, scaled offset to the nearer oval's centre and the
   * amount that puts the plum threshold on its edge; null further than `reach` outside both (a triangle with corners on
   * both nostrils, or on a nostril and the mouth, blends offsets pointing opposite ways: a dark streak between them) */
  const nostrilLine = (p: V3): [number, number, number, number] | null => {
    let best: [number, number, number, number] | null = null
    let bv = Infinity
    const { k, edge } = NOSTRIL_INK
    for (const v of ovals) {
      const q = sub(v.c, p)
      if (Math.abs(dot(q, v.n)) > 0.04 || Math.hypot(...q) > 0.07) continue
      const o = add(mul(v.along, (dot(q, v.along) * k * NOSTRIL.r[1]) / NOSTRIL.r[0]), v.across, dot(q, v.across) * k)
      const w = edge - k * NOSTRIL.r[1]
      const val = Math.hypot(...o) + w
      if (val < bv && val < edge + k * NOSTRIL_INK.reach) {
        bv = val
        best = [o[0], o[1], o[2], w]
      }
    }
    return best
  }
  /**
   * The mouth's ink line at p (see tileMaterial's `line`): the offset to the nearest point of the line along the
   * surface (its part along the surface normal there dropped, so the groove's floor right under the line is on it) and
   * the taper there. Near the nostrils, theirs (nostrilLine).
   */
  const lineAt = (p: V3): [number, number, number, number] => {
    const nl = nostrilLine(p)
    if (nl) return nl
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return [0.1, 0, 0, 0]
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
    // (well away from the line, the far default: a triangle from here to a nostril's vertex would blend two offsets
    // pointing opposite ways, a dark streak across the disc)
    return Math.hypot(best[0], best[1], best[2]) + best[3] > LINE_FAR ? [0.1, 0, 0, 0] : best
  }

  const near = (g: Part, p: V3, m: number) => Math.hypot(p[0] - g.bc[0], p[1] - g.bc[1], p[2] - g.bc[2]) - g.br < m
  const nearest = (list: Part[], p: V3, m: number) => {
    let d = 1
    for (const g of list) if (near(g, p, m)) d = Math.min(d, g.dist(...p))
    return d
  }

  /** the face carved into a field */
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      const p: V3 = [x, y, z]
      let d = base(x, y, z)
      // (a soft edge: a sharper one left a crease round the crater, a pale wedge on the brow above the eye)
      for (const s of sockets) d = -smin(-d, Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) - s.r, 0.03)
      d += mouthCarve(p)
      d = -smin(-d, slit(p), 0.006)
      for (const o of nostrils) if (near(o, p, 0.03)) d = -smin(-d, o.dist(x, y, z), 0.012)
      return d
    }
  /**
   * The nostrils' ink: only past a little depth, so the rim still reads by shading, and darkest deepest in (see
   * MOUTH_INK). The slit's walls darken the same way, so the open mouth shows a dark pocket behind plum lips. The
   * mouth's line is its own ink (lineAt).
   */
  const inkAt = (p: V3) => {
    const depth = Math.max(0, -f(...p))
    // (the nostrils' own ink is a line, see nostrilLine)
    const nose = 1
    // (the slit's walls darken quickly with depth under the plain surface: none on the lips' own skin, a hair of rose
    // and plum just inside, then dark, so the triangles that stretch across the open mouth join dark to dark and the
    // lips keep a clean edge; a flat dark on every vertex near the slit streaked out over the skin at its ends)
    return slit(p) < 0.008 ? Math.min(nose, SLIT_LIP - SLIT_INK * depth) : nose
  }
  /** a baked darkening deep in the nostrils */
  const shadeAt = (p: V3) => {
    if (nearest(nostrils, p, 0.03) > 0.01) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / NOSTRIL_SHADE.depth))
    return 1 - NOSTRIL_SHADE.dark * k * k * (3 - 2 * k)
  }
  const nose = hat(snoutToHead([SNOUT_LEN, 0, 0]))
  return { eyes, nose, mouth: line, carve, inkAt, lineAt, shadeAt, jawShare }
}

// ── flaps ───────────────────────────────────────────────────────────────────
const tint = (rgb: Rgb, k: number): Rgb => [rgb[0] * k, rgb[1] * k, rgb[2] * k]
/** the share of sampled flaps kept, per bone (BONES order): a sparse fringe on the back line, the ham and the ears'
 * edges; the neck, head, legs, tail and jaw none (the tail's fringe is its tassel) */
const FLAP_KEEP = [0.1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
/** no fringe on the face or cheeks: nothing in front of this x (cerdo space) but the ears' edges */
const FACE_X = 0.39
/** the body's own fringe stops behind this x (cerdo space) */
const BODY_FLAP_X = 0.05

/**
 * Silhouette flaps over the body, grouped by the bone they ride on, thinned per bone (FLAP_KEEP). None on the bands
 * (belt, cuffs, tail stripes), the trotters, the mouth, the snout's disc, the face, the legs or the belly line, so
 * those outlines stay calm. The ears' lie along them, the rest lie down and back.
 */
function bodyFlaps(body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[]): Flap[][] {
  const toward = norm([-1, -0.45, 0])
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => Math.hypot(p[0] - a.p[0], p[1] - a.p[1], p[2] - a.p[2]) < a.r)) return null
      const r = regionAt(tiles, p)
      const b = dominant(weights(p))
      if (r === 'hoof' || r === 'blush' || BANDS.has(r)) return null
      if (p[0] > FACE_X && b !== 3 && b !== 4) return null
      // the ears' fringe only on their outer half, the body's only on its back half (none beside the cheeks)
      if ((b === 3 || b === 4) && Math.hypot(...sub(p, EARS[b - 3]!.base)) < EAR.len * 0.45) return null
      if (b === 0 && p[0] > BODY_FLAP_X) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? PALETTE[r] : null
    },
    (p) => {
      const b = dominant(weights(p))
      if (b === 3 || b === 4) return EARS[b - 3]!.dir
      return b >= 6 ? [0, -1, 0] : toward
    },
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    // the body's fringe only on the back line and the hams' round backs: none on the belly line or its underside
    if (b === 0 && f.n[1] < 0.45 && f.n[0] > -0.55) continue
    if (b === 3 || b === 4) {
      // the ears' edges: small and flat, so the soft point still reads
      f.scale *= 0.6
      f.lift *= 0.5
    } else if (f.n[0] < -0.55) {
      // (only where the ham's back turns away from the side too: further round, the fringe sat mid-flank seen side-on)
      if (Math.abs(f.n[2]) > 0.6) continue
      // the hams' backs: small and close
      f.scale *= 0.7
      f.lift *= 0.6
    } else if (f.n[1] > 0.6) {
      // the top of the back and head: small and nearly flat, so the outline stays smooth
      f.scale *= 0.7
      f.lift *= 0.5
    }
    out[b]!.push(f)
  }
  return out
}

/** the tail's tassel: a small, tidy tuft of `cards` thin cards fanned round the tip's own direction (the curl carried
 * on), each leaning `spread` off it, rooted `out` past the tip so none cuts back into the coil (drooping, they read as
 * shards through the coil, and head-on as a party hat on the crown) */
const TASSEL = { cards: 12, spread: 0.5, out: 0.004 }

/**
 * Fixed paper cards (../paper/flaps.ts surface mode): a small hanging tuft of thin fringe cards in the band colours,
 * rooted in the tail's tip. Grouped by bone.
 */
function paperCards(): Flap[][] {
  const out: Flap[][] = BONES.map(() => [])
  const rand = seeded(29)
  const { tip, tipDir } = TAIL_LINE
  const a = norm(cross(tipDir, [0, 1, 0]))
  const b = cross(tipDir, a)
  for (let i = 0; i < TASSEL.cards; i++) {
    // fanned evenly round the tip's direction, each card turned to face out of the tuft
    const th = (i / TASSEL.cards) * Math.PI * 2 + (rand() - 0.5) * 0.3
    const side = add(mul(a, Math.cos(th)), b, Math.sin(th))
    const dir = norm(add(tipDir, side, TASSEL.spread * (0.8 + rand() * 0.4)))
    out[TAIL_BONE]!.push({
      p: add(add(tip, tipDir, TASSEL.out), side, 0.003),
      n: norm(tangent(side, dir)),
      dir,
      lift: 0,
      color: tint(PALETTE[STRIPES[i % 4]!], 0.95 + rand() * 0.1),
      scale: 0.85 + rand() * 0.3,
    })
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Cerdo {
  /** the whole body, skinned to BONES; it carries `ink` (the nostrils, the mouth's pocket), `inkLine` (the mouth),
   * `shade` (the ear cups' and nostrils' baked shadow) and `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  /** silhouette flaps per bone */
  flaps: Flap[][]
  /** the tail's tassel cards per bone */
  cards: Flap[][]
}

function bounds(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  // nothing reaches below the ground or past the ears' spread
  min[1] = Math.max(min[1]!, -0.03)
  min[2] = Math.max(min[2]!, -0.48)
  max[2] = Math.min(max[2]!, 0.48)
  return { min, max }
}

/** the belly's sides keep their tiles on the side plane (z) down to where it turns under, so its edge seen from the
 * side is a clean mosaic rather than a jumble of both planes */
const BELLY_BIAS = 0.3
/** the disc's face keeps its tiles on the forward plane right out to the rim */
const DISC_BIAS = 0.5
/** the head's forward and side planes win over the up plane by this much from head-local x BROW_SPAN[0] forward
 * (fading in by BROW_SPAN[1]): the brow's seam moves up onto the crown */
const BROW_BIAS = 0.45
const BROW_SPAN: [number, number] = [-0.1, -0.07]
/** the forward plane's extra lead under the chin (head-local y from CHIN_SPAN[0] down to [1]) */
const CHIN_BIAS = 0.5
const CHIN_SPAN: [number, number] = [-0.1, -0.15]
/** the rump's backward plane wins over the up plane by this much behind cerdo x RUMP_SPAN[1] (fading in from [0]) */
const RUMP_BIAS = 0.3
const RUMP_SPAN: [number, number] = [-0.15, -0.3]
/** the up plane's handicap on the legs up to just over the cuffs */
const LEG_UP_BIAS = 0.5

/**
 * The belt's frame: its vertices reach `front` in front of its first ring (the shader starts the rows exactly at
 * s = 0) and end right on its last ring's back edge, so the seam where its rows give way to the plain mosaic is the
 * orange's edge itself (a colour change hides the tiles' misfit); the vertices within `keep` of that edge keep the
 * mesher's fine spacing, so the edge stays within half a cell of straight.
 */
const BELT_FRAME = { front: 0.03, back: 3 * RING, keep: 0.03 }

/**
 * The belt's and the tail's tile frame (see CERDO_FRAME): per vertex (cos a, sin a, s, on) and the direction s grows
 * in, for the vertices on the barrel round the belt (s back from its front edge, the angle round the barrel) and on the
 * tail's coil (s along it from TAIL_S0, the angle round the tube).
 */
function frameOf(parts: Part[]) {
  const tail = parts.find((q) => q.name === 'tail')!
  const root = parts.find((q) => q.name === 'tailRoot')!
  const pts = TAIL_LINE.pts.slice(1)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  // (a vertex just off the frame keeps its s and angle, so where a triangle's corners are half on and half off it,
  // the rows still land on the right rings)
  return (p: V3, bodyW: number): { frame: [number, number, number, number]; axis: V3 } => {
    const s = BELT.from - p[0]
    if (s > -BELT_FRAME.front - 0.15 && s < BELT_FRAME.back + 0.15) {
      const a = Math.atan2(p[2], p[1] - BELT.y)
      return { frame: [Math.cos(a), Math.sin(a), s, bodyW > 0.5 && s > -BELT_FRAME.front && s < BELT_FRAME.back ? 1 : 0], axis: [-1, 0, 0] }
    }
    if (Math.hypot(p[0] - tail.bc[0], p[1] - tail.bc[1], p[2] - tail.bc[2]) - tail.br < 0.06) {
      const dt = tail.dist(...p)
      if (dt < 0.06) {
        tail.info(...p, info)
        let best = 0
        let bd = Infinity
        pts.forEach((c, i) => {
          const d = Math.hypot(...sub(c, p))
          if (d < bd) {
            bd = d
            best = i
          }
        })
        const i = Math.min(best, pts.length - 2)
        const on = dt < 0.02 && dt <= root.dist(...p) ? 1 : 0
        return { frame: [Math.cos(info.a), Math.sin(info.a), TAIL_S0 + info.t * TAIL_LEN, on], axis: norm(sub(pts[i + 1]!, pts[i]!)) }
      }
    }
    return { frame: [1, 0, -1, 0], axis: [0, 1, 0] }
  }
}

/** The simplified body with its mid and far levels (see paper/lods.ts). The mid level pins what buildCerdo's `lock` did
 * (the belt's edge, the ink features), read back from the body's own attributes: the belt's tile frames change across
 * its edge, and a triangle spanning it would interpolate them. Not the shaded ears and nostrils, which `lock` pins as
 * well: their shade is a soft gradient, and pinned they kept the mid level at 13k triangles, not 10k. */
function withLods(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const { position, ink, inkLine, skinIndex, skinWeight } = geo.attributes as Record<string, THREE.BufferAttribute>
  const lock = new Uint8Array(position!.count)
  for (let i = 0; i < lock.length; i++) {
    let root = 0
    for (let k = 0; k < 4; k++) if (skinIndex!.getComponent(i, k) === 0) root += skinWeight!.getComponent(i, k)
    const beltEdge = root > 0.5 && Math.abs(BELT.from - position!.getX(i) - BELT_FRAME.back) < BELT_FRAME.keep
    const line = Math.hypot(inkLine!.getX(i), inkLine!.getY(i), inkLine!.getZ(i)) + Math.min(0, inkLine!.getW(i))
    lock[i] = beltEdge || ink!.getX(i) < INK_KEEP || line < INK_KEEP ? 1 : 0
  }
  return addLods(geo, LODS, lock)
}

/** `simplify`: null keeps the mesher's full grid (for comparison, ?mesh=full). */
export function buildCerdo(eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Cerdo {
  const parts = bodyParts()
  const plain = cerdoField(parts)
  const { eyes, nose, mouth, carve, inkAt, lineAt, shadeAt, jawShare } = face(plain, eyeScale)
  const f = carve(plain)
  const b = bounds(parts, 0.04)
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  const weights = skinner(parts, jawShare)
  const pos = body.attributes.position as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const bias = new Float32Array(pos.count * 3)
  const frame = new Float32Array(pos.count * 4)
  const axis = new Float32Array(pos.count * 3)
  const frameAt = frameOf(parts)
  const snout = parts.find((q) => q.name === 'snout')!
  const sInfo: PartInfo = { t: 0, a: 0, r: 0 }
  const eInfo: PartInfo = { t: 0, a: 0, r: 0 }
  const rimInk = (p: V3) => {
    if (Math.hypot(p[0] - snout.bc[0], p[1] - snout.bc[1], p[2] - snout.bc[2]) > snout.br || snout.dist(...p) > 0.02) return 1
    snout.info(...p, sInfo)
    // (one field, linear across both edges, so each band's edge is a clean curve between the vertices: clamped values
    // on either side of an edge made it follow the triangles, a staircase)
    const radial = Math.max(-RIM_INK.discMax, Math.min(RIM_INK.ring, RIM_INK.disc * (sInfo.r - RIM_INK.r)))
    return RIM_INK_BELOW - 0.0002 + Math.max(RIM_INK.scale * (RIM_INK.t - sInfo.t), radial)
  }
  // the ink bands and the baked shade are interpolated between vertices: where they are, the vertices stay put
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    // the mouth's crease and the nostrils, as ink (see MOUTH_INK)
    ink[i] = Math.min(inkAt(p), rimInk(p))
    inkLine.set(lineAt(p), i * 4)
    // the ear cups darken toward their deepest point, and the nostrils inside
    let sh = shadeAt(p)
    for (const e of EARS) {
      if (Math.hypot(p[0] - e.solid.bc[0], p[1] - e.solid.bc[1], p[2] - e.solid.bc[2]) > e.solid.br) continue
      const k = Math.min(1, Math.max(0, -e.solid.dist(...p) / EAR_CUP_SHADE.depth))
      sh = Math.min(sh, 1 - EAR_CUP_SHADE.dark * k * k * (3 - 2 * k))
      if (e.solid.dist(...p) < 0.012) {
        e.solid.info(...p, eInfo)
        // the rim's darker edge (not at the root, where the ear grows from the skull)
        sh *= 1 - EAR_RIM_SHADE.dark * smooth(EAR_RIM_SHADE.from, 1, eInfo.r) * smooth(0.08, 0.2, eInfo.t)
        // the cup's rose: its share of the cup's depth (see earPart), on the front face only
        if (eInfo.a > -0.2) {
          const { u0, ur, r, rose, slope } = EAR_CUP_INK
          // (square-ended along the ear, so across its fraction of the width it follows the triangle's sides: an
          // oval here read as an oval pit in a tube)
          const c = 1 - (eInfo.r / r) ** 2 - ((eInfo.t - u0) / ur) ** 6
          ink[i] = Math.min(ink[i]!, rose + Math.max(0, -c * slope))
        }
      }
    }
    // the trotters' clefts
    if (p[1] < HOOF.top + 0.01)
      for (const k of LEGS) {
        const [x, , z] = legPts(k)[2]!
        if (Math.abs(p[0] - x) > 0.08 || Math.abs(p[2] - z) > 0.03) continue
        sh = Math.min(sh, 1 - NOTCH_SHADE * (1 - smooth(0.004, 0.016, Math.abs(p[2] - z))) * smooth(x + 0.015, x + 0.035, p[0]))
      }
    // (the belly's fill: only on the body, never the legs)
    shade[i] = sh * (1 + BELLY_LIFT * smooth(1.15, 0.8, bellyQ(p)) * smooth(0.12, 0.2, p[1]))
    const w = weights(p)
    const l = hlocal(p)
    bias[i * 3] = DISC_BIAS * smooth(SNOUT_LEN - 0.03, SNOUT_LEN - 0.01, headToSnout(l)[0])
    bias[i * 3 + 2] = BELLY_BIAS * w[0]! * smooth(0.36, 0.26, p[1])
    // the head's front keeps its forward (and side) tiles up over the brow, so the seam with the crown's tiles runs over
    // the top of the head, not across the forehead
    const brow = BROW_BIAS * (w[HEAD_BONE]! + w[JAW_BONE]!) * smooth(BROW_SPAN[0], BROW_SPAN[1], l[0])
    bias[i * 3] = bias[i * 3]! + brow
    bias[i * 3 + 2] = bias[i * 3 + 2]! + brow
    // and the forward plane wraps on under the chin, so the three planes' seams meet back under the jaw, out of sight
    // head-on (they met under the chin's front in a whorl of small tiles)
    bias[i * 3] = bias[i * 3]! + CHIN_BIAS * (w[HEAD_BONE]! + w[JAW_BONE]!) * smooth(CHIN_SPAN[0], CHIN_SPAN[1], l[1]) * smooth(0.0, 0.08, l[0])
    // the rump's back keeps its backward tiles up over its round top, so the seam with the back's tiles lies along the
    // top of the rump rather than across its face
    // (only over the ham, not down at the hind legs' junction: there the part-weighted bias jumbled the planes' tiles)
    bias[i * 3] = bias[i * 3]! + RUMP_BIAS * w[0]! * smooth(RUMP_SPAN[0], RUMP_SPAN[1], p[0]) * smooth(0.34, 0.44, p[1])
    // the legs' cuffs and the ankles just above them never take the up plane's tiles (its rows don't run round the
    // leg, so a cuff's edge went jagged and chips of it strayed above it); the side and front planes' rows do
    const legW = w[6]! + w[7]! + w[8]! + w[9]! + w[10]! + w[11]! + w[12]! + w[13]!
    bias[i * 3 + 1] = bias[i * 3 + 1]! - LEG_UP_BIAS * legW * smooth(0.2, 0.14, p[1])
    // (the belt's rows carry on over the top of the front legs' fillet, down to BELT_LEG_Y: cut off where the legs'
    // weight took over, the belt's front edge stepped out into plain tiles there)
    const fr = frameAt(p, w[0]! + (p[1] > BELT_LEG_Y ? w[6]! + w[7]! : 0))
    frame.set(fr.frame, i * 4)
    axis.set(fr.axis, i * 3)
    const line = inkLine.subarray(i * 4, i * 4 + 3)
    const beltEdge = w[0]! > 0.5 && Math.abs(BELT.from - p[0] - BELT_FRAME.back) < BELT_FRAME.keep
    lock[i] = beltEdge || ink[i]! < INK_KEEP || Math.hypot(line[0]!, line[1]!, line[2]!) + Math.min(0, inkLine[i * 4 + 3]!) < INK_KEEP || shade[i]! < 0.999 ? 1 : 0
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  body.setAttribute('tileFrame', new THREE.BufferAttribute(frame, 4))
  body.setAttribute('tileAxis', new THREE.BufferAttribute(axis, 3))
  addSkin(body, weights)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(parts, b.min, dims)
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), { p: nose, r: 0.16 }, ...mouth.map((p) => ({ p, r: 0.04 })), { p: TAIL_ROOT, r: 0.1 }]
  // the flaps are scattered over the full mesh, so they sit the same with or without simplification
  const flaps = bodyFlaps(body, tiles, flapSettings, weights, avoid)
  return { body: simplify ? withLods(simplifyMesh(body, simplify, lock)) : body, tiles, eyes, flaps, cards: paperCards() }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface CerdoPose {
  /** whole-body bob (model units), breath (a tiny vertical swell, about the ground) and waddle (a roll, rad) */
  bob: number
  breath: number
  roll: number
  /** neck raise and head nod (rad, + = up), head turn (+ = toward the cerdo's left) */
  neck: number
  nod: number
  headYaw: number
  /** per ear [left, right]: lean back (rad) and splay outward (rad) */
  earBack: [number, number]
  earOut: [number, number]
  /** tail: swing to the side (rad) and lift (rad) */
  tailSwing: number
  tailLift: number
  /** per leg FL, FR, BL, BR: hip swing (+ = forward) and knee bend (+ = trotter back) */
  hip: [number, number, number, number]
  knee: [number, number, number, number]
  /** the jaw: open (rad, + = the lower lip drops) and a sideways grind (rad, + = toward the cerdo's left) */
  jaw: number
  jawSide: number
}

/** A clean standing pose: square on its legs, ears forward, tail up. */
export const FROZEN: CerdoPose = {
  bob: 0,
  breath: 1,
  roll: 0,
  neck: 0,
  nod: 0,
  headYaw: 0,
  earBack: [0, 0],
  earOut: [0, 0],
  tailSwing: 0,
  tailLift: 0,
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
  jaw: 0,
  jawSide: 0,
}

/** one stride (s): short, quick steps */
const STRIDE = 0.78
/** leg phases: diagonal pairs (FL with BR, FR with BL) move together */
const LEG_PHASE = [0, Math.PI, Math.PI, 0]

/** How much of each motion (1 = as designed, 0 = still) and the stride rate (× the walk's). */
export interface CerdoAmount {
  legs: number
  head: number
  ears: number
  tail: number
  bob: number
  rate: number
}

export const CERDO_AMOUNT: CerdoAmount = { legs: 1, head: 1, ears: 1, tail: 1, bob: 1, rate: 1 }

/** The walk cycle on the spot: short diagonal strides, a waddle of the barrel, the ears flopping, the tail bouncing. */
export function walkPose(t: number, headYaw = 0, a: CerdoAmount = CERDO_AMOUNT): CerdoPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const hip = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.44 : 0.4) * Math.sin(ph + o)) as CerdoPose['hip']
  // the knee folds while the leg swings forward (hip angle rising), lifting the trotter clear
  const knee = LEG_PHASE.map((o) => a.legs * 0.85 * Math.max(0, Math.cos(ph + o)) ** 1.3) as CerdoPose['knee']
  return {
    // lowest when the legs are spread (twice a stride), so the planted trotters stay on the ground
    bob: -a.bob * 0.016 * (1 - Math.cos(2 * ph)),
    breath: 1 + 0.008 * Math.sin((2 * Math.PI * t) / 3.4),
    // (a clear waddle: the barrel rolls onto each planted fore leg)
    roll: a.bob * 0.085 * Math.sin(ph),
    neck: a.head * 0.04 * Math.sin(2 * ph + 1.1),
    nod: a.head * 0.07 * Math.sin(2 * ph + 0.3),
    headYaw: headYaw + a.head * 0.05 * Math.sin(ph),
    // the ears flop with each step (lagging the nod)
    earBack: [a.ears * 0.5 * Math.sin(2 * ph - 1.2), a.ears * 0.5 * Math.sin(2 * ph - 0.9)],
    earOut: [a.ears * 0.24 * Math.sin(ph + 0.4), -a.ears * 0.24 * Math.sin(ph + 0.4)],
    tailSwing: a.tail * 0.4 * Math.sin(ph + 0.9),
    tailLift: a.tail * 0.26 * Math.sin(2 * ph + 0.5),
    hip,
    knee,
    jaw: 0,
    jawSide: 0,
  }
}

/** A trot: the walk's diagonal gait, quicker, with a bouncier body, the ears flapping and the tail curled up high. */
export function trotPose(t: number, headYaw = 0, a: CerdoAmount = CERDO_AMOUNT): CerdoPose {
  const p = walkPose(t, headYaw, { ...a, rate: a.rate * 2.0, legs: a.legs * 1.3, bob: a.bob * 3, ears: a.ears * 1.8 })
  // a springier bounce: the body pops well up between footfalls (on top of the walk's dip, twice the walk's height),
  // a bigger waddle, the head up and nodding with each pop, the tail cocked up and bouncing
  const ph = (2 * Math.PI * t * a.rate * 2.0) / STRIDE
  const pop = Math.max(0, Math.sin(2 * ph))
  return {
    ...p,
    bob: p.bob + a.bob * 0.055 * pop,
    roll: p.roll * 1.4,
    neck: p.neck + 0.06,
    nod: p.nod - a.head * 0.06 * pop,
    tailLift: a.tail * (0.22 + 0.12 * pop),
  }
}

/**
 * Standing about: a slow breath, the head looking around (held turns), a snuffle of the snout now and then (quick
 * little nods), the ears flicking on their own and the tail wiggling.
 */
export function idlePose(t: number, headYaw = 0, a: CerdoAmount = CERDO_AMOUNT): CerdoPose {
  const looks: [number, number][] = [
    [0, 0],
    [0.35, 0.04],
    [0.35, -0.1],
    [-0.3, 0.02],
    [0, 0.1],
  ]
  const hold = 1.7
  const i = Math.floor(t / hold)
  const k = Math.min(1, (t - i * hold) / 0.35)
  const ease = k * k * (3 - 2 * k)
  const from = looks[(i + looks.length - 1) % looks.length]!
  const to = looks[i % looks.length]!
  const look = [from[0] + (to[0] - from[0]) * ease, from[1] + (to[1] - from[1]) * ease]
  // one ear, then the other, flicks back (quick out, slower settle)
  const flick = (period: number, at: number) => {
    const x = ((t % period) / period - at) * period
    return x > 0 ? Math.exp(-x * 5) * Math.min(1, x * 18) : 0
  }
  // a snuffle every 3.7 s: four quick little nods of the snout
  const sn = t % 3.7
  const snuffle = sn > 2.4 && sn < 3.0 ? Math.sin(((sn - 2.4) / 0.6) * Math.PI * 8) * Math.sin(((sn - 2.4) / 0.6) * Math.PI) : 0
  // the tail wiggles every 2.6 s
  const sw = (t % 2.6) / 2.6
  const wiggle = Math.sin(sw * Math.PI * 6) * Math.exp(-(((sw - 0.3) / 0.15) ** 2))
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  return {
    ...FROZEN,
    bob: a.bob * -0.005 * (1 - breath),
    breath: 1 + a.bob * 0.014 * breath,
    neck: a.head * (0.02 * breath + 0.3 * look[1]!),
    nod: a.head * (0.5 * look[1]! + 0.035 * snuffle),
    headYaw: headYaw + a.head * look[0]!,
    earBack: [a.ears * 0.45 * flick(3.1, 0.2), a.ears * 0.45 * flick(3.9, 0.65)],
    earOut: [a.ears * 0.05 * Math.sin(t * 0.9), a.ears * 0.05 * Math.sin(t * 0.7 + 1)],
    tailSwing: a.tail * 0.35 * wiggle,
    tailLift: a.tail * 0.05 * Math.abs(wiggle),
  }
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

/** one feed (s): down, rooting, three bites, back up, chewing, and a moment's pause before the next */
const EAT = 6.6
/** the reach: the neck lowered and the head nodded down (rad), so the snout points down at the ground ahead of the
 * front legs; the front legs splay a little */
const GRAZE = { neck: -0.42, nod: -0.06, hipF: [0.1, -0.06] as [number, number] }
/** the grass tuft the cerdo eats: its centre (x, cerdo space, on the ground) and its height */
export const GRASS = { x: 0.89, h: 0.15 }
/** how wide the jaw opens (rad): for each bite, and while chewing */
const JAW_OPEN = { bite: 0.5, chew: 0.2 }

/**
 * Eating: the head dips to the tuft (–0.8 s) and the snout roots about in it (quick nods and side-to-side, –1.3 s);
 * three bites, each a wide open, a snap shut and a tug up (–3.4 s); the head comes up with the mouthful (–4.0 s) and
 * chews with a sideways grind, the jaw opening a little each time (–6.1 s); ears relaxed forward, a tail wiggle.
 */
export function eatPose(t: number, headYaw = 0, a: CerdoAmount = CERDO_AMOUNT): CerdoPose {
  const u = (t * a.rate) % EAT
  const down = keyed(
    [
      [0, 0],
      [0.8, 1],
      [3.35, 1],
      [4.0, 0],
    ],
    u,
  )
  // rooting: the snout snuffles about in the grass before the first bite
  const root = smooth(0.7, 0.8, u) * (1 - smooth(1.2, 1.35, u))
  const rp = 2 * Math.PI * 5 * u
  // the bites: the jaw opens wide as the snout presses in, snaps shut, and the head tugs up a little
  let bite = 0
  let tug = 0
  for (const at of [1.35, 2.05, 2.75]) {
    const x = u - at
    if (x < 0 || x > 0.7) continue
    // open over 0.3 s, shut in 0.1 s, then the tug
    bite = Math.max(bite, x < 0.3 ? smooth(0, 0.3, x) : 1 - smooth(0.3, 0.4, x))
    tug = Math.max(tug, smooth(0.35, 0.45, x) * (1 - smooth(0.45, 0.7, x)))
  }
  // chewing with the head up: the jaw opening a little and grinding sideways, about twice a second
  const chewOn = smooth(3.8, 4.1, u) * (1 - smooth(5.8, 6.1, u))
  const cp = 2 * Math.PI * 2.1 * (u - 3.8)
  const chewOpen = chewOn * (0.5 - 0.5 * Math.cos(cp))
  const grind = chewOn * Math.sin(cp - 0.8)
  const wg = smooth(4.6, 4.7, u) * (1 - smooth(5.3, 5.5, u))
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  return {
    ...FROZEN,
    bob: a.bob * -0.005 * (1 - breath),
    breath: 1 + a.bob * 0.012 * breath,
    neck: a.head * (GRAZE.neck * down + 0.06 * tug + 0.02 * chewOpen),
    // (each bite lifts the snout a touch, so the opening mouth turns onto the tuft)
    nod: a.head * (GRAZE.nod * down + 0.22 * bite + 0.1 * tug + 0.06 * root * Math.sin(rp) - 0.03 * chewOpen + 0.04 * chewOn),
    headYaw: headYaw * (1 - down) + a.head * (0.12 * root * Math.sin(rp * 0.5) + 0.05 * grind),
    // the ears flop forward, relaxed, while it eats, and twitch on each tug
    earBack: [a.ears * (-0.15 * down + 0.12 * tug), a.ears * (-0.15 * down + 0.12 * tug)],
    earOut: [a.ears * (0.1 * down + 0.05 * grind), a.ears * (0.1 * down - 0.05 * grind)],
    tailSwing: a.tail * 0.4 * wg * Math.sin(2 * Math.PI * 4 * u),
    tailLift: a.tail * 0.06 * wg,
    hip: [a.legs * GRAZE.hipF[0] * down, a.legs * GRAZE.hipF[1] * down, 0, 0],
    jaw: a.head * (JAW_OPEN.bite * bite + JAW_OPEN.chew * chewOpen),
    jawSide: a.head * 0.06 * grind,
  }
}

/** the jaw bone's rest offset from the head's pivot, and the head's up (cerdo space) */
const JAW_REST = sub(hat(JAW_HINGE), POLL)
const JAW_UP = hdir([0, 1, 0])

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: CerdoPose) {
  const [root, neck, head, earL, earR, tail] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  root.position.y = pose.bob
  root.rotation.set(pose.roll, 0, 0)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  neck.rotation.set(0, 0, pose.neck)
  head.rotation.set(0, -pose.headYaw, pose.nod, 'YZX')
  // + about x swings a left (+z) ear outward; + about z leans it back
  earL.rotation.set(pose.earOut[0], 0, pose.earBack[0])
  earR.rotation.set(-pose.earOut[1], 0, pose.earBack[1])
  // the coil swings to the side about y and lifts about z
  tail.rotation.set(0, pose.tailSwing, -pose.tailLift)
  for (let i = 0; i < 4; i++) {
    bones[6 + i]!.rotation.set(0, 0, pose.hip[i]!)
    bones[10 + i]!.rotation.set(0, 0, -pose.knee[i]!)
  }
  // lifted to close the slit (JAW_LIFT); − about z drops the lower lip
  const jaw = bones[JAW_BONE]!
  jaw.position.set(JAW_REST[0] + JAW_UP[0] * JAW_LIFT, JAW_REST[1] + JAW_UP[1] * JAW_LIFT, JAW_REST[2])
  jaw.rotation.set(0, pose.jawSide, -pose.jaw, 'YZX')
}
