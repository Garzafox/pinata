// PROTOTYPE — la llama, the classic party piñata as a creature of the piñata garden, built procedurally once, standing,
// then posed by bones. Copied from the burro (../burro/burro.ts) and reshaped.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a compact round woolly barrel, a long thick nearly upright
//             neck (a gentle S at the top) carrying a toy-big head high, a SHORT blunt rounded muzzle with soft cheeks
//             and a small chin, short upright banana ears curving in toward each other at the tips (round, lightly
//             flattened, their fronts cupped), a rounded topknot dome on the crown, four straight sturdy legs ending in
//             two-toed feet (two round toe lobes with a notch between them, soles flat on y = 0) and a short tail
//             carried up over the rump in a round puff, all blended with smooth-min. The saddle blanket (the sarape) is
//             a very slight raised pad sculpted into the back. Eye sockets, the mouth (one closed groove round the lower
//             muzzle under an upper-lip bead, with a thin ink line and the split lip's short inked cleft) and two slanted
//             slit-comma nostrils (thin carved slits under ink lines) are carved into it.
//             Llama space: +x forward (muzzle), +y up (the ground is y = 0), +z the llama's left.
//             The mesher's even grid is then thinned (../paper/simplify.ts), the ink's surroundings pinned.
//   regions — a 3D grid of band regions painted per part (ivory wool, a fawn muzzle and ear tips, pink ear cups, the
//             sarape's bands with its violet border, a turquoise + hot-pink neck ribbon, cocoa toe pads);
//             ../paper/tileMaterial.ts lays paper tiles over it, one region per tile. The toe pads stay bare.
//   skin    — body vertices are weighted to 15 bones (root, a two-bone neck, head, both ears, tail, and an upper and a
//             lower bone per leg) by how near they are to each group of parts; the neck splits between its two bones.
//   flaps   — tile-sized paper sheets at the silhouette only (../paper/flaps.ts outline mode), a little denser on the
//             woolly body, neck and tail, plus fixed paper cards: the topknot's woolly tuft, Andean tassels on the ears, a tassel
//             at each of the sarape's four corners and the tail's puff.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps, seeded } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (the llama is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size. */
const MESH_H = 0.011
/** The body's simplification: the surface moves at most 0.006, the normals weighed 3.5 (the guide's setting since
 * the cerdo and the carnero; the burro's 0.002 / 8 kept far more than a piñata needs), the tile planes' bias so band
 * edges keep their plane, and the slit's depth ink and the baked shade so the open mouth and the ear cups keep their
 * colour (see LINE_KEEP): 97k → 41.5k → 14.7k triangles, pixel-diffed against ?mesh=full (only tile edges shift). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.006, weights: { normal: 3.5, planeBias: 4, ink: 3, shade: 2 } }
/** The bake's arguments, kept here (plain data) so the model and the stage agree: the eye's scale (the sockets grow
 * with it) and the silhouette flaps — square, tile-sized paper flaps at the silhouette only (the burro's): a sparse,
 * aligned fringe. */
export const EYE_SCALE = 1.34
export const LLAMA_OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}
/** Vertices this close to an ink line (the mouth's, the cleft's, the nostrils') keep the fine mesh's spacing: a thin
 * line needs the surface right under it. The broad ink (the slit's walls by depth) and the baked shade are weighed in
 * the simplifier instead (MESH_SIMPLIFY): locked, they kept thousands of triangles for nothing. */
const LINE_KEEP = 0.012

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
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)
const lerpTable = (tab: [number, number][], t: number) => {
  for (let i = 1; i < tab.length; i++) {
    const [t1, v1] = tab[i]!
    const [t0, v0] = tab[i - 1]!
    if (t <= t1) return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0)
  }
  return tab[tab.length - 1]![1]
}

// ── shape ───────────────────────────────────────────────────────────────────
/** the barrel: a round capsule, chest → rump (the chest a touch slimmer, never bigger than the rump), filled out by a
 * belly and a round rump, all widened side to side (BARREL_WIDE) so head-on it's a round woolly barrel */
const CHEST: V3 = [0.25, 0.62, 0]
const RUMP: V3 = [-0.3, 0.62, 0]
const BARREL_R = 0.225
const CHEST_R = 0.214
const BARREL_WIDE = 1.28
/** the neck: long, thick and nearly upright, rising from the front of the chest with a slight forward lean, then
 * easing back at the top (a gentle S) where it runs up under the back of the skull, so the head sits on top of the
 * neck with the jaw overhanging the throat (a head on a neck, not a sock puppet; the user's pick, C4 on branch
 * prototype/llama-heads: the head 0.14 further back and 0.1 higher than the first build, on a longer neck) */
const NECK_PTS: V3[] = [
  [0.22, 0.72, 0],
  [0.249, 0.966, 0],
  [0.243, 1.189, 0],
  [0.19, 1.4, 0],
]
/** thick, fullest at the base so it flows into the chest, and a little wider side to side than front to back (so
 * head-on it isn't a thin stalk under the head) */
const NECK_R = [0.19, 0.148, 0.132, 0.124]
const NECK_WIDE = 1.15

/** The head's frame: its centre (the cranium) and pitch (+ = muzzle up); the short muzzle points forward, a little down. */
export const HEAD_C: V3 = [0.32, 1.58, 0]
const HEAD_PITCH = -0.2
/** the whole head is drawn this much bigger than its head-local numbers: toy-like */
const HEAD_K = 1.27
/** the skull's height (the cranium, the topknot's dome and tuft, the ears' roots) × this: a low, flat llama skull */
const SKULL = 0.56
const HC = Math.cos(HEAD_PITCH)
const HS = Math.sin(HEAD_PITCH)
/** head-local (x forward along the muzzle, y up, z left) → llama space */
const hdir = (l: V3): V3 => [l[0] * HC - l[1] * HS, l[0] * HS + l[1] * HC, l[2]]
const hat = (l: V3): V3 => add(HEAD_C, hdir(l), HEAD_K)
const hr = (r: V3): V3 => mul(r, HEAD_K)
/** llama space → head-local */
const hlocal = (p: V3): V3 => {
  const q = mul(sub(p, HEAD_C), 1 / HEAD_K)
  return [q[0] * HC + q[1] * HS, -q[0] * HS + q[1] * HC, q[2]]
}
const HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
/** the head's forward (the muzzle's direction), rest pose */
export const HEAD_FWD = HEAD_AXES[0]
/** the blunt muzzle (head-local): a softly tapered rounded box, short (it stands out from the cranium about half as
 * far as the burro's), narrowing toward its blunt front, its top easing down toward the nose; `round` is its corners'
 * radius, `half` its half-width at the back and the front */
const MUZZLE = { x0: 0.0, x1: 0.35, top: 0.012, drop: 0.03, bottom: -0.165, half: [0.094, 0.064] as [number, number], round: 0.062 }
/** the stop's fill between the eyes (head-local centre, radii, blend) */
const STOP = { c: [0.1, 0.035, 0] as V3, r: [0.085, 0.075, 0.1] as V3, k: 0.06 }
/** how softly the muzzle grows out of the face: wide, so there's no ridge or crease round its top and sides */
const MUZZLE_BLEND = 0.13
/** a point in the muzzle's middle, near its front (the mouth's and nostrils' rays start here) */
const MUZZLE_END: V3 = [0.25, -0.075, 0]
/** the topknot: the crown itself, one smooth rounded dome sitting low on the skull and melting into it all round (no
 * waist between the cheeks and the crown, no lumps), a little forward over the brow like bangs; its woolly look comes
 * from its cards (see paperCards), which fluff up and forward past its outline (head-local centre, radii) */
const TOPKNOT_C: V3 = [0.02, 0.1 * SKULL, 0]
const TOPKNOT_R: V3 = [0.15, 0.162 * SKULL, 0.14]
/** how softly the dome melts into the skull */
const TOPKNOT_BLEND = 0.07

/** the tuft's own dome: a low round woolly cushion on the crown between the ears (head-local centre, radii, how softly
 * it melts into the crown), just proud of the skull's outline, so the crown stays round (not a peaked mitre) and the
 * ears' roots and inward curl show beside it; its curled cards (see TUFT_CARDS) cover its top and front */
const TUFT_BALL = { c: [0.01, 0.2 * SKULL, 0] as V3, r: [0.082, 0.065, 0.068] as V3, k: 0.04 }

/** The topknot's dome and its tuft's ball as parts. */
function topknotParts(): Part[] {
  return [
    ellipsoid('topknot', hat(TOPKNOT_C), hr(TOPKNOT_R), TOPKNOT_BLEND, HEAD_AXES),
    ellipsoid('topknot', hat(TUFT_BALL.c), hr(TUFT_BALL.r), TUFT_BALL.k, HEAD_AXES),
  ]
}

/** The muzzle's rounded box as a part (see MUZZLE). */
function muzzlePart(): Part {
  const M = MUZZLE
  const cx = (M.x0 + M.x1) / 2
  const hx = (M.x1 - M.x0) / 2
  const c = hat([cx, (M.top + M.bottom) / 2, 0])
  return {
    name: 'muzzle',
    k: MUZZLE_BLEND,
    bc: c,
    br: Math.hypot(hx, (M.top - M.bottom) / 2, M.half[0]) * HEAD_K + 0.01,
    dist(x, y, z) {
      const l = hlocal([x, y, z])
      const t = Math.min(1, Math.max(0, (l[0] - M.x0) / (M.x1 - M.x0)))
      const hz = M.half[0] + (M.half[1] - M.half[0]) * t
      const top = M.top - M.drop * t
      const qx = Math.abs(l[0] - cx) - hx + M.round
      const qy = Math.abs(l[1] - (top + M.bottom) / 2) - (top - M.bottom) / 2 + M.round
      const qz = Math.abs(l[2]) - hz + M.round
      return (Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - M.round) * HEAD_K
    },
    info(x, y, z, out) {
      const l = hlocal([x, y, z])
      out.t = (l[0] - M.x0) / (M.x1 - M.x0)
      out.a = Math.atan2(l[2], l[1])
      out.r = Math.hypot(l[1], l[2])
    },
  }
}

/** leg keys, and each leg's hip → knee → ankle (left legs at +z) */
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const LEG_X: Record<LegKey, number> = { FL: 0.25, FR: 0.25, BL: -0.28, BR: -0.28 }
const LEG_Z = 0.16
export const HIP_Y = 0.54
export const KNEE_Y = 0.28
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
/** hip → knee → ankle: straight legs */
const legPts = (k: LegKey): V3[] => {
  const x = LEG_X[k]
  const z = LEG_Z * legSide(k)
  return [
    [x, HIP_Y, z],
    [x + 0.006, KNEE_Y, z],
    [x + 0.01, 0.1, z],
  ]
}
/** a sturdy, even taper from the thigh to the ankle (the hind legs a touch thicker at the thigh) */
const legR = (k: LegKey) => (k[0] === 'B' ? [0.108, 0.08, 0.068] : [0.1, 0.077, 0.068])
/** the two-toed foot: two round toe lobes side by side, a little forward of the ankle, with a notch between them
 * (a tiny blend, so the notch stays) */
const TOES = { fwd: 0.04, y: 0.042, dz: 0.034, r: [0.062, 0.044, 0.036] as V3, blend: 0.004, foot: 0.035 }
/** legs are unioned with each other this softly (enough to close slivers, far too little to grow a web between them),
 * and only then blended onto the body with their own fillet */
const LEG_UNION_K = 0.008
const LEG_BLEND = 0.07

/** the ears: short banana ears, round at the root, fullest low, with a soft round tip (about 0.55× the burro's) */
const EAR_LEN = 0.32
const EAR_R: [number, number][] = [
  [0, 0.044],
  [0.2, 0.056],
  [0.45, 0.06],
  [0.7, 0.052],
  [0.88, 0.038],
  [1, 0.022],
]
/** front-to-back thickness as a fraction of the width: round, only a little flattened */
const EAR_FLAT = 0.76
/** the front face's cup (see the burro): a narrower tube just in front of the face, sunk in */
const EAR_CUP = { r: 0.64, depth: 0.6 }
const EAR_CUP_SHADE = { dark: 0.45, depth: 0.03 }
/** how far the cupped face turns outward from straight ahead (rad) */
const EAR_FACE = 0.22
/** how far the ears' tips curl in toward each other (within the ear's own plane): a banana, a parenthesis head-on */
const EAR_CURL = 0.62
/** how softly the ear grows out of the skull */
const EAR_BLEND = 0.05

