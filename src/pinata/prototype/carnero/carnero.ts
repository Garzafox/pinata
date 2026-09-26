// PROTOTYPE — el carnero, the piñata ram, built procedurally once, standing, then posed by bones. Copied from the burro
// (../burro/burro.ts) and reshaped; its colours come from an Oaxacan alebrije horned goat (cobalt face, turquoise
// fleece, a green haunch, violet legs, horns in stepped rainbow rings).
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a round woolly barrel about 1.4 : 1 (a cloud of broad soft
//             lumps of varied size blended over an ellipsoid, so the outline is gently scalloped), a short thick neck
//             with a woolly top, a smooth bare head with a gently convex (Roman) nose, small leaf ears with a cup
//             sticking out sideways from the skull behind the eyes, through the middle of the horns' coils, a woolly stub
//             tail, four short sturdy legs under the barrel's corners (unioned with each other first, then blended onto
//             the body) ending in flat-soled hooves with a cleft notch (and an inked cleft) in front, and two BIG CURLED
//             HORNS: thick tapered tubes, each rising out of the top-side of the skull as a short round stem with a small
//             blended fillet, then coiling back, down behind the ear, under it and forward beside the cheek, the tip
//             pointing forward: most of a turn of a helix that moves outward as it goes, its axis turned forward so
//             head-on the spiral opens like a nautilus, with a slight ridge per coloured ring. Eye sockets with a small
//             brow ridge, the mouth (one short closed groove round the muzzle's end under an upper-lip bead,
//             with a thin ink line) and two comma nostrils are carved into it.
//             Carnero space: +x forward (muzzle), +y up (the ground is y = 0), +z the carnero's left.
//             The mesher's even grid is then thinned (../paper/simplify.ts), the ink's surroundings pinned.
//   regions — a 3D grid of band regions painted per part (a cobalt head with a sky-blue muzzle end, turquoise fleece
//             with a green haunch stepped tile by tile, a mint belly, violet legs with turquoise + yellow hoof cuffs,
//             green ears with lime cups, a red + yellow collar where the fleece meets the face); ../paper/tileMaterial.ts
//             lays paper tiles over it, one region per tile. Off the skull the horns' tiles are laid round the tube
//             instead (tileMaterial's TileFrame: rows round it, three rows to a ring of red, green, yellow, orange), so
//             every ring is whole with a straight edge. The hooves stay bare (an inked cleft in front).
//   skin    — body vertices are weighted to 14 bones (root, neck, head, both ears, tail, and an upper and a lower
//             bone per leg) by how near they are to each group of parts; the horns ride the head only.
//   flaps   — tile-sized paper sheets at the silhouette only (../paper/flaps.ts outline mode), a few more on the
//             fleece and the tail stub, none on the face, horns, belly, cuffs or hooves.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps, seeded } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, TileFrame, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (the carnero is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size. */
const MESH_H = 0.011
/**
 * The body's simplification: the surface moves at most 0.006 (about half a mesher cell), 80k → 23k triangles. At the
 * burro's 0.002 with the normals weighed 8 it kept 51k, and side by side the face, the crown, the fleece and the eat
 * clip look the same. The horns' tile frame weighs in too: without it (normals 3, 20.5k) the red ring at the horn's root,
 * where the world tiles hand over to the tube's rows, flattened and picked up a stray diamond. The normals' weight is
 * what the tiles need: lower, the paper along a band's edge picks up notches of the neighbouring plane's tiles.
 */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.006, weights: { normal: 4, planeBias: 4, tileFrame: 2 } }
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

// ── shape ───────────────────────────────────────────────────────────────────
/** the barrel: a round-ended ellipsoid about 1.4 : 1, its back domed and its chest and rump rounded, set a little
 * forward of the origin so the legs stand under its four corners; a belly ellipsoid fills it out underneath (the
 * fleece goes over both) */
const BARREL_C: V3 = [0.045, 0.505, 0]
const BARREL_R: V3 = [0.34, 0.25, 0.25]
/** the short thick neck rises forward from the chest into the back of the head */
const NECK_PTS: V3[] = [
  [0.23, 0.62, 0],
  [0.34, 0.79, 0],
  [0.43, 0.9, 0],
]
const NECK_R = [0.17, 0.145, 0.13]

/** The head's frame: its centre (the cranium) and pitch (+ = muzzle up); the muzzle points forward and down. */
export const HEAD_C: V3 = [0.52, 0.95, 0]
const HEAD_PITCH = -0.5
const HC = Math.cos(HEAD_PITCH)
const HS = Math.sin(HEAD_PITCH)
/** head-local (x forward along the muzzle, y up, z left) → carnero space */
const hdir = (l: V3): V3 => [l[0] * HC - l[1] * HS, l[0] * HS + l[1] * HC, l[2]]
const hat = (l: V3): V3 => add(HEAD_C, hdir(l))
/** carnero space → head-local */
const hlocal = (p: V3): V3 => {
  const q = sub(p, HEAD_C)
  return [q[0] * HC + q[1] * HS, -q[0] * HS + q[1] * HC, q[2]]
}
const HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
/** the muzzle's end bulb (head-local) */
const MUZZLE_END: V3 = [0.255, -0.075, 0]

/** leg keys, and each leg's hip → knee → pastern (left legs at +z) */
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const LEG_X: Record<LegKey, number> = { FL: 0.275, FR: 0.275, BL: -0.185, BR: -0.185 }
const LEG_Z = 0.13
export const HIP_Y = 0.38
export const KNEE_Y = 0.2
/** the hoof: a short, slightly flared cone under each leg, its sole cut flat on the ground and a cleft notched into its
 * front; its top edge is where the bare slate starts */
const HOOF = { top: 0.075, rTop: 0.058, rSole: 0.066, toe: 0.016 }
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
const legPts = (k: LegKey): V3[] => {
  const x = LEG_X[k]
  const z = LEG_Z * legSide(k)
  return [
    [x, HIP_Y, z],
    [x + 0.008, KNEE_Y, z * 1.02],
    [x + 0.01, 0.095, z * 1.02],
  ]
}
/** front and hind equally sturdy: a smooth taper from the thigh to the pastern */
const legR = (k: LegKey) => (k[0] === 'B' ? [0.1, 0.077, 0.061] : [0.096, 0.076, 0.061])
/** the legs' blend with each other (tiny, so no web grows between them), then all four onto the body */
const LEG_UNION_K = 0.008
const LEG_BODY_K = 0.06

/** the ears: small leaf-shaped cones, widest a third of the way out, soft pointed tip */
const EAR_LEN = 0.19
const EAR_R: [number, number][] = [
  [0, 0.03],
  [0.2, 0.042],
  [0.42, 0.047],
  [0.68, 0.043],
  [0.88, 0.03],
  [1, 0.016],
]
/** flattened only a little: a thick leaf with a rounded back */
const EAR_FLAT = 0.8
/** the cup: a narrower tube just in front of the ear's face, sunk in (the burro's recipe, scaled down); shallow enough
 * that it never breaks through the back */
const EAR_CUP = { r: 0.6, depth: 0.55 }
const EAR_CUP_SHADE = { dark: 0.45, depth: 0.025 }
/** where each ear leaves the skull (the left one; head-local: the side of the skull behind the eye, below and behind the
 * horn's root, in the middle of its coil), and its direction (carnero space, left): out sideways, a touch up and
 * forward, through the coil's hole and clear of it */
const EAR_ROOT: V3 = [-0.045, -0.005, 0.15]
const EAR_DIR: V3 = [0.05, 0.1, 1]

/** the stub tail: a short woolly lump hanging off the back of the rump */
export const TAIL_ROOT: V3 = [-0.29, 0.68, 0]

/** bone pivots */
export const NECK_PIVOT: V3 = [0.25, 0.7, 0]
export const POLL: V3 = [0.42, 0.93, 0]

const earCupEnv = (u: number) => smooth(0.12, 0.34, u) * (1 - smooth(0.74, 0.95, u))

interface Ear {
  part: Part
  solid: Part
  cup: Part
  base: V3
  dir: V3
  /** the way the cupped face looks */
  face: V3
}

/** One ear: a round cone chain, flattened front to back, its face (turned forward and a little down) cupped. */
function earPart(side: 1 | -1): Ear {
  const base = hat([EAR_ROOT[0], EAR_ROOT[1], EAR_ROOT[2] * side])
  const d = norm([EAR_DIR[0], EAR_DIR[1], EAR_DIR[2] * side])
  const fv = norm(tangent(norm([1, -0.35, 0]), d))
  const n = 10
  const pts: V3[] = []
  const radii: number[] = []
  for (let s = 0; s <= n; s++) {
    const u = s / n
    // a slight droop toward the tip
    pts.push(add(add(base, d, EAR_LEN * u), [0, -1, 0], 0.012 * u * u))
    radii.push(lerpTable(EAR_R, u))
  }
  const solid = squashed(tube(side === 1 ? 'earL' : 'earR', pts, radii, 0.04, fv), base, fv, EAR_FLAT)
  const cupR = radii.map((R) => R * EAR_CUP.r)
  const cupPts = pts.map((p, s): V3 => add(p, fv, radii[s]! * EAR_FLAT + cupR[s]! - radii[s]! * EAR_CUP.depth * earCupEnv(s / n)))
  const cup = tube('cup', cupPts, cupR, 0)
  return { part: { ...solid, dist: (x, y, z) => -smin(-solid.dist(x, y, z), cup.dist(x, y, z), 0.01) }, solid, cup, base, dir: d, face: fv }
}

export const EARS = [earPart(1), earPart(-1)] as const

// the horns ─────────────────────────────────────────────────────────────────
/**
 * Each horn's centre line (the left one; the right is its mirror): it rises out of the top-side of the skull at `root`
 * (up and out, a short round stem), then turns into a coil about `center`: back over the top, down behind the ear,
 * under it and forward beside the cheek, the tip pointing forward. The coil lies in a plane whose axis is turned
 * forward from sideways by `yaw` (the back of the coil further out than its front), so from the front the spiral opens
 * like a nautilus instead of lying edge-on; its radius shrinks from `r0` to `r1` (it curls in), and it moves out along
 * the axis by `rise` (a helix, fastest at first, so every loop clears the skull and the ear, which pokes out through
 * the coil's middle), the last stretch turning back in a little (`tipIn`) so the tip ends beside the cheek.
 */
