// PROTOTYPE — el burro, the piñata donkey, built procedurally once, standing, then posed by bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a barrel body, a thick neck, a big head with a long
//             rounded muzzle (round jowls, a soft chin), four short sturdy tapered legs ending in flat-soled hooves, tall
//             cupped ears (the right tip flops), an upright mane crest from the withers to between the ears and a slim
//             tail ending in a tassel bulb, all blended with smooth-min. Eye sockets, the mouth (one narrow slit from
//             cheek to cheek round the lower muzzle under a small overhanging upper lip, with a thin ink line along it,
//             opening onto a dark mouth pocket inside the muzzle) and two comma nostrils on the muzzle's upper corners
//             are carved into it.
//             Burro space: +x forward (muzzle), +y up (the ground is y = 0), +z the burro's left.
//             The mesher's even grid is then thinned (../paper/simplify.ts) to about an eighth of its triangles, with
//             the lips' rim and the mouth's ink line pinned at full resolution.
//   regions — a 3D grid of band regions painted per part (lilac body, cream muzzle and belly, pink inner ears,
//             striped mane and tassel, a collar across the chest, a girth band and hoof cuffs); ../paper/tileMaterial.ts lays paper tiles over
//             it, one region per tile, so band edges step like cut paper. Hooves stay bare.
//   skin    — body vertices are weighted to 15 bones (root, neck, head, both ears, tail, an upper and a lower bone
//             per leg, and the jaw) by how near they are to each group of parts, so joints bend smoothly; the jaw
//             takes what lies under the mouth's slit, so the lips part along it.
//   flaps   — tile-sized paper sheets at the silhouette only (../paper/flaps.ts outline mode), plus fixed paper
//             cards: a fringe along the mane's crest, a forelock tuft between the ears and a hanging tassel on the tail.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps, seeded } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (the burro is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size. */
const MESH_H = 0.011
/**
 * The body's simplification: the surface moves at most 0.006 (about half a mesher cell) with the normals weighed 3,
 * the cerdo's and the vaca's, 123k → ~16k triangles. The ear cups' baked shade and the mouth's ink are weighed (the
 * shade 4, the ink 3) rather than pinned, and only the lips' rim and the mouth's line keep the fine mesh (INK_KEEP):
 * pinning every shaded or inked vertex, the ear cups and the whole mouth pocket, kept 49k triangles at 0.002 with
 * the normals at 8, and looked the same.
 */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.006, weights: { normal: 3, planeBias: 4, shade: 4, ink: 3, inkLine: 20 } }
/** Vertices this close to an ink feature (the nostrils' rims, the mouth's ink line) keep the fine mesh's spacing;
 * deeper into the nostrils and the mouth's pocket (ink under −INK_DEEP: near black) they may thin like the rest. */
const INK_KEEP = 0.015
const INK_DEEP = 0.015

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

// ── shape ───────────────────────────────────────────────────────────────────
/** the barrel: a thick capsule, chest → rump, rounded out by a belly ellipsoid */
const CHEST: V3 = [0.3, 0.64, 0]
const RUMP: V3 = [-0.32, 0.66, 0]
/** the neck rises forward from the chest into the back of the head */
const NECK_PTS: V3[] = [
  [0.3, 0.78, 0],
  [0.46, 0.99, 0],
  [0.55, 1.1, 0],
]
const NECK_R = [0.2, 0.17, 0.155]

/** The head's frame: its centre (the cranium) and pitch (+ = muzzle up); the muzzle hangs forward and down. */
export const HEAD_C: V3 = [0.69, 1.17, 0]
const HEAD_PITCH = -0.5
/** the whole head is drawn this much bigger than its head-local numbers: cute, not realistic */
const HEAD_K = 1.15
const HC = Math.cos(HEAD_PITCH)
const HS = Math.sin(HEAD_PITCH)
/** head-local (x forward along the muzzle, y up, z left) → burro space */
const hdir = (l: V3): V3 => [l[0] * HC - l[1] * HS, l[0] * HS + l[1] * HC, l[2]]
const hat = (l: V3): V3 => add(HEAD_C, hdir(l), HEAD_K)
const hr = (r: V3): V3 => mul(r, HEAD_K)
/** burro space → head-local */
const hlocal = (p: V3): V3 => {
  const q = mul(sub(p, HEAD_C), 1 / HEAD_K)
  return [q[0] * HC + q[1] * HS, -q[0] * HS + q[1] * HC, q[2]]
}
const HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
/** the muzzle's tip (head-local x) and its end bulb */
const MUZZLE_END: V3 = [0.38, -0.045, 0]

/** leg keys, and each leg's hip → knee → fetlock (left legs at +z) */
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const LEG_X: Record<LegKey, number> = { FL: 0.3, FR: 0.3, BL: -0.31, BR: -0.31 }
const LEG_Z = 0.155
export const HIP_Y = 0.52
export const KNEE_Y = 0.28
/** the hoof: a short, slightly flared cone under each leg, its sole cut flat on the ground and its toe a little
 * forward; its top edge is where the bare brown starts */
const HOOF = { top: 0.088, rTop: 0.066, rSole: 0.078, toe: 0.02 }
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
/** hip → knee → the pastern just above the hoof */
const legPts = (k: LegKey): V3[] => {
  const x = LEG_X[k]
  const z = LEG_Z * legSide(k)
  return [
    [x, HIP_Y, z],
    [x + 0.01, KNEE_Y, z * 1.02],
    [x + 0.012, 0.11, z * 1.02],
  ]
}
/** a smooth taper from the thigh to the pastern (the hind legs a touch thicker at the thigh), no swelling on the way */
const legR = (k: LegKey) => (k[0] === 'B' ? [0.12, 0.088, 0.07] : [0.105, 0.084, 0.069])

/** the ears: long rounded cones, widest a third of the way up, with a soft rounded tip */
const EAR_LEN = 0.6
const EAR_R: [number, number][] = [
  [0, 0.068],
  [0.2, 0.09],
  [0.42, 0.098],
  [0.68, 0.082],
  [0.88, 0.054],
  [1, 0.03],
]
/** front-to-back thickness as a fraction of the width: rounded, only a little flattened (thick from the side too) */
const EAR_FLAT = 0.74
/** the front face's cup: a tube running up the ear just in front of it, sunk in. Its radius and depth are fractions of
 * the ear's radius there, so it is narrower than the face and leaves a raised rim all round (a real hollow, not a dent) */
const EAR_CUP = { r: 0.66, depth: 0.62 }
/** how much darker the cup's deepest point is (baked into the body's `shade`: face-on, the lights alone barely show it) */
const EAR_CUP_SHADE = { dark: 0.5, depth: 0.04 }
/** how far the cupped face turns outward from straight ahead (rad) */
const EAR_FACE = 0.42
/** how much each ear's top bends sideways and down, [left, right]: the right one flops */
const EAR_FLOP: [number, number] = [0.06, 0.36]

/** the tail: slim, from the top of the rump hanging down and back, into a tassel bulb */
export const TAIL_ROOT: V3 = [-0.54, 0.82, 0]
const TAIL_PTS: V3[] = [
  [-0.5, 0.84, 0],
  // out back first, in an open curve, before it drops (no tight hook against the rump)
  [-0.64, 0.8, 0],
  [-0.74, 0.69, 0],
  [-0.79, 0.56, 0],
  [-0.8, 0.46, 0],
]
const TAIL_R = [0.058, 0.04, 0.034, 0.032, 0.032]
const TASSEL_C: V3 = [-0.8, 0.4, 0]
const TASSEL_R: V3 = [0.07, 0.095, 0.07]