/** the tail: a short stub up and back off the top of the rump, curling up and forward into a round puff held over it */
export const TAIL_ROOT: V3 = [-0.47, 0.77, 0]
const TAIL_PTS: V3[] = [
  [-0.44, 0.74, 0],
  [-0.465, 0.775, 0],
  [-0.47, 0.81, 0],
]
const TAIL_R = [0.07, 0.068, 0.066]
/** the puff: a round woolly ball seated low on the back of the rump (no stalk showing), a few smaller lumps round it
 * (the front one curling forward over the rump) so it reads as a puff of wool curled over it, not a pompom on a pole */
const PUFF_C: V3 = [-0.45, 0.845, 0]
const PUFF_R: V3 = [0.1, 0.088, 0.09]
const PUFF_LUMPS: [V3, number][] = [
  [[-0.38, 0.86, 0], 0.058],
  [[-0.47, 0.915, 0.035], 0.058],
  [[-0.47, 0.915, -0.035], 0.058],
  [[-0.52, 0.845, 0.045], 0.055],
  [[-0.52, 0.845, -0.045], 0.055],
  [[-0.43, 0.83, 0.07], 0.05],
  [[-0.43, 0.83, -0.07], 0.05],
]
/** how softly the puff melts into the rump (wide: no tight crease where tiles would smear) */
const PUFF_BLEND = 0.075

/** bone pivots */
export const NECK_LOW: V3 = [0.27, 0.82, 0]
export const NECK_HIGH: V3 = [0.248, 1.142, 0]
export const POLL: V3 = [0.24, 1.46, 0]

/** the cup's depth along the ear (0 root … 1 tip): none at the root and the tip */
const earCupEnv = (u: number) => smooth(0.05, 0.3, u) * (1 - smooth(0.74, 0.95, u))

interface Ear {
  part: Part
  /** the ear before its cup is carved (how deep a point sits in the cup), and the cup itself */
  solid: Part
  cup: Part
  base: V3
  /** its first direction (up the ear) */
  dir: V3
  /** its centre line, radii and outward side direction (for the tassel) */
  pts: V3[]
  radii: number[]
  lat: V3
}

/** One ear: a round cone chain curling in at the top (a banana), flattened a little front to back, face cupped. */
function earPart(side: 1 | -1): Ear {
  // on the top corners of the skull, the topknot between them
  const base = hat([-0.07, 0.11 * SKULL, 0.105 * side])
  const d = norm([-0.1, 1, 0.24 * side])
  // the cupped face looks forward, a little outward
  const fv = norm(tangent(norm([Math.cos(EAR_FACE), 0, Math.sin(EAR_FACE) * side]), d))
  // the curl bends within the ear's own plane (never along its thickness), inward
  let lat = norm(cross(d, fv))
  if (lat[2] * side < 0) lat = mul(lat, -1)
  const inward = norm(tangent(mul(lat, -1), fv))
  const n = 10
  const pts: V3[] = [base]
  const radii = [lerpTable(EAR_R, 0)]
  let q = base
  for (let s = 1; s <= n; s++) {
    const u = s / n
    const a = EAR_CURL * smooth(0.2, 1, u)
    q = add(q, norm(add(mul(d, 1 - a), inward, a)), EAR_LEN / n)
    pts.push(q)
    radii.push(lerpTable(EAR_R, u))
  }
  const solid = squashed(tube(side === 1 ? 'earL' : 'earR', pts, radii, EAR_BLEND, fv), base, fv, EAR_FLAT)
  const cupR = radii.map((R) => R * EAR_CUP.r)
  const cupPts = pts.map((p, s): V3 => add(p, fv, radii[s]! * EAR_FLAT + cupR[s]! - radii[s]! * EAR_CUP.depth * earCupEnv(s / n)))
  const cup = tube('cup', cupPts, cupR, 0)
  return { part: { ...solid, dist: (x, y, z) => -smin(-solid.dist(x, y, z), cup.dist(x, y, z), 0.012) }, solid, cup, base, dir: d, pts, radii, lat }
}

export const EARS = [earPart(1), earPart(-1)] as const

/** the notch between the toes: a thin upright lens cut into the foot's front, from the ground up over the toes */
const TOE_NOTCH = { fwd: 0.1, r: [0.06, 0.075, 0.0085] as V3, k: 0.006 }

/** A leg's tube and its foot: two toe lobes and the notch between them. */
function legShapes(k: LegKey) {
  const pts = legPts(k)
  const leg = tube(`leg${k}`, pts, legR(k), LEG_BLEND)
  const [x, , z] = pts[2]!
  const toes = [1, -1].map((s) => ellipsoid('toe', [x + TOES.fwd, TOES.y, z + s * TOES.dz], TOES.r, 0))
  const notch = ellipsoid('notch', [x + TOE_NOTCH.fwd, 0.01, z], TOE_NOTCH.r, 0)
  const foot = (px: number, py: number, pz: number) => smin(toes[0]!.dist(px, py, pz), toes[1]!.dist(px, py, pz), TOES.blend)
  return { pts, leg, foot, notch }
}
const LEG_SHAPES = Object.fromEntries(LEGS.map((k) => [k, legShapes(k)] as const)) as Record<LegKey, ReturnType<typeof legShapes>>

/** Below this the feet are bare cocoa: the toe lobes whole and a little of the ankle. A whole number of tile rows
 * (rows are TILE_H tall from y = 0), and the tiles round it are held to the side planes (see LEG_TOE_BIAS), so the
 * wool's lower edge is one clean row, no tile tips hanging over the cocoa. */
const TOE_TOP = 4 * TILE_H

/** A leg: the straight tapered tube with its two-toed foot blended on (one part, so the union between legs stays tiny). */
function legPart(k: LegKey): Part {
  const { pts, leg, foot, notch } = LEG_SHAPES[k]
  const [x, , z] = pts[2]!
  return {
    ...leg,
    bc: [x, 0.26, z],
    br: 0.34,
    // the toes swell out of the ankle, the notch cut between them, their soles cut flat on the ground with a rounded edge
    dist: (px, py, pz) => smax(smax(smin(leg.dist(px, py, pz), foot(px, py, pz), TOES.foot), -notch.dist(px, py, pz), TOE_NOTCH.k), -py, 0.012),
  }
}

/** The sarape: a woven blanket over the back, draped down both flanks to below mid-barrel, square-ish corners. Its
 * edges (x front and back, y the lower edge on a tile row's boundary), its border's width and its raised pad. */
const SARAPE = { front: 0.15, back: -0.29, bottom: 0.5, border: 0.045, pad: 0.01, soft: 0.016 }
/** The front border along the withers: two whole tiles wide. Over the top of the back its tiles lie on the up-facing
 * plane, whose rows run across the back at constant x (TILE_H apart from x = 0), so its edges are row boundaries there
 * (SARAPE.front is one: 6 rows); down the flanks it's two tile widths (TILE_W columns). `side` tells the flank from
 * the top as the tiles pick their plane (see SARAPE_SEAM: the side plane wins until the back faces up `shift` more). */
const FRONT_BORDER = { top: 2 * TILE_H, side: 2 * TILE_W }
/** The sarape's rows up each flank from its lower edge, in tile rows (TILE_H, counted from y = 0 like the flanks' tiles,
 * so every band edge falls on a row boundary): the violet border, then turquoise, yellow and orange; the hot pink runs
 * on from there up over the top of the back and across the spine. Over the sarape the flank's side-plane rows reach up
 * past the orange (see SARAPE_SEAM), so every band edge is a whole row, the seam where the tiles turn to the top plane
 * lies inside the pink, and from the side the four bands show about equally tall (the pink over the curve of the back
 * about three and a half rows). */
const SARAPE_ROWS: [Region, number][] = [
  ['violet', 2],
  ['turquoise', 3],
  ['yellow', 3],
  ['orange', 3],
]
/** 0 … 1: how much of the sarape's pad lifts the surface at p */
const sarapeMask = (x: number, y: number) =>
  smooth(SARAPE.bottom - SARAPE.soft, SARAPE.bottom + SARAPE.soft, y) *
  smooth(SARAPE.back - SARAPE.soft, SARAPE.back + SARAPE.soft, x) *
  (1 - smooth(SARAPE.front - SARAPE.soft, SARAPE.front + SARAPE.soft, x))

/** A part stretched side to side (z) by k about the midline. */
function widened(part: Part, k: number): Part {
  return { ...part, br: part.br * k, dist: (x, y, z) => part.dist(x, y, z / k), info: (x, y, z, out) => part.info(x, y, z / k, out) }
}

function bodyParts(): Part[] {
  const parts: Part[] = []
  parts.push(widened(tube('torso', [CHEST, RUMP], [CHEST_R, BARREL_R], 0), BARREL_WIDE))
  // the belly rounds the barrel out underneath and at the sides; the rump is as round as the chest
  parts.push(ellipsoid('belly', [-0.02, 0.605, 0], [0.41, 0.205, 0.272 * BARREL_WIDE], 0.1))
  parts.push(ellipsoid('rump', [-0.3, 0.64, 0], [0.22, 0.2, 0.24 * BARREL_WIDE], 0.08))
  parts.push(widened(tube('neck', NECK_PTS, NECK_R, 0.12), NECK_WIDE))
  // the rounded skull, blended wide into the neck's top so the throat and the nape are soft; broad side to side, so
  // head-on the eyes sit in the face, inside its outline
  parts.push(ellipsoid('cranium', HEAD_C, hr([0.17, 0.162 * SKULL, 0.17]), 0.13, HEAD_AXES))
  // soft full cheeks at the back of the jaw
  parts.push(ellipsoid('cheek', hat([0.0, -0.075, 0]), hr([0.14, 0.115, 0.165]), 0.1, HEAD_AXES))
  // the short blunt muzzle; its rounded underside under the mouth is the one soft chin
  parts.push(muzzlePart())
  // a soft fill between and in front of the eyes (the stop), so the face stands flush with the eyes' rims in profile
  // and head-on: the eyes sit in the face, their sockets carved into it
  parts.push(ellipsoid('stop', hat(STOP.c), hr(STOP.r), STOP.k, HEAD_AXES))
  // the topknot's dome on the crown
  parts.push(...topknotParts())
  for (const e of EARS) parts.push(e.part)
  // a soft swell under the tail's root, so it grows out of the rump without a notch
  parts.push(ellipsoid('tailRoot', [-0.45, 0.74, 0], [0.08, 0.075, 0.065], 0.06))
  parts.push(tube('tail', TAIL_PTS, TAIL_R, 0.04))
  const puff = [ellipsoid('puff', PUFF_C, PUFF_R, 0), ...PUFF_LUMPS.map(([c, r]) => ellipsoid('puff', c, [r, r, r], 0))]
  parts.push({ ...puff[0]!, k: PUFF_BLEND, br: puff[0]!.br + 0.08, dist: (x, y, z) => puff.reduce((d, b) => smin(d, b.dist(x, y, z), 0.018), Infinity) })
  for (const k of LEGS) parts.push(legPart(k))
  return parts
}

/** The body's field: everything but the legs blended in order (the sarape's pad raised on the back), the legs unioned
 * with each other (LEG_UNION_K), then blended onto the body with the legs' own fillet. */