const HORN = {
  root: [0.53, 1.065, 0.145] as V3,
  center: [0.462, 1.0, 0.165] as V3,
  /** where the coil starts and ends (rad, in its plane: 0 forward, π/2 up): from the top round to under the cheek */
  a0: 1.25,
  a1: 5.08,
  r0: 0.168,
  r1: 0.112,
  yaw: 0.42,
  rise: 0.17,
  tipIn: 0.035,
  lift: 0.035,
  /** tube radius at the root and the (blunt, rounded) tip, and the taper's power (< 1: thinning fast at first) */
  R0: 0.072,
  R1: 0.025,
  taper: 1,
  steps: 90,
}
/** each horn's tube begins this far inside the skull (straight in from the root, toward the head's centre), so it grows
 * out of the crown; its length s counts from there (the root is at about s = HORN_BURY, four tile rows) */
const HORN_BURY = 4 * TILE_H
/** The horns' paper: rows of tiles round the tube (tileMaterial's TileFrame), three rows to a colour ring; the rings
 * start at row RING_START, the root (below it, the stub buried in the skull). */
const RING_ROWS = 3
const RING_START = 4
const RING = RING_ROWS * TILE_H
const RING_S0 = RING_START * TILE_H
/** how much each ring swells in its middle, so the colour rings read as sculpted ridges too */
const RIDGE = 0.035
/** the horns' blend into the skull at the root (a small fillet), fading to nothing a little way up */
const HORN_ROOT_K = 0.022
/** the baked shadow in that fillet's crease: how dark at the crease, fading out this far from it */
const HORN_CREASE = { dark: 0.4, width: 0.02 }

interface Horn {
  part: Part
  root: V3
  len: number
  /** the centre line and radius, for checks */
  pts: V3[]
  radii: number[]
  /** the coil's outward normal (the tiles' angle round the tube is measured from it) */
  out: V3
}

function hornPart(side: 1 | -1): Horn {
  const m = (p: V3): V3 => [p[0], p[1], p[2] * side]
  const root = m(HORN.root)
  // the coil's plane: U forward (turned in by the yaw), V up, W its axis (out, turned forward)
  const cyaw = Math.cos(HORN.yaw)
  const syaw = Math.sin(HORN.yaw)
  const U: V3 = [cyaw, 0, -syaw * side]
  const V: V3 = [0, 1, 0]
  const W: V3 = [syaw, 0, cyaw * side]
  const C = m(HORN.center)
  // the stem: from HORN_BURY inside the skull (so the tube's round end cap is buried: a cap at the root showed as a
  // bald lobe on the crown) out through the root, then the coil
  const inward = norm(sub([HEAD_C[0], HEAD_C[1] - 0.05, 0], root))
  let pts: V3[] = [add(root, inward, HORN_BURY), root]
  for (let i = 0; i <= HORN.steps; i++) {
    const u = i / HORN.steps
    const a = HORN.a0 + (HORN.a1 - HORN.a0) * u
    const r = HORN.r0 * (HORN.r1 / HORN.r0) ** u
    const h = HORN.rise * (1 - (1 - u) ** 3) - HORN.tipIn * smooth(0.7, 1, u)
    // (the start lifted a little: the elbow where the stem turns back stands clear of the skull, no web under it)
    pts.push(add(add(add(C, U, r * Math.cos(a)), V, r * Math.sin(a) + HORN.lift * (1 - u) ** 3), W, h))
  }
  // rounded where the stem turns into the coil (neighbour averaging, the ends held): a wide bend, so the tiles laid
  // round the tube (see hornFrame) don't bunch up and scribble on the outside of a tight elbow
  for (let pass = 0; pass < 30; pass++)
    pts = pts.map((p, i) => (i < 2 || i === pts.length - 1 || (pass >= 6 && i > 16) ? p : add(mul(p, 0.5), add(pts[i - 1]!, pts[i + 1]!), 0.25)))
  const cum = [0]
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1]! + Math.hypot(...sub(pts[i]!, pts[i - 1]!)))
  const len = cum[cum.length - 1]!
  const radii = cum.map((s) => {
    const u = Math.max(0, s - HORN_BURY) / (len - HORN_BURY)
    const R = HORN.R0 + (HORN.R1 - HORN.R0) * u ** HORN.taper
    // (no ridge on the root's base, where it blends into the skull)
    return R * (1 + RIDGE * smooth(RING_S0, RING_S0 + 0.04, s) * Math.cos(2 * Math.PI * ((s - RING_S0) / RING - 0.5)))
  })
  return { part: tube(side === 1 ? 'hornL' : 'hornR', pts, radii, 0, W), root, len, pts, radii, out: W }
}

export const HORNS = [hornPart(1), hornPart(-1)] as const

// the fleece ────────────────────────────────────────────────────────────────
interface Lump {
  c: V3
  r: number
}

/** how far a lump cloud looks: beyond it (or outside its grid) its distance is just this */
const CLOUD_REACH = 0.1

/** A cloud of round lumps blended with each other (smooth-min `k`), bucketed on a coarse grid so a point only visits
 * the lumps near it. Its PartInfo is empty (fleece is painted by position). */