/** the mane crest: its radius from the withers (0) over the poll to between the ears (1), where it tapers into the
 * skull under the forelock's strips (see paperCards); flattened hard side to side, so it stands up off the neck's top line as a narrow ridge rather
 * than lying over it */
const MANE_R: [number, number][] = [
  [0, 0.026],
  [0.1, 0.05],
  [0.4, 0.058],
  [0.75, 0.05],
  [0.92, 0.042],
  [1, 0.024],
]
const MANE_FLAT = 0.4
/** how far above the neck's top line the crest's centre line runs */
const MANE_OUT = 0.042
/** the crest's smooth-min into the neck: wide enough that the ridge rises out of it without a pinched crease */
const MANE_BLEND = 0.05
/** the mane runs from the withers (x) over the poll to between the ears (x): one unbroken crest */
const MANE_X: [number, number] = [0.1, 0.72]
/** only what stands this far off the neck is painted as mane: the neck under it stays lilac on both sides */
const MANE_OFF = 0.026
/** the stripes' width along the crest (a little over two tiles) */
const MANE_STRIPE = 0.066

/** bone pivots */
export const NECK_PIVOT: V3 = [0.3, 0.84, 0]
export const POLL: V3 = [0.58, 1.12, 0]

/** the cup's depth along the ear (0 root … 1 tip): none at the root and the tip */
const earCupEnv = (u: number) => smooth(0.04, 0.3, u) * (1 - smooth(0.72, 0.95, u))

interface Ear {
  part: Part
  /** the ear before its cup is carved (how deep a point sits in the cup), and the cup itself */
  solid: Part
  cup: Part
  base: V3
  /** its first direction (up the ear) */
  dir: V3
}

/** One ear: a round cone chain (bent sideways at the top by its flop), flattened front to back, face cupped. */
function earPart(side: 1 | -1): Ear {
  // rooted on the two upper sides of the skull, well apart, with the poll between them
  const base = hat([-0.06, 0.12, 0.15 * side])
  const d = norm([-0.2, 1, 0.26 * side])
  // the cupped face looks forward and outward
  const fv = norm(tangent(norm([Math.cos(EAR_FACE), 0, Math.sin(EAR_FACE) * side]), d))
  // a flop bends within the ear's own plane (never along its thickness), outward and down
  let lat = norm(cross(d, fv))
  if (lat[2] * side < 0) lat = mul(lat, -1)
  const bend = norm(tangent(add(lat, [0, -0.5, 0]), fv))
  const flop = EAR_FLOP[side === 1 ? 0 : 1]
  const n = 10
  const pts: V3[] = [base]
  const radii = [lerpTable(EAR_R, 0)]
  let q = base
  for (let s = 1; s <= n; s++) {
    const u = s / n
    const a = flop * smooth(0.35, 1, u)
    q = add(q, norm(add(mul(d, 1 - a), bend, a)), EAR_LEN / n)
    pts.push(q)
    radii.push(lerpTable(EAR_R, u))
  }
  const solid = squashed(tube(side === 1 ? 'earL' : 'earR', pts, radii, 0.045, fv), base, fv, EAR_FLAT)
  // the cup: a tube a little narrower than the ear, just in front of its face and sunk into it, deepest mid-ear and
  // fading out at the root and the tip
  const env = earCupEnv
  const cupR = radii.map((R) => R * EAR_CUP.r)
  const cupPts = pts.map((p, s): V3 => add(p, fv, radii[s]! * EAR_FLAT + cupR[s]! - radii[s]! * EAR_CUP.depth * env(s / n)))
  const cup = tube('cup', cupPts, cupR, 0)
  return { part: { ...solid, dist: (x, y, z) => -smin(-solid.dist(x, y, z), cup.dist(x, y, z), 0.014) }, solid, cup, base, dir: d }
}

export const EARS = [earPart(1), earPart(-1)] as const

function bodyParts(): Part[] {
  const parts: Part[] = []
  parts.push(tube('torso', [CHEST, RUMP], [0.28, 0.27], 0))
  parts.push(ellipsoid('belly', [-0.01, 0.6, 0], [0.42, 0.27, 0.29], 0.1))
  parts.push(tube('neck', NECK_PTS, NECK_R, 0.12))
  // (blended wide into the neck, so the throat latch and the poll beside the mane are soft, not a pinched crease)
  parts.push(ellipsoid('cranium', HEAD_C, hr([0.22, 0.2, 0.19]), 0.15, HEAD_AXES))
  // round jowls at the back of the jaw: the jaw line runs from under them forward to the chin
  parts.push(ellipsoid('jowl', hat([-0.04, -0.12, 0]), hr([0.19, 0.15, 0.175]), 0.12, HEAD_AXES))
  const [m0, m1] = [0.155 * HEAD_K, 0.135 * HEAD_K]
  parts.push(tube('muzzle', [hat([0.08, -0.05, 0]), hat([MUZZLE_END[0] - 0.04, MUZZLE_END[1], 0])], [m0, m1], 0.08, hdir([0, 1, 0])))
  parts.push(ellipsoid('muzzleEnd', hat(MUZZLE_END), hr([0.115, 0.115, 0.14]), 0.12, HEAD_AXES))
  // the lower jaw's soft chin: a narrower lobe under the mouth, a little behind the upper lip, so the jaw reads as its
  // own shape under the muzzle (from the side, and narrower than the muzzle from the front)
  parts.push(ellipsoid('chin', hat([0.3, -0.175, 0]), hr([0.105, 0.07, 0.095]), 0.08, HEAD_AXES))
  for (const e of EARS) parts.push(e.part)
  parts.push(tube('tail', TAIL_PTS, TAIL_R, 0.04))
  // a soft swell under the tail's root fills the notch between it and the rump
  parts.push(ellipsoid('tailRoot', [-0.55, 0.79, 0], [0.075, 0.07, 0.06], 0.06))
  parts.push(ellipsoid('tassel', TASSEL_C, TASSEL_R, 0.04))
  for (const k of LEGS) {
    parts.push(tube(`leg${k}`, legPts(k), legR(k), 0.07))
    const [x, , z] = legPts(k)[2]!
    const hoof = tube(`hoof${k}`, [[x + HOOF.toe, 0.03, z], [x, HOOF.top, z]], [HOOF.rSole, HOOF.rTop], 0.03)
    // the sole cut flat on the ground, its edge just rounded
    parts.push({ ...hoof, dist: (px, py, pz) => -smin(-hoof.dist(px, py, pz), py, 0.012) })
  }
  return parts
}

/** The mane crest, laid along the finished neck's and skull's top line (found by dropping onto the body from above),
 * and its length. */