function llamaField(parts: Part[]): Field {
  const legs = parts.filter((p) => p.name.startsWith('leg'))
  const body = fieldOf(parts.filter((p) => !p.name.startsWith('leg')))
  return (x, y, z) => {
    let b = body(x, y, z)
    if (y > SARAPE.bottom - SARAPE.soft && x > SARAPE.back - SARAPE.soft && x < SARAPE.front + SARAPE.soft) b -= SARAPE.pad * sarapeMask(x, y)
    let l = Infinity
    for (const p of legs) {
      if (Math.hypot(x - p.bc[0], y - p.bc[1], z - p.bc[2]) - p.br > Math.min(l, b + LEG_BLEND)) continue
      l = smin(l, p.dist(x, y, z), LEG_UNION_K)
    }
    return smin(b, l, LEG_BLEND)
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['wool', 'fawn', 'pink', 'hotpink', 'orange', 'yellow', 'turquoise', 'violet', 'toe'] as const
export type Region = (typeof REGIONS)[number]
export const PALETTE: Record<Region, Rgb> = {
  // a warm, bright ivory wool (creamy even where the tiles' edges darken it), and a soft caramel for the muzzle and the
  // ear tips
  wool: [0xff, 0xf4, 0xdc],
  fawn: [0xd9, 0xa5, 0x72],
  pink: [0xf6, 0x9e, 0xc4],
  hotpink: [0xee, 0x2a, 0x8a],
  orange: [0xfa, 0x84, 0x1c],
  yellow: [0xfb, 0xcc, 0x1e],
  turquoise: [0x1c, 0xbd, 0xbd],
  violet: [0x7e, 0x46, 0xc4],
  toe: [0x4a, 0x2e, 0x22],
}
/** regions without paper (plain colour) */
export const BARE_REGIONS: Region[] = ['toe']
export const LLAMA_PAPER = (tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTE[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})
/** the sarape's bands, and the tassels' colours, in order */
const STRIPES: Region[] = ['hotpink', 'orange', 'yellow', 'turquoise']

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** the neck ribbon: a turquoise ring then a hot-pink one round the base of the neck, each two whole tile rows (rows are
 * TILE_H tall from y = 0; no jitter), so both are clean rings */
const RIBBON: [number, number, number] = [1.05, 1.1, 1.15]
/** the sarape stops this high on the neck's back */
const NECK_SARAPE_TOP = 0.9

/** the fawn mask's edge (head-local): one soft arc, x = x0 + rise·((y − y0) / span)², from the stop in front of the
 * eyes (x ≈ 0.2 level with the muzzle's top, rising steeply above it so the mask never climbs the forehead) back to its
 * furthest point well behind the mouth's corner (x0 at y0), then forward again under the jaw. Curved, so it never lies
 * along a tile plane's seam, and the mouth's corner ends a couple of tiles inside the fawn */
const MASK_ARC = { x0: 0.118, y0: -0.1, span: 0.11, rise: 0.088 }
const maskEdge = (y: number) => MASK_ARC.x0 + MASK_ARC.rise * ((y - MASK_ARC.y0) / MASK_ARC.span) ** 2
const HEAD_PARTS = new Set(['cranium', 'cheek', 'muzzle', 'topknot', 'stop'])
const BODY_PARTS = new Set(['torso', 'belly', 'rump', 'neck', 'tailRoot'])

/** The sarape's region at p (null: not on it): its bands run front to back up each flank by whole tile rows (see
 * SARAPE_ROWS), the hot pink over the top, a violet border round all four edges. No jitter: the rows and the tiles' own
 * steps make the edges. */
function sarapeAt(p: V3, onTop: boolean): Region | null {
  const [x, y] = p
  if (y < SARAPE.bottom || x > SARAPE.front || x < SARAPE.back) return null
  if (x > SARAPE.front - (onTop ? FRONT_BORDER.top : FRONT_BORDER.side) || x < SARAPE.back + SARAPE.border) return 'violet'
  let row = Math.floor((y - SARAPE.bottom) / TILE_H + 1e-6)
  for (const [r, k] of SARAPE_ROWS) {
    if (row < k) return r
    row -= k
  }
  return 'hotpink'
}

/**
 * Band layout. No jitter anywhere: every edge is stepped by the tiles themselves (one region per tile).
 * Body, neck and head are painted by position; ears and legs by their own coordinates.
 */
function regionOf(name: string, info: PartInfo, p: V3, onTop: boolean): Region {
  const [x, y] = p
  if (name.startsWith('leg')) return y < TOE_TOP ? 'toe' : 'wool'
  if (name === 'earL' || name === 'earR') {
    // the fawn tip (no jitter: the tiles step its edge)
    if (info.t > 0.84) return 'fawn'
    // the cup's hollow is pink; the raised rim round it stays ivory (see the burro)
    const R = lerpTable(EAR_R, info.t)
    const e = earCupEnv(info.t)
    const halfWidth = R * Math.sqrt(Math.max(0, 2 * EAR_CUP.r * EAR_CUP.depth * e - (EAR_CUP.depth * e) ** 2))
    if (info.r * Math.cos(info.a) > -0.3 * R && Math.abs(info.r * Math.sin(info.a)) < halfWidth * 0.95) return 'pink'
    return 'wool'
  }
  if (HEAD_PARTS.has(name)) {
    // a fawn face mask on the muzzle, starting in front of and below the eyes, its edge one soft arc (MASK_ARC) down
    // behind the mouth's corner; it never climbs the forehead. No jitter: the tiles' own steps make its edge (jittered,
    // stray fawn tiles sat on the ivory brow)
    const l = hlocal(p)
    return l[0] > maskEdge(l[1]) ? 'fawn' : 'wool'
  }
  if (BODY_PARTS.has(name)) {
    // the neck ribbon: whole rings (only on the neck, well above the back)
    if (x > 0.05 && y >= RIBBON[0] && y < RIBBON[2]) return y < RIBBON[1] ? 'turquoise' : 'hotpink'
    // (the neck leans back over the withers: above them its back is the neck's, never the sarape's)
    const s = y >= SARAPE.bottom && !(name === 'neck' && y > NECK_SARAPE_TOP) ? sarapeAt(p, onTop) : null
    if (s) return s
  }
  return 'wool'
}

/** `f`: the plain body field (whether a point near the sarape's front border lies on the back's top or its flank). */
function paint(parts: Part[], f: Field, min: V3, dims: V3): Tiles {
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
        let onTop = false
        if (p[0] > SARAPE.front - FRONT_BORDER.side - VOX && p[0] < SARAPE.front + VOX && p[1] > SARAPE.bottom) {
          const n = gradient(f, ...p)
          onTop = Math.abs(n[2]) <= Math.abs(n[1]) - SARAPE_SEAM.shift
        }
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(part.name, info, p, onTop))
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
/** the jaw's hinge (head-local): just behind the mouth's corners (x ≈ 0.196), a little above the slit, so the lower
 * lip swings down and a touch back, and the mouth opens wide at the front and hardly at the corners */
const JAW_HINGE: V3 = [0.165, -0.11, 0]
/** The jaw's rest: turned up this far (rad), so the lower lip presses up against the upper one and the slit's gap is
 * shut. Closed, the mouth then reads as the thin line it was before it could open (the user liked the head as it
 * was); the eat clip opens it from here. A touch over 2 × SLIT.h over the hinge's distance to the lips' front (0.089), so no hairline gap shows the maroon. */
const JAW_SHUT = 0.1

/** root · neck (low, high) · head · ears · tail · upper legs (at the hips) · lower legs (at the knees) · jaw */
export const BONES = [
  'root',
  'neckLow',
  'neckHigh',
  'head',
  'earL',
  'earR',
  'tail',
  'upFL',
  'upFR',
  'upBL',
  'upBR',
  'lowFL',
  'lowFR',
  'lowBL',
  'lowBR',
  'jaw',
] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 3, 3, 0, 0, 0, 0, 0, 7, 8, 9, 10, 3]
/** each bone's pivot, in rest-pose llama space */
export const BONE_PIVOT: V3[] = [
  [0, 0, 0],
  NECK_LOW,
  NECK_HIGH,
  POLL,
  EARS[0].base,
  EARS[1].base,
  TAIL_ROOT,
  ...LEGS.map((k) => legPts(k)[0]!),
  ...LEGS.map((k) => legPts(k)[1]!),
  hat(JAW_HINGE),
]
export const HEAD_BONE = 3
export const TAIL_BONE = 6
export const JAW_BONE = 15
const EAR_BONES = [4, 5]

/** skinning groups: parts that move together */
const GROUP_OF: Record<string, number> = {
  torso: 0,
  belly: 0,
  rump: 0,
  tailRoot: 0,
  neck: 1,
  cranium: 2,
  cheek: 2,
  muzzle: 2,
  topknot: 2,
  stop: 2,
  earL: 3,
  earR: 4,
  tail: 5,
  puff: 5,
  ...Object.fromEntries(LEGS.map((k, i) => [`leg${k}`, 6 + i] as const)),
}
const GROUPS = 10
/** how quickly a vertex's weight falls off with its distance to a group, past the nearest one */
const SKIN_TAU = 0.03
/** the neck hands over from its low bone to its high one across this height */
const NECK_SPLIT: [number, number] = [NECK_HIGH[1] - 0.07, NECK_HIGH[1] + 0.07]

/** Bone weights (all 15) for a rest-pose point on the body. Only the nearest leg counts (no webs between legs). */
function skinner(parts: Part[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const e = new Float64Array(GROUPS)
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    // the nearest leg only
    let leg = 6
    for (let g = 7; g < 10; g++) if (d[g]! < d[leg]!) leg = g
    for (let g = 6; g < 10; g++) if (g !== leg) d[g] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    w[0] = e[0]! / sum
    const hi = smooth(NECK_SPLIT[0], NECK_SPLIT[1], p[1])
    w[1] = (e[1]! / sum) * (1 - hi)
    w[2] = (e[1]! / sum) * hi
    w[3] = e[2]! / sum
    w[4] = e[3]! / sum
    w[5] = e[4]! / sum
    w[6] = e[5]! / sum
    // each leg splits between its upper and lower bone at the knee
    for (let i = 0; i < 4; i++) {
      const lw = e[6 + i]! / sum
      const low = smooth(KNEE_Y + 0.05, KNEE_Y - 0.05, p[1])
      w[7 + i] = lw * (1 - low)
      w[11 + i] = lw * low
    }
    // the jaw: whatever of the head lies under the mouth's slit
    if (w[HEAD_BONE]! > 1e-4) {
      const j = jawShare(p)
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
/** the eye is drawn flattened along its facing to this (the stage squashes the whole Eye): a low dome, so its heavy
 * lid's cap never spills past the rim seen from the front, the eye doesn't bulge, and the rim (which stands a little in
 * front of the eyeball's rim) stays on the white seen at an angle: no band of socket between them */
export const EYE_DEPTH = 0.3
/** which way the eyes face (head-local, z per side): on the sides of the face, turned forward enough that both show
 * head-on and their outer rims stay inside the cheeks' outline */
const EYE_DIR: V3 = [0.8, 0.2, 0.58]
/** how deep the eye's centre sits under the surface (× eye scale): its rim just at the surface, a full thin ring, and
 * in profile the eye stays inside the forehead's outline (shallower, it bulged past it) */
const EYE_SINK = 0.034
/** how far the eyes' `up` leans back (toward the nape): leaning back, the lid's level edge droops at the outer corner
 * seen head-on (sleepy); leaning forward, it slopes down toward the front in the three-quarter views (stern). Nearly
 * upright: calm, faintly unimpressed */
const EYE_UP_BACK = 0.03
/** the socket: a shallow pocket round the eye, an ellipsoid along its facing (× eye scale): its centre this far out
 * from the eye's, its radii across and along; its lip hugs the rim, so head-on the rim reads as a whole thin ring and
 * no face tiles cut into the eye white. Its centre also sits `nose` toward the muzzle and `up` toward the brow: the eyes
 * face out to the sides, so head-on the face rises in front of their nasal and upper rims and fell away from the
 * outer ones (the rim read thick at the temple, thin at the top and the nose); shifted, the pocket clears the rim
 * evenly all round */
const SOCKET = { out: 0.004, across: 0.064, along: 0.042, nose: 0.0022, up: 0.002, k: 0.04 }
/**
 * The mouth: ONE family of rays, so the line has no joint (a front arc and separate side runs met in a V-kink). Each
 * ray leaves the muzzle's middle (head-local y MUZZLE_END[1]) and turns `yaw` (0 straight ahead … π/2 straight out to
 * the side) round the front from its centre at head-local x `x`; past π/2 it keeps pointing straight out to the side
 * while its origin slides back along the muzzle, `run` per radian, so the side run carries on from the arc at the
 * same speed (no corner) back to the small corner at x − `side`, a couple of tiles inside the fawn mask (a llama's
 * mouth is short, under the blunt muzzle: it never reaches the mask's edge or runs back over the ivory cheek).
 * `el`: each ray's angle below level (rad) at the front, along the side run, and at the corner (a soft upturn, a
 * faint content smile, not a smug climb); `r`: the groove's radius at the front, along the side and at the corner.
 */
const MOUTH = { x: 0.285, side: 0.089, run: 0.065, el: [-0.62, -0.6, -0.55] as V3, r: [0.0048, 0.0066, 0.0052] as V3, steps: 40 }
/** samples along the finished line, and its smoothing passes (enough to iron out where the side runs join the front
 * arc) */
const MOUTH_STEPS = 72
const MOUTH_SMOOTH = 40
/** the mouth's ink line: the amount added to the distance from it (see tileMaterial's `line`) */
const MOUTH_LINE = { side: -0.0037, front: -0.0035 }
/** the split lip: a short thin ink line up the middle of the muzzle's front toward between the nostrils, from `from`
 * to `to` of the way from the mouth's middle there (it starts a tile above the mouth's groove and the lip bead, so
 * head-on it never meets the mouth: touching, it read as a tooth gap), tapering to a point at both ends (ink only:
 * carved, it tore the lip bead's tiles) */
const CLEFT = { from: 0.22, to: 0.5, steps: 12, w: -0.0014, fade: 0.0032 }
/** The groove and the upper lip's bead are soft bell-shaped profiles across the line (a Gaussian of the distance to it),
 * not tubes: a tube's sharp rim was finer than the mesher's cells, so it came out stair-stepped, a zigzag of pits and
 * dark slots along the line. The groove: `wide` × the line's radius across (MOUTH.r), `depth` × it deep, fading out
 * over the last `ends` of the line at each corner, with the ink line along it (`ink` × the radius below its middle)
 * drawing the mouth. The bead rides `lip` × the radius above the line, `bead.w` × it across and `bead.h` × it high:
 * a broad soft swell over the front arc only (it flattens out between `lipSides` of the way from the middle to a
 * corner: along the sides, seen from above, it hid the line) */
const GROOVE = { wide: 1.7, depth: 0.32, ends: 0.12, ink: 0.25, lip: 2.4, bead: { w: 1.3, h: 0.22 }, lipSides: [0.3, 0.9] as [number, number] }
/** The ink lines' colours (the mouth, its cleft, the nostrils): a dark core with a thin warm-brown edge. */
export const MOUTH_INK: Ink = [
  { below: 0.0012, color: [0x6a, 0x3a, 0x2a] },
  { below: -0.0012, color: [0x2a, 0x14, 0x0e] },
  // inside the open mouth (the slit's walls, by depth: see SLIT_INK): past the dark rim just inside the lips (all that
  // shows through the shut lips' hairline gap, so closed the line stays dark), a warm maroon, then a
  // dark one toward the throat, so it reads as a mouth, not a black gash (pure black read as a hole cut in the
  // muzzle); still dark at the back wall, or that stretched sheet catches the light and reads as a lump (the burro's
  // lesson). The mouth line, the cleft and the nostrils never reach these (their ink stays above −0.004).
  { below: -0.008, color: [0x7a, 0x22, 0x30] },
  { below: -0.03, color: [0x36, 0x08, 0x12] },
]
/**
 * The tongue: a soft pink lozenge resting on the slit's floor just inside the lower lip (head-local: `in` behind the
 * front of the mouth line, radii `len` along, `wide` across and `thick` up, sunk `sink` into the floor), riding the
 * jaw. Inside the pocket, and hidden while the jaw is shut (see TONGUE_SHOWS), so it never peeks between the lips.
 */
export const TONGUE_SHOWS = 0.04
const TONGUE = { in: 0.06, len: 0.04, wide: 0.034, thick: 0.009, sink: 0.004 }
/**
 * The mouth opens (the eat clip): the burro's slit (see SLIT in ../burro/burro.ts), a thin slab cut in along the
 * mouth line, its mid-surface at the lips the line's own head-local height, so the lips part exactly along it. Unlike
 * the burro's pocket it runs right through the muzzle from side to side (the user: open, you should see through the
 * gap between the jaws, not a dark ball; shut, the pressed lips seal it, see JAW_SHUT). `h` is its half-height at the
 * lips (two mesher cells keep them apart), down to `corner` × that at the corners (over `taper` from them: they fuse
 * there, and the cheek stretches instead), growing by `grow` per unit in, up to `hMax`, upward only (the floor stays
 * level with the lower lip); it ends at the corners, head-local x `back`, its edges rounded by `k` (round, so the open
 * lips curl into the mouth rather than end in a torn edge).
 */
const SLIT = { h: 0.0105, corner: 0.35, taper: 0.07, grow: 0.3, hMax: 0.032, back: 0.2, k: 0.016 }
/** how fast the slit's walls darken with depth under the plain surface (ink per unit depth; see MOUTH_INK): brown
 * just inside the lips, then the dark of the pocket */
const SLIT_INK = 1.1
/** the jaw's share of the head's weight: a step across the slit's mid-surface (head-local half-width `ramp` at the
 * slit, widening to `rampBack` behind the corners, where the cheek stretches instead of splitting), fading out
 * behind the corners from head-local x `fade[1]` back to `fade[0]` (taking the jowls too swings a flap of throat) */
const JAW = { ramp: 0.004, rampBack: 0.06, fade: [0.135, 0.255] as [number, number] }
/**
 * The nostrils: slanted slit-commas on the front of the blunt muzzle, high up. Each is drawn as an ink line (so its
 * edge is smooth, not stepped by the mesh like a painted distance): a round head low and toward the middle, then a
 * tail sweeping up and out, thinning, its tip curving back toward the middle; a thin shallow slit is carved along it,
 * all inside the ink. `at`: the direction from the muzzle's end (head-local, z per side); `len`: the comma's length;
 * `curl`: how far its tip curves in (× len); `w`: the ink's widening at the head and the tip (see tileMaterial's
 * `line`); `r`: the carved slit's radius at the head and the tip; `deep`: how far below the surface its axis runs.
 */
const NOSTRIL = { at: [0.68, 0.5, 0.5] as V3, len: 0.032, curl: 0.22, steps: 10, w: [-0.0052, -0.0006] as [number, number], r: [0.0036, 0.0014] as [number, number], deep: 0.0012 }
/** how much darker the nostrils' insides get (baked `shade`) */
const NOSTRIL_SHADE = { dark: 0.45, depth: 0.004 }

/** Eyes, nostrils and mouth, placed on the plain body field `f`; `carve` cuts them in, `inkAt`,
 * `lineAt` and `shadeAt` colour them. */
function face(f: Field, eyeScale: number) {
  const S = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    // on the sides of the head, turned just forward enough that both show from the front
    const { p, n } = hitSurface(f, hat([0.0, 0.035, 0]), hdir([EYE_DIR[0], EYE_DIR[1], EYE_DIR[2] * side]))
    return { p: add(p, n, -EYE_SINK * S), n, up: norm([-EYE_UP_BACK, 1, 0]), fwd: hdir([1, 0, 0]) }
  })
  const sockets = eyes.map((e) => {
    const u = norm(cross(e.n, [0, 1, 0]))
    const shift = add(mul(norm(tangent(hdir([1, 0, 0]), e.n)), SOCKET.nose), norm(tangent([0, 1, 0], e.n)), SOCKET.up)
    const c = add(add(e.p, e.n, SOCKET.out * S), shift, S)
    return ellipsoid('socket', c, [SOCKET.along * S, SOCKET.across * S, SOCKET.across * S], 0, [e.n, u, cross(e.n, u)])
  })

  // nostrils: on the muzzle's top front, the tails slanting up and outward (so from the front the pair splay)
  const up = hdir([0, 1, 0])
  const nostrils: Part[] = []
  const nostrilLines: { pts: V3[]; normals: V3[]; taper: (t: number) => number }[] = []
  let nosMid: V3 = [0, 0, 0]
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, hat(MUZZLE_END), hdir(norm([NOSTRIL.at[0], NOSTRIL.at[1], NOSTRIL.at[2] * side])))
    const along = norm(tangent(add(up, [0, 0, side], 0.85), n))
    const across = cross(n, along)
    nosMid = add(nosMid, p, 0.5)
    const pts: V3[] = []
    for (let i = 0; i <= NOSTRIL.steps; i++) {
      const t = i / NOSTRIL.steps
      let q = add(add(p, along, NOSTRIL.len * t), across, -side * NOSTRIL.curl * NOSTRIL.len * t * t)
      for (let it = 0; it < 6; it++) q = add(q, gradient(f, ...q), -f(...q))
      pts.push(q)
    }
    const normals = pts.map((q) => gradient(f, ...q))
    // the head stays round and full for its first third, then the tail thins to its tip
    const thin = (t: number) => smooth(0.25, 1, t)
    nostrilLines.push({ pts, normals, taper: (t) => NOSTRIL.w[0] + (NOSTRIL.w[1] - NOSTRIL.w[0]) * thin(t) })
    const slit = pts.map((q, i) => add(q, normals[i]!, -NOSTRIL.deep))
    nostrils.push(tube('nostril', slit, pts.map((_, i) => NOSTRIL.r[0] + (NOSTRIL.r[1] - NOSTRIL.r[0]) * thin(i / NOSTRIL.steps)), 0))
  }

  // mouth: one groove from a small upturned corner under one cheek, forward along the lower muzzle, round its lower
  // front and back to the other corner, the upper lip swelling just over it (see MOUTH and GROOVE)
  const M = MOUTH
  const sweep = Math.PI / 2 + M.side / M.run
  const rough: { p: V3; r: number }[] = []
  for (let i = 0; i <= M.steps; i++) {
    // −1 one corner … 0 the front's middle … 1 the other corner
    const u = (2 * i) / M.steps - 1
    const side = u < 0 ? -1 : 1
    const psi = Math.abs(u) * sweep
    const yaw = Math.min(psi, Math.PI / 2)
    const back = Math.max(0, psi - Math.PI / 2) * M.run
    // along the side run: 0 where it leaves the arc … 1 at the corner
    const k = back / M.side
    const el = M.el[0] + (M.el[1] - M.el[0]) * smooth(0.6, 1.0, psi / (Math.PI / 2)) + (M.el[2] - M.el[1]) * smooth(0.35, 1, k)
    const r = M.r[0] + (M.r[1] - M.r[0]) * smooth(0.5, 1.0, psi / (Math.PI / 2)) + (M.r[2] - M.r[1]) * smooth(0.5, 1, k)
    const d = hdir([Math.cos(yaw) * Math.cos(el), Math.sin(el), Math.sin(yaw) * Math.cos(el) * side])
    const { p } = hitSurface(f, hat([M.x - back, MUZZLE_END[1], 0]), d, 0.6)
    rough.push({ p, r })
  }
  // resampled evenly by length, smoothed and dropped back onto the surface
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
  for (let pass = 0; pass < MOUTH_SMOOTH; pass++) {
    line = line.map((p, i) => (i === 0 || i === line.length - 1 ? p : snap(add(mul(p, 0.5), add(line[i - 1]!, line[i + 1]!), 0.25))))
    for (let i = 1; i < radii.length - 1; i++) radii[i] = (radii[i - 1]! + 2 * radii[i]! + radii[i + 1]!) / 4
  }
  const upper: V3[] = []
  const surf = line.slice()
  const normals = line.map((p) => gradient(f, ...p))
  line.forEach((p, i) => {
    const u = norm(tangent(up, normals[i]!))
    upper.push(snap(add(p, u, radii[i]! * GROOVE.lip)))
    // the ink runs a little below the groove's middle, on its lower wall, which faces out and up: it shows from the
    // front and from above, clear of the lip's bead
    line[i] = add(p, u, -radii[i]! * GROOVE.ink)
  })
  /** the groove's and the bead's profiles at p: how far they push the surface in (+) and out (−) */
  const mouthBox = surf.reduce((a, q) => add(a, q, 1 / surf.length), [0, 0, 0] as V3)
  const mouthBoxR = Math.max(...surf.map((q) => Math.hypot(...sub(q, mouthBox)))) + 0.05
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
  const mouthCarve = (p: V3) => {
    if (Math.hypot(...sub(p, mouthBox)) > mouthBoxR) return 0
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

  // the slit's mid-surface: the line's head-local height, blended by nearness across (x, z)
  const lineLocal = surf.map(hlocal)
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
  /** the slit and its pocket: negative inside (llama units, roughly) */
  const slit = (p: V3) => {
    if (Math.hypot(...sub(p, mouthBox)) > mouthBoxR) return 1
    const l = hlocal(p)
    // how far in from the mouth line, across the slab
    let inward = Infinity
    for (let i = 0; i < lineLocal.length - 1; i++) {
      const a = lineLocal[i]!
      const b = lineLocal[i + 1]!
      const ex = b[0] - a[0]
      const ez = b[2] - a[2]
      const k = Math.min(1, Math.max(0, ((l[0] - a[0]) * ex + (l[2] - a[2]) * ez) / (ex * ex + ez * ez || 1)))
      inward = Math.min(inward, Math.hypot(l[0] - a[0] - ex * k, l[2] - a[2] - ez * k))
    }
    inward *= HEAD_K
    // narrower toward the corners, where the jaw hardly moves (so the shut pose closes it all along, see JAW_SHUT)
    const h0 = SLIT.h * (SLIT.corner + (1 - SLIT.corner) * smooth(SLIT.back, SLIT.back + SLIT.taper, l[0]))
    const h = Math.min(SLIT.hMax, h0 + SLIT.grow * inward)
    // the floor stays level with the lower lip; the roof rises as it goes in (a thin floor over the jaw's curving skin
    // meshes badly: the burro's flecks)
    const dy = Math.abs(l[1] * HEAD_K - (slitY(l[0], l[2]) * HEAD_K - h0 + h)) - h
    // right through the muzzle from side to side, ending at the corners: open, you see through the gap between the
    // jaws (a solid core in the middle showed as a dark ball); shut, the pressed lips seal it all round
    return -smin(-dy, -(SLIT.back - l[0]) * HEAD_K, SLIT.k)
  }
  // the tongue, on the slit's floor just inside the lower lip, in the middle
  const front = hlocal(surf[Math.round(MOUTH_STEPS / 2)]!)
  const tx = front[0] - TONGUE.in
  const floor = slitY(tx, 0) - SLIT.h / HEAD_K
  const tongue = { c: hat([tx, floor + TONGUE.thick - TONGUE.sink, 0]), r: hr([TONGUE.len, TONGUE.thick, TONGUE.wide]), axes: HEAD_AXES }
  /** how much of the head's weight at p the jaw takes: all of it under the slit, none over it */
  const jawShare = (p: V3) => {
    const l = hlocal(p)
    const ramp = JAW.ramp + (JAW.rampBack - JAW.ramp) * (1 - smooth(SLIT.back - 0.03, SLIT.back + 0.02, l[0]))
    return smooth(-ramp, ramp, slitY(l[0], l[2]) - l[1]) * smooth(JAW.fade[0], JAW.fade[1], l[0])
  }

  /** how much finer the mouth's ink line is at a point along it (0 one corner … 1 the other) */
  const mouthTaper = (t: number) => {
    const m = Math.abs(t - 0.5) * 2
    return MOUTH_LINE.side + (MOUTH_LINE.front - MOUTH_LINE.side) * (1 - smooth(0.12, 0.34, m)) + 0.004 * smooth(0.94, 1, m)
  }
  // the split lip's cleft: from the middle of the mouth's line straight up the muzzle's front toward the nostrils
  const lipMid = line[Math.round(MOUTH_STEPS / 2)]!
  const cleft: V3[] = []
  for (let i = 0; i <= CLEFT.steps; i++) cleft.push(snap(add(lipMid, sub(nosMid, lipMid), CLEFT.from + ((CLEFT.to - CLEFT.from) * i) / CLEFT.steps)))
  const inkLines = [
    { pts: line, normals, taper: mouthTaper },
    { pts: cleft, normals: cleft.map((p) => gradient(f, ...p)), taper: (t: number) => CLEFT.w + CLEFT.fade * (1 - smooth(0, 0.22, t) * smooth(1, 0.72, t)) },
    ...nostrilLines,
  ]
  const allInk = inkLines.flatMap((L) => L.pts)
  const mouthC: V3 = mul(allInk.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / allInk.length)
  const mouthR = Math.max(...allInk.map((q) => Math.hypot(...sub(q, mouthC)))) + 0.06
  /** The ink line at p (see tileMaterial's `line`): the offset to the nearest point of the mouth's line along the
   * surface, and the taper there. */
  const lineAt = (p: V3): [number, number, number, number] => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return [0.1, 0, 0, 0]
    let best: [number, number, number, number] = [0.1, 0, 0, 0]
    let bd = Infinity
    for (const L of inkLines)
      for (let i = 0; i < L.pts.length - 1; i++) {
        const a = L.pts[i]!
        const ab = sub(L.pts[i + 1]!, a)
        const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
        const off = sub(add(a, ab, k), p)
        const dd = dot(off, off)
        if (dd >= bd) continue
        bd = dd
        const n = norm(add(mul(L.normals[i]!, 1 - k), L.normals[i + 1]!, k))
        const t = tangent(off, n)
        best = [t[0], t[1], t[2], L.taper((i + k) / (L.pts.length - 1))]
      }
    return best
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
      for (const s of sockets) if (near(s, p, 0.05)) d = -smin(-d, s.dist(x, y, z), SOCKET.k)
      d += mouthCarve(p)
      d = -smin(-d, slit(p), 0.006)
      for (const o of nostrils) if (near(o, p, 0.03)) d = -smin(-d, o.dist(x, y, z), 0.004)
      return d
    }
  /** the slit's walls darken with depth (see MOUTH_INK), so closed the mouth reads as a dark line and open it shows a
   * dark pocket behind brown lips; everything else is drawn by ink lines (see lineAt) */
  const inkAt = (p: V3) => (slit(p) < 0.008 ? 0.004 - SLIT_INK * Math.max(0, -f(...p)) : 1)
  /** a baked darkening deep in the nostrils */
  const shadeAt = (p: V3) => {
    if (nearest(nostrils, p, 0.03) > 0.01) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / NOSTRIL_SHADE.depth))
    return 1 - NOSTRIL_SHADE.dark * k * k * (3 - 2 * k)
  }
  const nose = hitSurface(f, hat(MUZZLE_END), hdir([1, 0.2, 0])).p
  return { eyes, nose, mouth: line, carve, inkAt, lineAt, shadeAt, jawShare, tongue, lips: hat(front) }
}