function lumpCloud(name: string, lumps: Lump[], k: number): Part {
  const CELL = 0.12
  const REACH = CLOUD_REACH
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const l of lumps)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i]!, l.c[i]! - l.r)
      hi[i] = Math.max(hi[i]!, l.c[i]! + l.r)
    }
  const dims = [0, 1, 2].map((i) => Math.max(1, Math.ceil((hi[i]! - lo[i]! + 2 * REACH) / CELL))) as V3
  const cells: number[][] = Array.from({ length: dims[0] * dims[1] * dims[2] }, () => [])
  const cellOf = (p: V3, i: number) => Math.floor((p[i]! - lo[i]! + REACH) / CELL)
  lumps.forEach((l, li) => {
    const a = [0, 1, 2].map((i) => Math.max(0, cellOf(sub(l.c, [l.r + REACH, l.r + REACH, l.r + REACH]), i)))
    const b = [0, 1, 2].map((i) => Math.min(dims[i]! - 1, cellOf(add(l.c, [l.r + REACH, l.r + REACH, l.r + REACH]), i)))
    for (let x = a[0]!; x <= b[0]!; x++) for (let y = a[1]!; y <= b[1]!; y++) for (let z = a[2]!; z <= b[2]!; z++) cells[x + dims[0] * (y + dims[1] * z)]!.push(li)
  })
  const bc: V3 = mul(add(lo, hi), 0.5)
  return {
    name,
    k,
    bc,
    br: Math.hypot(...sub(hi, lo)) / 2,
    dist(x, y, z) {
      const i = Math.floor((x - lo[0] + REACH) / CELL)
      const j = Math.floor((y - lo[1] + REACH) / CELL)
      const kk = Math.floor((z - lo[2] + REACH) / CELL)
      if (i < 0 || j < 0 || kk < 0 || i >= dims[0] || j >= dims[1] || kk >= dims[2]) return REACH
      let d = REACH
      for (const li of cells[i + dims[0] * (j + dims[1] * kk)]!) {
        const l = lumps[li]!
        d = smin(d, Math.hypot(x - l.c[0], y - l.c[1], z - l.c[2]) - l.r, k)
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

/** the fleece's lumps: their radius range (varied, so the fleece reads as a cloud rather than rows of rolls), spacing
 * (a fraction of the two lumps' radii) and how far out of the surface they stand (a fraction of r) */
const WOOL = { r: [0.075, 0.125] as [number, number], spacing: 0.6, out: 0.8, k: 0.03, blend: 0.028 }
/** the topline's lumps: where along the back (x), and their radius; about 1.3 radii apart, so each dip reads */
const RIDGE_X = [-0.27, -0.11, 0.05, 0.2]
const RIDGE_R = 0.12

/**
 * The collar's position along the neck: bands across this direction (forward and a little up, so it slants down the
 * throat), the face beyond `face`; the fleece stops a little short of it.
 */
const COLLAR = { dir: norm([0.86, 0.51, 0]), face: 0.766, band: 0.044, bands: 2 }
const collarS = (p: V3) => dot(p, COLLAR.dir)
/** the fleece's lumps stop this far short of the collar (their centres), so the collar's bands lie on the smooth neck */
const COLLAR_GAP = 0.06

/** Lumps over the barrel and the top of the neck, dart-thrown (so they're evenly spread) on the plain body `f`. */
function fleece(f: Field): { body: Lump[]; neck: Lump[] } {
  const rand = seeded(71)
  const accepted: { p: V3; lump: Lump }[] = []
  const drop = (q: V3) => {
    let p = q
    for (let it = 0; it < 8; it++) p = add(p, gradient(f, ...p), -f(...p))
    return p
  }
  // the topline first: a row of big, evenly spaced lumps along the back and the rump, so the silhouette scallops in a
  // few readable steps (the rest are thrown round them)
  for (const x of RIDGE_X) {
    const p = drop([x, 1, 0])
    const n = gradient(f, ...p)
    accepted.push({ p, lump: { c: add(p, n, -RIDGE_R * (1 - WOOL.out)), r: RIDGE_R } })
  }
  for (let tries = 0; tries < 9000; tries++) {
    // a random point round the body, dropped onto its surface
    const p = drop([-0.5 + rand() * 1.1, 0.25 + rand() * 0.7, -0.32 + rand() * 0.64])
    if (Math.abs(f(...p)) > 0.004) continue
    const n = gradient(f, ...p)
    // the belly's underside and the lower flanks stay smooth, and so does the throat under the neck
    if (p[1] < 0.33 || n[1] < -0.55) continue
    if (collarS(p) > COLLAR.face - COLLAR.band * COLLAR.bands - COLLAR_GAP) continue
    if (p[0] > 0.26 && p[1] > 0.62 && n[1] < 0.15) continue
    const r = WOOL.r[0] + rand() * (WOOL.r[1] - WOOL.r[0])
    if (accepted.some((a) => Math.hypot(...sub(a.p, p)) < WOOL.spacing * (a.lump.r + r))) continue
    accepted.push({ p, lump: { c: add(p, n, -r * (1 - WOOL.out)), r } })
  }
  const onNeck = (p: V3) => p[0] > 0.2 && p[1] > 0.68
  // (none under the horns' coils, behind the head: the coils sweep past there)
  const underCoil = (p: V3) => p[0] > 0.27 && p[1] > 0.8
  return { body: accepted.filter((a) => !onNeck(a.p)).map((a) => a.lump), neck: accepted.filter((a) => onNeck(a.p) && !underCoil(a.p)).map((a) => a.lump) }
}

/** the stub tail's lumps (carnero space) */
const TAIL_LUMPS: Lump[] = [
  { c: [-0.35, 0.68, 0], r: 0.058 },
  { c: [-0.395, 0.655, 0], r: 0.056 },
  { c: [-0.415, 0.605, 0], r: 0.048 },
  { c: [-0.38, 0.63, 0.03], r: 0.046 },
  { c: [-0.38, 0.63, -0.03], r: 0.046 },
]

interface Body {
  /** everything the field blends (in order) */
  field: Part[]
  /** the parts painting and skinning look at (the legs one by one, the horns) */
  named: Part[]
}

function legPart(k: LegKey): { leg: Part; hoof: Part; both: Field } {
  const leg = tube(`leg${k}`, legPts(k), legR(k), 0)
  const [x, , z] = legPts(k)[2]!
  const h = tube(`hoof${k}`, [[x + HOOF.toe, 0.03, z], [x, HOOF.top, z]], [HOOF.rSole, HOOF.rTop], 0)
  // the cleft: a thin rounded notch up the hoof's front
  const cleft = ellipsoid('cleft', [x + HOOF.toe + HOOF.rSole + 0.008, 0.035, z], [0.03, 0.05, 0.009], 0)
  const hoofDist: Field = (px, py, pz) => -smin(-(-smin(-h.dist(px, py, pz), py, 0.012)), cleft.dist(px, py, pz), 0.006)
  const hoof: Part = { ...h, dist: hoofDist }
  return { leg, hoof, both: (px, py, pz) => smin(leg.dist(px, py, pz), hoofDist(px, py, pz), 0.03) }
}

function bodyParts(): Body {
  const torso = ellipsoid('torso', BARREL_C, BARREL_R, 0)
  const belly = ellipsoid('belly', [BARREL_C[0], 0.41, 0], [0.26, 0.16, 0.21], 0.08)
  const neck = tube('neck', NECK_PTS, NECK_R, 0.1)
  const wool = fleece(fieldOf([torso, belly, neck]))
  const head: Part[] = [
    ellipsoid('cranium', HEAD_C, [0.185, 0.18, 0.185], 0.14, HEAD_AXES),
    ellipsoid('jowl', hat([-0.02, -0.1, 0]), [0.15, 0.115, 0.16], 0.1, HEAD_AXES),
    tube('muzzle', [hat([0.07, -0.045, 0]), hat([MUZZLE_END[0] - 0.03, MUZZLE_END[1], 0])], [0.118, 0.095], 0.08, hdir([0, 1, 0])),
    // the Roman nose: a long low swell along the top of the muzzle, so the profile from brow to nose arches gently
    ellipsoid('bridge', hat([0.12, 0.0, 0]), [0.16, 0.075, 0.09], 0.08, HEAD_AXES),
    ellipsoid('muzzleEnd', hat(MUZZLE_END), [0.085, 0.09, 0.104], 0.09, HEAD_AXES),
    ellipsoid('chin', hat([0.18, -0.16, 0]), [0.08, 0.05, 0.072], 0.07, HEAD_AXES),
  ]
  const legs = LEGS.map(legPart)
  const legBc: V3 = [0, 0.25, 0]
  const legsU: Part = {
    name: 'legs',
    k: LEG_BODY_K,
    bc: legBc,
    br: 0.5,
    dist: (x, y, z) => {
      let d = 1e9
      for (const l of legs) d = smin(d, l.both(x, y, z), LEG_UNION_K)
      return d
    },
    info: (_x, _y, _z, out) => {
      out.t = out.a = out.r = 0
    },
  }
  const woolBody = lumpCloud('wool', wool.body, WOOL.k)
  woolBody.k = WOOL.blend
  const woolNeck = lumpCloud('woolNeck', wool.neck, WOOL.k)
  woolNeck.k = WOOL.blend
  const tail = lumpCloud('tail', TAIL_LUMPS, 0.035)
  tail.k = 0.04
  const field = [torso, belly, woolBody, neck, woolNeck, ...head, EARS[0].part, EARS[1].part, tail, legsU]
  const named = [torso, belly, woolBody, neck, woolNeck, ...head, EARS[0].part, EARS[1].part, tail, ...legs.flatMap((l) => [l.leg, l.hoof]), HORNS[0].part, HORNS[1].part]
  return { field, named }
}

/** The body's field with the horns added: each blended into the skull only near its root. */
function withHorns(base: Field): Field {
  return (x, y, z) => {
    const d = base(x, y, z)
    let out = d
    for (const h of HORNS) {
      const p = h.part
      if (Math.hypot(x - p.bc[0], y - p.bc[1], z - p.bc[2]) - p.br > out + HORN_ROOT_K) continue
      const k = HORN_ROOT_K * (1 - smooth(0.08, 0.15, Math.hypot(x - h.root[0], y - h.root[1], z - h.root[2]))) + 0.002
      out = smin(out, p.dist(x, y, z), k)
    }
    return out
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['blue', 'sky', 'teal', 'green', 'mint', 'violet', 'leaf', 'lime', 'yellow', 'orange', 'red', 'hgreen', 'hoof'] as const
export type Region = (typeof REGIONS)[number]
export const PALETTE: Record<Region, Rgb> = {
  blue: [0x3f, 0x6f, 0xe0],
  sky: [0x8f, 0xc0, 0xff],
  teal: [0x27, 0xc2, 0xc4],
  green: [0x48, 0xbf, 0x5a],
  mint: [0x8e, 0xf2, 0xc6],
  violet: [0x8a, 0x5c, 0xcc],
  leaf: [0x3c, 0xb0, 0x4a],
  lime: [0xcd, 0xe8, 0x4a],
  yellow: [0xfb, 0xcc, 0x1e],
  orange: [0xfa, 0x84, 0x1c],
  red: [0xe8, 0x38, 0x4a],
  hgreen: [0x3c, 0xb4, 0x4a],
  hoof: [0x4c, 0x4a, 0x5c],
}
/** regions without paper (plain colour) */
export const BARE_REGIONS: Region[] = ['hoof']
export const CARNERO_PAPER = (tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTE[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})
/** the horns' rings, root to tip (the alebrije's order, started on red so the ring at the tip, next to the green ear,
 * is orange and red) */
const RINGS: Region[] = ['red', 'hgreen', 'yellow', 'orange']
/** the collar at the throat, face side first */
const COLLAR_BANDS: Region[] = ['red', 'yellow']
/** a horn's region by length along it: whole rings (see TileFrame), the first one also over the root's boss down to
 * the stub buried in the skull, so the horn's colour meets the skull's blue in the fillet's crease */
const hornRegion = (s: number): Region => RINGS[Math.floor(Math.max(0, s - RING_S0) / RING) % RINGS.length]!
/** The horns' paper for tileMaterial: rows round the tube, RING_ROWS to a ring, in RINGS' colours. */
export const HORN_FRAME: TileFrame = {
  start: RING_START,
  rows: RING_ROWS,
  regions: RINGS.map((r) => REGIONS.indexOf(r)),
  around: [(2 * Math.PI * HORN.R0) / TILE_W, (2 * Math.PI * HORN.R1) / TILE_W, 5],
  length: HORNS[0].len,
}

/** the hoof cuffs' tops: the turquoise and the yellow each end on a tile row's edge (rows are TILE_H tall from y = 0),
 * so every ring is whole */
const CUFFS: [number, number] = [0.1, 0.125]
/** the violet stops on this tile row's edge where the leg meets the barrel, on the leg and on the fillet round its top
 * (within `LEG_FILLET` of the leg, sideways) alike, so the junction is one level edge instead of shards */
const LEG_TOP = 0.3
const LEG_FILLET = 0.045
/** the mint belly: where the smooth barrel faces down more steeply than this (the underside only, inside the tiles' bottom
 * plane, so from the side it doesn't show as a thin scruffy strip) */
const BELLY_DOWN = -0.75
/** the green haunch: behind an arc in the side view (a circle: centre, radius) that starts high on the back over the
 * rump and sweeps back and down to behind the thigh at the belly, stepped tile by tile */
const HAUNCH = { c: [-0.5, 0.86] as [number, number], r: 0.5 }

/** the muzzle's sky-blue end: head-local x beyond `at`, the edge leaning back by `slant` per unit down, a little
 * further forward on the sides (by `side` × `sideAt` at `sideAt` out, rounded: narrower head-on) and over the top of
 * the nose (`top` per unit above `topFrom`), and never above a level tile row (`cap`, world y), so head-on its top is
 * one straight row, with no pale tile stranded on the bridge where the edge would graze it */
const MUZZLE_EDGE = { at: 0.2, slant: 0.3, side: 0.22, sideAt: 0.08, top: 0.6, topFrom: 0.02, cap: 0.85 }

const HEAD_PARTS = new Set(['cranium', 'jowl', 'muzzle', 'bridge', 'muzzleEnd', 'chin'])

/** is (x, z) over a leg's top or the fillet round it */
const nearLeg = (x: number, z: number) => LEGS.some((k) => Math.hypot(x - LEG_X[k], z - LEG_Z * legSide(k)) < legR(k)[0]! + LEG_FILLET)

/** `down`: the smooth body's normal's y there (for the fleece and the belly) */
function regionOf(name: string, info: PartInfo, jit: number, p: V3, down: number): Region {
  const [x, y, z] = p
  if (name.startsWith('hoof') || name.startsWith('leg')) {
    // whole tile rows (no jitter): the bare hoof, then a turquoise and a yellow cuff
    if (y < HOOF.top) return 'hoof'
    if (y < CUFFS[0]) return 'teal'
    if (y < CUFFS[1]) return 'yellow'
    // violet up to a level line just under the barrel (a whole tile row); above it the leg's top is fleece
    if (y < LEG_TOP) return 'violet'
  }
  if (name === 'hornL' || name === 'hornR') return hornRegion(info.t * HORNS[name === 'hornL' ? 0 : 1].len)
  if (name === 'earL' || name === 'earR') {
    // the cupped face is lime inside a green rim (the edges, root and tip) and the back is green: one calm lime leaf
    // shape, bigger than the hollow itself so it never breaks up into single tiles
    const ear = EARS[name === 'earL' ? 0 : 1]
    const along = dot(sub(p, ear.base), ear.dir)
    const u = along / EAR_LEN
    const off = sub(sub(p, ear.base), mul(ear.dir, along))
    // one oval on the cupped face: along the ear from a third of the way out to near the tip, across it inside a
    // tile-wide green rim (measured against the ear's widest radius, so the oval's edge is a smooth curve)
    const side = dot(off, cross(ear.dir, ear.face)) / (EAR_R_MAX - EAR_RIM)
    const lu = (u - EAR_OVAL[0]) / EAR_OVAL[1]
    return dot(off, ear.face) > 0 && lu * lu + side * side < 1 ? 'lime' : 'leaf'
  }
  if (name === 'tail') return 'green'
  if (HEAD_PARTS.has(name) && collarS(p) > COLLAR.face) {
    // a sky-blue muzzle end behind one clean edge slanting down and back from the top of the nose to under the chin;
    // the forehead, round the eyes and the upper bridge stay cobalt
    const l = hlocal(p)
    const M = MUZZLE_EDGE
    return p[1] < M.cap && l[0] > M.at + M.slant * l[1] + (M.side * l[2] * l[2]) / M.sideAt + M.top * Math.max(0, l[1] - M.topFrom) ? 'sky' : 'blue'
  }
  // the neck under the head, and the collar at the throat, by how far along the neck
  const s = collarS(p)
  if (s > COLLAR.face) return 'blue'
  if (s > COLLAR.face - COLLAR.band * COLLAR.bands) return COLLAR_BANDS[Math.min(COLLAR.bands - 1, Math.floor((COLLAR.face - s) / COLLAR.band))]!
  // the leg's top and its fillet into the barrel: violet up to the same level edge
  if (y < LEG_TOP && nearLeg(x, z)) return 'violet'
  // the mint belly: the underside
  if (down < BELLY_DOWN && y < 0.4) return 'mint'
  // the fleece: turquoise, the haunch green behind an arc stepped tile by tile
  return Math.hypot(x - HAUNCH.c[0], y - HAUNCH.c[1]) + jit * 0.3 < HAUNCH.r ? 'green' : 'teal'
}

/** parts that grow out of the body (see paint), and how near the body has to be for its colour to win (the horns: see
 * HORN_MARGIN and HORN_ROOT_EDGE) */
const ROOTED = new Set(['hornL', 'hornR', 'earL', 'earR'])
const ROOT_MARGIN = 0.012
/** the tiles round the horn start this far off the skull (in the fillet the world tiles take over, whose region grid
 * gives the ring's edge against the skull's blue) */
const HORN_FRAME_OFF = 0.014
/** how near a horn a vertex keeps the horn's length (see hornFrame) */
const HORN_FOOT_FRAME = 0.03
const EAR_ROOT_MARGIN = 0.024
/** the ear's colour starts this far out along it past where it leaves the skull */
const EAR_EMERGE_PAD = 0.01
/** how far off the skull a cell by the horn's root has to be for the horn's colour, and (anywhere along the horn) how
 * much nearer the horn than the body: a tile whose centre is lifted off the skull where a coil passes close by stays
 * blue instead of a stray ring-coloured chip */
const HORN_ROOT_EDGE = 0.016
const HORN_MARGIN = 0.01
/** the green rim round the ear's lime cup (about a tile, so it never breaks up), and the lime oval's centre and
 * half-length along the ear (fractions of its length) */
const EAR_RIM = 0.022
const EAR_OVAL = [0.52, 0.3] as const
const EAR_R_MAX = Math.max(...EAR_R.map((e) => e[1]))
/** how far off the body the region grid is filled (a tile's centre lifted onto a plane the surface is steep to can land
 * a tile or two off it; an empty cell would read as region 0) */
const PAINT_REACH = 0.12

/** the ear's wider margin round its root; and anything less than `emerge` (+ EAR_EMERGE_PAD) out along the ear's axis from its
 * base (where it leaves the skull) is the body's, so the ear's green never lands on the cheek or the neck */
const rootMargin = (name: string) => (name.startsWith('ear') ? EAR_ROOT_MARGIN : name.startsWith('horn') ? HORN_MARGIN : ROOT_MARGIN)

/** parts whose paint looks at the smooth body's facing (the belly) */
const FLEECE_PARTS = new Set(['torso', 'belly', 'wool'])

function paint(parts: Part[], min: V3, dims: V3, earEmerge: number[], under: Field): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        let best = PAINT_REACH
        let part: Part | null = null
        // the nearest part that isn't a horn or an ear: where one is about as near (the horn's and the ear's roots),
        // the skin takes that part's colour, so the rings and the ear's green start on the horn and the ear themselves
        let bestBody = PAINT_REACH
        let body: Part | null = null
        for (const q of parts) {
          if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > Math.max(best, bestBody)) continue
          const d = q.dist(...p)
          // (a cloud of lumps says CLOUD_REACH beyond its reach, not how far it really is)
          if (d >= CLOUD_REACH) continue
          if (d < best) {
            best = d
            part = q
          }
          if (d < bestBody && !ROOTED.has(q.name)) {
            bestBody = d
            body = q
          }
        }
        if (!part) continue
        if (ROOTED.has(part.name) && body && bestBody < best + rootMargin(part.name)) part = body
        // the horn's stem is buried in the skull: the skull over it (on or under the skull's own surface) stays blue, so
        // the first ring starts where the tube comes out, not in a red disc over the crown
        else if (body && part.name.startsWith('horn') && bestBody < HORN_ROOT_EDGE) part = body
        else if (body && (part.name === 'earL' || part.name === 'earR')) {
          const e = part.name === 'earL' ? 0 : 1
          if (dot(sub(p, EARS[e].base), EARS[e].dir) < earEmerge[e]! + EAR_EMERGE_PAD) part = body
        }
        part.info(...p, info)
        const jit = (hash(i, j, k, 1) - 0.5) * TILE_H
        const down = FLEECE_PARTS.has(part.name) && p[1] < 0.4 ? gradient(under, ...p)[1] : 0
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(part.name, info, jit, p, down))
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
/** root · neck · head · ears · tail · upper legs (at the hips) · lower legs (at the knees) */
export const BONES = ['root', 'neck', 'head', 'earL', 'earR', 'tail', 'upFL', 'upFR', 'upBL', 'upBR', 'lowFL', 'lowFR', 'lowBL', 'lowBR'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 2, 0, 0, 0, 0, 0, 6, 7, 8, 9]
export const BONE_PIVOT: V3[] = [
  [0, 0, 0],
  NECK_PIVOT,
  POLL,
  EARS[0].base,
  EARS[1].base,
  TAIL_ROOT,
  ...LEGS.map((k) => legPts(k)[0]!),
  ...LEGS.map((k) => legPts(k)[1]!),
]
export const HEAD_BONE = 2
export const TAIL_BONE = 5

/** skinning groups: parts that move together; the horns ride the head */
const GROUP_OF: Record<string, number> = {
  torso: 0,
  belly: 0,
  wool: 0,
  neck: 1,
  woolNeck: 1,
  cranium: 2,
  jowl: 2,
  muzzle: 2,
  bridge: 2,
  muzzleEnd: 2,
  chin: 2,
  hornL: 2,
  hornR: 2,
  earL: 3,
  earR: 4,
  tail: 5,
  ...Object.fromEntries(LEGS.flatMap((k, i) => [[`leg${k}`, 6 + i] as const, [`hoof${k}`, 6 + i] as const])),
}
const GROUPS = 10
const SKIN_TAU = 0.03

/** Bone weights (all 14) for a rest-pose point on the body. */
function skinner(parts: Part[]) {
  const d = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const horns = HORNS.map((h) => h.part)
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    // the horns ride the head only: never the neck, the ears or the body they pass
    const hd = Math.min(...horns.map((h) => h.dist(...p)))
    w.fill(0)
    if (hd <= m + 0.004) {
      w[HEAD_BONE] = 1
      return w
    }
    let sum = 0
    const e = new Float64Array(GROUPS)
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    for (let g = 0; g < 6; g++) w[g] = e[g]! / sum
    // only the nearest leg counts (no webs); it splits between its upper and lower bone at the knee
    let leg = 6
    for (let i = 7; i < 10; i++) if (d[i]! < d[leg]!) leg = i
    const lw = e[leg]! / sum
    const low = smooth(KNEE_Y + 0.05, KNEE_Y - 0.05, p[1])
    w[leg] = lw * (1 - low)
    w[leg + 4] = lw * low
    // renormalise (the other legs' shares were dropped)
    let t = 0
    for (let i = 0; i < w.length; i++) t += w[i]!
    for (let i = 0; i < w.length; i++) w[i] = w[i]! / t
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
const EYE_SINK = 0.038
const SOCKET_OUT = 0.035
/** the mouth, per side: [head-local x, angle below the side direction (rad), groove radius] (the burro's, scaled to
 * the shorter muzzle) */
const MOUTH_CTRL: [number, number, number][] = [
  [0.172, -0.4, 0.0056],
  [0.19, -0.54, 0.0064],
  [0.214, -0.6, 0.0068],
  [0.24, -0.56, 0.0068],
  [0.262, -0.5, 0.0066],
  [0.282, -0.46, 0.0062],
]
/** the front of the groove, round under the muzzle's end: only a little lower than the sides, so in profile the line
 * runs level to the chin and turns up a touch at the corner (friendly), never hooking down */
const MOUTH_FRONT = { x: 0.222, th: 1.0, drop: -0.2, steps: 10, r: 0.0058 }
const MOUTH_STEPS = 72
const MOUTH_LINE = { side: -0.0052, front: -0.0042 }
const LIP = 0.008
export const MOUTH_INK: Ink = [
  { below: 0.0028, color: [0x22, 0x2a, 0x6a] },
  { below: -0.0045, color: [0x10, 0x12, 0x30] },
]
const NOSTRIL_AT: V3 = [0.55, 0.6, 1]
const NOSTRIL_HEAD: V3 = [0.016, 0.0128, 0.018]
const NOSTRIL_TAIL: V3 = [0.0255, 0.0085, 0.015]
const NOSTRIL_SHADE = { dark: 0.45, depth: 0.012 }
/** the brow over each eye: a low ridge (along the head, up, out), how high above the eye's centre (× eye scale) */
const BROW = { r: [0.062, 0.022, 0.035] as V3, up: 0.058 }

/** The eye's `up`, turned about its axis so the glint (the Eye's default, up and to the eye's x, which runs forward on
 * one eye and back on the other) sits up and forward on both: from the front it stays inside the iris. */
function glintUp(n: V3, fwd: V3): V3 {
  const u0 = norm(tangent([0, 1, 0], n))
  // (up and forward as on the eye whose x runs forward: the glint sits in front of the iris, so from the front it
  // would slide off the far edge of an eye turned away unless it leans the other way)
  const want = norm(add(u0, norm(tangent(fwd, n)), 0.9))
  const turn = (v: V3, a: number): V3 => add(add(mul(v, Math.cos(a)), cross(n, v), Math.sin(a)), n, dot(n, v) * (1 - Math.cos(a)))
  const glint = (up: V3) => {
    const x = norm(cross(up, n))
    return norm(add(mul(x, 0.32), cross(n, x), 0.36))
  }
  let best = u0
  let bd = -Infinity
  for (let a = -Math.PI; a < Math.PI; a += Math.PI / 90) {
    const up = turn(u0, a)
    const d = dot(glint(up), want)
    if (d > bd) {
      bd = d
      best = up
    }
  }
  return best
}

function face(f: Field, eyeScale: number) {
  const S = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    // on the sides at the front of the skull, turned forward enough that both show from the front
    const { p, n } = hitSurface(f, hat([0.04, 0.03, 0]), hdir([0.5, 0.18, 0.85 * side]))
    return { p: add(p, n, -EYE_SINK * S), n, up: glintUp(n, hdir([1, 0, 0])), fwd: hdir([1, 0, 0]) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * S), r: 0.078 * S }))
  const brows: Part[] = eyes.map((e) => {
    const up = norm(tangent([0, 1, 0], e.n))
    const along = norm(tangent(hdir([1, 0, 0]), e.n))
    return ellipsoid('brow', add(add(e.p, up, BROW.up * S), e.n, EYE_SINK * S * 0.6), BROW.r, 0, [along, up, e.n])
  })

  const up = hdir([0, 1, 0])
  const nostrils: Part[] = []
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, hat(MUZZLE_END), hdir(norm([NOSTRIL_AT[0], NOSTRIL_AT[1], NOSTRIL_AT[2] * side])))
    const along = norm(tangent(add(up, [0, 0, side], 0.75), n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.004), NOSTRIL_HEAD, 0, [along, across, n]))
    nostrils.push(ellipsoid('nostril', add(add(p, along, 0.021), n, 0.003), NOSTRIL_TAIL, 0, [along, across, n]))
  }

  // the mouth: one narrow groove from cheek to cheek round the lower front of the muzzle (see the burro's)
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
      const { p } = hitSurface(f, hat([ctrl(0, t), MUZZLE_END[1], 0]), hdir([0, Math.sin(ang), Math.cos(ang) * side]), 0.6)
      out.push({ p, r: ctrl(2, t) })
    }
    return out
  }
  rough.push(...sideLine(1))
  for (let i = 1; i < MOUTH_FRONT.steps; i++) {
    const th = MOUTH_FRONT.th * (1 - (2 * i) / MOUTH_FRONT.steps)
    const { p } = hitSurface(f, hat([MOUTH_FRONT.x, MUZZLE_END[1], 0]), hdir(norm([Math.cos(th), MOUTH_FRONT.drop, Math.sin(th)])), 0.6)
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
  const pts: V3[] = []
  const upper: V3[] = []
  const normals = line.map((p) => gradient(f, ...p))
  line.forEach((p, i) => {
    const n = normals[i]!
    const r = radii[i]!
    const u = norm(tangent(up, n))
    const P = add(p, n, -r * 0.3)
    pts.push(P)
    upper.push(add(add(P, u, r * 0.95), n, r * 0.25 - LIP * 0.3))
    line[i] = add(p, u, -r * 0.35)
  })
  const grooves: Part[] = [tube('groove', pts, radii, 0)]
  const lips: Part[] = [tube('lip', upper, radii.map((r) => Math.max(LIP, r * 0.8)), 0)]
  const lineTaper = (t: number) => {
    const mid = Math.abs(t - 0.5) * 2
    return MOUTH_LINE.side + (MOUTH_LINE.front - MOUTH_LINE.side) * (1 - smooth(0.12, 0.34, mid)) + 0.004 * smooth(0.94, 1, mid)
  }
  const mouthC: V3 = mul(line.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / line.length)
  const mouthR = Math.max(...line.map((q) => Math.hypot(...sub(q, mouthC)))) + 0.06
  const lineAt = (p: V3): [number, number, number, number] => {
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
    return best
  }

  const near = (g: Part, p: V3, m: number) => Math.hypot(p[0] - g.bc[0], p[1] - g.bc[1], p[2] - g.bc[2]) - g.br < m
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
      for (const s of sockets) d = -smin(-d, Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) - s.r, 0.02)
      for (const b of brows) if (near(b, p, 0.04)) d = smin(d, b.dist(x, y, z), 0.022)
      for (const l of lips) if (near(l, p, 0.05)) d = smin(d, l.dist(x, y, z), 0.014)
      for (const g of grooves) if (near(g, p, 0.05)) d = -smin(-d, g.dist(x, y, z), 0.007)
      for (const o of nostrils) if (near(o, p, 0.03)) d = -smin(-d, o.dist(x, y, z), 0.007)
      return d
    }
  const inkAt = (p: V3) => {
    const depth = Math.max(0, -f(...p))
    const o = nearest(nostrils, p, 0.03)
    return o < 0.05 ? o + 0.007 - 1.5 * depth : 1
  }
  const shadeAt = (p: V3) => {
    if (nearest(nostrils, p, 0.03) > 0.01) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / NOSTRIL_SHADE.depth))
    return 1 - NOSTRIL_SHADE.dark * k * k * (3 - 2 * k)
  }
  const nose = hitSurface(f, hat(MUZZLE_END), hdir([1, 0.2, 0])).p
  return { eyes, nose, mouth: line, carve, inkAt, lineAt, shadeAt }
}