function manePart(f: Field): { part: Part; len: number } {
  const n = 20
  const pts: V3[] = []
  const radii: number[] = []
  for (let i = 0; i <= n; i++) {
    const u = i / n
    const x = MANE_X[0] + (MANE_X[1] - MANE_X[0]) * u
    const { p, n: nrm } = hitSurface(f, [x, 2.2, 0], [0, -1, 0], 2.2)
    // it rises out of the back at the withers rather than starting as a blunt step
    pts.push(add(p, nrm, MANE_OUT * (0.35 + 0.65 * smooth(0, 0.14, u))))
    radii.push(lerpTable(MANE_R, u))
  }
  let len = 0
  for (let i = 1; i < pts.length; i++) len += Math.hypot(...sub(pts[i]!, pts[i - 1]!))
  return { part: squashed(tube('mane', pts, radii, MANE_BLEND, [0, 1, 0]), [0, 0, 0], [0, 0, 1], MANE_FLAT), len }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['lilac', 'dusk', 'cream', 'pink', 'hotpink', 'orange', 'yellow', 'turquoise', 'hoof'] as const
export type Region = (typeof REGIONS)[number]
export const PALETTE: Record<Region, Rgb> = {
  // a warm soft grey-lilac, and a deeper one for the ear tips and the stripe down the back
  lilac: [0xae, 0x8e, 0xda],
  dusk: [0x7c, 0x5c, 0xb0],
  cream: [0xf8, 0xee, 0xda],
  pink: [0xf6, 0x9e, 0xc4],
  hotpink: [0xee, 0x2a, 0x8a],
  orange: [0xfa, 0x84, 0x1c],
  yellow: [0xfb, 0xcc, 0x1e],
  turquoise: [0x1c, 0xbd, 0xbd],
  hoof: [0x4a, 0x2e, 0x22],
}
/** regions without paper (plain colour) */
export const BARE_REGIONS: Region[] = ['hoof']
export const BURRO_PAPER = (tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTE[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})
/** the mane and tassel stripes, in order */
const STRIPES: Region[] = ['hotpink', 'orange', 'yellow', 'turquoise']
const stripe = (s: number, w: number) => STRIPES[(((Math.floor(s / w) % 4) + 4) % 4)]!

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** the hoof cuffs' tops: the turquoise and the yellow each end on a tile row's edge (rows are TILE_H tall from y = 0,
 * and each row's centre looks up its own region cell), so every ring is whole */
const CUFFS: [number, number] = [0.12, 0.14]
/** the collar: bands across this direction (forward and up, so it slants down to the chest), from `from`, each `band` wide */
const COLLAR = { dir: norm([0.8, 0.6, 0]), from: 0.78, band: 0.036 }
const STRIPES_COLLAR: Region[] = ['turquoise', 'yellow', 'hotpink']
/** the cream belly: an ellipse in the side view (centre, half-length and half-height), under the barrel between the legs */
const BELLY = { c: [-0.005, 0.3] as [number, number], r: [0.19, 0.17] as [number, number] }

const HEAD_PARTS = new Set(['cranium', 'jowl', 'muzzle', 'muzzleEnd', 'chin'])

/**
 * Band layout. `jit` is ±half a tile (model units) per region cell, so every boundary steps.
 * Body, neck and head are painted as one piece by position; ears, mane, tail and legs by their own coordinates.
 */
function regionOf(name: string, info: PartInfo, jit: number, p: V3, mane: { len: number; dist: Field }): Region {
  const [x, y, z] = p
  if (name.startsWith('hoof') || name.startsWith('leg')) {
    // a crisp line where the bare hoof starts, then a turquoise and a yellow cuff: whole tile rows (no jitter), so
    // each is a full, clean ring
    if (y < HOOF.top) return 'hoof'
    if (y < CUFFS[0]) return 'turquoise'
    if (y < CUFFS[1]) return 'yellow'
    return 'lilac'
  }
  // crosswise stripes along the crest, stepped by a fraction of a tile so each band stays one clean colour
  if (name === 'mane') return stripe(info.t * mane.len + jit * 0.4, MANE_STRIPE)
  if (name === 'tassel') return stripe(TASSEL_C[1] + TASSEL_R[1] - y + jit, 0.045)
  if (name === 'tail') return y + jit < TASSEL_C[1] + TASSEL_R[1] + 0.02 ? 'hotpink' : 'lilac'
  if (name === 'earL' || name === 'earR') {
    // (the dusk tip's edge steps over about two tiles, so it isn't one hard line)
    const t = info.t + (2.5 * jit) / EAR_LEN
    if (t > 0.86) return 'dusk'
    // the cup's hollow is pink; the raised rim round it stays lilac. In the ear's own frame (unflattened, 0 = the
    // cupped face), the hollow is the front half within the cup's half-width at the face (see EAR_CUP)
    const R = lerpTable(EAR_R, info.t)
    const e = earCupEnv(info.t)
    const halfWidth = R * Math.sqrt(Math.max(0, 2 * EAR_CUP.r * EAR_CUP.depth * e - (EAR_CUP.depth * e) ** 2))
    if (info.r * Math.cos(info.a) > -0.3 * R && Math.abs(info.r * Math.sin(info.a)) < halfWidth * 0.95) return 'pink'
    return 'lilac'
  }
  if (HEAD_PARTS.has(name)) {
    // a cream muzzle and chin, behind one clean edge slanting from in front of the eye down and back under the jaw;
    // over the top it comes back to the stop in front of the brow, so it runs over the forward-facing tiles there and
    // not along the seam where they meet the muzzle top's (see FACE_SPAN)
    const l = hlocal(p)
    return l[0] - 0.45 * Math.min(l[1], 0) + 0.15 * Math.max(l[1], 0) + jit > 0.2 ? 'cream' : 'lilac'
  }
  // the collar: three bands round the base of the neck, slanting down across the front of the chest so it shows
  // head-on under the muzzle (stopping short of the mane's crest on both sides, so the two don't run into each other)
  const s = dot(p, COLLAR.dir) + jit
  if (y > 0.6 && x > 0.15 && s > COLLAR.from && s < COLLAR.from + 3 * COLLAR.band && mane.dist(x, y, z) + jit > 0.05)
    return STRIPES_COLLAR[Math.floor((s - COLLAR.from) / COLLAR.band)]!
  if (name === 'torso' || name === 'belly') {
    // the belly: a lens between the legs, rounded at both ends, with a calm edge (it is seen at a grazing angle)
    const bx = (x - BELLY.c[0]) / BELLY.r[0]
    const by = (y - BELLY.c[1]) / BELLY.r[1]
    if (bx * bx + by * by + jit * 2 < 1) return 'cream'
    // a girth band behind the withers: yellow, then hot pink
    const g = x + jit
    if (g > -0.1 && g < 0.005) return g < -0.048 ? 'yellow' : 'hotpink'
    // a darker stripe down the spine, from the withers to the tail
    if (Math.abs(z) + jit * 0.5 < 0.032 && y > 0.8 && x < 0.1) return 'dusk'
  }
  return 'lilac'
}

/** `core` is the body's field without the mane: only what stands off it is the mane's. */
function paint(parts: Part[], min: V3, dims: V3, maneLen: number, core: Field): Tiles {
  const mane = { len: maneLen, dist: parts.find((q) => q.name === 'mane')!.dist }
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
          if (q.name === 'mane' && core(...p) < MANE_OFF) continue
          const d = q.dist(...p)
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part) continue
        part.info(...p, info)
        const jit = (hash(i, j, k, 1) - 0.5) * TILE_H
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(part.name, info, jit, p, mane))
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
/** the jaw's hinge (head-local): partway along the mouth, a little above the slit, so only the front of the mouth
 * opens, round the muzzle's end, and the sides stay shut back to the corners. Hinged behind the corners, the whole
 * line opened into a long gash down the side of the face and the lower face hung under it like a sack. */
const JAW_HINGE: V3 = [0.25, -0.105, 0]

/** root · neck · head · ears · tail · upper legs (at the hips) · lower legs (at the knees) · jaw */
export const BONES = ['root', 'neck', 'head', 'earL', 'earR', 'tail', 'upFL', 'upFR', 'upBL', 'upBR', 'lowFL', 'lowFR', 'lowBL', 'lowBR', 'jaw'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 2, 0, 0, 0, 0, 0, 6, 7, 8, 9, 2]
/** each bone's pivot, in rest-pose burro space */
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

/** skinning groups: parts that move together (the mane is left out: it takes whatever it sits on) */
const GROUP_OF: Record<string, number> = {
  torso: 0,
  belly: 0,
  tailRoot: 0,
  neck: 1,
  cranium: 2,
  jowl: 2,
  muzzle: 2,
  muzzleEnd: 2,
  chin: 2,
  earL: 3,
  earR: 4,
  tail: 5,
  tassel: 5,
  ...Object.fromEntries(LEGS.flatMap((k, i) => [[`leg${k}`, 6 + i] as const, [`hoof${k}`, 6 + i] as const])),
}
const GROUPS = 10
/** how quickly a vertex's weight falls off with its distance to a group, past the nearest one */
const SKIN_TAU = 0.03

/** Bone weights (all 15) for a rest-pose point on the body; `jawShare` is how much of the head's weight the jaw takes
 * there (see face). */
function skinner(parts: Part[], jawShare: (p: V3) => number) {
  const mane = parts.find((p) => p.name === 'mane')!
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
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    // the mane rides the neck and head under it, never the ears beside it
    if (mane.dist(...p) < m) {
      d[3] = d[4] = Infinity
      m = Infinity
      for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    }
    let sum = 0
    const e = new Float64Array(GROUPS)
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    for (let g = 0; g < 6; g++) w[g] = e[g]! / sum
    // each leg splits between its upper and lower bone at the knee
    for (let i = 0; i < 4; i++) {
      const lw = e[6 + i]! / sum
      const low = smooth(KNEE_Y + 0.05, KNEE_Y - 0.05, p[1])
      w[6 + i] = lw * (1 - low)
      w[10 + i] = lw * low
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

/** The four biggest weights, renormalised, as skinIndex / skinWeight; returns each vertex's dominant bone. */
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
/**
 * The mouth, per side: [head-local x, angle below the side direction (rad)] from the small upturned corner at the cheek
 * forward along the lower third of the muzzle, stopping a quarter of the way short of its tip. The angle climbs a
 * little toward the front, so with the head pitched muzzle-down the line runs gently, nearly level, in profile.
 */
const MOUTH_CTRL: [number, number, number][] = [
  // [head-local x, angle, groove radius]: a narrow closed line, fine at the corner
  [0.13, -0.44, 0.008],
  [0.16, -0.66, 0.0095],
  [0.21, -0.74, 0.01],
  [0.27, -0.68, 0.01],
  [0.33, -0.56, 0.01],
  [0.38, -0.46, 0.0095],
  [0.415, -0.42, 0.009],
]
/** The mouth is ONE line: down one side, round the lower front of the muzzle (shallower and finer there, so it reads as
 * a faint smile head-on and fades into the tip in profile) and back up the other side. The front arc's samples:
 * [head-local x of the centre the rays leave from, how far round it turns (rad, each way), ray drop] */
const MOUTH_FRONT = { x: 0.33, th: 1.0, drop: -0.4, steps: 10, r: 0.0075 }
/** samples along the finished line (it is smoothed and dropped back onto the surface, so the groove never lifts off
 * it or kinks where the sides meet the front) */
const MOUTH_STEPS = 72
/** the mouth's ink line: the amount added to the distance from it (see tileMaterial's `line`; the first ink band ends
 * at 0.0028, so more negative = wider, though much of that width goes down the groove's walls and the lip hides the
 * rest from above), down the sides and round the front */
const MOUTH_LINE = { side: -0.008, front: -0.006 }
/** the upper lip's bead radius (it swells a little over the groove, so the line reads by its own shading) */
const LIP = 0.0085
/**
 * The mouth opens: a thin slab cut in along the mouth line, into a shallow pocket under the muzzle's skin. Its
 * mid-surface runs through the line (head-local height, blended from the line's samples), so it breaks out of the
 * muzzle exactly along it. `h` is its half-height where it leaves the surface (the mesher needs about two cells to
 * keep the lips apart), growing by `grow` per unit it reaches in, up to `hMax` up and `hMaxDown` down. It reaches
 * `depth` in from the line (measured across the slab, head-local x, z; burro units): far enough that the two sides
 * meet in one mouth cavity across the muzzle, so the open mouth shows through to its far side. Going in, it rises
 * `rise` per unit (the muzzle's inward direction at the mouth line points up and in): it stays well inside the skin
 * (run straight in, its floor ran just under the jaw's curving skin, too thin to mesh, with holes), and the cavity's
 * middle sits a little above the lips, so the shut mouth has no straight line of sight through it, while the open one
 * does, under the cavity's middle and out past the far side's lips. (Ray tests, jaw shut / open 0.3: rise 0.15 leaks
 * 51 / 196, 0.3 leaks 7 / 125, 0.4 leaks 1 / 88. A flat slab across the front with the jaw's rest pose turned up to
 * shut it leaked more shut, 11, at the tip, and no more open.) It ends at head-local x `back` (the corners), with its
 * edges rounded by `k`.
 */
const SLIT = { h: 0.0105, grow: 0.3, hMax: 0.032, hMaxDown: 0.02, rise: 0.4, depth: 0.3, back: 0.135, k: 0.01 }
/** how fast the slit's walls darken with depth under the plain surface (ink per unit depth; see MOUTH_INK): a thin
 * plum rim just inside the lips, then flat black within about 0.0065 of the surface. Slower (1.1), the open mouth
 * showed rings of plum and dark plum round the black, outlining a rounded shape that read as an object inside. */
const SLIT_INK = 4
/** the jaw's share of the head's weight: a step across the slit's mid-surface (head-local half-width `ramp` at the
 * slit, widening to `rampBack` behind the corners, where the cheek stretches instead of splitting), fading out
 * round the hinge, from head-local x `fade[1]` back to `fade[0]` (behind it the lips stay together) */
const JAW = { ramp: 0.004, rampBack: 0.06, fade: [0.2, 0.3] as [number, number] }
/** The mouth's and nostrils' ink: a dark crease along the groove's floor and the nostrils' insides, with a deeper
 * shade where they are sunk furthest (so the nostrils read as holes, not flat decals), smooth-edged (per fragment,
 * not per tile). The open mouth's back wall, deepest of all, is near black: it stretches into a big sheet as the jaw
 * drops, and any lighter it catches the light and reads as something in the mouth rather than a hollow. */
export const MOUTH_INK: Ink = [
  { below: 0.0028, color: [0x6e, 0x2c, 0x42] },
  { below: -0.0045, color: [0x2c, 0x10, 0x1a] },
  { below: -0.022, color: [0x0c, 0x04, 0x07] },
]
/**
 * The nostrils: commas carved into the upper front corners of the muzzle, splayed outward. Each is a round head low
 * and toward the middle, and a slimmer tail sweeping up and out: [direction from the muzzle's end (head-local, z per
 * side), radii along / across / deep].
 */
const NOSTRIL_AT: V3 = [0.55, 0.6, 1]
const NOSTRIL_HEAD: V3 = [0.023, 0.018, 0.024]
const NOSTRIL_TAIL: V3 = [0.036, 0.012, 0.02]
/** how much darker the nostrils' insides get (baked `shade`) */
const NOSTRIL_SHADE = { dark: 0.45, depth: 0.014 }

/** Eyes, nostrils and mouth, placed on the plain body field `f`; `carve` cuts them in, `inkAt` and `shadeAt` colour them. */
function face(f: Field, eyeScale: number) {
  const S = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    // on the sides of the head, turned forward enough that both show from the front
    const { p, n } = hitSurface(f, hat([0.02, 0.04, 0]), hdir([0.44, 0.3, 0.85 * side]))
    return { p: add(p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: hdir([1, 0, 0]) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * S), r: 0.078 * S }))

  // nostrils: on the muzzle's upper front corners, the tail slanting up and outward (so from the front the pair splay)
  const up = hdir([0, 1, 0])
  const nostrils: Part[] = []
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, hat(MUZZLE_END), hdir(norm([NOSTRIL_AT[0], NOSTRIL_AT[1], NOSTRIL_AT[2] * side])))
    const along = norm(tangent(add(up, [0, 0, side], 0.75), n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.004), NOSTRIL_HEAD, 0, [along, across, n]))
    nostrils.push(ellipsoid('nostril', add(add(p, along, 0.03), n, 0.003), NOSTRIL_TAIL, 0, [along, across, n]))
  }

  // mouth: one narrow groove from a small upturned corner at one cheek, forward along the lower third of the muzzle,
  // round its lower front and back to the other corner, with the upper lip swelling just over it
  const ctrl = (k: number, t: number) => {
    const u = t * (MOUTH_CTRL.length - 1)
    const i = Math.min(MOUTH_CTRL.length - 2, Math.floor(u))
    return MOUTH_CTRL[i]![k]! + (MOUTH_CTRL[i + 1]![k]! - MOUTH_CTRL[i]![k]!) * (u - i)
  }
  // the rough line (with each sample's groove radius): the left side forward, the front arc, the right side back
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
  const normals = line.map((p) => gradient(f, ...p))
  line.forEach((p, i) => {
    const n = normals[i]!
    const r = radii[i]!
    const u = norm(tangent(up, n))
    const P = add(p, n, -r * 0.3)
    upper.push(add(add(P, u, r * 0.95), n, r * 0.25 - LIP * 0.3))
    // the ink runs a little under the groove's middle, on its lower wall, which still shows from above past the lip
    line[i] = add(p, u, -r * 0.35)
  })
  const lips: Part[] = [tube('lip', upper, radii.map((r) => Math.max(LIP, r * 0.8)), 0)]
  /** how much finer the mouth's ink line is at a point along it (0 one corner … 1 the other): a clean line down the
   * sides, finer round the front (a faint smile), fading out at the corners */
  const lineTaper = (t: number) => {
    const mid = Math.abs(t - 0.5) * 2
    return MOUTH_LINE.side + (MOUTH_LINE.front - MOUTH_LINE.side) * (1 - smooth(0.12, 0.34, mid)) + 0.004 * smooth(0.94, 1, mid)
  }
  const mouthC: V3 = mul(line.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / line.length)
  const mouthR = Math.max(...line.map((q) => Math.hypot(...sub(q, mouthC)))) + 0.06
  /** the slit and its pocket: negative inside (burro units, roughly) */
  /** how far in from the mouth line p is, across the slab (burro units) */
  const inwardAt = (l: V3) => {
    let inward = Infinity
    for (let i = 0; i < lineLocal.length - 1; i++) {
      const a = lineLocal[i]!
      const b = lineLocal[i + 1]!
      const ex = b[0] - a[0]
      const ez = b[2] - a[2]
      const k = Math.min(1, Math.max(0, ((l[0] - a[0]) * ex + (l[2] - a[2]) * ez) / (ex * ex + ez * ez || 1)))
      inward = Math.min(inward, Math.hypot(l[0] - a[0] - ex * k, l[2] - a[2] - ez * k))
    }
    return inward * HEAD_K
  }
  const slit = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 1
    const l = hlocal(p)
    const inward = inwardAt(l)
    const up = (l[1] - slitY(l[0], l[2])) * HEAD_K - SLIT.rise * inward
    const dy = Math.abs(up) - Math.min(up > 0 ? SLIT.hMax : SLIT.hMaxDown, SLIT.h + SLIT.grow * inward)
    // the largest of the three (a smooth max): inside only where all say inside
    return -smin(smin(-dy, SLIT.depth - inward, SLIT.k), -(SLIT.back - l[0]) * HEAD_K, SLIT.k)
  }
  /** how much of the head's weight at p the jaw takes: all of it under the slit (and its rising pocket), none over it */
  const jawShare = (p: V3) => {
    const l = hlocal(p)
    const ramp = JAW.ramp + (JAW.rampBack - JAW.ramp) * (1 - smooth(SLIT.back - 0.03, SLIT.back + 0.02, l[0]))
    const mid = slitY(l[0], l[2]) + (SLIT.rise * Math.min(inwardAt(l), SLIT.depth)) / HEAD_K
    return smooth(-ramp, ramp, mid - l[1]) * smooth(JAW.fade[0], JAW.fade[1], l[0])
  }
  /**
   * The mouth's ink line at p (see tileMaterial's `line`): the offset to the nearest point of the line along the
   * surface (its part along the surface normal there dropped, so the groove's floor right under the line is on it) and
   * the taper there.
   */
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

  /** the face carved into a field */
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      const p: V3 = [x, y, z]
      let d = base(x, y, z)
      for (const s of sockets) d = -smin(-d, Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) - s.r, 0.02)
      for (const l of lips) if (near(l, p, 0.05)) d = smin(d, l.dist(x, y, z), 0.016)
      // (rounded enough that the lips' edges don't step along the mesher's grid)
      d = -smin(-d, slit(p), 0.011)
      for (const o of nostrils) if (near(o, p, 0.03)) d = -smin(-d, o.dist(x, y, z), 0.008)
      return d
    }
  /**
   * The nostrils' ink: only past a little depth, so the rim still reads by shading, and darkest deepest in (see
   * MOUTH_INK). The slit's walls darken the same way, so the open mouth shows a dark pocket behind plum lips (the
   * pocket rises away from the skin, so all of it is deep enough). The mouth's line is its own ink (lineAt).
   */
  const inkAt = (p: V3) => {
    const depth = Math.max(0, -f(...p))
    const o = nearest(nostrils, p, 0.03)
    const nose = o < 0.05 ? o + 0.007 - 1.5 * depth : 1
    return slit(p) < 0.014 ? Math.min(nose, 0.004 - SLIT_INK * depth) : nose
  }
  /** a baked darkening deep in the nostrils */
  const shadeAt = (p: V3) => {
    if (nearest(nostrils, p, 0.03) > 0.01) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / NOSTRIL_SHADE.depth))
    return 1 - NOSTRIL_SHADE.dark * k * k * (3 - 2 * k)
  }
  const nose = hitSurface(f, hat(MUZZLE_END), hdir([1, 0.2, 0])).p
  /** in the mouth: on the slit's walls or in its pocket */
  const inMouth = (p: V3) => slit(p) < 0.01
  return { eyes, nose, mouth: line, inMouth, carve, inkAt, lineAt, shadeAt, jawShare }
}