// ── flaps ───────────────────────────────────────────────────────────────────
const tint = (rgb: Rgb, k: number): Rgb => [rgb[0] * k, rgb[1] * k, rgb[2] * k]
/** the share of sampled flaps kept, per bone (BONES order): a sparse fringe, a little denser on the woolly body, neck
 * and tail; the head (its back only: the face is excluded) and ears a few, the legs nearly clean */
/** flaps only where one bone holds at least this share of the skin (see bodyFlaps) */
const FLAP_SHARED = 0.95
const FLAP_KEEP = [0.14, 0.15, 0.13, 0.05, 0.06, 0.06, 0.34, 0.03, 0.03, 0.03, 0.03, 0.02, 0.02, 0.02, 0.02, 0]
/** the head below this (head-local y), or in front of `back` (head-local x), within `r` of its centre, gets no fringe */
const FACE_FLAPS = { below: 0.1, back: -0.1, r: 0.34 }
/** how far round the sarape the fringe stays off */
const SARAPE_CLEAR = 0.065
/** regions that never get fringe: the face mask, ear cups, the sarape and ribbon bands, the toe pads */
const NO_FLAPS = new Set<Region>(['fawn', 'pink', 'toe', 'violet', ...STRIPES])

/**
 * Silhouette flaps over the body, grouped by the bone they ride on, thinned per bone (FLAP_KEEP). None on the face,
 * the bands, the toes or the belly's underside. The legs' and tail's hang down, the neck's hang down its length, the
 * rest lie down and back.
 */