/** the hooves' cleft: a short inked line up the front of each hoof, from the sole to near its top (w as the mouth's) */
const CLEFT = { lo: 0.012, hi: 0.066, w: -0.0026 }

/** Each vertex's offset to the nearest hoof cleft (the inkLine attribute's form), or null away from the hooves. */
function hoofClefts(f: Field) {
  const lines = LEGS.map((k) => {
    const [x, , z] = legPts(k)[2]!
    return [CLEFT.lo, CLEFT.hi].map((y) => hitSurface(f, [x, y, z], [1, 0, 0], 0.2))
  })
  return (p: V3): [number, number, number, number] | null => {
    if (p[1] > HOOF.top + 0.02) return null
    for (const [a, b] of lines) {
      if (Math.hypot(p[0] - a!.p[0], p[2] - a!.p[2]) > 0.06) continue
      const ab = sub(b!.p, a!.p)
      const k = Math.min(1, Math.max(0, dot(sub(p, a!.p), ab) / dot(ab, ab)))
      const n = norm(add(a!.n, b!.n))
      // (past its ends the nearest point is the end: a round cap)
      const t = tangent(sub(add(a!.p, ab, k), p), n)
      return [t[0], t[1], t[2], CLEFT.w]
    }
    return null
  }
}

// ── flaps ───────────────────────────────────────────────────────────────────
const tint = (rgb: Rgb, k: number): Rgb => [rgb[0] * k, rgb[1] * k, rgb[2] * k]
/** the share of sampled flaps kept, per bone (BONES order): a sparse fringe, a little more on the fleece (body, neck)
 * and the tail stub; none on the head (all bare face and rings) */
