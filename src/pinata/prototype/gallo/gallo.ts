// PROTOTYPE — el gallo, the piñata rooster, built procedurally once, standing, then posed by bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): an egg body tilted nose-up (a full round breast high in
//             front, the belly lowest over the legs, a slimmer lifted rump), a hackle cape over the shoulders, a neck
//             rising in an S from the front of the body so the big toy head sits over the breast, a comb blade with six
//             tapered points from the beak's root back over the crown, two broad teardrop wattles under a short conical
//             beak, folded wing plates (tapering back to a point) on the flanks, a sickle tail (per side two big arching
//             sickles and four smaller nested ones, each a flat strap with real thickness, all growing out of the rump
//             as one plume) and two sturdy legs (a feathered thigh blended into the body, a bare scaly shank with a
//             spur, three toes forward and one back, soles cut flat on y = 0). Eye sockets and the beak's split (a
//             hairline slit right through the beak, the upper and lower mandible's parting) are carved into it; a dark
//             sheet in the beak's middle (the mouth's lining) is merged in, so the opened beak shows a dark mouth.
//             Gallo space: +x forward (beak), +y up (the ground is y = 0), +z the gallo's left.
//             The mesher's even grid is then thinned (../paper/simplify.ts), the inked beak pinned at full resolution.
//   regions — a 3D grid of band regions painted per part (teal-black body, a hackle stepped gold → orange → vermilion
//             from the head down, an orange saddle over the back and hips, maroon wing plates with a turquoise bar,
//             sickles banded teal → deep blue → magenta along their own length, a red comb, face and wattles);
//             ../paper/tileMaterial.ts lays paper tiles over it, one region per tile. The beak, legs, spurs and claws
//             stay bare; the beak's horn, its slit and the cream ear lobes are ink (smooth edges), and baked shade
//             darkens the seams where one sickle lies over another.
//   skin    — body vertices are weighted to 16 bones (root, body, two neck bones, head, jaw, two wings, tail, a thigh,
//             shank and foot per leg, and the wattles) by how near they are to each group of parts; only the nearest
//             leg counts, so no web grows between the legs; the jaw takes the lower mandible, split from the head
//             exactly along the beak's slit, and the wattles' tops; the wattles hang from their own bone.
//   pose    — the legs are posed by two-bone IK from foot targets on the ground, so planted feet stay put.
//   flaps   — tile-sized paper sheets at the silhouette only (../paper/flaps.ts outline mode), and only on the hackle,
//             the saddle and the tail's root (the coverts).
import * as THREE from 'three'
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'

/** Paper tile size — the fox's paper (the gallo is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size: the comb's points and the sickles are 3–4 cells thick at this size, and the beak's closed slit
 * stays a thin line. */
const MESH_H = 0.008
/** The body's simplification (the burro's): the surface moves at most 0.002, the normals weigh 8. */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.002, weights: { normal: 8, planeBias: 4, shade: 6 } }
/** Vertices this close to ink (the beak and its slit, the ear lobes) keep the fine mesh's spacing. */
const INK_KEEP = 0.025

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
const dist3 = (x: number, y: number, z: number, c: V3) => Math.hypot(x - c[0], y - c[1], z - c[2])
/** the rotation by `a` (rad) in the xy plane, as ellipsoid axes (x along, y up, z across) */
const tilted = (a: number): [V3, V3, V3] => [
  [Math.cos(a), Math.sin(a), 0],
  [-Math.sin(a), Math.cos(a), 0],
  [0, 0, 1],
]

// ── shape ───────────────────────────────────────────────────────────────────
/** the body: an egg tilted ~26° nose-up (the breast end high, the belly lowest over the legs) */
const BODY_C: V3 = [-0.02, 0.47, 0]
const BODY_TILT = 0.46
const BODY_R: V3 = [0.26, 0.165, 0.2]
const BODY_AX = tilted(BODY_TILT)
/** the full round breast: the egg's big end, high in front just under the neck */
const BREAST_C: V3 = [0.14, 0.53, 0]
const BREAST_R: V3 = [0.17, 0.17, 0.215]
/** the rump: the egg's small end, slimmer and lifted, where the tail springs from it (so the underside rises from the
 * belly toward the tail) */
const RUMP_C: V3 = [-0.2, 0.49, 0]
const RUMP_R: V3 = [0.13, 0.1, 0.13]
const RUMP_TILT = -0.35
const BELLY_C: V3 = [-0.02, 0.33, 0]
const BELLY_R: V3 = [0.1, 0.065, 0.13]
/** the hackle cape: a soft shawl over the shoulders round the neck's base, wide at the front (the collar) */
const CAPE_C: V3 = [0.06, 0.63, 0]
const CAPE_R: V3 = [0.17, 0.09, 0.2]
/** the neck rises from the front top of the body in an S (forward off the breast, up with the nape bowed back, then
 * forward into the back of the head), so the throat under the wattles is hollow and the hackle at the nape convex */
const NECK_PTS: V3[] = [
  [0.08, 0.57, 0],
  [0.135, 0.67, 0],
  [0.145, 0.77, 0],
  [0.2, 0.855, 0],
  [0.27, 0.9, 0],
]
const NECK_R = [0.13, 0.105, 0.09, 0.082, 0.076]

/** the head: a big toy head over the breast */
export const HEAD_C: V3 = [0.31, 0.915, 0]
const HEAD_R: V3 = [0.122, 0.108, 0.1]
/** head-local → gallo space (the head frame is only moved, not turned) */
const hat = (l: V3): V3 => add(HEAD_C, l)
/** the soft throat under the head, where the wattles hang */
const THROAT_C: V3 = [0.32, 0.845, 0]
const THROAT_R: V3 = [0.052, 0.036, 0.05]

/**
 * The beak: one short cone, split into the upper and lower mandible by the slit carved through it (see SLIT), so
 * closed it is a single smooth cone with a hairline; a ridge along its top (the culmen) arches the upper mandible and
 * curves it down over the lower one's tip in a small hook. Points along each, and their radii.
 */
const BEAK: V3[] = [
  [0.39, 0.878, 0],
  [0.44, 0.878, 0],
  [0.486, 0.8785, 0],
  [0.518, 0.879, 0],
]
const BEAK_R = [0.04, 0.026, 0.0135, 0.0045]
const CULMEN: V3[] = [
  [0.4, 0.9, 0],
  [0.455, 0.898, 0],
  [0.5, 0.891, 0],
  [0.527, 0.8835, 0],
  [0.537, 0.8755, 0],
]
const CULMEN_R = [0.024, 0.016, 0.0095, 0.005, 0.0035]
/** the beak is a little narrower than it is tall (a bird's), so head-on it tapers to a point too */
const BEAK_FLAT = 0.74
/** where the beak leaves the face (the bare horn starts past this x) */
const BEAK_FACE_X = 0.433

/**
 * The comb: one fan-shaped blade in the head's middle plane, from over the beak's root back over the crown, its edge
 * six rounded lobes fanning out along the crown's normals, tallest in the middle: [angle over the crown (rad from +x),
 * the lobe's height above the crown]. The blade's base runs on as a low ridge to the front (`from`) and back (`to`).
 */
const COMB_LOBES: [number, number][] = [
  [0.66, 0.052],
  [1.02, 0.082],
  [1.38, 0.1],
  [1.74, 0.102],
  [2.1, 0.086],
  [2.46, 0.062],
]
const COMB = {
  from: 0.42,
  to: 2.86,
  /** a lobe's half-width at its root and at its round tip: broad-based rounded points, not fingers */
  r: [0.036, 0.0105] as [number, number],
  /** the solid blade under the points: how high it stands over the crown in the middle */
  body: 0.04,
  /** half-thickness side to side: a little flared at the root (a small fillet, so it grows out of the skull as a
   * ridge, never as wide as the head), about four mesh cells through the blade's top */
  th: [0.022, 0.016] as [number, number],
}

/** the wattles: two broad soft teardrop lobes hanging close under the lower mandible, side by side (together wider
 * than the beak), flattened side to side */
const WATTLE = { top: [0.418, 0.848, 0.018] as V3, bottom: [0.408, 0.777, 0.034] as V3, r: [0.02, 0.036] as [number, number], flat: 0.7 }

/**
 * The folded wing shields on the flanks: a raised plate lying on the body (a shell WING_T proud of the trunk's
 * surface) cut to a tapered outline in the side plane, round at the shoulder and narrowing back to a point (the folded
 * primaries) toward the tail. [front centre (x, y), its radius, the tip, its radius]
 */
const WING = { a: [0.1, 0.545] as [number, number], ra: 0.082, b: [-0.198, 0.418] as [number, number], rb: 0.022 }
/** how far the wing plate stands proud of the body in its middle and at its outline, how round its rim is, and how
 * far in from its outline it rises to full height (so its edge is a low rounded bevel into the body, a soft shield
 * rather than a card laid on it) */
const WING_T = 0.028
const WING_T_EDGE = 0.012
const WING_ROUND = 0.012
const WING_EDGE = 0.045
/** the turquoise bar across the folded wing: whole tile rows (side-plane rows are TILE_H tall from y = 0), so its
 * edges run straight along the rows instead of stepping */
const WING_BAR: [number, number] = [0.445, 0.495]