function bodyFlaps(body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[]): Flap[][] {
  const toward = norm([-1, -0.45, 0])
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => Math.hypot(p[0] - a.p[0], p[1] - a.p[1], p[2] - a.p[2]) < a.r)) return null
      // none on the face: the whole head below the ears (and the throat just under it)
      const hl = hlocal(p)
      if (hl[1] < FACE_FLAPS.below && Math.hypot(...hl) < FACE_FLAPS.r) return null
      // nor on the brow or the topknot (its own cards dress it): only the back of the head gets a few
      if (hl[0] > FACE_FLAPS.back && Math.hypot(...hl) < FACE_FLAPS.r) return null
      // nor over the sarape or within a couple of tiles of its edges (ivory fringe lay over its violet border)
      if (p[1] > SARAPE.bottom - SARAPE_CLEAR && p[0] > SARAPE.back - SARAPE_CLEAR && p[0] < SARAPE.front + SARAPE_CLEAR) return null
      const r = regionAt(tiles, p)
      if (NO_FLAPS.has(r)) return null
      const b = dominant(weights(p))
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? PALETTE[r] : null
    },
    (p) => {
      const b = dominant(weights(p))
      if (b === 4 || b === 5) return EARS[b - 4]!.dir
      if (b === 1 || b === 2) return norm([-0.3, -1, 0])
      return b === TAIL_BONE || b >= 7 ? [0, -1, 0] : toward
    },
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const w = weights(f.p)
    const b = dominant(w)
    // none where the skin is shared between bones (the chest into the neck, the hips into the legs): a flap rides its
    // one bone rigidly, so as the neck bends down to graze it stands off the skin and floats in front of the chest
    if (w[b]! < FLAP_SHARED) continue
    // the belly's underside: a clean edge between the legs
    if (b === 0 && f.n[1] < -0.5) continue
    if (b === HEAD_BONE || EAR_BONES.includes(b)) {
      // the head's back and the ears' edges: small and flat, so the round forms still read
      f.scale *= 0.6
      f.lift *= 0.5
    } else if (f.n[1] > 0.6) {
      // the top of the back: small and nearly flat, so the outline stays smooth
      f.scale *= 0.7
      f.lift *= 0.5
    }
    out[b]!.push(f)
  }
  return out
}

/** the tuft's cards: `n` curled cards spread evenly (a golden spiral) over its ball's cap, down to `low` (the lowest
 * elevation from the ball's centre, rad) at its front and `lowBack` at its back and sides, so they cover its top and
 * front but never its underside where it sits on the crown, nor the brow below it (cards scattered over the brow read
 * as confetti). They lie close and overlap, combed forward and down over the ball like the tail puff's (`lift`: how
 * far their free ends stand off it, rad: from … to at its rim, up to `top` on its crown, so it fluffs up on top): stood
 * up round its rim, edge-on, they read as spikes or a crown */
const TUFT_CARDS = { n: 160, low: -0.02, lowBack: 0.3, lift: [0.02, 0.12] as [number, number], top: 0.18 }

/** a tassel: `n` cards round a ring of radius `r`, flaring out by `flare` as they hang, lifted `lift` off their
 * facing (jittered), sized `scale` (jittered ±15%) */
interface TasselShape {
  n: number
  r: number
  flare: number
  lift: number
  scale: number
}
/** the ear's: a slim bunch of thin strips (see TASSEL_LOOK in ./LlamaStage.tsx) close round one hanging line, barely
 * flaring, so it droops as a tassel (wide cards round a wide ring read as one flat slab or a flag) */
const TASSEL_EAR: TasselShape = { n: 18, r: 0.004, flare: 0.12, lift: 0.05, scale: 1.0 }
const TASSEL_CORNER: TasselShape = { n: 12, r: 0.008, flare: 0.22, lift: 0.06, scale: 1.0 }
const TASSEL_COLORS: Region[] = ['hotpink', 'orange', 'yellow', 'turquoise', 'violet']

/** A round bunch of stripe-coloured cards hanging straight down from `root`, off a surface facing `out`. */
function tassel(root: V3, out: V3, t: TasselShape, rand: () => number): Flap[] {
  const cards: Flap[] = []
  const o = norm([out[0], 0, out[2]])
  const side: V3 = [-o[2], 0, o[0]]
  for (let i = 0; i < t.n; i++) {
    const a = ((i + 0.5 * rand()) / t.n) * Math.PI * 2
    // round the hanging line, pushed a little off the surface so the ring clears it
    const radial = add(mul(o, Math.cos(a)), side, Math.sin(a))
    cards.push({
      p: add(add(root, o, t.r * 0.8), radial, t.r),
      n: norm(add(radial, o, 0.35)),
      dir: norm(add([0, -1, 0], radial, t.flare)),
      lift: t.lift * (0.5 + rand()),
      color: tint(PALETTE[TASSEL_COLORS[i % TASSEL_COLORS.length]!], 0.95 + rand() * 0.1),
      scale: t.scale * (0.85 + rand() * 0.3),
    })
  }
  return cards
}