const FLAP_KEEP = [0.1, 0.08, 0.12, 0, 0, 0.35, 0.03, 0.03, 0.03, 0.03, 0, 0, 0, 0]
/** regions that never get flaps: the bare face, belly, ear cups, rings (horns, collar, cuffs) and hooves */
const NO_FLAPS = new Set<Region>(['blue', 'sky', 'mint', 'lime', 'hoof', ...RINGS, ...COLLAR_BANDS])

function bodyFlaps(
  body: THREE.BufferGeometry,
  tiles: Tiles,
  s: OutlineFlapSettings,
  weights: (p: V3) => Float64Array,
  avoid: { p: V3; r: number }[],
  under: Field,
): Flap[][] {
  const toward = norm([-1, -0.45, 0])
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => Math.hypot(p[0] - a.p[0], p[1] - a.p[1], p[2] - a.p[2]) < a.r)) return null
      const r = regionAt(tiles, p)
      if (NO_FLAPS.has(r)) return null
      const b = dominant(weights(p))
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? PALETTE[r] : null
    },
    (p) => {
      const b = dominant(weights(p))
      if (b === 3 || b === 4) return EARS[b - 3]!.dir
      return b === TAIL_BONE || b >= 6 ? [0, -1, 0] : toward
    },
    23,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    // on the fleece a flap faces the way the smooth barrel under it does, so it shows only on the body's true outline,
    // not on every lump's edge inside it (which read as tiles standing on edge)
    if (b === 0 || b === 1) f.n = gradient(under, ...f.p)
    if (b === 0 && f.n[1] < -0.5) continue
    // the topline keeps only every other one (seen edge-on there, a full fringe read as a ragged, shingled back)
    if ((b === 0 || b === 1) && f.n[1] > 0.6 && hash(Math.round(f.p[0] * 997), Math.round(f.p[2] * 997), 0, 11) < 0.5) continue
    if (f.n[1] > 0.6 || b === 3 || b === 4) {
      // the top of the back and the ears: small and nearly flat, so the outline stays soft
      f.scale *= 0.7
      f.lift *= 0.55
    }
    out[b]!.push(f)
  }
  return out
}