// ── flaps ───────────────────────────────────────────────────────────────────
const tint = (rgb: Rgb, k: number): Rgb => [rgb[0] * k, rgb[1] * k, rgb[2] * k]
/** the share of sampled flaps kept, per bone (BONES order): a sparse fringe, mostly on the tail; the body, legs and
 * ears keep a clean mosaic edge like the fox's and the colibrí's, the head nearly none */
const FLAP_KEEP = [0.08, 0.06, 0.05, 0.12, 0.12, 0.3, 0.08, 0.08, 0.08, 0.08, 0.08, 0.08, 0.08, 0.08, 0.05]

/**
 * Silhouette flaps over the body, grouped by the bone they ride on, thinned per bone (FLAP_KEEP). None on the stripes
 * (the mane's fringe is its cards; the collar, girth band and cuffs stay clean bands), the hooves, the mouth and all
 * of its pocket (its walls are silhouettes too, deep inside, where a flap reads as a paper scrap in the mouth), the cream
 * (face and belly) or the belly's underside, so those outlines stay calm. The legs' and tail's hang down, the rest lie
 * down and back.
 */
function bodyFlaps(
  body: THREE.BufferGeometry,
  tiles: Tiles,
  s: OutlineFlapSettings,
  weights: (p: V3) => Float64Array,
  avoid: { p: V3; r: number }[],
  inMouth: (p: V3) => boolean,
  maneDist: Field,
): Flap[][] {
  const toward = norm([-1, -0.45, 0])
  const mane = (p: V3) => STRIPES.includes(regionAt(tiles, p)) && maneDist(...p) < 0.012
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => Math.hypot(p[0] - a.p[0], p[1] - a.p[1], p[2] - a.p[2]) < a.r) || inMouth(p)) return null
      const r = regionAt(tiles, p)
      const b = dominant(weights(p))
      if (r === 'hoof' || r === 'cream' || mane(p) || (STRIPES.includes(r) && b !== TAIL_BONE)) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? PALETTE[r] : null
    },
    (p) => {
      const b = dominant(weights(p))
      if (b === 3 || b === 4) return EARS[b - 3]!.dir
      return b === TAIL_BONE || b >= 6 ? [0, -1, 0] : toward
    },
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    // the belly's underside: no fringe, a clean edge between the legs
    if (b === 0 && f.n[1] < -0.5) continue
    if (regionAt(tiles, f.p) === 'dusk' || regionAt(tiles, f.p) === 'pink') {
      // the ears' tips and inner edges: small and flat, so the soft rounded tip still reads
      f.scale *= 0.6
      f.lift *= 0.5
    } else if (f.n[1] > 0.6) {
      // the top of the back and head: small and nearly flat, so the outline stays smooth
      f.scale *= 0.65
      f.lift *= 0.5
    }
    out[b]!.push(f)
  }
  return out
}