/**
 * Fixed paper cards (../paper/flaps.ts surface mode), grouped by bone: the topknot's curled cards combed forward over
 * its ball, an Andean tassel of thin stripe-coloured strips hanging from each ear's outer edge a third of the way up, a bunch
 * of thin strips at each of the sarape's four lower corners, and the tail puff's curled cards.
 */
/** The topknot's hair (the user asked for "a bit of hair on top of its head": the close tuft alone read bald): `n`
 * long thin curled strips rooted over the tuft ball's top and front (elevation `el`, rad, from its equator; `around`,
 * rad, either side of straight ahead), standing well off it (`lift`, rad) and combed up and forward like a llama's
 * forelock, so the crown's outline is woolly from every side; the front ones longest, falling over the brow. */
const HAIR = { n: 72, el: [0.2, 1.45] as [number, number], around: 1.9, lift: [0.4, 0.85] as [number, number], scale: [0.8, 1.2] as [number, number] }

function topknotHair(f: Field): Flap[] {
  const out: Flap[] = []
  const rand = seeded(41)
  const B = hat(TUFT_BALL.c)
  const hUp = hdir([0, 1, 0])
  const hFwd = hdir([1, 0, 0])
  const golden = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < HAIR.n; i++) {
    // spread evenly (a golden spiral) over the cap between the two elevations, front half and sides only
    const u = (i + 0.5) / HAIR.n
    const el = HAIR.el[1] - (HAIR.el[1] - HAIR.el[0]) * Math.sqrt(u) + (rand() - 0.5) * 0.1
    const th = ((((i * golden) % (2 * Math.PI)) / (2 * Math.PI)) * 2 - 1) * HAIR.around + (rand() - 0.5) * 0.15
    const d = norm(add(mul(hUp, Math.sin(el)), add(mul(hFwd, Math.cos(el) * Math.cos(th)), [0, 0, Math.cos(el) * Math.sin(th)])))
    const { p, n } = hitSurface(f, B, d, 0.4)
    // the front: longer, more forward (bangs); the sides and top: up and out
    const front = Math.max(0, Math.cos(th)) * (1 - smooth(0.9, 1.45, el))
    out.push({
      p: add(p, n, -0.006),
      n,
      dir: norm(add(add(mul(hUp, 0.55 - 0.45 * front), hFwd, 0.5 + 0.7 * front), d, 0.3)),
      lift: HAIR.lift[0] + (HAIR.lift[1] - HAIR.lift[0]) * rand(),
      color: tint(PALETTE.wool, 0.95 + rand() * 0.1),
      scale: (HAIR.scale[0] + (HAIR.scale[1] - HAIR.scale[0]) * rand()) * (0.85 + 0.3 * front),
    })
  }
  return out
}