/** a tuft on the crown: thin paper strips curling forward out of it between the horns, fanned. Off (rows 0): as cards
 * they read as a spiky crest or a sprout, and a woolly puff of lumps read as a helmet (the crown is bare) */
const TUFT = { rows: 0, perRow: 3 }

function paperCards(f: Field): Flap[][] {
  const out: Flap[][] = BONES.map(() => [])
  const rand = seeded(31)
  const top = hitSurface(f, [0.53, 1.8, 0], [0, -1, 0], 0.8)
  const colors: Region[] = ['teal', 'teal', 'mint']
  for (let r = 0; r < TUFT.rows; r++)
    for (let i = 0; i < TUFT.perRow; i++) {
      const w = (i + 0.5) / TUFT.perRow - 0.5
      out[HEAD_BONE]!.push({
        p: add(add(top.p, top.n, -0.015), [0.02 * r - 0.02, 0, w * 0.045]),
        n: norm([1, 0, w * 1.6]),
        // curling forward over the crown like a short fleecy forelock
        dir: norm([0.7 - 0.2 * r, 1, w * 1.4]),
        lift: 0.04 + rand() * 0.06,
        color: tint(PALETTE[colors[(i + r) % colors.length]!], 0.95 + rand() * 0.1),
        scale: (0.85 + rand() * 0.2) * (1 - Math.abs(w) * 0.4),
      })
    }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Carnero {
  /** the whole body, skinned to BONES; it carries `ink` (the nostrils), `inkLine` (the mouth), `shade` (the ear cups'
   * and nostrils' baked shadow) and `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  flaps: Flap[][]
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
  min[1] = Math.max(min[1]!, -0.04)
  min[2] = Math.max(min[2]!, -0.44)
  max[2] = Math.min(max[2]!, 0.44)
  return { min, max }
}

/** the forehead's tiles prefer the forward plane (see the burro's FACE_SPAN) where it faces forward enough, so the top
 * plane's rows don't wrap its curve in long thin arcs; the belly's and neck's sides the side plane */
const FACE_BIAS = 0.3
const FACE_SPAN: [number, number, number, number] = [-0.09, 0.0, 0.09, 0.14]
const BELLY_BIAS = 0.3
const NECK_BIAS = 0.3
/** Where the surface is lumpy (the fleece) or carved (the brow, the sockets, the mouth), the tiles keep the plane of the
 * smooth surface underneath: planeBias adds this share of (|smooth normal| − |normal|) per axis, so the seams follow the
 * smooth body's few broad curves instead of ringing every lump and ridge with shards. */
const SMOOTH_PLANES = 0.7
/** a tile plane the surface faces less than this never wins by the smooth-plane bias */
const STEEP = 0.6

/** The horns' tile frame (see TileFrame): per vertex (cos a, sin a, s, on) and the tube's direction, for the vertices
 * on a horn (nearer it than the rest of the body). */
function hornFrame(body: Field) {
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  return (p: V3): { frame: [number, number, number, number]; axis: V3 } => {
    for (const h of HORNS) {
      const q = h.part
      if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > HORN_FOOT_FRAME) continue
      const hd = q.dist(...p)
      if (hd > HORN_FOOT_FRAME) continue
      q.info(...p, info)
      // tiles round the tube on the horn itself from the root up (the stem rises straight out of the skull and the
      // elbow into the coil is wide, so the frame's rows stay even); in the fillet, near the skull, the region grid's
      // world tiles, which paint the same first ring there (see paint) and meet the skull's blue in the crease.
      // Vertices near the horn but off the frame keep their length, so the switch lands on the right ring either way.
      const s = info.t * h.len
      const on = hd <= 0.012 && body(...p) > HORN_FRAME_OFF && s >= RING_S0 ? 1 : 0
      let best = 0
      let bd = Infinity
      h.pts.forEach((c, i) => {
        const d = Math.hypot(...sub(c, p))
        if (d < bd) {
          bd = d
          best = i
        }
      })
      const i = Math.min(best, h.pts.length - 2)
      return { frame: [Math.cos(info.a), Math.sin(info.a), s, on], axis: norm(sub(h.pts[i + 1]!, h.pts[i]!)) }
    }
    return { frame: [1, 0, -1, 0], axis: [0, 1, 0] }
  }
}

/** Horn clearance: for each sample along each horn past its root, how far the horn's surface stands off the rest of
 * the body (negative = it cuts in). For checks. */
export function hornClearance(): { u: number; gap: number; part: string; p: V3 }[] {
  const { field } = bodyParts()
  const f = fieldOf(field)
  const out: { u: number; gap: number; part: string; p: V3 }[] = []
  const h = HORNS[0]
  h.pts.forEach((p, i) => {
    const u = i / (h.pts.length - 1)
    if (u < 0.15) return
    let part = ''
    let best = Infinity
    for (const q of field) {
      const d = q.dist(...p)
      if (d < best) {
        best = d
        part = q.name
      }
    }
    out.push({ u, gap: f(...p) - h.radii[i]!, part, p })
  })
  return out
}

/** `simplify`: null keeps the mesher's full grid (?mesh=full). */
export function buildCarnero(eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Carnero {
  const { field, named } = bodyParts()
  const bodyField = fieldOf(field)
  const plain = withHorns(bodyField)
  const byName = (n: string) => named.find((q) => q.name === n)!
  // the barrel and neck under the fleece
  const under = fieldOf([byName('torso'), byName('belly'), byName('neck')])
  const lumpy = [byName('wool'), byName('woolNeck')]
  const onHorn = hornFrame(bodyField)
  const { eyes, nose, mouth, carve, inkAt, lineAt, shadeAt } = face(plain, eyeScale)
  const f = carve(plain)
  const cleftAt = hoofClefts(f)
  const b = bounds(named, 0.04)
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  const weights = skinner(named)
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const bias = new Float32Array(pos.count * 3)
  const frame = new Float32Array(pos.count * 4)
  const axis = new Float32Array(pos.count * 3)
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    ink[i] = inkAt(p)
    inkLine.set(cleftAt(p) ?? lineAt(p), i * 4)
    let sh = shadeAt(p)
    for (const e of EARS) {
      if (Math.hypot(p[0] - e.solid.bc[0], p[1] - e.solid.bc[1], p[2] - e.solid.bc[2]) > e.solid.br) continue
      const k = Math.min(1, Math.max(0, -e.solid.dist(...p) / EAR_CUP_SHADE.depth))
      sh = Math.min(sh, 1 - EAR_CUP_SHADE.dark * k * k * (3 - 2 * k))
    }
    // a soft shadow in the crease where each horn comes out of the skull, so the tube reads as growing out of it
    for (const h of HORNS) {
      if (Math.hypot(p[0] - h.root[0], p[1] - h.root[1], p[2] - h.root[2]) > 0.16) continue
      const crease = Math.max(h.part.dist(...p), bodyField(...p))
      sh = Math.min(sh, 1 - HORN_CREASE.dark * smooth(HORN_CREASE.width, 0, crease))
    }
    shade[i] = sh
    const w = weights(p)
    const hx = hlocal(p)[0]
    const hornish = HORNS.some((h) => h.part.dist(...p) < 0.01)
    bias[i * 3] = hornish ? 0 : FACE_BIAS * w[HEAD_BONE]! * smooth(FACE_SPAN[0], FACE_SPAN[1], hx) * (1 - smooth(FACE_SPAN[2], FACE_SPAN[3], hx)) * smooth(0.4, 0.55, Math.abs(nrm.getX(i)))
    bias[i * 3 + 2] = BELLY_BIAS * w[0]! * smooth(0.46, 0.36, p[1]) + NECK_BIAS * w[1]!
    if (!hornish) {
      // the smooth surface's plane: under the fleece, or the uncarved face
      const wool = Math.min(...lumpy.map((q) => q.dist(...p)))
      const n: V3 = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]
      const ns = wool < 0.03 ? gradient(under, ...p) : gradient(plain, ...p)
      // …but never so far that a plane the surface is steep to wins (its tiles would stretch, and their centres,
      // lifted back onto the surface, land far off it)
      const b0: V3 = [bias[i * 3]!, bias[i * 3 + 1]!, bias[i * 3 + 2]!]
      for (const amount of [SMOOTH_PLANES, SMOOTH_PLANES / 2, SMOOTH_PLANES / 4, 0]) {
        const b = [0, 1, 2].map((k) => b0[k]! + amount * (Math.abs(ns[k]!) - Math.abs(n[k]!)))
        const win = [0, 1, 2].reduce((w, k) => (Math.abs(n[k]!) + b[k]! > Math.abs(n[w]!) + b[w]! ? k : w), 0)
        if (Math.abs(n[win]!) < STEEP && amount > 0) continue
        bias.set(b, i * 3)
        break
      }
    }
    const hf = onHorn(p)
    frame.set(hf.frame, i * 4)
    axis.set(hf.axis, i * 3)
    const line = inkLine.subarray(i * 4, i * 4 + 3)
    lock[i] = ink[i]! < INK_KEEP || Math.hypot(line[0]!, line[1]!, line[2]!) < INK_KEEP || shade[i]! < 0.999 ? 1 : 0
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  body.setAttribute('tileFrame', new THREE.BufferAttribute(frame, 4))
  body.setAttribute('tileAxis', new THREE.BufferAttribute(axis, 3))
  addSkin(body, weights)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  // how far out along each ear's axis it leaves the skull
  const noEars = fieldOf(field.filter((q) => !q.name.startsWith('ear')))
  const earEmerge = EARS.map((e) => dot(sub(hitSurface(noEars, e.base, e.dir, 0.3).p, e.base), e.dir))
  const tiles = paint(named, b.min, dims, earEmerge, under)
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), { p: nose, r: 0.1 }, ...mouth.map((p) => ({ p, r: 0.04 }))]
  const flaps = bodyFlaps(body, tiles, flapSettings, weights, avoid, under)
  return { body: simplify ? simplifyMesh(body, simplify, lock) : body, tiles, eyes, flaps, cards: paperCards(f) }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface CarneroPose {
  /** whole-body bob and surge (model units), lean (rad, + = front up) and breath (a tiny vertical swell) */
  bob: number
  surge: number
  lean: number
  breath: number
  /** neck raise and head nod (rad, + = up), head turn (+ = toward the carnero's left) */
  neck: number
  nod: number
  headYaw: number
  /** per ear [left, right]: swing back (rad) and droop (rad) */
  earBack: [number, number]
  earDroop: [number, number]
  /** tail: swing to the side (rad) and lift back (rad) */
  tailSwing: number
  tailLift: number
  /** the glare (0 calm … 1): the upper lids come down over the irises' tops, slanted toward the nose (a frown); the
   * stage draws it (see LID_GLARE in ./CarneroStage.tsx) */
  glare: number
  /** per leg FL, FR, BL, BR: hip swing (+ = forward) and knee bend (+ = hoof back) */
  hip: [number, number, number, number]
  knee: [number, number, number, number]
}