/** the rump's plume root (the coverts' mass the sickles grow out of) */
const TAIL_BASE_C: V3 = [-0.25, 0.52, 0]
const TAIL_BASE_R: V3 = [0.1, 0.08, 0.085]
const TAIL_BASE_TILT = 2.25
export const TAIL_ROOT: V3 = [-0.25, 0.5, 0]
/**
 * The sickles, per side, all springing from the plume's root at TAIL_ROOT and fanned by their starting angle: two big
 * ones rising steepest, arching over and falling behind almost to the thighs' height, then four smaller ones under
 * them, each shorter and lower, nested arches under the big ones' arch in layers, their tips hanging down the back
 * of the tail (the layout of the side-walking photo). Each rises straight, turns over through its middle (`turn` degrees, between `u` [from,
 * to] of its length) and then runs straight again: `a0` its starting angle (deg up from straight back), `len` its
 * length; `off` its root's offset from TAIL_ROOT; `z` how far out from the middle it sits (each lower one a step
 * further out, over the one above) and `spread` how much further out its tip leans (the falls splay, so from behind
 * the tips fan out instead of hanging side by side); `w` its widest half-width; `bands`
 * where along it (0 … 1) the teal turns blue and the blue magenta.
 */
interface Sickle {
  a0: number
  turn: number
  u: [number, number]
  len: number
  off: [number, number]
  z: number
  spread: number
  w: number
  bands: [number, number]
}
const SICKLES: Sickle[] = [
  // the two big sickles: rising steep, arching over and falling back and down behind the tail, the inner one shorter,
  // so their tips land apart (tail-sickles-legs.jpg); teal at the root, deep blue through the arch, magenta at the tip
  { a0: 62, turn: 140, u: [0.2, 0.62], len: 1.1, off: [0, 0], z: 0.024, spread: 0.11, w: 0.038, bands: [0.4, 0.87] },
  { a0: 56, turn: 136, u: [0.18, 0.64], len: 0.78, off: [-0.012, -0.012], z: 0.05, spread: 0.13, w: 0.036, bands: [0.38, 0.84] },
  // the smaller ones, nested arches under them, each starting flatter, shorter and lower, so their tips step down a
  // diagonal toward the rump (the upper ones further back and higher: the photo's layered coverts); alternately teal
  // and deep blue with a short magenta tip, so neighbours read as separate feathers
  { a0: 52, turn: 124, u: [0.14, 0.8], len: 0.56, off: [-0.012, -0.03], z: 0.068, spread: 0.12, w: 0.04, bands: [0.83, 0.83] },
  { a0: 40, turn: 116, u: [0.12, 0.8], len: 0.46, off: [-0.014, -0.044], z: 0.084, spread: 0.09, w: 0.04, bands: [0.3, 0.82] },
  { a0: 26, turn: 104, u: [0.1, 0.8], len: 0.38, off: [-0.016, -0.058], z: 0.1, spread: 0.07, w: 0.038, bands: [0.8, 0.8] },
  { a0: 12, turn: 90, u: [0.08, 0.8], len: 0.3, off: [-0.018, -0.072], z: 0.114, spread: 0.055, w: 0.036, bands: [0.34, 0.78] },
]
/** points along a sickle's curve in the side plane (x, y), root to tip, and its heading there (rad, 0 = straight
 * back, + = up) */
function sicklePath(s: Sickle, n: number): { pts: [number, number][]; heading: number[] } {
  let x = TAIL_ROOT[0] + s.off[0]
  let y = TAIL_ROOT[1] + s.off[1]
  const pts: [number, number][] = [[x, y]]
  const heading: number[] = [(s.a0 * Math.PI) / 180]
  for (let i = 1; i <= n; i++) {
    const a = ((s.a0 - s.turn * smooth(s.u[0], s.u[1], (i - 0.5) / n)) * Math.PI) / 180
    x -= (Math.cos(a) * s.len) / n
    y += (Math.sin(a) * s.len) / n
    pts.push([x, y])
    heading.push(a)
  }
  return { pts, heading }
}
/** a sickle's half-width along it (× its widest): a narrower root, full through the arch, then a long taper to a
 * point */
const SICKLE_W: [number, number][] = [
  [0, 0.6],
  [0.12, 1],
  [0.66, 0.94],
  [0.84, 0.66],
  [0.95, 0.3],
  [1, 0.08],
]
/** a sickle's half-thickness: three mesh cells through, so each is a flat strap with body, not a card, yet from behind
 * a thin blade; its edges are rounded by only SICKLE_EDGE, so from behind it shows a flat-cut edge, not a round tube */
const SICKLE_TH = 0.012
const SICKLE_EDGE = 0.006
/** how far each sickle's flat faces turn to face out and up/back (rad): a little from the root, more as it falls, so
 * the two sides stand like a tent and from behind each shows a slanted strip of face, not a round tube's end */
const SICKLE_LEAN: [number, number] = [0.28, 0.5]

/** the legs: hip (the knee hidden in the body) → hock (the drumstick, feathered) → ankle (the bare shank) */
export const HIP: [number, number] = [0.02, 0.38]
export const HOCK: [number, number] = [-0.05, 0.215]
export const ANKLE: [number, number] = [0.02, 0.045]
/** how far out from the middle each leg's hip, hock and ankle sit: the drumsticks taper in to the hocks */
const LEG_Z = { hip: 0.1, hock: 0.08, ankle: 0.082 }
/** the drumstick's radius at the hip and the hock, the shank's at the hock and the ankle */
const THIGH_R: [number, number, number] = [0.062, 0.066, 0.026]
const SHANK_R: [number, number] = [0.03, 0.027]
/** toes: [direction angle (rad, 0 = forward, + = outward), length]; three forward, one back */
const TOES: [number, number][] = [
  [0, 0.15],
  [0.5, 0.118],
  [-0.5, 0.118],
  [Math.PI, 0.1],
]
const TOE_R: [number, number] = [0.021, 0.016]
/** the legs are joined to each other with only a hair of blend (the fox's), then that union onto the body */
const LEG_UNION_K = 0.008
const LEG_K = 0.045

function bodyParts(): Part[] {
  const parts: Part[] = []
  parts.push(ellipsoid('torso', BODY_C, BODY_R, 0, BODY_AX))
  parts.push(ellipsoid('breast', BREAST_C, BREAST_R, 0.1))
  parts.push(ellipsoid('rump', RUMP_C, RUMP_R, 0.09, tilted(RUMP_TILT)))
  // the belly's fluff, low and wide between the thighs, so head-on it overhangs them
  parts.push(ellipsoid('belly', BELLY_C, BELLY_R, 0.08))
  // the wings lie on the trunk (before the cape and the neck, which blend over their shoulders)
  const trunk = fieldOf([...parts])
  for (const side of [1, -1] as const) parts.push(wingPart(side, trunk))
  parts.push(ellipsoid('cape', CAPE_C, CAPE_R, 0.08, tilted(-0.15)))
  parts.push(ellipsoid('tailBase', TAIL_BASE_C, TAIL_BASE_R, 0.07, tilted(TAIL_BASE_TILT)))
  parts.push(tube('neck', NECK_PTS, NECK_R, 0.08))
  parts.push(ellipsoid('head', HEAD_C, HEAD_R, 0.07))
  parts.push(ellipsoid('throat', THROAT_C, THROAT_R, 0.05))
  const beakMid: V3 = [0.45, 0.88, 0]
  parts.push(squashed(tube('beak', BEAK, BEAK_R, 0.024), beakMid, [0, 0, 1], BEAK_FLAT))
  parts.push(squashed(tube('culmen', CULMEN, CULMEN_R, 0.012), beakMid, [0, 0, 1], BEAK_FLAT))
  // the wattles: teardrops, a narrow top blended into the throat and a full round bottom
  for (const side of [1, -1]) {
    const top: V3 = [WATTLE.top[0], WATTLE.top[1], WATTLE.top[2] * side]
    const bottom: V3 = [WATTLE.bottom[0], WATTLE.bottom[1], WATTLE.bottom[2] * side]
    parts.push(squashed(tube('wattle', [top, bottom], WATTLE.r, 0.012), add(top, sub(bottom, top), 0.5), [0, 0, 1], WATTLE.flat))
  }
  parts.push(combPart())
  return parts
}

/** 2D distance to a capsule tapering from radius ra at a to rb at b (exact) */
function taperedCapsule(x: number, y: number, a: [number, number], b: [number, number], ra: number, rb: number) {
  const px = x - a[0]
  const py = y - a[1]
  const bx = b[0] - a[0]
  const by = b[1] - a[1]
  const h = bx * bx + by * by
  const qx = Math.abs(px * by - py * bx) / h
  const qy = (px * bx + py * by) / h
  const e = ra - rb
  const cx = Math.sqrt(h - e * e)
  const k = cx * qy - e * qx
  if (k < 0) return Math.sqrt(h * (qx * qx + qy * qy)) - ra
  if (k > cx) return Math.sqrt(h * (qx * qx + (qy - 1) * (qy - 1))) - rb
  return cx * qx + e * qy - ra
}

/**
 * A folded wing (side +1 = left): a plate WING_T thick lying on the trunk `base` (a shell between just under its
 * surface and WING_T over it), cut to WING's tapered outline as seen from the side, with rounded rims.
 */
function wingPart(side: 1 | -1, base: Field): Part {
  const r = WING_ROUND
  const smax = (a: number, b: number) => -smin(-a, -b, r)
  const dist = (x: number, y: number, z: number) => {
    if (z * side < 0.04) return 1
    const b = base(x, y, z)
    const out = taperedCapsule(x, y, WING.a, WING.b, WING.ra, WING.rb)
    // full height inside, falling to nearly flush at the outline
    const t = WING_T_EDGE + (WING_T - WING_T_EDGE) * smooth(0, WING_EDGE, -out)
    const shell = Math.max(b - t, -b - 0.03)
    return smax(smax(shell, out), 0.06 - z * side)
  }
  const c: V3 = [(WING.a[0] + WING.b[0]) / 2, (WING.a[1] + WING.b[1]) / 2, 0.17 * side]
  return {
    name: side === 1 ? 'wingL' : 'wingR',
    k: 0.01,
    bc: c,
    br: 0.26,
    dist,
    info(x, y, z, out) {
      out.t = 0
      out.a = 0
      out.r = dist(x, y, z)
    },
  }
}