function paperCards(f: Field): Flap[][] {
  const out: Flap[][] = BONES.map(() => [])
  const rand = seeded(29)
  // the topknot: curled cards over its ball's top and front, lying close and overlapping, combed forward and a little
  // down so the front ones fall over the brow's top like bangs: one round woolly tuft
  const B = hat(TUFT_BALL.c)
  const hUp = hdir([0, 1, 0])
  const hFwd = hdir([1, 0, 0])
  const T = TUFT_CARDS
  const golden = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < T.n; i++) {
    // evenly over the cap (equal areas), from the top down to the lowest ring, then trimmed per side
    const sinEl = 1 - ((i + 0.5) / T.n) * (1 - Math.sin(T.low))
    const el = Math.asin(sinEl) + (rand() - 0.5) * 0.08
    const th = i * golden + (rand() - 0.5) * 0.2
    // the back and sides stop higher than the front (0 at the front, 1 at the back)
    const back = (1 - Math.cos(th)) / 2
    if (el < T.low + (T.lowBack - T.low) * Math.min(1, back * 1.6)) continue
    const d = norm(add(mul(hUp, Math.sin(el)), add(mul(hFwd, Math.cos(el) * Math.cos(th)), [0, 0, Math.cos(el) * Math.sin(th)])))
    const { p, n } = hitSurface(f, B, d, 0.4)
    out[HEAD_BONE]!.push({
      p: add(p, n, -0.004),
      n,
      // outward along the ball, forward and down: draped over it
      dir: norm(add(add(mul(d, 0.6), hUp, -0.6), hFwd, 0.3)),
      lift: T.lift[0] + (T.lift[1] + (T.top - T.lift[1]) * smooth(0.6, 1.2, el) - T.lift[0]) * rand(),
      color: tint(PALETTE.wool, 0.97 + rand() * 0.09),
      scale: 0.8 + rand() * 0.3,
    })
  }
  // the ear tassels: a round bunch of stripe-coloured cards hanging from each ear's outer edge a third of the way up
  // what shows, fanned all round its hanging line (so it reads as a full tassel from any side, not a flat fringe)
  EARS.forEach((e, ei) => {
    // (the ear's first few segments are inside the skull: this is about a third of the way up what shows), on its
    // outer edge a little toward the back, so the bunch hangs down beside the ear, not out from it
    const j = 5
    const back = norm(cross(e.lat, e.dir))
    const at = norm(add(e.lat, back, back[0] < 0 ? 0.45 : -0.45))
    const root = add(e.pts[j]!, at, e.radii[j]! * 0.9)
    out[EAR_BONES[ei]!]!.push(...tassel(root, at, TASSEL_EAR, rand))
  })
  // the sarape's corner tassels: the same round bunch hanging from each lower corner
  for (const x of [SARAPE.front - 0.014, SARAPE.back + 0.014])
    for (const side of [1, -1]) {
      const { p, n } = hitSurface(f, [x, SARAPE.bottom + 0.008, 0], [0, 0, side], 0.5)
      out[0]!.push(...tassel(add(p, n, 0.002), n, TASSEL_CORNER, rand))
    }
  // the tail's puff: curled cards all over the ball (not underneath, where it sits on the rump), lying close and curling
  // round it, back and down, so it reads as one round woolly puff
  for (let r = 0; r < 5; r++) {
    const lat = 1.35 - r * 0.42
    const around = r === 0 ? 5 : 10 + r
    for (let i = 0; i < around; i++) {
      const th = ((i + (r % 2) * 0.5) / around) * Math.PI * 2 + rand() * 0.2
      const d: V3 = [Math.cos(lat) * Math.cos(th), Math.sin(lat), Math.cos(lat) * Math.sin(th)]
      // skip where the puff meets the rump (low and toward the front)
      if (d[1] < -0.2 && d[0] > -0.3) continue
      const { p, n } = hitSurface(f, PUFF_C, d, 0.4)
      // (a ray run forward through the rump came out on the sarape's top: two stray ivory cards on the pink)
      if (p[0] > SARAPE.back - 0.03) continue
      out[TAIL_BONE]!.push({
        p: add(p, n, -0.006),
        n,
        dir: norm(add(add(d, [0, -1, 0], 0.7), [-1, 0, 0], 0.4)),
        lift: 0.03 + rand() * 0.1,
        color: tint(PALETTE.wool, 0.96 + rand() * 0.06),
        scale: 0.85 + rand() * 0.25,
      })
    }
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Llama {
  /** the whole body, skinned to BONES; it carries `ink` (the nostrils), `inkLine` (the mouth), `shade` (the
   * ear cups' and nostrils' baked shadow) and `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  /** silhouette flaps per bone */
  flaps: Flap[][]
  /** topknot, ear-tassel, sarape-tassel and tail-puff cards per bone */
  cards: Flap[][]
  /** the topknot's hair strips (on the head bone) */
  hair: Flap[]
  /** the tongue (rides the jaw): an ellipsoid's centre, radii and axes, rest-pose llama space */
  tongue: { c: V3; r: V3; axes: [V3, V3, V3] }
  /** the front of the lips (rest pose, rides the head): where the spit leaves from */
  lips: V3
}

function bounds(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  // nothing reaches below the ground or past the body's sides
  min[1] = Math.max(min[1]!, -0.04)
  min[2] = Math.max(min[2]!, -0.4)
  max[2] = Math.min(max[2]!, 0.4)
  return { min, max }
}

/**
 * How strongly the forehead's tiles prefer the plane facing forward (x), from the skull's top (head-local x,
 * FACE_SPAN[0..1]) to the stop in front of the eyes (FACE_SPAN[2..3]): the rows then run straight across the brow
 * head-on (see the burro). The muzzle's top beyond keeps the up-facing plane, so the seam falls on the stop's bend.
 */
const FACE_BIAS = 0.5
const FACE_SPAN: [number, number, number, number] = [-0.1, 0.0, 0.1, 0.15]
/** On the muzzle (from head-local x MUZZLE_SEAM[0] on, fully by [1]) every tile's plane is held to the one its surface
 * faces most, by this much: the jitter can't mix two planes over the rounded bridge, so the seam is one clean edge. */
const MUZZLE_SEAM_BIAS = 0.3
/** how much the muzzle's up-facing plane gives way to the forward one where the surface also faces forward */
const MUZZLE_UP_PENALTY = 0.35
const MUZZLE_SEAM: [number, number] = [0.08, 0.14]
/** The cheeks below the eyes (from head-local x back[0], fully by back[1]; below y top[0], fully by top[1]) hold their
 * tiles to one plane the same way, so behind the mouth's corner the tiles don't mix planes (smeared, stretched tiles). */
const CHEEK_HOLD = { back: [-0.14, -0.06] as [number, number], top: [0.06, 0.0] as [number, number] }
/** Round each eye (from its centre, × eye scale: fully within [0], fading out by [1]) the tiles hold their plane the
 * same way. */
const EYE_HOLD: [number, number] = [0.085, 0.11]
/** On the muzzle's and cheeks' lower sides the side plane (and round the muzzle's lower front the forward plane) wins
 * until the surface faces this much more down than out (about 55° below level), so the seam with the underside runs
 * under the jaw and the chin, below the mouth, not along it (the mouth sits ~40° below level: on the seam, its tiles
 * flipped plane to and fro in a zigzag and broke its line into dashes) */
const LOW_SIDE = 0.25
/** Round the ink features (the mouth, the cleft, the nostrils: within `near` of their lines, fading out over `fade`)
 * each tile keeps the plane the uncarved face faces, this firmly: the grooves' steep walls never flip it (torn flaps) */
const FEATURE_HOLD = { k: 0.9, near: 0.012, fade: 0.03 }
const BELLY_BIAS = 0.3
/** over the sarape the side plane wins until the back faces up more than `shift` more than out, each tile then held
 * to its plane by `hold` (beyond the tiles' jitter); over the withers the forward-facing plane is held off by
 * `withers` */
const SARAPE_SEAM = { shift: 0.3, hold: 0.25, withers: 0.5 }
/** the legs' tiles round the cocoa feet's top edge keep off the up-facing plane (its rows don't run round the leg) */
const LEG_TOE_BIAS = 0.6

/** `simplify`: null keeps the mesher's full grid. */
export function buildLlama(eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Llama {
  const parts = bodyParts()
  const plain = llamaField(parts)
  const { eyes, nose, mouth, carve, inkAt, lineAt, shadeAt, jawShare, tongue, lips } = face(plain, eyeScale)
  const f = carve(plain)
  const b = bounds(parts, 0.04)
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  const weights = skinner(parts, jawShare)
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const bias = new Float32Array(pos.count * 3)
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    ink[i] = inkAt(p)
    inkLine.set(lineAt(p), i * 4)
    // the ear cups darken toward their deepest point, and the nostrils inside
    let sh = shadeAt(p)
    for (const e of EARS) {
      if (Math.hypot(p[0] - e.solid.bc[0], p[1] - e.solid.bc[1], p[2] - e.solid.bc[2]) > e.solid.br) continue
      const k = Math.min(1, Math.max(0, -e.solid.dist(...p) / EAR_CUP_SHADE.depth))
      sh = Math.min(sh, 1 - EAR_CUP_SHADE.dark * k * k * (3 - 2 * k))
    }
    shade[i] = sh
    // the forehead in front of the ears lays its tiles on the forward plane
    const w = weights(p)
    const [hx, hy] = hlocal(p)
    // (the brow only: over the topknot's dome, forward-plane rows would ring its crown seen from above)
    bias[i * 3] = FACE_BIAS * w[HEAD_BONE]! * smooth(FACE_SPAN[0], FACE_SPAN[1], hx) * (1 - smooth(FACE_SPAN[2], FACE_SPAN[3], hx)) * smooth(0.2, 0.13, hy!)
    const an = [Math.abs(nrm.getX(i)), Math.abs(nrm.getY(i)), Math.abs(nrm.getZ(i))]
    if (w[HEAD_BONE]! > 0.02) {
      // the lower face keeps each tile on one plane, the one the UNCARVED face faces (so the mouth's groove, the cleft
      // and the nostrils never flip it): the muzzle's round front, up over the top's front rounding, on the forward
      // plane (rows straight across head-on, no bullseye of up-facing rows on the dome), the flat of the bridge further
      // back on the up-facing one, the sides and cheeks on theirs down to well under the jaw (LOW_SIDE)
      const g = gradient(plain, ...p)
      const onMuzzle = w[HEAD_BONE]! * smooth(MUZZLE_SEAM[0], MUZZLE_SEAM[1], hx)
      const onCheek = w[HEAD_BONE]! * smooth(CHEEK_HOLD.back[0], CHEEK_HOLD.back[1], hx) * smooth(CHEEK_HOLD.top[0], CHEEK_HOLD.top[1], hy!)
      // round the eyes too: the sockets' walls and their crease with the face keep the face's plane (tiles flipping
      // plane there tore into shards under the lower rims)
      let onEye = 0
      for (const e of eyes) onEye = Math.max(onEye, 1 - smooth(EYE_HOLD[0] * eyeScale, EYE_HOLD[1] * eyeScale, Math.hypot(...sub(p, e.p))))
      const onFace = Math.max(onMuzzle, onCheek, w[HEAD_BONE]! * onEye)
      const upPen = g[1] > 0 ? MUZZLE_UP_PENALTY * smooth(0, 0.25, g[0]) : 0
      const low = g[1] < 0 ? LOW_SIDE * onFace : 0
      // (the same for the forward plane round the muzzle's lower front: its seam with the underside runs under the
      // chin, not along the mouth's front arc)
      const lowFront = g[1] < 0 ? LOW_SIDE * onMuzzle : 0
      const sx = Math.abs(g[0]) + lowFront
      const sy = Math.abs(g[1]) - upPen
      const sz = Math.abs(g[2]) + low
      const top = sx >= sy && sx >= sz ? 0 : sy >= sz ? 1 : 2
      const off = inkLine.subarray(i * 4, i * 4 + 3)
      const near = 1 - smooth(FEATURE_HOLD.near, FEATURE_HOLD.near + FEATURE_HOLD.fade, Math.hypot(off[0]!, off[1]!, off[2]!))
      bias[i * 3 + top] = bias[i * 3 + top]! + MUZZLE_SEAM_BIAS * onFace + FEATURE_HOLD.k * w[HEAD_BONE]! * near
      bias[i * 3 + 1] = bias[i * 3 + 1]! - upPen * onMuzzle
      bias[i * 3] = bias[i * 3]! + lowFront
      bias[i * 3 + 2] = bias[i * 3 + 2]! + low
    }
    // the belly's sides keep theirs on the side plane (z) down to where it turns under, and up past the sarape's lower
    // edge (its violet border's rows stay whole rows)
    bias[i * 3 + 2] = bias[i * 3 + 2]! + BELLY_BIAS * w[0]! * Math.max(smooth(0.52, 0.44, p[1]), smooth(0.66, 0.58, p[1]) * smooth(0.35, 0.5, an[2]!))
    // the sarape's back: the flank's side-plane rows run on up past the usual seam (to where the back faces about 33°
    // from straight up), so the orange band and its edge with the pink lie on whole rows; above, the top plane; each
    // tile held to its plane, so the seam between them is one clean line inside the pink
    if (p[1] > 0.62 && p[0] > SARAPE.back - 0.05 && p[0] < SARAPE.front + 0.05) {
      // (the body's and, up to the sarape's front edge, the neck's bones both: over the withers the neck's base takes
      // much of the weight, and with the body's alone the holds faded there and the front border's tiles jumbled among
      // three planes)
      const wb = w[0]! + (w[1]! + w[2]!) * smooth(SARAPE.front + 0.03, SARAPE.front, p[0])
      const k = SARAPE_SEAM.hold * wb
      // the plain body's facing, as paint's onTop test uses (the pad and the carving don't flip a tile's side)
      const g = gradient(plain, ...p)
      const flank = Math.abs(g[2]) > Math.abs(g[1]) - SARAPE_SEAM.shift
      if (flank) bias[i * 3 + 2] = bias[i * 3 + 2]! + k + SARAPE_SEAM.shift * wb
      else bias[i * 3 + 1] = bias[i * 3 + 1]! + k
      // over the withers, where the back rises into the neck, the forward-facing plane never takes the front border's
      // tiles (it jumbled them among the other two): its rows would cross the border's edges
      bias[i * 3] = bias[i * 3]! - SARAPE_SEAM.withers * wb * smooth(SARAPE.front - 0.12, SARAPE.front - 0.07, p[0]) * smooth(SARAPE.front + 0.05, SARAPE.front + 0.01, p[0])
    }
    // the feet: no up-facing tiles round the cocoa's top edge
    let legW = 0
    for (let k = 7; k < 15; k++) legW += w[k]!
    bias[i * 3 + 1] = bias[i * 3 + 1]! - LEG_TOE_BIAS * legW * smooth(TOE_TOP + 0.07, TOE_TOP + 0.03, p[1])
    const line = inkLine.subarray(i * 4, i * 4 + 3)
    // and where the jaw's skin hands over to the head's (the mouth's corners, the slit's walls), so the lips part
    // exactly as they were weighted
    const jaw = w[JAW_BONE]!
    lock[i] = Math.hypot(line[0]!, line[1]!, line[2]!) < LINE_KEEP || (jaw > 0.02 && jaw < 0.98) ? 1 : 0
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  addSkin(body, weights)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(parts, plain, b.min, dims)
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), { p: nose, r: 0.12 }, ...mouth.map((p) => ({ p, r: 0.04 }))]
  // the flaps are scattered over the full mesh, so they sit the same with or without simplification
  const flaps = bodyFlaps(body, tiles, flapSettings, weights, avoid)
  return { body: simplify ? simplifyMesh(body, simplify, lock) : body, tiles, eyes, flaps, cards: paperCards(f), hair: topknotHair(f), tongue, lips }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface LlamaPose {
  /** whole-body bob (model units), breath (a tiny vertical swell), pitch (+ = nose up) and roll (+ = toward the left) */
  bob: number
  breath: number
  pitch: number
  roll: number
  /** the neck's two bones: lean back (rad, + = back); the head's nod (+ = muzzle up) and turn (+ = toward its left) */
  neckLow: number
  neckHigh: number
  nod: number
  headYaw: number
  /** per ear [left, right]: lean back (rad) and splay outward (rad) */
  earBack: [number, number]
  earOut: [number, number]
  /** tail: swing to the side (rad) and lift (rad, + = up and forward over the rump) */
  tailSwing: number
  tailLift: number
  /** per leg FL, FR, BL, BR: hip swing (+ = forward) and knee bend (+ = foot back) */
  hip: [number, number, number, number]
  knee: [number, number, number, number]
  /** the jaw: open (rad, + = the lower lip drops) and a sideways grind (rad, + = toward the llama's left) */
  jaw: number
  jawSide: number
}

/** A clean standing pose: square on its legs, head up, ears up, tail held over the rump. */
export const FROZEN: LlamaPose = {
  bob: 0,
  breath: 1,
  pitch: 0,
  roll: 0,
  neckLow: 0,
  neckHigh: 0,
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

/** one stride (s): a stately walk */
const STRIDE = 1.3
/** leg phases: a llama paces, both legs on one side together (FL with BL, FR with BR) */
const LEG_PHASE = [0, Math.PI, 0, Math.PI]

/** How much of each motion (1 = as designed, 0 = still) and the stride rate (× the walk's). */
export interface LlamaAmount {
  legs: number
  neck: number
  head: number
  ears: number
  tail: number
  bob: number
  rate: number
}

export const LLAMA_AMOUNT: LlamaAmount = { legs: 1, neck: 1, head: 1, ears: 1, tail: 1, bob: 1, rate: 1 }

/** The walk on the spot: a stately pace, head held high, the neck swaying gently fore and aft with the stride. */
export function walkPose(t: number, headYaw = 0, a: LlamaAmount = LLAMA_AMOUNT): LlamaPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const hip = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.46 : 0.42) * Math.sin(ph + o)) as LlamaPose['hip']
  // the knee folds while the leg swings forward, lifting the foot clear
  const knee = LEG_PHASE.map((o) => a.legs * 0.95 * Math.max(0, Math.cos(ph + o)) ** 1.3) as LlamaPose['knee']
  const slow = Math.sin(2 * Math.PI * 0.23 * t)
  return {
    // lowest when the legs are spread (twice a stride), so the planted feet stay down
    bob: -a.bob * 0.014 * (1 - Math.cos(2 * ph)),
    breath: 1 + 0.007 * Math.sin((2 * Math.PI * t) / 3.6),
    pitch: 0,
    // pacing rolls the body a little from side to side
    roll: a.bob * 0.022 * Math.sin(ph),
    // the neck's S sways: the base forward as the head comes back, the top against it
    neckLow: a.neck * 0.14 * Math.sin(2 * ph + 0.4),
    neckHigh: -a.neck * 0.11 * Math.sin(2 * ph + 1.0),
    nod: a.head * 0.07 * Math.sin(2 * ph + 1.6),
    headYaw: headYaw + a.head * 0.05 * slow,
    // the ears bob with each step (lagging), the tassels with them
    earBack: [0.05 + a.ears * (0.16 * Math.sin(2 * ph - 0.6) + 0.04 * slow), 0.05 + a.ears * (0.16 * Math.sin(2 * ph - 0.3) - 0.04 * slow)],
    earOut: [0.02 + a.ears * 0.06 * Math.sin(ph + 0.4), 0.02 - a.ears * 0.06 * Math.sin(ph + 0.4)],
    tailSwing: a.tail * 0.25 * Math.sin(ph + 0.9),
    tailLift: a.tail * 0.08 * Math.sin(2 * ph),
    hip,
    knee,
    jaw: 0,
    jawSide: 0,
  }
}

/**
 * Standing about: a slow breath, the neck and head looking around (held turns), the ears flicking one at a time, a
 * tail flick now and then, and every few seconds the llama pulls its head back ("huh?"), chin tucked, then relaxes.
 */
export function idlePose(t: number, headYaw = 0, a: LlamaAmount = LLAMA_AMOUNT): LlamaPose {
  const looks: [number, number][] = [
    [0, 0],
    [0.4, 0.06],
    [0.4, -0.06],
    [-0.3, 0.02],
    [-0.1, 0.12],
  ]
  const hold = 1.8
  const i = Math.floor(t / hold)
  const k = Math.min(1, (t - i * hold) / 0.4)
  const ease = k * k * (3 - 2 * k)
  const from = looks[(i + looks.length - 1) % looks.length]!
  const to = looks[i % looks.length]!
  const look = [from[0] + (to[0] - from[0]) * ease, from[1] + (to[1] - from[1]) * ease]
  // a quick flick out, a slower settle
  const flick = (period: number, at: number) => {
    const x = ((t % period) / period - at) * period
    return x > 0 ? Math.exp(-x * 5) * Math.min(1, x * 18) : 0
  }
  // the "huh?": every 6.5 s the head pulls back for about a second
  const hu = (t % 6.5) - 4.6
  const huh = hu > 0 ? smooth(0, 0.25, hu) * (1 - smooth(0.9, 1.5, hu)) : 0
  const breath = Math.sin((2 * Math.PI * t) / 3.4)
  return {
    ...FROZEN,
    bob: a.bob * -0.005 * (1 - breath),
    breath: 1 + a.bob * 0.012 * breath,
    neckLow: a.neck * (0.02 * breath + 0.1 * huh),
    neckHigh: a.neck * (-0.4 * look[1]! + 0.12 * huh),
    nod: a.head * (look[1]! - 0.3 * huh),
    headYaw: headYaw + a.head * look[0]!,
    earBack: [0.03 + a.ears * (0.5 * flick(3.3, 0.2) + 0.25 * huh), 0.03 + a.ears * (0.5 * flick(4.1, 0.6) + 0.25 * huh)],
    earOut: [a.ears * 0.04 * Math.sin(t * 0.9), a.ears * 0.04 * Math.sin(t * 0.7 + 1)],
    tailSwing: a.tail * 0.4 * flick(2.9, 0.4) * Math.sin(t * 20),
    tailLift: a.tail * 0.15 * flick(2.9, 0.4),
  }
}