export const FROZEN: CarneroPose = {
  bob: 0,
  surge: 0,
  lean: 0,
  breath: 1,
  neck: 0,
  nod: 0,
  headYaw: 0,
  earBack: [0, 0],
  earDroop: [0, 0],
  tailSwing: 0,
  tailLift: 0.05,
  glare: 0,
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
}

/** one stride (s): short brisk steps */
const STRIDE = 0.95
const LEG_PHASE = [0, Math.PI, Math.PI, 0]

export interface CarneroAmount {
  legs: number
  head: number
  ears: number
  tail: number
  bob: number
  rate: number
}

export const CARNERO_AMOUNT: CarneroAmount = { legs: 1, head: 1, ears: 1, tail: 1, bob: 1, rate: 1 }

/** The walk on the spot: diagonal pairs, short brisk steps; the horns are heavy, so the head bobs only a little. */
export function walkPose(t: number, headYaw = 0, a: CarneroAmount = CARNERO_AMOUNT): CarneroPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const hip = LEG_PHASE.map((o) => a.legs * 0.32 * Math.sin(ph + o)) as CarneroPose['hip']
  const knee = LEG_PHASE.map((o) => a.legs * 0.85 * Math.max(0, Math.cos(ph + o)) ** 1.3) as CarneroPose['knee']
  return {
    ...FROZEN,
    bob: -a.bob * 0.012 * (1 - Math.cos(2 * ph)),
    breath: 1 + 0.008 * Math.sin((2 * Math.PI * t) / 3.4),
    neck: a.head * 0.035 * Math.sin(2 * ph + 1.1),
    nod: a.head * 0.06 * Math.sin(2 * ph + 0.3),
    headYaw: headYaw + a.head * 0.05 * Math.sin(ph),
    earBack: [a.ears * 0.15 * Math.sin(2 * ph - 0.6), a.ears * 0.15 * Math.sin(2 * ph - 0.2)],
    earDroop: [0.05 + a.ears * 0.12 * Math.sin(2 * ph - 0.9), 0.05 + a.ears * 0.12 * Math.sin(2 * ph - 0.5)],
    tailSwing: a.tail * 0.35 * Math.sin(ph + 0.9),
    tailLift: 0.08 + a.tail * 0.08 * Math.sin(2 * ph),
    hip,
    knee,
  }
}

/**
 * Standing about: breathing, chewing (a quick small head bob with a sideways grind), the ears flicking, a look
 * round and a tail wag now and then.
 */
export function idlePose(t: number, headYaw = 0, a: CarneroAmount = CARNERO_AMOUNT): CarneroPose {
  const looks: [number, number][] = [
    [0, 0],
    [0.42, 0.06],
    [0.36, -0.1],
    [-0.38, 0.03],
    [-0.1, 0.12],
  ]
  // (short holds: a few frames a quarter second apart show the head move)
  const hold = 1.3
  const i = Math.floor(t / hold)
  const k = Math.min(1, (t - i * hold) / 0.45)
  const ease = k * k * (3 - 2 * k)
  const from = looks[(i + looks.length - 1) % looks.length]!
  const to = looks[i % looks.length]!
  const look = [from[0] + (to[0] - from[0]) * ease, from[1] + (to[1] - from[1]) * ease]
  const flick = (period: number, at: number) => {
    const x = ((t % period) / period - at) * period
    return x > 0 ? Math.exp(-x * 5) * Math.min(1, x * 18) : 0
  }
  // chewing: a few quick bites, then a rest
  const chewOn = smooth(-0.3, 0.1, Math.sin((2 * Math.PI * t) / 4.1))
  const chew = chewOn * Math.sin(2 * Math.PI * 1.9 * t)
  const wg = (t % 3.1) / 3.1
  const wag = Math.sin(wg * Math.PI * 6) * Math.exp(-(((wg - 0.3) / 0.15) ** 2))
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  return {
    ...FROZEN,
    bob: a.bob * -0.005 * (1 - breath),
    breath: 1 + a.bob * 0.012 * breath,
    neck: a.head * (0.03 * breath + 0.4 * look[1]!),
    nod: a.head * (look[1]! + 0.07 * chew),
    headYaw: headYaw + a.head * (look[0]! + 0.05 * chew),
    earBack: [a.ears * 0.6 * flick(1.7, 0.2), a.ears * 0.6 * flick(2.3, 0.6)],
    earDroop: [0.03 + a.ears * (0.08 * Math.sin(t * 0.9) - 0.45 * flick(1.7, 0.2)), 0.03 + a.ears * (0.08 * Math.sin(t * 0.7 + 1) - 0.45 * flick(2.3, 0.6))],
    tailSwing: a.tail * 0.55 * wag,
    tailLift: 0.05 + a.tail * 0.12 * Math.abs(wag),
  }
}

/** keyframes: [time (s), value], eased between */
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

/** the head-butt's loop (s): one charge, the same length as the animation panel's timeline */
const BUTT = 6.6
/** how far apart the front and hind hooves are (the body rocks about whichever pair stays down) */
const FRONT_X = LEG_X.FL
const HIND_X = LEG_X.BL
/** how far it backs off before the charge, and where the lunge lands (past its mark) and it recoils to */
const BACK_OFF = 0.6
const IMPACT = 0.14
const RECOIL = 0.07
/** how far the body travels per step cycle, walking back and galloping: the hip swing × the leg's length (~HIP_Y) × 2,
 * so the hoof on the ground keeps still while the body moves over it */
const BACK_SWING = 0.3
const BACK_LEN = 2 * HIP_Y * BACK_SWING
const GALLOP_SWING = 0.5
const GALLOP_LEN = 2 * HIP_Y * GALLOP_SWING
/** the gallop's legs: the front pair reaches while the hind pair pushes (a bound), each pair a little staggered */
const GALLOP_PHASE = [0, 0.45, Math.PI, Math.PI + 0.45]
/** the charge's key times (s): alert, backed off, pawing, done pawing, gathered, charging, reared, impact, recoiled,
 * walked back to its mark, rest */
const BUTT_KEYS = [0, 0.3, 2.1, 2.45, 2.8, 3.0, 3.7, 3.9, 4.1, 4.5, 5.6, 6.6]

/** 0 → 1 over [a, a + e], back to 0 over [b − e, b] */
const during = (u: number, a: number, b: number, e: number) => smooth(a, a + e, u) * (1 - smooth(b - e, b, u))

/**
 * The ram's charge: it lifts its head at its target (0.3 s), backs off a few steps (–2.1 s), paws the ground twice
 * with a front hoof while its neck goes low and it glares (–2.8 s), sinks onto its hind legs (–3 s), gallops in horns
 * first, speeding up (–3.7 s), rears on the last stride and slams down into the butt (4.1 s), shakes its head on the
 * impact and recoils, walks back to its mark (–5.6 s) and stands, blowing. The steps are driven by how far the body moves, so
 * the hooves don't skate.
 */