/** the mane's fringe cards along each side of the crest, withers to forelock */
const MANE_CARDS = 46
/** where the forelock tuft starts along the crest (0 withers … 1 between the ears), and its forward fan of strips */
const FORELOCK_U = 0.84
const FORELOCK = { rows: 3, perRow: 5 }

/**
 * Fixed paper cards (../paper/flaps.ts surface mode): a fringe of thin strips along both sides of the mane's crest,
 * each turned and lifted a little differently so they fan out like cut paper, standing taller and fanning forward at
 * the forelock tuft between the ears (so it reads head-on too), and a tassel of cards hanging off the tail's bulb in
 * rings of the four stripe colours. Grouped by bone.
 */
function paperCards(f: Field, tiles: Tiles, weights: (p: V3) => Float64Array): Flap[][] {
  const out: Flap[][] = BONES.map(() => [])
  const rand = seeded(29)
  // the mane: strips rooted just under the crest's top, standing up (a touch back), facing out to either side
  for (let i = 0; i < MANE_CARDS; i++) {
    const u = 0.03 + (0.95 * i) / (MANE_CARDS - 1)
    for (const side of [1, -1] as const) {
      // the two rows are staggered by half a strip
      const us = Math.min(1, u + (side === 1 ? 0 : 0.5 / MANE_CARDS))
      const x = MANE_X[0] + (MANE_X[1] - MANE_X[0]) * us
      const { p, n: nrm } = hitSurface(f, [x, 2.2, side * 0.006], [0, -1, 0], 2.2)
      const root = add(p, nrm, -0.022)
      const color = PALETTE[regionAt(tiles, add(p, nrm, -0.02))]
      // the forelock: taller, more upright, tipped forward and fanned out toward the front
      const tuft = smooth(FORELOCK_U, 0.96, us)
      // each strip turned a little about the vertical, so the row isn't one flat sheet
      const yaw = (rand() - 0.5) * 0.7 + side * tuft * 0.75
      out[dominant(weights(p))]!.push({
        p: root,
        n: [Math.sin(yaw), 0, side * Math.cos(yaw)],
        dir: norm(add(nrm, [-0.25 + 0.4 * tuft, 0, 0])),
        lift: 0.12 + rand() * 0.32 - 0.1 * tuft,
        color: tint(color, 0.96 + rand() * 0.1),
        scale: (0.95 + rand() * 0.2) * (0.72 + 0.35 * Math.sin(Math.PI * Math.min(1, u * 1.1 * (1 - tuft) + 0.5 * tuft))) * (1 + 0.3 * tuft),
      })
    }
  }
  // the forelock's front: a small fan of strips facing forward, standing up out of the crest's end (so the tuft reads
  // head-on), in the stripe colours
  const end = hitSurface(f, [MANE_X[1] - 0.02, 2.2, 0], [0, -1, 0], 2.2)
  for (let r = 0; r < FORELOCK.rows; r++)
    for (let i = 0; i < FORELOCK.perRow; i++) {
      const w = (i + 0.5) / FORELOCK.perRow - 0.5
      out[HEAD_BONE]!.push({
        p: add(add(end.p, end.n, -0.018), [0.014 * r - 0.03, 0, w * 0.04]),
        n: norm([1, 0, w * 1.6]),
        dir: norm([0.25 - 0.1 * r, 1, w * 1.4]),
        lift: 0.05 + rand() * 0.1,
        color: tint(PALETTE[STRIPES[(i + r * 2) % 4]!], 0.96 + rand() * 0.1),
        scale: (1.35 + rand() * 0.25) * (1 - Math.abs(w) * 0.5),
      })
    }
  // the tassel: rings of cards around the bulb's upper half, hanging down past it, one stripe colour per ring
  const rings = 5
  for (let r = 0; r < rings; r++) {
    const lat = 0.9 - (r / (rings - 1)) * 1.2
    const around = 9 + r
    for (let i = 0; i < around; i++) {
      const th = ((i + (r % 2) * 0.5) / around) * Math.PI * 2 + rand() * 0.2
      const dir: V3 = [Math.cos(lat) * Math.cos(th), Math.sin(lat), Math.cos(lat) * Math.sin(th)]
      const p: V3 = add(TASSEL_C, [dir[0] * TASSEL_R[0], dir[1] * TASSEL_R[1], dir[2] * TASSEL_R[2]])
      const nrm = norm([dir[0] / TASSEL_R[0], dir[1] / TASSEL_R[1], dir[2] / TASSEL_R[2]])
      out[TAIL_BONE]!.push({
        p: add(p, nrm, -0.004),
        n: nrm,
        dir: [0, -1, 0],
        lift: 0.25 + rand() * 0.3,
        color: tint(PALETTE[STRIPES[r % 4]!], 0.92 + rand() * 0.14),
        scale: 1.2 + rand() * 0.3,
      })
    }
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Burro {
  /** the whole body, skinned to BONES; it carries `ink` (the nostrils), `inkLine` (the mouth), `shade` (the ear cups' and nostrils'
   * baked shadow) and `planeBias` (the face's tiles face forward) for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  /** silhouette flaps per bone */
  flaps: Flap[][]
  /** mane, forelock and tassel cards per bone */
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
  min[1] = Math.max(min[1]!, -0.04)
  min[2] = Math.max(min[2]!, -0.52)
  max[2] = Math.min(max[2]!, 0.52)
  return { min, max }
}

/**
 * How strongly the forehead's tiles prefer the plane facing forward (x): their rows then run straight across the brow
 * head-on, instead of the up-facing plane's rows, which curl into rings round the dome. Only from the skull's top
 * (head-local x, FACE_SPAN[0]) to the stop in front of the eyes (FACE_SPAN[1]): the muzzle's top beyond it faces up
 * ~65°, where a forward bias only ties the two planes (tiles of both, every which way), so it keeps the up-facing
 * plane outright and the seam falls on the stop's tight bend, where it is narrow.
 */
const FACE_BIAS = 0.55
const FACE_SPAN: [number, number, number, number] = [-0.12, 0.0, 0.13, 0.19]
const BELLY_BIAS = 0.3
/** the neck's sides keep their tiles on the side plane (z) up to the crest, so the collar's top ends don't sit on the
 * point where all three planes meet (tiles of each, in shards) */
const NECK_BIAS = 0.3

/** `simplify`: null keeps the mesher's full grid (for comparison, ?mesh=full). */
export function buildBurro(eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Burro {
  const core = bodyParts()
  const coreField = fieldOf(core)
  const { part: mane, len: maneLen } = manePart(coreField)
  const parts = [...core, mane]
  const plain = fieldOf(parts)
  const { eyes, nose, mouth, inMouth, carve, inkAt, lineAt, shadeAt, jawShare } = face(plain, eyeScale)
  const f = carve(plain)
  const b = bounds(parts, 0.04)
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  const weights = skinner(parts, jawShare)
  const pos = body.attributes.position as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const bias = new Float32Array(pos.count * 3)
  // the lips' rim and the mouth's line are interpolated between vertices: there the vertices stay put (see INK_KEEP)
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    // the mouth's crease and the nostrils, as ink (see MOUTH_INK)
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
    // the forehead in front of the ears (the head bone's own skin) lays its tiles on the forward plane
    const w = weights(p)
    const hx = hlocal(p)[0]
    bias[i * 3] = FACE_BIAS * w[HEAD_BONE]! * smooth(FACE_SPAN[0], FACE_SPAN[1], hx) * (1 - smooth(FACE_SPAN[2], FACE_SPAN[3], hx))
    // and the belly's sides keep theirs on the side plane (z) down to where it turns under, so its edge seen from the
    // side is a clean mosaic rather than a jumble of both planes
    bias[i * 3 + 2] = BELLY_BIAS * w[0]! * smooth(0.56, 0.46, p[1]) + NECK_BIAS * w[1]!
    const line = inkLine.subarray(i * 4, i * 4 + 3)
    lock[i] = (ink[i]! < INK_KEEP && ink[i]! > -INK_DEEP) || Math.hypot(line[0]!, line[1]!, line[2]!) < INK_KEEP ? 1 : 0
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  addSkin(body, weights)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(parts, b.min, dims, maneLen, coreField)
  const avoid = [
    ...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })),
    { p: nose, r: 0.12 },
    ...mouth.map((p) => ({ p, r: 0.04 })),
  ]
  // the flaps are scattered over the full mesh, so they sit the same with or without simplification
  const flaps = bodyFlaps(body, tiles, flapSettings, weights, avoid, inMouth, mane.dist)
  return { body: simplify ? simplifyMesh(body, simplify, lock) : body, tiles, eyes, flaps, cards: paperCards(f, tiles, weights) }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface BurroPose {
  /** whole-body bob (model units) and breath (a tiny vertical swell, about the ground) */
  bob: number
  breath: number
  /** neck raise and head nod (rad, + = up), head turn (+ = toward the burro's left) */
  neck: number
  nod: number
  headYaw: number
  /** per ear [left, right]: lean back (rad) and splay outward (rad) */
  earBack: [number, number]
  earOut: [number, number]
  /** tail: swing to the side (rad) and lift back (rad) */
  tailSwing: number
  tailLift: number
  /** per leg FL, FR, BL, BR: hip swing (+ = forward) and knee bend (+ = hoof back) */
  hip: [number, number, number, number]
  knee: [number, number, number, number]
  /** the jaw: open (rad, + = the lower lip drops) and a sideways grind (rad, + = toward the burro's left) */
  jaw: number
  jawSide: number
}

/** A clean standing pose: square on its legs, ears up, tail lifted just off the rump. */
export const FROZEN: BurroPose = {
  bob: 0,
  breath: 1,
  neck: 0,
  nod: 0,
  headYaw: 0,
  earBack: [0.04, 0.04],
  earOut: [0.04, 0.04],
  tailSwing: 0,
  tailLift: 0.12,
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
  jaw: 0,
  jawSide: 0,
}

/** one stride (s) */
const STRIDE = 1.15
/** leg phases: diagonal pairs (FL with BR, FR with BL) move together */
const LEG_PHASE = [0, Math.PI, Math.PI, 0]

/** How much of each motion (1 = as designed, 0 = still) and the stride rate (× the walk's). */
export interface BurroAmount {
  legs: number
  head: number
  ears: number
  tail: number
  bob: number
  rate: number
}

export const BURRO_AMOUNT: BurroAmount = { legs: 1, head: 1, ears: 1, tail: 1, bob: 1, rate: 1 }

/** The walk cycle on the spot, with a slow breath under it. */
export function walkPose(t: number, headYaw = 0, a: BurroAmount = BURRO_AMOUNT): BurroPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const hip = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.4 : 0.36) * Math.sin(ph + o)) as BurroPose['hip']
  // the knee folds while the leg swings forward (hip angle rising), lifting the hoof well clear
  const knee = LEG_PHASE.map((o) => a.legs * 0.95 * Math.max(0, Math.cos(ph + o)) ** 1.3) as BurroPose['knee']
  const slow = Math.sin(2 * Math.PI * 0.27 * t)
  return {
    // lowest when the legs are spread (twice a stride), so the planted hooves stay on the ground
    bob: -a.bob * 0.017 * (1 - Math.cos(2 * ph)),
    breath: 1 + 0.008 * Math.sin((2 * Math.PI * t) / 3.4),
    neck: a.head * 0.08 * Math.sin(2 * ph + 1.1),
    nod: a.head * 0.14 * Math.sin(2 * ph + 0.3),
    headYaw,
    // the ears flop with each step (lagging the nod) and drift slowly
    earBack: [0.1 + a.ears * (0.22 * Math.sin(2 * ph - 0.6) + 0.05 * slow), 0.1 + a.ears * (0.22 * Math.sin(2 * ph - 0.2) - 0.05 * slow)],
    earOut: [0.08 + a.ears * 0.15 * Math.sin(ph + 0.4), 0.08 - a.ears * 0.15 * Math.sin(ph + 0.4)],
    tailSwing: a.tail * 0.42 * Math.sin(ph + 0.9),
    tailLift: 0.16 + a.tail * 0.1 * Math.sin(2 * ph),
    hip,
    knee,
    jaw: 0,
    jawSide: 0,
  }
}