/** one pronk (s) and the share of it on the ground */
const PRONK = { period: 0.78, ground: 0.26, height: 0.27 }

/** The happy pronk: all four legs stiff, the whole llama hopping, head up, ears back, tail up. */
export function pronkPose(t: number, headYaw = 0, a: LlamaAmount = LLAMA_AMOUNT): LlamaPose {
  const u = ((t * a.rate) / PRONK.period) % 1
  const air = u > PRONK.ground ? (u - PRONK.ground) / (1 - PRONK.ground) : -1
  // a parabola in the air; on the ground a little squash
  const hop = air >= 0 ? 4 * air * (1 - air) : 0
  const squash = air < 0 ? Math.sin((Math.PI * u) / PRONK.ground) : 0
  const spread = air >= 0 ? Math.sin(Math.PI * air) : 0
  return {
    bob: a.bob * (PRONK.height * hop - 0.02 * squash),
    breath: 1 - 0.03 * squash * a.bob,
    pitch: a.bob * 0.06 * (air >= 0 ? Math.cos(Math.PI * air) : -squash * 0.5),
    roll: 0,
    neckLow: a.neck * (0.04 + 0.05 * squash),
    neckHigh: a.neck * (-0.02 - 0.04 * hop),
    nod: a.head * (0.1 + 0.06 * hop),
    headYaw,
    // the ears fly back and the tail flicks up and back at the top of each hop (lifted forward it would swing the puff
    // into the back)
    earBack: [a.ears * (0.45 + 0.75 * hop), a.ears * (0.45 + 0.75 * hop)],
    earOut: [a.ears * (0.1 + 0.15 * hop), a.ears * (0.1 + 0.15 * hop)],
    tailSwing: 0,
    tailLift: a.tail * (0.08 - 0.6 * hop),
    // stiff legs, splayed a touch fore and aft in the air
    hip: [a.legs * 0.14 * spread, a.legs * 0.14 * spread, -a.legs * 0.14 * spread, -a.legs * 0.14 * spread],
    knee: [0, 0, 0, 0],
    jaw: 0,
    jawSide: 0,
  }
}

/**
 * The eat cycle (s from its start): lower the head into the grass clump in front (`down`), graze there with quick
 * bite-and-tug nibbles every `bite` s, raise it (`up`), then chew with the head up until the cycle ends. The toy's
 * neck is short for its height, so the natural graze reaches a clump of tall grass (see GRASS in ./LlamaStage.tsx),
 * not the ground: a flat neck or a stretched one read worse.
 */
/** how wide the jaw opens (rad): for each bite, and while chewing */
const JAW_OPEN = { bite: 0.22, chew: 0.16 }
const EAT = { period: 8, down: [0, 1.2] as [number, number], up: [4.2, 5.3] as [number, number], bite: 0.55, chew: 2.6 }
/** the graze: the neck well forward, its top turned down, the head nodded in so the muzzle points down and forward
 * (≈ −0.9 rad with the head's own pitch) and the front of the mouth meets the grass: pointed straight down (as it
 * was, −1.15), the opening turned back toward the chest and the open jaw hung under the face like a notch cut in it
 * (the user's catch; the burro's lesson). The lips reach about (1.18, 0.54): see GRASS in ./LlamaStage.tsx. */
const GRAZE = { neckLow: -1.2, neckHigh: -0.45, nod: 0.95 }

/** Where in the eat cycle `t` is: how far down (0 up … 1 grazing) and how hard the grass is being tugged (0 … 1). */
export function eatPhase(t: number): { down: number; tug: number } {
  const u = ((t % EAT.period) + EAT.period) % EAT.period
  const down = smooth(EAT.down[0], EAT.down[1], u) * (1 - smooth(EAT.up[0], EAT.up[1], u))
  // each nibble: a bite (the head dips in) then a tug (a quick pull back up)
  const b = ((u - EAT.down[1]) % EAT.bite) / EAT.bite
  const grazing = u > EAT.down[1] + 0.1 && u < EAT.up[0] - 0.1
  const tug = grazing ? Math.max(0, Math.sin(Math.PI * (b - 0.45) / 0.55)) * (b > 0.45 ? 1 : 0) : 0
  return { down, tug }
}

/**
 * Eating: the head goes down to the grass clump in front, nibbles and tugs at it (searching a little from side to
 * side), comes back up and chews: a quick side-to-side sway of the head with a little nod, the ears relaxed out, a
 * flick of one ear and a lazy tail swish.
 */
export function eatPose(t: number, headYaw = 0, a: LlamaAmount = LLAMA_AMOUNT): LlamaPose {
  const u = ((t % EAT.period) + EAT.period) % EAT.period
  const { down, tug } = eatPhase(t)
  const b = ((u - EAT.down[1]) % EAT.bite) / EAT.bite
  const bite = down > 0.99 ? Math.max(0, Math.sin(Math.PI * b / 0.45)) * (b < 0.45 ? 1 : 0) : 0
  // chewing once the head is back up
  const chewing = smooth(EAT.up[1] - 0.2, EAT.up[1] + 0.2, u)
  const chew = Math.sin(2 * Math.PI * EAT.chew * t)
  const breath = Math.sin((2 * Math.PI * t) / 3.4)
  const flick = (() => {
    const x = u - 6.4
    return x > 0 ? Math.exp(-x * 5) * Math.min(1, x * 18) : 0
  })()
  return {
    ...FROZEN,
    bob: a.bob * (-0.005 * (1 - breath) - 0.012 * down),
    breath: 1 + a.bob * 0.01 * breath,
    pitch: -a.bob * 0.025 * down,
    // each bite presses the muzzle a little further into the grass; each tug is a short pull tearing sideways, so the
    // mouth stays in the grass
    neckLow: a.neck * GRAZE.neckLow * down,
    neckHigh: a.neck * (GRAZE.neckHigh * down + 0.025 * tug),
    nod: a.head * (GRAZE.nod * down + 0.06 * bite - 0.02 * tug + chewing * (-0.06 + 0.025 * Math.sin(4 * Math.PI * EAT.chew * t))),
    headYaw: headYaw + a.head * (0.07 * down * Math.sin(1.3 * t) + 0.08 * tug + 0.04 * chewing * chew),
    earBack: [a.ears * (0.08 + 0.1 * down + 0.5 * flick), a.ears * (0.08 + 0.1 * down)],
    earOut: [a.ears * (0.12 + 0.18 * down), a.ears * (0.12 + 0.18 * down)],
    tailSwing: a.tail * 0.2 * Math.sin(0.9 * t) * (0.5 + 0.5 * Math.sin(0.35 * t)),
    tailLift: a.tail * 0.04,
    // the front legs brace a touch apart while it grazes
    hip: [a.legs * 0.07 * down, -a.legs * 0.04 * down, 0, 0],
    // each bite: the mouth opens as the muzzle dips into the grass and snaps shut before the tug; chewing, it opens a
    // little each time with a sideways grind
    jaw: a.head * (JAW_OPEN.bite * bite + JAW_OPEN.chew * chewing * Math.max(0, chew)),
    jawSide: a.head * 0.06 * chewing * Math.sin(2 * Math.PI * EAT.chew * t - Math.PI / 2),
  }
}

/**
 * The spit (s from the clip's start, a `period` cycle): standing, then the wind-up (`wind`: the ears pin back, the
 * head rears up and back, a few quick chomps gather it), the snap (`snap`: the head throws forward and down, the jaw
 * pops open at `release`, when the spit leaves the lips; see Spit in ./LlamaStage.tsx), the follow-through, then a
 * smug recovery: head up, a little shake, the ears coming back up.
 */
export const SPIT = { period: 4.6, wind: [0.3, 1.25] as [number, number], snap: [1.25, 1.45] as [number, number], release: 1.4, settle: [1.6, 2.4] as [number, number] }

/** The spit clip: see SPIT. */
export function spitPose(t: number, headYaw = 0, a: LlamaAmount = LLAMA_AMOUNT): LlamaPose {
  const u = ((t % SPIT.period) + SPIT.period) % SPIT.period
  // 0 … 1 rearing back through the wind-up, released by the snap
  const rear = smooth(SPIT.wind[0], SPIT.wind[1] - 0.25, u) * (1 - smooth(SPIT.snap[0], SPIT.snap[1], u))
  // 0 … 1 thrown forward by the snap, easing back as it settles
  const thrust = smooth(SPIT.snap[0], SPIT.snap[1], u) * (1 - smooth(SPIT.settle[0], SPIT.settle[1], u))
  // the gathering chomps: three quick closes of the jaw while reared back
  const g = (u - (SPIT.wind[0] + 0.3)) / 0.55
  const chomp = g > 0 && g < 1 ? Math.max(0, Math.sin(g * 3 * Math.PI)) : 0
  // the pop: the jaw opens just before the release and shuts soon after
  const pop = Math.exp(-(((u - SPIT.release) / 0.07) ** 2))
  // smug: head up, a little shake that dies away, the ears slowly back up
  const smug = smooth(SPIT.settle[0], SPIT.settle[1], u) * (1 - smooth(SPIT.period - 0.5, SPIT.period, u))
  const shake = u > SPIT.settle[0] ? Math.sin((u - SPIT.settle[0]) * 18) * Math.exp(-(u - SPIT.settle[0]) * 3.5) : 0
  const ears = Math.max(rear, thrust, 1 - smooth(SPIT.settle[0], SPIT.period - 0.6, u)) * smooth(SPIT.wind[0] - 0.2, SPIT.wind[0] + 0.15, u)
  const breath = Math.sin((2 * Math.PI * t) / 3.4)
  return {
    ...FROZEN,
    bob: a.bob * (-0.005 * (1 - breath) - 0.012 * thrust),
    breath: 1 + a.bob * 0.01 * breath,
    // rocking back onto the haunches for the wind-up, forward with the throw
    pitch: a.bob * (0.035 * rear - 0.03 * thrust),
    neckLow: a.neck * (0.14 * rear - 0.2 * thrust),
    neckHigh: a.neck * (0.22 * rear - 0.12 * thrust),
    nod: a.head * (0.3 * rear - 0.3 * thrust + 0.03 * chomp + 0.16 * smug),
    headYaw: headYaw + a.head * 0.1 * shake,
    // ears pinned flat back: the llama's warning
    earBack: [a.ears * 0.95 * ears, a.ears * 0.95 * ears],
    earOut: [a.ears * 0.2 * ears, a.ears * 0.2 * ears],
    tailSwing: 0,
    tailLift: a.tail * (0.25 * rear + 0.1 * thrust),
    // braced: the front legs push forward a touch as it rears
    hip: [a.legs * 0.08 * rear, a.legs * 0.08 * rear, -a.legs * 0.04 * rear, -a.legs * 0.04 * rear],
    jaw: a.head * (0.06 * chomp + 0.3 * pop),
  }
}

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: LlamaPose) {
  const [root, neckLow, neckHigh, head, earL, earR, tail] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  root.position.y = pose.bob
  root.rotation.set(pose.roll, 0, pose.pitch)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  // + about z tips an upright bone back (its top toward −x)
  neckLow.rotation.set(0, 0, pose.neckLow)
  // a third of the head's turn happens in the upper neck
  neckHigh.rotation.set(0, -pose.headYaw * 0.3, pose.neckHigh, 'YZX')
  head.rotation.set(0, -pose.headYaw * 0.7, pose.nod, 'YZX')
  // + about x swings a left (+z) ear outward; + about z leans it back
  earL.rotation.set(pose.earOut[0], 0, pose.earBack[0])
  earR.rotation.set(-pose.earOut[1], 0, pose.earBack[1])
  // the tail rises back from its pivot: − about z lifts it up and forward over the rump
  tail.rotation.set(pose.tailSwing, 0, -pose.tailLift)
  for (let i = 0; i < 4; i++) {
    bones[7 + i]!.rotation.set(0, 0, pose.hip[i]!)
    bones[11 + i]!.rotation.set(0, 0, -pose.knee[i]!)
  }
  bones[JAW_BONE]!.rotation.set(0, pose.jawSide, JAW_SHUT - pose.jaw, 'YZX')
}