export function buttPose(t: number, headYaw = 0, a: CarneroAmount = CARNERO_AMOUNT): CarneroPose {
  const u = (t * a.rate) % BUTT
  const T = (v: number[]) =>
    keyed(
      BUTT_KEYS.map((k, i) => [k, v[i]!] as [number, number]),
      u,
    )
  // where it stands: the charge speeds up all the way into the impact (the rest eases)
  const S0 = -BACK_OFF - 0.03
  const surge =
    u >= 3.0 && u < 4.1
      ? S0 + (IMPACT - S0) * ((u - 3.0) / 1.1) ** 1.6
      : T([0, 0, -BACK_OFF, -BACK_OFF, -BACK_OFF, S0, S0, S0, IMPACT, RECOIL, 0, 0])
  // walking back (off, and to its mark after the recoil): a walk run backwards
  const walk = during(u, 0.3, 2.1, 0.2) + during(u, 4.5, 5.6, 0.2)
  const phW = (2 * Math.PI * surge) / BACK_LEN
  // the gallop
  const gallop = during(u, 3.0, 3.88, 0.15)
  const phG = (2 * Math.PI * (surge - S0)) / GALLOP_LEN
  // pawing: two scrapes of the near front hoof, reaching forward lifted and dragging back down
  const paw = during(u, 2.15, 2.8, 0.1)
  const pp = (2 * Math.PI * (u - 2.15)) / 0.3
  const lean = a.bob * (T([0, 0, -0.02, -0.03, -0.04, 0.06, -0.05, 0.2, -0.09, -0.03, 0, 0]) + gallop * 0.08 * Math.sin(phG))
  // the rear sinks onto the hind legs as it gathers and as it rears; each bound has a moment in the air
  const sink = a.bob * (T([0, 0, 0, 0, 0, -0.03, 0, -0.045, -0.01, 0, 0, 0]) + gallop * 0.03 * (0.5 + 0.5 * Math.cos(phG)))
  // rock about the hooves that stay down: the hind pair while it rears, the front pair while it lunges
  const px = lean > 0 ? HIND_X : FRONT_X
  // the neck goes low as it squares up and stays low through the charge (the head lifts a little in the rear)
  const neck = a.head * T([0, 0.08, -0.08, -0.22, -0.32, -0.36, -0.36, -0.2, -0.4, -0.3, 0, 0])
  // head down and steady through the gallop (a little counter-nod keeps the horns level), a nod with each scrape
  const nod = a.head * (T([0, 0.05, -0.13, -0.25, -0.38, -0.42, -0.42, -0.35, -0.48, -0.38, 0, 0]) - gallop * 0.06 * Math.sin(phG) + paw * 0.05 * Math.sin(pp))
  // the shake after the impact, dying away
  const shake = u > 4.1 ? Math.sin((u - 4.1) * 2 * Math.PI * 4.5) * Math.exp(-(u - 4.1) * 4) : 0
  // blowing after the charge
  const blow = during(u, 4.3, 6.6, 0.4) * Math.sin((2 * Math.PI * (u - 4.3)) / 0.9)
  // the legs in world terms (the hips turn with the body, so its lean is taken back out): the rear and lunge's poses,
  // plus the steps
  const frontHip = a.legs * T([0, 0, 0, 0, 0, 0.05, 0, 0.4, -0.13, -0.05, 0, 0])
  const hindHip = a.legs * T([0, 0, 0, 0, 0, 0.15, 0, 0.3, -0.34, -0.15, 0, 0])
  const frontKnee = a.legs * T([0, 0, 0, 0, 0, 0.1, 0, 0.95, 0.1, 0, 0, 0])
  const hindKnee = a.legs * T([0, 0, 0, 0, 0, 0.25, 0, 0.5, 0.05, 0, 0, 0])
  const hip = [0, 1, 2, 3].map((i) => {
    const front = i < 2
    const w = walk * BACK_SWING * Math.sin(phW + LEG_PHASE[i]!)
    const g = gallop * (front ? GALLOP_SWING : GALLOP_SWING * 0.9) * Math.sin(phG + GALLOP_PHASE[i]!)
    const p = i === 0 ? paw * 0.28 * Math.sin(pp) : 0
    return (front ? frontHip : hindHip) + a.legs * (w + g + p) - lean
  }) as CarneroPose['hip']
  const knee = [0, 1, 2, 3].map((i) => {
    const front = i < 2
    const w = walk * 0.75 * Math.max(0, Math.cos(phW + LEG_PHASE[i]!)) ** 1.3
    const g = gallop * (front ? 1.1 : 0.8) * Math.max(0, Math.cos(phG + GALLOP_PHASE[i]!)) ** 1.3
    const p = i === 0 ? paw * 0.8 * Math.max(0, Math.cos(pp)) ** 1.3 : 0
    return (front ? frontKnee : hindKnee) + a.legs * (w + g + p)
  }) as CarneroPose['knee']
  const ears = a.ears * T([0, -0.1, 0.1, 0.3, 0.45, 0.5, 0.6, 0.4, 0.55, 0.3, 0, 0])
  return {
    ...FROZEN,
    bob: -px * Math.sin(lean) + sink,
    surge: surge + px * (1 - Math.cos(lean)),
    lean,
    breath: 1 + a.bob * 0.02 * blow,
    neck,
    nod,
    headYaw: headYaw + a.head * 0.18 * shake,
    earBack: [ears, ears],
    earDroop: [a.ears * 0.25 * shake, -a.ears * 0.25 * shake],
    tailSwing: a.tail * (0.35 * shake + 0.2 * paw * Math.sin(pp * 0.5)),
    tailLift: 0.05 + a.tail * T([0, 0.05, 0.05, 0.15, 0.2, 0.25, 0.4, 0.3, 0.4, 0.2, 0.05, 0]),
    // glaring (slightly: the lids over the irises' tops) from the moment it has backed off until the shake is over
    glare: T([0, 0, 0.45, 0.8, 0.85, 0.85, 0.85, 0.85, 0.85, 0.6, 0, 0]),
    hip,
    knee,
  }
}

/** the grazing loop (s) */
const EAT = 6.5
/**
 * Kneeling to graze (the neck is too short to reach the grass standing): the body pitches forward about the hind hips
 * (`lean`), the front legs fold under it onto their knees (`kneeF`, the hips swinging a little back while they fold, so
 * the toes clear the ground) and the neck and head reach down. Checked on the baked mesh: the knees rest on the ground,
 * the hooves stay above it (the toes touch it for a moment as the fold starts) and the nose comes down to about
 * (0.63, 0.1), face down and forward (a deeper nod only tucks the muzzle back into the chest), into the grass tuft the
 * stage shows (see GRASS).
 */
const KNEEL = { lean: -0.34, hipF: 0.3, tuck: -0.3, kneeF: 1.9, neck: -0.8, nod: -0.1 }
/** where the grass tuft grows, in rest-pose carnero space, and its height: the muzzle crops its top */
export const GRASS = { x: 0.6, h: 0.15 }

/**
 * Grazing: it lowers its head and kneels onto its front knees (0–1 s), crops the grass with three quick tugs, each
 * tearing a little to one side (–2.9 s), gets up with the mouthful (–3.6 s) and chews it with a sideways grind, ears
 * relaxed, a tail wag near the end (–5.9 s), then stands a moment, every 6.5 s.
 */
export function eatPose(t: number, headYaw = 0, a: CarneroAmount = CARNERO_AMOUNT): CarneroPose {
  const u = (t * a.rate) % EAT
  // the head goes down first and comes up last; the knees fold a little behind it and unfold first
  const down = keyed(
    [
      [0, 0],
      [0.7, 1],
      [3.0, 1],
      [3.6, 0],
    ],
    u,
  )
  const fold = Math.min(1, a.legs) * keyed(
    [
      [0.25, 0],
      [1.0, 1],
      [2.9, 1],
      [3.5, 0],
    ],
    u,
  )
  // the body only lowers once the knees are well folded (so the hooves never go through the ground)
  const lower = fold * fold
  const lean = KNEEL.lean * lower
  const px = HIND_X
  const py = HIP_Y
  // the tugs: a sharp pull up, then easing back down into the grass, three of them
  let tug = 0
  let tear = 0
  ;[1.3, 1.85, 2.4].forEach((at, i) => {
    const x = u - at
    if (x < 0 || x > 0.45) return
    const k = x < 0.08 ? x / 0.08 : Math.exp(-(x - 0.08) * 9)
    tug = Math.max(tug, k)
    tear += k * (i % 2 ? -1 : 1)
  })
  // chewing with the head up: a sideways grind with a small bob, fading in and out
  const chewOn = smooth(3.4, 3.7, u) * (1 - smooth(5.6, 5.9, u))
  const grind = chewOn * Math.sin(2 * Math.PI * 1.8 * (u - 3.4))
  const chewBob = chewOn * Math.abs(Math.sin(2 * Math.PI * 1.8 * (u - 3.4)))
  const wg = smooth(5.0, 5.1, u) * (1 - smooth(5.7, 5.9, u))
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  return {
    ...FROZEN,
    // the body pitches about the hind hips, so they (and the hind hooves under them) stay put
    bob: a.bob * -0.005 * (1 - breath) + py - (px * Math.sin(lean) + py * Math.cos(lean)),
    surge: px - (px * Math.cos(lean) - py * Math.sin(lean)),
    lean,
    breath: 1 + a.bob * 0.01 * breath,
    neck: a.head * (KNEEL.neck * down + 0.1 * tug + 0.02 * chewBob),
    nod: a.head * (KNEEL.nod * down + 0.1 * tug - 0.05 * chewBob + 0.06 * chewOn),
    headYaw: headYaw + a.head * (0.12 * tear + 0.07 * grind),
    // the ears droop, relaxed, while it grazes, and twitch on each tug
    earBack: [a.ears * (0.1 * down + 0.2 * tug), a.ears * (0.1 * down + 0.2 * tug)],
    earDroop: [a.ears * (0.25 * down + 0.08 * grind), a.ears * (0.25 * down - 0.08 * grind)],
    tailSwing: a.tail * 0.5 * wg * Math.sin(2 * Math.PI * 4 * u),
    tailLift: 0.05 + a.tail * 0.1 * wg,
    // the hind legs stay upright under the pitched body; the front ones fold onto their knees
    hip: [
      KNEEL.hipF * lower + KNEEL.tuck * Math.sin(Math.PI * fold),
      KNEEL.hipF * lower + KNEEL.tuck * Math.sin(Math.PI * fold),
      -lean,
      -lean,
    ],
    knee: [KNEEL.kneeF * fold, KNEEL.kneeF * fold, 0, 0],
  }
}

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: CarneroPose) {
  const [root, neck, head, earL, earR, tail] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  root.position.set(pose.surge, pose.bob, 0)
  root.rotation.set(0, 0, pose.lean)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  neck.rotation.set(0, 0, pose.neck)
  head.rotation.set(0, -pose.headYaw, pose.nod, 'YZX')
  // the ears point out sideways: + about x droops the left (+z) one, − the right one; − about y swings the left one
  // back, + the right one
  earL.rotation.set(pose.earDroop[0], -pose.earBack[0], 0)
  earR.rotation.set(-pose.earDroop[1], pose.earBack[1], 0)
  tail.rotation.set(pose.tailSwing, 0, -pose.tailLift)
  for (let i = 0; i < 4; i++) {
    bones[6 + i]!.rotation.set(0, 0, pose.hip[i]!)
    bones[10 + i]!.rotation.set(0, 0, -pose.knee[i]!)
  }
}

/** for the builder's checks (scratch scripts) */
export const _debug = { bodyParts, withHorns, HORNS, EARS, hornRegion }