/** A trot: the walk's diagonal gait, quicker, with longer strides and a springier bounce (the ears bounce more). */
export function trotPose(t: number, headYaw = 0, a: BurroAmount = BURRO_AMOUNT): BurroPose {
  const p = walkPose(t, headYaw, { ...a, rate: a.rate * 1.75, legs: a.legs * 1.15, bob: a.bob * 2.4, ears: a.ears * 1.3 })
  return { ...p, neck: p.neck + 0.06, tailLift: p.tailLift + 0.08 }
}

/**
 * Standing about: square on its legs, a slow breath, the head looking around (held turns), the ears flopping
 * on their own, the tail swishing now and then, and a front hoof stamping every few seconds.
 */
export function idlePose(t: number, headYaw = 0, a: BurroAmount = BURRO_AMOUNT): BurroPose {
  const looks: [number, number][] = [
    [0, 0],
    [0.35, 0.05],
    [0.35, -0.08],
    [-0.25, 0.02],
    [0, 0.12],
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
  // a tail swish every 2.6 s, a front hoof stamp every 4.3 s
  const sw = (t % 2.6) / 2.6
  const swish = Math.sin(sw * Math.PI * 4) * Math.exp(-(((sw - 0.25) / 0.18) ** 2))
  const st = (t % 4.3) / 4.3
  const stamp = Math.exp(-(((st - 0.5) / 0.05) ** 2))
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  return {
    ...FROZEN,
    bob: a.bob * -0.006 * (1 - breath),
    breath: 1 + a.bob * 0.012 * breath,
    neck: a.head * (0.03 * breath + 0.5 * look[1]! * 0.5),
    nod: a.head * look[1]!,
    headYaw: headYaw + a.head * look[0]!,
    earBack: [0.04 + a.ears * 0.5 * flick(3.1, 0.2), 0.04 + a.ears * 0.5 * flick(3.9, 0.65)],
    earOut: [0.04 + a.ears * 0.05 * Math.sin(t * 0.9), 0.04 + a.ears * 0.05 * Math.sin(t * 0.7 + 1)],
    tailSwing: a.tail * 0.5 * swish,
    tailLift: 0.12 + a.tail * 0.06 * Math.abs(swish),
    hip: [a.legs * 0.25 * stamp, 0, 0, 0],
    knee: [a.legs * 0.8 * stamp, 0, 0, 0],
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

/** one graze (s): down, three bites, back up, chewing, and a moment's pause before the next */
const EAT = 6.6
/** the grazing reach: the neck lowered and the head nodded back up (rad), so the muzzle points down and forward
 * (−0.9 rad in all) and the front of the mouth, not its underside, meets a tall tuft well ahead of the front legs. A
 * steeper head (−1.15) turned the opening back toward the chest, away from the grass, and hung the jaw under it like a
 * sack. (Reaching the bare ground takes the neck past −1.3, folding it into the chest.) The front legs splay a little,
 * one ahead of the other. */
const GRAZE = { neck: -1.1, nod: 0.7, hipF: [0.12, -0.08] as [number, number] }
/** the grass tuft the burro grazes: its centre (x, burro space, on the ground) and its height (its tips reach the front
 * of the mouth, at about (1.01, 0.21)) */
export const GRASS = { x: 1.0, h: 0.25 }
/** how wide the jaw opens (rad): for each bite, and while chewing (the jaw is short, from the hinge partway along the
 * mouth, so these open the front of the mouth about 0.1 and 0.03). A bite opens enough to see through the mouth, past
 * the far side's lips (see SLIT). */
const JAW_OPEN = { bite: 0.42, chew: 0.13 }

/**
 * Grazing: the neck lowers and the head noses down into a tuft of grass (–0.8 s), the mouth opening as it arrives;
 * three bites, each an open, a snap shut and a short tug tearing to one side (–2.8 s); the head comes up with the mouthful (–3.5 s) and
 * chews with a sideways grind, the jaw opening a little each time (–5.9 s); ears relaxed, a tail swish.
 */
export function eatPose(t: number, headYaw = 0, a: BurroAmount = BURRO_AMOUNT): BurroPose {
  const u = (t * a.rate) % EAT
  const down = keyed(
    [
      [0, 0],
      [0.8, 1],
      [2.85, 1],
      [3.5, 0],
    ],
    u,
  )
  // the bites: the jaw opens as the muzzle presses in, snaps shut, and the head tugs, tearing the mouthful off to one
  // side (a short pull, so the mouth stays in the tuft: a bigger one lifted it clear and read as bobbing)
  let bite = 0
  let tug = 0
  let tear = 0
  ;[0.65, 1.35, 2.05].forEach((at, i) => {
    const x = u - at
    if (x < 0 || x > 0.7) return
    // open over 0.3 s, shut in 0.1 s, then the tug
    bite = Math.max(bite, x < 0.3 ? smooth(0, 0.3, x) : 1 - smooth(0.3, 0.4, x))
    const k = smooth(0.35, 0.45, x) * (1 - smooth(0.45, 0.7, x))
    tug = Math.max(tug, k)
    tear += k * (i % 2 ? -1 : 1)
  })
  // chewing with the head up: the jaw opening a little and grinding sideways, about twice a second
  const chewOn = smooth(3.3, 3.6, u) * (1 - smooth(5.6, 5.9, u))
  const cp = 2 * Math.PI * 2.1 * (u - 3.3)
  const chewOpen = chewOn * (0.5 - 0.5 * Math.cos(cp))
  const grind = chewOn * Math.sin(cp - 0.8)
  const wg = smooth(4.6, 4.7, u) * (1 - smooth(5.3, 5.5, u))
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  return {
    ...FROZEN,
    bob: a.bob * -0.006 * (1 - breath),
    breath: 1 + a.bob * 0.012 * breath,
    neck: a.head * (GRAZE.neck * down + 0.025 * tug + 0.02 * chewOpen),
    nod: a.head * (GRAZE.nod * down + 0.04 * tug - 0.03 * chewOpen + 0.05 * chewOn),
    headYaw: headYaw * (1 - down) + a.head * (0.14 * tear + 0.05 * grind),
    // the ears droop back, relaxed, while it grazes, and twitch forward on each tug
    earBack: [0.04 + a.ears * (0.3 * down - 0.15 * tug), 0.04 + a.ears * (0.3 * down - 0.15 * tug)],
    earOut: [0.04 + a.ears * (0.18 * down + 0.05 * grind), 0.04 + a.ears * (0.18 * down - 0.05 * grind)],
    tailSwing: a.tail * 0.5 * wg * Math.sin(2 * Math.PI * 4 * u),
    tailLift: 0.12 + a.tail * 0.08 * wg,
    hip: [a.legs * GRAZE.hipF[0] * down, a.legs * GRAZE.hipF[1] * down, 0, 0],
    jaw: a.head * (JAW_OPEN.bite * bite + JAW_OPEN.chew * chewOpen),
    jawSide: a.head * 0.06 * grind,
  }
}

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: BurroPose) {
  const [root, neck, head, earL, earR, tail] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  root.position.y = pose.bob
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  neck.rotation.set(0, 0, pose.neck)
  head.rotation.set(0, -pose.headYaw, pose.nod, 'YZX')
  // + about x swings a left (+z) ear outward; + about z leans it back
  earL.rotation.set(pose.earOut[0], 0, pose.earBack[0])
  earR.rotation.set(-pose.earOut[1], 0, pose.earBack[1])
  // the tail hangs below its pivot: − about z lifts it back off the rump
  tail.rotation.set(pose.tailSwing, 0, -pose.tailLift)
  for (let i = 0; i < 4; i++) {
    bones[6 + i]!.rotation.set(0, 0, pose.hip[i]!)
    bones[10 + i]!.rotation.set(0, 0, -pose.knee[i]!)
  }
  // − about z drops the lower lip
  bones[JAW_BONE]!.rotation.set(0, pose.jawSide, -pose.jaw, 'YZX')
}