/** a point on the crown (head-local x, y) at angle `a` over it, `lift` out from it, and the crown's outward normal there */
const crownAt = (a: number, lift: number): { p: [number, number]; n: [number, number] } => {
  const n = norm([Math.cos(a) / HEAD_R[0], Math.sin(a) / HEAD_R[1], 0])
  return { p: [HEAD_R[0] * Math.cos(a) + n[0] * lift, HEAD_R[1] * Math.sin(a) + n[1] * lift], n: [n[0], n[1]] }
}

/**
 * The comb (see COMB): a 2D shape in the head's middle plane — a capsule per lobe from under the crown out along its
 * normal, tapering to a round tip, plus a low base ridge along the crown, all blended so the notches between the lobes
 * are round — extruded side to side with a thickness that flares toward the crown and rounded edges.
 */
function combPart(): Part {
  const caps: { a: [number, number]; b: [number, number]; ra: number; rb: number }[] = []
  for (const [ang, h] of COMB_LOBES) {
    // from the blade's top (so the whole visible point tapers: broad at its foot, round at its tip)
    const root = crownAt(ang, 0.6 * COMB.body * Math.sin(Math.PI * ((ang - COMB.from) / (COMB.to - COMB.from))) ** 0.6 - 0.01)
    const tip = crownAt(ang, h - COMB.r[1])
    caps.push({ a: root.p, b: tip.p, ra: COMB.r[0], rb: COMB.r[1] })
  }
  // the base ridge along the crown, low at both ends
  const N = 10
  for (let i = 0; i < N; i++) {
    const a0 = COMB.from + ((COMB.to - COMB.from) * i) / N
    const a1 = COMB.from + ((COMB.to - COMB.from) * (i + 1)) / N
    // the blade's body: about half as tall as the points in the middle, so the notches are shallow and the whole reads
    // as one fan, low at both ends (over the beak's root and past the back of the head)
    const lift = (u: number) => COMB.body * Math.sin(Math.PI * u) ** 0.6 - 0.02
    caps.push({ a: crownAt(a0, lift(i / N)).p, b: crownAt(a1, lift((i + 1) / N)).p, ra: 0.024, rb: 0.024 })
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
  const dist = (x: number, y: number, z: number) => {
    const lx = x - HEAD_C[0]
    const ly = y - HEAD_C[1]
    // height over the crown (roughly), for the flare
    const h = (Math.hypot(lx / HEAD_R[0], ly / HEAD_R[1]) - 1) * 0.11
    const th = COMB.th[0] + (COMB.th[1] - COMB.th[0]) * smooth(-0.012, 0.035, h)
    // edges rounded by most of the thickness, so head-on the blade ends in a round ridge, not a flat top
    const r = Math.min(0.8 * th, 0.018)
    const a = d2(lx, ly) + r
    const b = Math.abs(z) - th + r
    return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r
  }
  return {
    name: 'comb',
    k: 0.013,
    bc: hat([0, 0.09, 0]),
    br: 0.2,
    dist,
    info(x, y, z, out) {
      out.t = 0
      out.a = 0
      out.r = dist(x, y, z)
    },
  }
}

/**
 * A ribbon: a flat feather along a polyline (after the caballo's hair locks), its flat faces toward ±`normal` (one for
 * all, or one per point, so it can twist). Per sample a
 * half-width `w` across it; its half-thickness is `th` throughout, so even its tip is a round-edged lobe with body.
 * In section a rounded rectangle (flat faces, edges rounded by `edge` ≤ th; a stadium when edge = th). info: `t`
 * along it (0 … 1).
 */
function ribbon(name: string, pts: V3[], w: number[], normal: V3 | V3[], th: number, edge = th): Part {
  const nAt = (i: number): V3 => (Array.isArray(normal[0]) ? (normal as V3[])[i]! : (normal as V3))
  const segs = pts.slice(0, -1).map((a, i) => {
    const b = pts[i + 1]!
    const ab = sub(b, a)
    const len = Math.hypot(...ab)
    // the face's normal over this segment, square to it
    const n = norm(tangent(add(nAt(i), nAt(i + 1)), norm(ab)))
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
    // a flat strap: in section a rounded rectangle (flat faces th apart, its edges rounded by `edge`), so a strap
    // lying over another leaves a clean step at its edge; never narrower than a mesh cell across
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

/** The tail: every sickle, both sides, blended with each other by only a little (so each strap's edge still steps
 * over the one under it) into one plume, blended onto the rump. info: `t` along the nearest sickle, `a` its index in
 * SICKLES. */
const PLUME_K = 0.005
/** how dark a sickle's shadow on the one under it is, and how far (model units) it reaches from its edge */
const SEAM = { dark: 0.42, reach: 0.026 }
function plumePart(): Part & { seam: (p: V3) => number } {
  const locks: { part: Part; i: number; side: number }[] = []
  SICKLES.forEach((s, i) => {
    const { pts: flat, heading } = sicklePath(s, 24)
    const n = flat.length - 1
    const w = flat.map((_, j) => s.w * lerpTable(SICKLE_W, j / n))
    const full = s.w * lerpTable(SICKLE_W, 0.66)
    for (const side of [1, -1]) {
      const pts = flat.map(([x, y], j) => {
        const u = j / n
        // toward the tip the middle line slides out to the arch's outer edge as the width narrows, so the outer edge
        // runs on straight and the inner one sweeps in to meet it: a pointed tip, not a round cap
        const a = heading[j]!
        const slide = Math.max(0, full - w[j]!) * smooth(0.6, 0.76, u)
        return [x + Math.sin(a) * slide, y + Math.cos(a) * slide, side * (s.z + s.spread * u ** 2.5)] as V3
      })
      // the flat faces turned a little out and up from the root, more as the sickle falls (a tent from behind)
      const normals = heading.map((a, j): V3 => {
        const l = SICKLE_LEAN[0] + (SICKLE_LEAN[1] - SICKLE_LEAN[0]) * smooth(0.25, 1, j / n)
        return [Math.sin(a) * Math.sin(l), Math.cos(a) * Math.sin(l), side * Math.cos(l)]
      })
      locks.push({ part: ribbon(`sickle${i}`, pts, w, normals, SICKLE_TH, SICKLE_EDGE), i, side })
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
    /** the light at a point on the tail (1 = unshaded): darker along the edge of every sickle lying over the one it's
     * on (the next ones out on its side), a soft seam that parts the layered feathers */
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

/** leg sub-parts (PartInfo.a of a leg): the feathered drumstick, the bare shank, the toes, the horn (claws and spur) */
const LEG_SUB = { thigh: 0, shank: 1, toe: 2, horn: 3, tuft: 4 } as const
/** where the drumstick's feathers end (y): on a tile row's edge, so the cuff is one clean line */
const CUFF_Y = 0.2

/**
 * One leg (side +1 = left) as a single part: the feathered drumstick from the hip down and back to the hock, the bare
 * shank forward and down to the ankle, a spur at the back of the shank, and the toes flat on the ground with a claw
 * each. The pieces are blended with each other a little; the sole is cut flat on y = 0.
 */
function legPart(side: 1 | -1): Part {
  const z = LEG_Z.ankle * side
  const hip: V3 = [HIP[0], HIP[1], LEG_Z.hip * side]
  const hock: V3 = [HOCK[0], HOCK[1], LEG_Z.hock * side]
  const ankle: V3 = [ANKLE[0], ANKLE[1], z]
  const pieces: { part: Part; sub: number; k: number }[] = [
    // the drumstick runs a little past the hock, so its feathers hang over the shank's top
    // a drumstick: full a third of the way down, tapering into the hock
    { part: tube('thigh', [hip, add(hip, sub(hock, hip), 0.38), add(hock, sub(hock, hip), 0.08)], THIGH_R, 0), sub: LEG_SUB.thigh, k: 0 },
    { part: tube('shank', [add(hock, [0.004, 0.02, 0]), ankle], SHANK_R, 0), sub: LEG_SUB.shank, k: 0.026 },
  ]
  // the hock's feathers: a short tuft hanging back and down over the top of the shank from behind the hock
  pieces.push({ part: tube('tuft', [add(hock, [-0.006, 0.012, 0]), add(hock, [-0.03, -0.022, 0])], [0.03, 0.012], 0), sub: LEG_SUB.tuft, k: 0.016 })
  // the spur: one sharp horn cone low on the back of the shank, back and a little down
  const spurAt = add(hock, sub(ankle, hock), 0.8)
  pieces.push({ part: tube('spur', [add(spurAt, [-0.012, 0, 0]), add(spurAt, [-0.056, -0.014, 0])], [0.012, 0.0045], 0), sub: LEG_SUB.horn, k: 0.008 })
  const foot: V3 = [ANKLE[0], 0.03, z]
  for (const [a, len] of TOES) {
    const d: V3 = [Math.cos(a), 0, Math.sin(a) * side]
    const back = a > 3
    // the hind toe leaves the back of the foot low and lies flat on the ground behind it
    const from: V3 = back ? [foot[0] - 0.012, 0.02, z] : foot
    const tip: V3 = [foot[0] + d[0] * len, back ? 0.014 : 0.017, z + d[2] * len]
    pieces.push({ part: tube('toe', [from, tip], back ? [0.018, 0.014] : TOE_R, 0), sub: LEG_SUB.toe, k: 0.014 })
    pieces.push({ part: tube('claw', [add(tip, d, 0.008), add(add(tip, d, 0.032), [0, -0.006, 0])], [0.012, 0.0055], 0), sub: LEG_SUB.horn, k: 0.006 })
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
      // flat soles on the ground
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

/** The whole field: the body's parts blended in order, the legs unioned with each other (LEG_UNION_K), then that
 * union blended onto the body (LEG_K). */
function galloField(parts: Part[], legs: Part[]): Field {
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
  'gold',
  'orange',
  'vermilion',
  'saddle',
  'wing',
  'bar',
  'teal',
  'blue',
  'magenta',
  'red',
  'lobe',
  'beak',
  'leg',
  'horn',
] as const
export type Region = (typeof REGIONS)[number]
export const PALETTE: Record<Region, Rgb> = {
  body: [0x1f, 0x4f, 0x5c],
  belly: [0x2f, 0x7a, 0x7e],
  gold: [0xf4, 0xb4, 0x1a],
  orange: [0xf0, 0x7c, 0x1e],
  vermilion: [0xe8, 0x43, 0x1f],
  saddle: [0xf0, 0x7c, 0x1e],
  wing: [0xb3, 0x26, 0x3a],
  bar: [0x2b, 0xb3, 0xb1],
  teal: [0x1f, 0x8a, 0x84],
  blue: [0x27, 0x40, 0x8b],
  magenta: [0xd6, 0x31, 0x7a],
  red: [0xe0, 0x26, 0x2e],
  lobe: [0xf3, 0xea, 0xd7],
  beak: [0xe9, 0xb9, 0x49],
  leg: [0xe8, 0xb9, 0x3a],
  horn: [0xb8, 0x87, 0x2c],
}
/** no paper on the beak, legs, spurs and claws */
export const BARE_REGIONS: Region[] = ['beak', 'leg', 'horn']
export const GALLO_PAPER = (): Paper => ({ colors: REGIONS.map((r) => PALETTE[r]), tileW: TILE_W, tileH: TILE_H, vox: VOX })
const HACKLE: Region[] = ['gold', 'orange', 'vermilion']

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** body-local (along the egg's axis, up across it, side), each over the egg's radius */
const bodyLocal = (p: V3): V3 => {
  const q = sub(p, BODY_C)
  return [dot(q, BODY_AX[0]) / BODY_R[0], dot(q, BODY_AX[1]) / BODY_R[1], q[2] / BODY_R[2]]
}
/** the saddle's lowest reach (y): nothing under the rump or the tail's root is orange */
const SADDLE_FLOOR = 0.435
/** the hackle's bands: a distance from the head, stretched back over the shoulders (so the cape flows onto the back)
 * and pushed out at the front (so the breast under the throat stays dark) */
const HACKLE_C: V3 = [0.28, 0.92, 0]
const hackleS = (p: V3) => {
  const dx = p[0] - HACKLE_C[0]
  return Math.hypot(dx < 0 ? dx * 0.74 : dx, p[1] - HACKLE_C[1], p[2] * 0.6) + 0.5 * Math.max(0, p[0] - 0.16) * smooth(0.78, 0.68, p[1])
}
const HACKLE_BANDS: [number, Region][] = [
  [0.215, 'gold'],
  [0.285, 'orange'],
  [0.345, 'vermilion'],
]

/** an ear lobe: its centre on the surface, and its frame there (across, up, out) */
interface Lobe {
  c: V3
  axes: [V3, V3, V3]
}
/** the ear lobe's half-size across and up: a small upright oval, about two tiles */
const LOBE_R: [number, number] = [0.025, 0.019]
/** where the ear lobe sits (head-local): behind and below the eye, by the hackle's edge */
const LOBE_AT: V3 = [0.014, -0.036, 0]

interface PaintCtx {
  /** the eyes' centres */
  eyes: V3[]
}

/** where the bare horn of the beak starts (x): a curved line round the beak's root, further back at the top */
export const beakX = (p: V3) => BEAK_FACE_X + 0.15 * (HEAD_C[1] - 0.03 - p[1]) + 0.7 * Math.max(0, p[1] - HEAD_C[1] + 0.012) + 0.6 * p[2] * p[2]

/** the bare red face (head-local): in front of x = back[0] + back[1]·y + back[2]·y² (a line slanting down and forward
 * behind the eye and the ear lobe), and over the crown (y > crown[0]) sweeping back by crown[1] per unit up, so the
 * whole crown under the comb's rear end is red and the hackle starts below it (no gold notch at the comb's base) */
const FACE = { back: [-0.05, -0.6, -0.8] as [number, number, number], crown: [0.004, 2.6] as [number, number] }

/**
 * Band layout. `jit` is ±half a tile (model units) per region cell, so every boundary steps.
 * Bare and red parts by part; the head's face by head-local position; the hackle by its distance from the head (see
 * hackleS); the back and hips by the egg's own frame; the wings in their own frame; the sickles along their own length
 * (no jitter, so each band crosses a ribbon cleanly).
 */
function regionOf(name: string, info: PartInfo, jit: number, p: V3, ctx: PaintCtx): Region {
  if (name === 'legL' || name === 'legR') {
    if (info.a === LEG_SUB.horn) return 'horn'
    if (info.a === LEG_SUB.tuft) return 'body'
    // the feathers end round the hock on one level, whichever piece is nearest (so no bare sliver runs up the
    // drumstick and no feathered notch cuts into the shank)
    if (info.a === LEG_SUB.toe) return 'leg'
    return p[1] > CUFF_Y ? 'body' : 'leg'
  }
  // the beak's horn a tile inside its ink line (see beakInk), so no bare tile pokes out onto the face
  if (name === 'beak' || name === 'culmen') return p[0] > beakX(p) + 0.035 ? 'beak' : 'red'
  if (name === 'comb' || name === 'wattle') return 'red'
  if (name === 'tail') {
    // each sickle banded along its own length, its own way (so neighbours' band edges don't line up across the tail)
    const s = SICKLES[info.a]!
    const t = info.t
    if (t < 0.06) return p[1] < SADDLE_FLOOR ? 'body' : 'teal'
    return t < s.bands[0] ? 'teal' : t < s.bands[1] ? 'blue' : 'magenta'
  }
  // the wing plates: maroon, one turquoise bar of whole tile rows across them
  if (name === 'wingL' || name === 'wingR') return p[1] > WING_BAR[0] && p[1] < WING_BAR[1] ? 'bar' : 'wing'
  const l = sub(p, HEAD_C)
  if (name === 'head' || name === 'throat' || name === 'lobe') {
    // the bare red face: the whole front of the head, crown and cheeks, back to a line slanting down and forward
    // behind the eye and the ear lobe (so the hackle's gold starts behind the face, as a smooth diagonal), a ring
    // round each eye, and the chin between the wattles
    // (no jitter: the line steps along the tile rows, without islands on either side)
    const faceBack = FACE.back[0] + FACE.back[1] * l[1] + FACE.back[2] * l[1] * l[1] - FACE.crown[1] * Math.max(0, l[1] - FACE.crown[0])
    const nearEye = ctx.eyes.some((c) => Math.hypot(...sub(p, c)) < 0.05)
    if (l[0] > faceBack || nearEye || name === 'lobe' || (name === 'throat' && l[0] > 0.02)) return 'red'
  }
  const s = hackleS(p) + jit * 0.8
  for (const [hi, r] of HACKLE_BANDS) if (s < hi) return r
  // the saddle stays on top, the coverts' teal behind it (no dark gap between the saddle and the tail); under the rump
  // and the tail's root it's the body's dark
  if (name === 'tailBase') return p[1] < SADDLE_FLOOR ? 'body' : info.t + jit * 2 < 0.62 ? 'saddle' : 'teal'
  // the egg's frame: the saddle drapes over the back and hips, and forward over the shoulders under the hackle (so
  // no dark shows between the hackle, the saddle and the wing)
  const b = bodyLocal(p)
  const u = b[0] + jit * 2
  const v = b[1] + jit * 2
  if (p[1] > SADDLE_FLOOR && ((v > 0.3 - 0.35 * Math.max(0, -u) && u < 0.3) || (v > 0.5 && u < 0.9 && Math.abs(p[2]) > 0.08))) return 'saddle'
  // a lighter patch low on the breast and belly, so the dark breast has some form
  const br = sub(p, BREAST_C)
  if (Math.hypot(br[0] / BREAST_R[0] - 0.75, (br[1] / BREAST_R[1] + 0.45) * 0.8, br[2] / BREAST_R[2] / 1.2) + jit * 3 < 0.6) return 'belly'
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
/** root · body (pivoting at the hips) · two neck bones · head · jaw · wings · tail · thigh, shank and foot per leg */
export const BONES = ['root', 'body', 'neck1', 'neck2', 'head', 'jaw', 'wingL', 'wingR', 'tail', 'thighL', 'thighR', 'shankL', 'shankR', 'footL', 'footR', 'wattle'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 3, 4, 1, 1, 1, 1, 1, 9, 10, 11, 12, 5]
/** the body turns about the hips' axis, so pitching it never moves the hips (the legs' IK assumes it) */
const BODY_PIVOT: V3 = [HIP[0], HIP[1], 0]
const NECK1: V3 = [0.11, 0.63, 0]
const NECK2: V3 = [0.19, 0.75, 0]
const HEAD_PIVOT: V3 = [0.27, 0.85, 0]
/** the jaw's hinge: just behind and below the gape's corners, so the lower mandible swings down as a wedge (the gape
 * opens to a V from its corners, the beak stays a cone) and the chin behind it hardly moves */
const JAW_HINGE: V3 = [0.405, 0.866, 0]
const SHOULDER: V3 = [0.1, 0.57, 0.15]
const TAIL_PIVOT: V3 = [-0.22, 0.49, 0]
/** the wattles swing from their tops, under the lower mandible */
const WATTLE_PIVOT: V3 = [0.416, 0.842, 0]
/** each bone's pivot, in rest-pose gallo space */
export const BONE_PIVOT: V3[] = [
  [0, 0, 0],
  BODY_PIVOT,
  NECK1,
  NECK2,
  HEAD_PIVOT,
  JAW_HINGE,
  SHOULDER,
  [SHOULDER[0], SHOULDER[1], -SHOULDER[2]],
  TAIL_PIVOT,
  [HIP[0], HIP[1], LEG_Z.hip],
  [HIP[0], HIP[1], -LEG_Z.hip],
  [HOCK[0], HOCK[1], LEG_Z.hock],
  [HOCK[0], HOCK[1], -LEG_Z.hock],
  [ANKLE[0], ANKLE[1], LEG_Z.ankle],
  [ANKLE[0], ANKLE[1], -LEG_Z.ankle],
  WATTLE_PIVOT,
]
export const BODY_BONE = 1
export const HEAD_BONE = 4
export const JAW_BONE = 5
export const TAIL_BONE = 8
export const WATTLE_BONE = 15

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
  wingL: 3,
  wingR: 4,
  tail: 5,
  legL: 6,
  legR: 7,
}
const GROUPS = 9
/** how quickly a vertex's weight falls off with its distance to a group, past the nearest one */
const SKIN_TAU = 0.03
/** the neck's direction at its middle bone: the neck splits between its two bones across it */
const NECK_DIR = norm(sub(NECK_PTS[2]!, NECK_PTS[1]!))

/** Bone weights (all 16) for a rest-pose point on the body; `jawShare` is how much of the head's weight the jaw takes
 * there (see face), unless the vertex's own share `jaw` is given (not NaN). */
function skinner(parts: Part[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  return (p: V3, jaw: number): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (dist3(...p, q.bc) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    // only the nearer leg counts, so the legs never pull on each other
    if (d[6]! < d[7]!) d[7] = Infinity
    else d[6] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    w[1] = e[0]! / sum
    // the neck splits between its bones across the middle one
    const n2 = smooth(-0.05, 0.05, dot(sub(p, NECK2), NECK_DIR))
    w[2] = (e[1]! / sum) * (1 - n2)
    w[3] = (e[1]! / sum) * n2
    // the head, and the jaw: the lower mandible and the wattles
    const head = e[2]! / sum
    const j = head > 1e-4 ? (Number.isNaN(jaw) ? jawShare(p) : jaw) : 0
    w[4] = head * (1 - j)
    w[5] = head * j
    w[6] = e[3]! / sum
    w[7] = e[4]! / sum
    w[8] = e[5]! / sum
    // the wattles: their tops ride the jaw, the rest swings on their own bone (and whatever of their share reaches
    // over the beak's slit stays on the head, so the upper mandible never follows the jaw)
    const wat = e[8]! / sum
    const hang = smooth(WATTLE.top[1] - 0.012, WATTLE.top[1] - 0.045, p[1])
    const over = smooth(SLIT.y0 - 0.004, SLIT.y0 + 0.004, p[1])
    w[4] += wat * over
    w[5] += wat * (1 - over) * (1 - hang)
    w[15] = wat * (1 - over) * hang
    // each leg: the thigh above the hock, the shank, the foot below the ankle
    for (let s = 0; s < 2; s++) {
      const lw = e[6 + s]! / sum
      if (lw < 1e-6) continue
      const shank = smooth(HOCK[1] + 0.03, HOCK[1] - 0.02, p[1])
      const foot = smooth(ANKLE[1] + 0.02, ANKLE[1] - 0.012, p[1])
      w[9 + s] = lw * (1 - shank)
      w[11 + s] = lw * (shank - foot)
      w[13 + s] = lw * foot
    }
    return w
  }
}

/** The four biggest weights, renormalised, as skinIndex / skinWeight (`weights` of each vertex, by index and place). */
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
/** how deep the eye sits in its socket (the rim stays proud of the surface) */
const EYE_SINK = 0.03
/** the crater's sphere centre sits this far out from the surface (× eye scale) */
const SOCKET_OUT = 0.035
/**
 * The beak's parting: the level plane y = y0 through the beak, from the gape's corners (`back`, at the beak's root, so
 * it never runs on into the face) forward. The beak is meshed whole (closed, it is one smooth cone), then the mesh is
 * cut along this plane (splitBeak): the lower mandible rides the jaw, the upper the head, and closed they meet exactly,
 * so only the ink line (BEAK_LINE_W) draws the gape. The mouth's inside is built on its own (mouthParts).
 */
const SLIT = { y0: 0.88, back: 0.437 }
/** the lower mandible's tip (x): the jaw takes nothing past it, so the upper mandible's hook stays on the head */
const JAW_TIP_X = 0.524
/** the mouth's inside: one dark red (MOUTH_INK's last band), a smooth cavity with no stepped rings */
const MOUTH_DARK = -0.004
/**
 * The face's ink, in order (each over the last, so each band shows where the ink is between its own `below` and the
 * next band's): the ear lobe's cream (a narrow window just over the horn's: the lobe is inked 0.013 inside its oval,
 * rising outside it), then the horn colour over the whole beak from its root line (beakX), so the face's tiles stop on
 * a smooth curve instead of stepping onto the horn; then the mouth's dark red (its inside, and the gape's line).
 */
export const MOUTH_INK: Ink = [
  { below: 0.0125, color: [0xf3, 0xea, 0xd7] },
  { below: 0.012, color: [0xe9, 0xb9, 0x49] },
  { below: 0.0028, color: [0x5a, 0x14, 0x20] },
]
/** the closed beak's line (see tileMaterial's `line`): the amount added to the distance from it, so the dark band is
 * a hairline about 3 mm wide along the parting */
const BEAK_LINE_W = 0.0028 - 0.0016
/** the ear lobe's ink at its oval's edge (the top of MOUTH_INK's cream window, which sits just over the horn's and is
 * so narrow that the ramp out of the horn at the beak's root crosses it in a fraction of a millimetre), and how fast
 * it changes across the edge: slowly, so the whole oval falls in the window and its edge is one smooth ramp */
const LOBE_INK = 0.0125
const LOBE_INK_SLOPE = 0.025
/** how fast the ink rises across the horn's root line (per unit) */
const BEAK_INK_SLOPE = 3

/** The ear lobes: behind and below each eye, near the hackle's edge. */
function earLobes(f: Field): Lobe[] {
  return [1, -1].map((side) => {
    const { p, n } = hitSurface(f, hat(LOBE_AT), [-0.08, -0.06, 0.99 * side])
    const up = norm(tangent([0, 1, 0], n))
    return { c: p, axes: [cross(up, n), up, n] }
  })
}

/** The beak's outline in its parting plane (on the plain field `f`): per x from the gape's corners forward, the
 * half-width there, and the x where the beak ends. */
function beakOutline(f: Field): { side: [number, number][]; tipX: number } {
  const edgeZ = (x: number) => {
    let z = 0.06
    while (z > 0 && f(x, SLIT.y0, z) > 0) z -= 0.0005
    return z
  }
  const side: [number, number][] = []
  for (let x = SLIT.back; x < JAW_TIP_X; x += 0.004) {
    const z = edgeZ(x)
    if (z > 0) side.push([x, z])
  }
  let tipX = side[side.length - 1]![0]
  while (f(tipX, SLIT.y0, 0) < 0) tipX += 0.0005
  return { side, tipX }
}

/** Eyes and the beak's parting, placed on the plain body field `f`; `carve` cuts the eyes' sockets in, `inkAt` and
 * `lineAt` colour the beak, its gape's line and the ear lobes (`beak`: the mandibles' parts). */
function face(f: Field, eyeScale: number, beak: Part[], lobes: Lobe[]) {
  const S = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    // on the sides of the head, turned forward enough that both show from the front
    const { p, n } = hitSurface(f, hat([0.02, 0.025, 0]), [0.46, 0.2, 0.86 * side])
    return { p: add(p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * S), r: 0.078 * S }))
  /** how much of the head's weight at p the jaw takes: all of it under the parting from the gape's corners forward
   * (the lower mandible: a clean step, the mesh is cut there), a ramp behind the corners (where the gape's corners
   * stretch), and the wattles hanging under it; none over the parting (the upper mandible and its hook) */
  const wattleX = WATTLE.top[0]
  const jawShare = (p: V3) => {
    if (Math.abs(p[2]) > 0.09 || p[1] > 0.92 || p[1] < 0.64) return 0
    const below = p[0] >= SLIT.back ? (p[1] < SLIT.y0 ? 1 : 0) : smooth(-0.004, 0.004, SLIT.y0 - p[1])
    const lower = below * smooth(SLIT.back - 0.05, SLIT.back, p[0]) * smooth(JAW_TIP_X + 0.004, JAW_TIP_X - 0.002, p[0])
    // the wattles, under the beak, down from a little below the gape
    const wattles = smooth(wattleX - 0.05, wattleX - 0.02, p[0]) * smooth(SLIT.y0 - 0.012, SLIT.y0 - 0.04, p[1])
    return Math.max(lower, wattles)
  }
  const near = (g: Part, p: V3, m: number) => dist3(...p, g.bc) - g.br < m
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      let d = base(x, y, z)
      for (const s of sockets) d = -smin(-d, dist3(x, y, z, s.c) - s.r, 0.02)
      return d
    }
  /** the horn: under the beak's ink line (0.012) from its root line forward, on the mandibles only; one smooth ramp
   * across the line (a jump between neighbouring vertices would draw it ragged, vertex by vertex) */
  const beakInk = (p: V3) => {
    let d = 1
    for (const b of beak) if (near(b, p, 0.04)) d = Math.min(d, b.dist(...p))
    if (d > 0.03) return 1
    // past the root line (a smooth curve round the root's fillet), and on the beak rather than the face round it
    const out = Math.max(beakX(p) - p[0], d - 0.012)
    return 0.012 + Math.min(0.05, Math.max(-0.0075, BEAK_INK_SLOPE * out))
  }
  /** the ear lobes: cream inside their ovals, the ink rising with the distance across the edge (a smooth oval) */
  const lobeInk = (p: V3) => {
    let ink = 1
    for (const b of lobes) {
      const q = sub(p, b.c)
      if (Math.abs(dot(q, b.axes[2])) > 0.03) continue
      const e = (Math.hypot(dot(q, b.axes[0]) / LOBE_R[0], dot(q, b.axes[1]) / LOBE_R[1]) - 1) * Math.min(...LOBE_R)
      ink = Math.min(ink, Math.max(0.01202, LOBE_INK + LOBE_INK_SLOPE * e))
    }
    return ink
  }
  /** the beak's horn colour and the ear lobes' cream */
  const inkAt = (p: V3) => Math.min(beakInk(p), lobeInk(p))
  /** the gape's line on the plain beak's surface, in the parting plane: from one gape corner along that side to the
   * beak's tip, round it and back along the other side */
  const { side, tipX } = beakOutline(f)
  const line: V3[] = [...side.map(([x, z]): V3 => [x, SLIT.y0, z]), [tipX, SLIT.y0, 0], ...[...side].reverse().map(([x, z]): V3 => [x, SLIT.y0, -z])]
  const lineC: V3 = [(SLIT.back + tipX) / 2, SLIT.y0, 0]
  const lineR = (tipX - SLIT.back) / 2 + 0.05
  /** the offset from p to the nearest point of the gape's line, and the line's width there (see BEAK_LINE_W) */
  const lineAt = (p: V3): [number, number, number, number] => {
    if (dist3(...p, lineC) > lineR) return [0.1, 0, 0, 0]
    let best: [number, number, number, number] = [0.1, 0, 0, 0]
    let bd = Infinity
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i]!
      const ab = sub(line[i + 1]!, a)
      const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
      const off = sub(add(a, ab, k), p)
      const d = dot(off, off)
      if (d >= bd) continue
      bd = d
      // (fading out into the gape's corners)
      const fade = smooth(SLIT.back + 0.012, SLIT.back, a[0] + ab[0] * k)
      best = [off[0], off[1], off[2], BEAK_LINE_W + 0.006 * fade]
    }
    return best
  }
  return { eyes, carve, inkAt, lineAt, jawShare }
}

/**
 * Cuts the mesh along the beak's parting (see SLIT): every triangle of the beak crossing y = y0, from the gape's
 * corners forward, is split there, and each cut edge's new vertex is doubled, one copy for each side. Returns the new
 * geometry and each vertex's side of the cut (+1 the upper copy, −1 the lower, 0 elsewhere).
 */
function splitBeak(geo: THREE.BufferGeometry): { geo: THREE.BufferGeometry; cut: Int8Array } {
  const pos = Array.from(geo.attributes.position!.array as Float32Array)
  const nrm = Array.from(geo.attributes.normal!.array as Float32Array)
  const index = Array.from(geo.index!.array)
  const cut: number[] = new Array(pos.length / 3).fill(0)
  const y = (v: number) => pos[v * 3 + 1]!
  const up = (v: number) => y(v) >= SLIT.y0
  const inBeak = (a: number, b: number, c: number) => {
    const cx = (pos[a * 3]! + pos[b * 3]! + pos[c * 3]!) / 3
    const cz = (pos[a * 3 + 2]! + pos[b * 3 + 2]! + pos[c * 3 + 2]!) / 3
    return cx >= SLIT.back && cx < 0.6 && Math.abs(cz) < 0.06 && Math.abs(y(a) - SLIT.y0) < 0.03
  }
  /** the two copies of the cut edge (a, b)'s new vertex: [upper, lower] */
  const made = new Map<string, [number, number]>()
  const crossing = (a: number, b: number): [number, number] => {
    const key = a < b ? `${a},${b}` : `${b},${a}`
    const had = made.get(key)
    if (had) return had
    const t = (SLIT.y0 - y(a)) / (y(b) - y(a))
    const p = [0, 1, 2].map((j) => pos[a * 3 + j]! + (pos[b * 3 + j]! - pos[a * 3 + j]!) * t)
    const n = norm([0, 1, 2].map((j) => nrm[a * 3 + j]! + (nrm[b * 3 + j]! - nrm[a * 3 + j]!) * t) as V3)
    const pair: [number, number] = [pos.length / 3, pos.length / 3 + 1]
    for (const side of [1, -1]) {
      pos.push(p[0]!, SLIT.y0, p[2]!)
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
    // turn it (keeping its winding) so the vertex alone on its side comes first
    const alone = ups === 1 ? tri.findIndex(up) : tri.findIndex((v) => !up(v))
    const [l, p, q] = [tri[alone]!, tri[(alone + 1) % 3]!, tri[(alone + 2) % 3]!]
    const x = crossing(l, p)
    const z = crossing(l, q)
    // the lone vertex's side takes the copies on its side, the other side the others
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

/** A piece of the mouth's inside, meshed on its own: vertices, normals, triangles, and each vertex's share of the jaw. */
interface MouthPiece {
  pos: number[]
  nrm: number[]
  idx: number[]
  jaw: number[]
}

/**
 * The mouth's inside, hidden in the closed beak and showing only as it opens: the roof (the upper mandible's cut face,
 * on the head) and the floor (the lower's, on the jaw), a dark sheet standing in the beak's middle plane whose rows
 * fan from the head to the jaw (so from the side the open gape is dark, not see-through), and a wall across the back
 * of the mouth, fanning the same way. `side`/`tipX`: the beak's outline in the parting plane (beakOutline).
 */
const MOUTH_SHEET = { x0: 0.428, half: 0.004, cols: 18, rows: 7, gap: 0.0006 }
function mouthParts(side: [number, number][], tipX: number): MouthPiece {
  const m: MouthPiece = { pos: [], nrm: [], idx: [], jaw: [] }
  const vert = (p: V3, n: V3, jaw: number) => {
    m.pos.push(...p)
    m.nrm.push(...n)
    m.jaw.push(jaw)
    return m.jaw.length - 1
  }
  /** a triangle, wound so it faces n */
  const tri = (a: number, b: number, c: number, n: V3) => {
    const P = (i: number): V3 => [m.pos[i * 3]!, m.pos[i * 3 + 1]!, m.pos[i * 3 + 2]!]
    const face = cross(sub(P(b), P(a)), sub(P(c), P(a)))
    if (dot(face, n) >= 0) m.idx.push(a, b, c)
    else m.idx.push(a, c, b)
  }
  /** a grid of rows × cols vertices at(r, c) facing n, each row's jaw share jaw(r) */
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
  // the roof and the floor: the beak's outline in the parting plane, a hair inside the surface
  const outline: [number, number][] = [...side, [tipX - 0.002, 0]]
  for (const [n, jaw] of [
    [[0, -1, 0], 0],
    [[0, 1, 0], 1],
  ] as [V3, number][])
    grid(3, outline.length, (r, c) => [outline[c]![0], SLIT.y0, outline[c]![1] * 0.94 * (1 - r)], n, () => jaw)
  // the dark sheet in the middle, both faces, from inside the gape's corners to just short of the tip (thinning
  // toward it, so closed it stays inside the beak)
  const { cols, rows } = MOUTH_SHEET
  const x1 = tipX - 0.003
  for (const s of [1, -1])
    grid(
      rows,
      cols,
      (r, c) => {
        const x = MOUTH_SHEET.x0 + ((x1 - MOUTH_SHEET.x0) * c) / (cols - 1)
        const half = MOUTH_SHEET.half * Math.min(1, (x1 + 0.002 - x) / 0.02)
        return [x, SLIT.y0 + half * (1 - (2 * r) / (rows - 1)), s * MOUTH_SHEET.gap]
      },
      [0, 0, s],
      (r) => r / (rows - 1),
    )
  // the back wall, across the gape's corners, facing forward
  const zb = side[0]![1] * 0.94
  grid(rows, 9, (r, c) => [SLIT.back + 0.002, SLIT.y0 + MOUTH_SHEET.half * (1 - (2 * r) / (rows - 1)), zb * (c / 4 - 1)], [1, 0, 0], (r) => r / (rows - 1))
  return m
}

/** `geo` with the mouth's inside (mouthParts) merged in, after its own vertices. */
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
/** the share of sampled flaps kept, per bone (BONES order): a sparse fringe on the hackle, the saddle and the tail's
 * root only; none on the head, beak, wings or legs */
const FLAP_KEEP = [0, 0.3, 0.35, 0.3, 0, 0, 0, 0, 0.4, 0, 0, 0, 0, 0, 0, 0]

/**
 * Silhouette flaps over the body, grouped by the bone they ride on, thinned per bone (FLAP_KEEP). Only on the hackle's
 * bands, the saddle, and the coverts at the tail's root; the hackle's hang down and back, the tail's point out along
 * the feathers.
 */
function bodyFlaps(body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[]): Flap[][] {
  const toward = norm([-0.55, -1, 0])
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => dist3(...p, a.p) < a.r)) return null
      const r = regionAt(tiles, p)
      const b = dominant(weights(p))
      // (the saddle's only on top, the tail's only on the coverts' teal round the root: no dark shards dangle)
      const ok = HACKLE.includes(r) || (r === 'saddle' && p[1] > SADDLE_FLOOR + 0.03) || (b === TAIL_BONE && r === 'teal' && dist3(...p, TAIL_ROOT) < 0.2)
      if (!ok) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? PALETTE[r] : null
    },
    (p) => (dominant(weights(p)) === TAIL_BONE ? norm(sub(p, TAIL_ROOT)) : toward),
    23,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    if (f.n[1] > 0.6) {
      // the top of the back: small and nearly flat, so the outline stays smooth
      f.scale *= 0.7
      f.lift *= 0.5
    }
    out[dominant(weights(f.p))]!.push(f)
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Gallo {
  /** the whole body, skinned to BONES; it carries `ink` (the beak, its slit, the ear lobes), `planeBias` and `shade`
   * for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  /** silhouette flaps per bone */
  flaps: Flap[][]
}

function bounds(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  // nothing reaches below the ground or far past the body's sides
  min[1] = Math.max(min[1]!, -0.03)
  min[2] = Math.max(min[2]!, -0.3)
  max[2] = Math.min(max[2]!, 0.3)
  return { min, max }
}

/** how strongly the tail's tiles prefer the side plane, and the wings' (so the shield's bevel keeps one plane's tiles,
 * without shards of the others along its rim) */
const TAIL_BIAS = 0.45
const WING_BIAS = 0.35
const WING_BONES = [6, 7] as const
/**
 * Baked occlusion (the `shade` attribute): the field sampled a few steps out along each vertex's normal; where it is
 * nearer than the step (another surface over this one) the paper darkens. So each sickle casts a soft dark seam on the
 * one it lies over, and the wing's rim and the creases under the body darken a little. [step, weight]; the face,
 * comb, wattles and beak are left out.
 */
const AO_STEPS: [number, number][] = [
  [0.012, 0.5],
  [0.024, 0.3],
  [0.04, 0.2],
]
const AO_K = 0.9
const AO_MIN = 0.45

/** `simplify`: null keeps the mesher's full grid. */
export function buildGallo(eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Gallo {
  const core = bodyParts()
  const plume = plumePart()
  const parts = [...core, plume]
  const legs = [legPart(1), legPart(-1)]
  // the ear lobes, found on the body, then sculpted in as small raised pads
  const lobes = earLobes(galloField(parts, legs))
  for (const l of lobes) parts.push(ellipsoid('lobe', add(l.c, l.axes[2], -0.008), [LOBE_R[0] + 0.004, LOBE_R[1] + 0.004, 0.012], 0.01, l.axes))
  const plain = galloField(parts, legs)
  const { eyes, carve, inkAt, lineAt, jawShare } = face(
    plain,
    eyeScale,
    parts.filter((q) => q.name === 'beak' || q.name === 'culmen'),
    lobes,
  )
  const f = carve(plain)
  const all = [...parts, ...legs]
  const b = bounds(all, 0.03)
  // the beak meshed whole, then cut along its parting; the mouth's inside merged in
  const { geo: whole, cut } = splitBeak(surfaceNets(f, b.min, b.max, MESH_H))
  const { side, tipX } = beakOutline(plain)
  const mouth = mouthParts(side, tipX)
  const body = withMouth(whole, mouth)
  // each vertex's share of the jaw where it's fixed: the cut's copies (the upper on the head, the lower on the jaw) and
  // the mouth's inside; elsewhere (NaN) jawShare's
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
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const mouthIn = i >= cut.length
    // (the mouth's inside all one dark red, and never the gape's line)
    ink[i] = mouthIn ? MOUTH_DARK : inkAt(p)
    inkLine.set(mouthIn ? [0.1, 0, 0, 0] : lineAt(p), i * 4)
    const w = weightsOf(i, p)
    // the sickles keep their tiles on the side plane (z) round their thin edges, so no shards of the other planes
    // fray the edges
    bias[i * 3 + 2] = TAIL_BIAS * w[TAIL_BONE]! + WING_BIAS * (w[WING_BONES[0]]! + w[WING_BONES[1]]!)
    lock[i] = ink[i]! < INK_KEEP ? 1 : 0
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
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), { p: HEAD_C, r: 0.2 }]
  // the flaps are scattered over the full mesh, so they sit the same with or without simplification
  const flaps = bodyFlaps(body, tiles, flapSettings, weights, avoid)
  return { body: simplify ? simplifyMesh(body, simplify, lock) : body, tiles, eyes, flaps }
}

// ── pose ────────────────────────────────────────────────────────────────────
/** A foot's target: the ankle moved (dx, dy) from its rest place, and the toes curled (rad, − = toes down). */
export interface Foot {
  dx: number
  dy: number
  curl: number
}

export interface GalloPose {
  /** the body's lift (model units), roll (rad, + = leans onto its right) and pitch (rad, + = breast up) */
  bob: number
  roll: number
  pitch: number
  /** the chest puffed out (1 = at rest) */
  puff: number
  /** the neck's two bends (rad, + = back) and the head's nod (+ = beak up) and turn (+ = toward the gallo's left) */
  neck: [number, number]
  nod: number
  headYaw: number
  /** the beak open (rad, + = the lower mandible drops) */
  jaw: number
  /** the wattles' swing (rad, + = forward) on top of their hanging (see applyPose) */
  wattle: number
  /** each wing lifted off the flank (rad) [left, right] */
  wing: [number, number]
  /** the tail lifted (rad, + = up) and swung to the side (rad) */
  tail: number
  tailSwing: number
  /** the feet [left, right] */
  feet: [Foot, Foot]
}

const PLANTED: Foot = { dx: 0, dy: 0, curl: 0 }

/** Standing proud: square on its feet, head level. */
export const FROZEN: GalloPose = {
  bob: 0,
  roll: 0,
  pitch: 0,
  puff: 1,
  neck: [0, 0],
  nod: 0,
  headYaw: 0,
  jaw: 0,
  wattle: 0,
  wing: [0, 0],
  tail: 0,
  tailSwing: 0,
  // one foot a little ahead of the other
  feet: [
    { dx: 0.035, dy: 0, curl: 0 },
    { dx: -0.03, dy: 0, curl: 0 },
  ],
}

/** How much of each motion (1 = as designed, 0 = still) and the rate (× the clip's). */
export interface GalloAmount {
  legs: number
  head: number
  wings: number
  tail: number
  bob: number
  rate: number
}

export const GALLO_AMOUNT: GalloAmount = { legs: 1, head: 1, wings: 1, tail: 1, bob: 1, rate: 1 }

/** one full stride (s: a step with each foot), the stride's length, how high a foot lifts, how far its toes curl, and
 * the share of the stride a foot is planted */
const STRIDE = { t: 0.9, len: 0.2, lift: 0.1, curl: 0.75, stance: 0.6 }
/** the head's hold-and-thrust: how far it moves (model units) and the share of each step it holds */
const HEAD_BOB = { reach: 0.06, hold: 0.62 }
/** from neck1's pivot up to the head: a turn of the neck by a moves the head by about −a × this */
const NECK_ARM = Math.hypot(HEAD_PIVOT[0] - NECK1[0], HEAD_PIVOT[1] - NECK1[1])

/** A foot through one stride (u 0 … 1): planted and sliding back under the body, then lifted, toes curled, and swung
 * forward. */
function strideFoot(u: number, a: number): Foot {
  if (u < STRIDE.stance) return { dx: a * STRIDE.len * (0.5 - u / STRIDE.stance), dy: 0, curl: 0 }
  const v = (u - STRIDE.stance) / (1 - STRIDE.stance)
  const s = Math.sin(Math.PI * v)
  return { dx: a * STRIDE.len * (-0.5 + v * v * (3 - 2 * v)), dy: a * STRIDE.lift * s ** 0.8, curl: -a * STRIDE.curl * s ** 1.5 }
}

/**
 * The strut, on the spot: the feet alternate (the planted one slides back under the body while the other lifts with
 * its toes curled and swings forward); the body sways toward the planted foot and dips as the feet pass; the head
 * holds still in space (sliding back over the body, as the ground does under the planted foot) then thrusts forward,
 * once per step; the tail bounces a beat behind.
 */
export function walkPose(t: number, headYaw = 0, a: GalloAmount = GALLO_AMOUNT): GalloPose {
  const u = (((t * a.rate) / STRIDE.t) % 1 + 1) % 1
  const w = (u * 2) % 1
  const hold = w < HEAD_BOB.hold ? 1 - (2 * w) / HEAD_BOB.hold : -1 + 2 * smooth(HEAD_BOB.hold, 1, w)
  const hx = a.head * HEAD_BOB.reach * hold
  // the neck's base turn carries the head; the head turns back as much, so it stays level
  const n1 = -hx / NECK_ARM
  return {
    ...FROZEN,
    bob: -0.01 - a.bob * 0.012 * (0.5 + 0.5 * Math.cos(4 * Math.PI * (u - 0.05))),
    roll: a.bob * 0.035 * Math.sin(2 * Math.PI * u),
    pitch: 0.03,
    neck: [n1, 0],
    nod: -n1 - 0.03,
    headYaw,
    // the wattles lag the thrust (swing back as the head shoots forward), then swing through as it stops
    wattle: a.head * (w < HEAD_BOB.hold ? 0.18 * Math.sin((Math.PI * w) / HEAD_BOB.hold) * Math.exp(-3 * w) : -0.35 * Math.sin((Math.PI * (w - HEAD_BOB.hold)) / (1 - HEAD_BOB.hold))),
    wing: [a.wings * 0.03 * (1 + Math.sin(4 * Math.PI * u)), a.wings * 0.03 * (1 + Math.sin(4 * Math.PI * u))],
    tail: a.tail * 0.06 * Math.sin(4 * Math.PI * u - 1.3),
    tailSwing: a.tail * 0.04 * Math.sin(2 * Math.PI * u - 1),
    feet: [strideFoot(u, a.legs), strideFoot((u + 0.5) % 1, a.legs)],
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

/** Quick darting looks: [yaw, nod] targets the head snaps to and holds (the stage damps toward them). */
const LOOKS: [number, number][] = [
  [0, 0],
  [0.45, 0.05],
  [0.45, -0.12],
  [-0.1, 0.02],
  [-0.5, 0.08],
  [-0.2, -0.05],
  [0.2, 0.12],
]
const LOOK_HOLD = 0.85

/**
 * Standing about: a slow breath (the chest swells), the head darting to a new look and holding, and a wing ruffle
 * every few seconds (both wings lift and shiver, the tail shakes).
 */
export function idlePose(t: number, headYaw = 0, a: GalloAmount = GALLO_AMOUNT): GalloPose {
  const look = LOOKS[Math.floor(t / LOOK_HOLD) % LOOKS.length]!
  const breath = Math.sin((2 * Math.PI * t) / 2.6)
  const rf = t % 4.6
  const ruffle = smooth(3.2, 3.35, rf) * (1 - smooth(3.8, 4.1, rf))
  const shiver = ruffle * Math.sin(2 * Math.PI * 11 * rf)
  return {
    ...FROZEN,
    bob: a.bob * 0.004 * breath,
    puff: 1 + a.bob * 0.012 * breath,
    pitch: 0.02 + a.bob * 0.01 * breath,
    neck: [-0.02 * a.head * breath, 0],
    nod: a.head * look[1],
    headYaw: headYaw + a.head * look[0],
    wing: [a.wings * (0.22 * ruffle + 0.05 * shiver), a.wings * (0.22 * ruffle + 0.05 * shiver)],
    tail: a.tail * (0.02 * breath + 0.06 * shiver),
    tailSwing: a.tail * 0.08 * shiver,
  }
}

/** one peck (s): tip down, three pecks, up, a gulp, and a moment before the next */
export const EAT = 4.4
/** the pecking reach: the body tips forward over its feet, the neck folds down and the head noses down to the ground */
const PECK = { pitch: -0.7, neck: [-0.98, -0.05] as [number, number], nod: 0.62 }
/** how wide the beak opens (rad): for each peck, and the gulp */
const JAW_OPEN = { peck: 0.5, gulp: 0.2 }
/** where the beak meets the ground (x, gallo space): the grain the gallo pecks at */
export const GRAIN_X = 0.48

/**
 * Pecking: the body tips forward and the head goes down to the ground (–0.7 s), the tail rising as the body tips; three
 * quick pecks, each a jab down with the beak opening wide, then snapping shut (–2.1 s); the head comes up (–2.7 s)
 * and tips back to gulp, the beak opening a little (–3.4 s); then it stands a moment.
 */
export function eatPose(t: number, headYaw = 0, a: GalloAmount = GALLO_AMOUNT): GalloPose {
  const u = ((t * a.rate) % EAT + EAT) % EAT
  const down = keyed(
    [
      [0, 0],
      [0.7, 1],
      [2.1, 1],
      [2.7, 0],
    ],
    u,
  )
  // the pecks: the beak opens as the head jabs down, then snaps shut as it pulls back
  let open = 0
  let jab = 0
  for (const at of [0.62, 1.1, 1.58]) {
    const x = u - at
    if (x < 0 || x > 0.42) continue
    open = Math.max(open, x < 0.16 ? smooth(0, 0.16, x) : 1 - smooth(0.2, 0.27, x))
    jab = Math.max(jab, smooth(0.04, 0.2, x) * (1 - smooth(0.24, 0.42, x)))
  }
  // the gulp: head tipped back, the beak opening a little and closing, twice
  const gulpOn = smooth(2.75, 2.9, u) * (1 - smooth(3.35, 3.55, u))
  const gulp = gulpOn * (0.5 - 0.5 * Math.cos(2 * Math.PI * 3.2 * (u - 2.75)))
  const breath = Math.sin((2 * Math.PI * t) / 2.6)
  return {
    ...FROZEN,
    bob: a.bob * 0.003 * breath,
    puff: 1 + a.bob * 0.008 * breath,
    pitch: a.bob * PECK.pitch * down,
    neck: [a.head * (PECK.neck[0] * down - 0.07 * jab), a.head * (PECK.neck[1] * down + 0.08 * gulpOn)],
    nod: a.head * (PECK.nod * down - 0.04 * jab + 0.35 * gulpOn),
    headYaw: headYaw * (1 - down),
    jaw: a.head * (JAW_OPEN.peck * open + JAW_OPEN.gulp * gulp),
    wing: [a.wings * 0.06 * down, a.wings * 0.06 * down],
    tail: a.tail * (0.12 * down + 0.04 * jab),
    // the feet stay planted, the front toes spread a touch as it leans
    feet: [PLANTED, PLANTED],
  }
}

/** one crow (s) */
export const CROW = 4
/**
 * Crowing: it draws a breath (the chest puffs, the wings lift a little), stretches the neck up and back with the beak
 * pointing up, holds the beak wide open for the call (–2.6 s), then settles.
 */
export function crowPose(t: number, headYaw = 0, a: GalloAmount = GALLO_AMOUNT): GalloPose {
  const u = ((t * a.rate) % CROW + CROW) % CROW
  const draw = keyed(
    [
      [0, 0],
      [0.5, 1],
      [2.7, 1],
      [3.3, 0],
    ],
    u,
  )
  const stretch = keyed(
    [
      [0.35, 0],
      [0.85, 1],
      [2.6, 1],
      [3.2, 0],
    ],
    u,
  )
  const open = keyed(
    [
      [0.7, 0],
      [0.95, 1],
      [2.45, 1],
      [2.7, 0],
    ],
    u,
  )
  // the call shakes the head a little
  const call = open * Math.sin(2 * Math.PI * 7 * u)
  return {
    ...FROZEN,
    bob: a.bob * 0.012 * draw,
    puff: 1 + a.bob * 0.05 * draw,
    pitch: a.bob * (0.06 * draw + 0.08 * stretch),
    neck: [a.head * 0.08 * stretch, a.head * -0.2 * stretch],
    nod: a.head * (0.6 * stretch + 0.02 * call),
    headYaw: headYaw * (1 - stretch),
    jaw: a.head * 0.55 * open,
    wing: [a.wings * (0.12 * draw + 0.12 * stretch), a.wings * (0.12 * draw + 0.12 * stretch)],
    tail: a.tail * (0.08 * draw + 0.02 * call),
  }
}

/** rest angles of the drumstick (hip → hock) and the shank (hock → ankle) */
const THIGH_A = Math.atan2(HOCK[1] - HIP[1], HOCK[0] - HIP[0])
const SHANK_A = Math.atan2(ANKLE[1] - HOCK[1], ANKLE[0] - HOCK[0])
const L1 = Math.hypot(HOCK[0] - HIP[0], HOCK[1] - HIP[1])
const L2 = Math.hypot(ANKLE[0] - HOCK[0], ANKLE[1] - HOCK[1])

/** Two-bone IK in the side plane: the drumstick's and shank's angles that put the ankle at (x, y) from the hip at
 * (hx, hy), the hock bending back (a bird's). */
export function legIK(hx: number, hy: number, x: number, y: number): [number, number] {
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

/** how far the wattles may swing from hanging at rest (rad): back, forward */
const WATTLE_SWING: [number, number] = [-0.45, 1.0]

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: GalloPose) {
  const [, body, neck1, neck2, head, jaw, wingL, wingR, tail] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  body.position.set(BODY_PIVOT[0], BODY_PIVOT[1] + pose.bob, 0)
  body.rotation.set(pose.roll, 0, pose.pitch)
  // the chest puffs: the body bone swells, and everything hung on it is scaled back
  body.scale.setScalar(pose.puff)
  const back = 1 / pose.puff
  for (const b of [neck1, wingL, wingR, tail, bones[9]!, bones[10]!]) b.scale.setScalar(back)
  neck1.rotation.set(0, 0, pose.neck[0])
  neck2.rotation.set(0, 0, pose.neck[1])
  head.rotation.set(0, -pose.headYaw, pose.nod, 'YZX')
  // − about z drops the lower mandible
  jaw.rotation.set(0, 0, -pose.jaw)
  // the wattles hang: they turn back against the head's pitch (so they stay about plumb as the head dips or tips up),
  // clamped so they never swing up into the beak or back into the throat
  const pitch = pose.pitch + pose.neck[0] + pose.neck[1] + pose.nod - pose.jaw
  bones[WATTLE_BONE]!.rotation.set(0, 0, Math.min(WATTLE_SWING[1], Math.max(WATTLE_SWING[0], -0.85 * pitch + pose.wattle)))
  // − about x swings the left wing's lower edge out; the right mirrors
  wingL.rotation.set(-pose.wing[0], 0, 0)
  wingR.rotation.set(pose.wing[1], 0, 0)
  // the tail reaches back from its pivot: − about z lifts it
  tail.rotation.set(pose.tailSwing, 0, -pose.tail)
  // the legs: from the hips (which the body's pitch never moves) to the feet's targets, the toes kept level (or curled)
  for (let s = 0; s < 2; s++) {
    const foot = pose.feet[s]!
    const [a1, a2] = legIK(HIP[0], HIP[1] + pose.bob, ANKLE[0] + foot.dx, ANKLE[1] + foot.dy)
    bones[9 + s]!.rotation.set(0, 0, a1 - THIGH_A - pose.pitch)
    bones[11 + s]!.rotation.set(0, 0, a2 - SHANK_A - (a1 - THIGH_A))
    bones[13 + s]!.rotation.set(0, 0, foot.curl - (a2 - SHANK_A))
  }
}
