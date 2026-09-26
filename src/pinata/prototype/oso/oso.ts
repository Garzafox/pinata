// PROTOTYPE — el oso, the piñata black bear (Ursus americanus, the oso negro of northern Mexico's sierras), built
// procedurally once, standing on all fours, then posed by bones. The adult build (side-walking.jpg): a long, level,
// deep barrel with a heavy, round rump and rolling shoulders, the head carried low and forward on a thick neck, a
// straight muzzle, heavy legs on big paws, a bold cream chest V; blue-black paper, a warm tan muzzle.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): rump, barrel, shoulders and chest ellipsoids (the back
//             nearly level, no grizzly hump), a short thick neck carrying the head low and forward, a broad skull with
//             cheek ruffs, a straight tapering muzzle with a leathery nose pad bulging past the lower jaw, round
//             half-disc cupped ears set wide on the crown, four short thick legs (3-point tubes unioned with a tiny blend) on big flat
//             plantigrade paws (soles cut flat on the ground, the hind heel down, the fore paws turned a little in), a
//             stub of a tail. Eye sockets, comma nostrils and the mouth (a slit right through the muzzle in front of
//             the corners, lips pressed shut at rest by the jaw's rest pose) are carved in.
//             Oso space: +x forward (muzzle), +y up (the ground is y = 0), +z the bear's left; world units (the fox's).
//   regions — a 3D grid of regions painted per part (blue-black paper, a tan muzzle from the sculpted
//             muzzle's own distance, a cream chest crescent, a collar of three bands behind the ears and cuffs above
//             the paws); ../paper/tileMaterial.ts lays paper tiles over it, one region per tile. The paw soles are bare;
//             the nose pad, nostrils, mouth and the ear cups are ink (per fragment).
//   skin    — 14 bones (root, neck, head, both ears, an upper and a lower bone per leg, the jaw); softmax weights over
//             part groups, the nearest leg only, the neck/head split by the distance along the neck.
//   flaps   — sparse tile-sized paper flaps at the silhouette only: the back line, the rump, the backs of the legs and
//             the cheek ruff.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (a bigger animal gets more tiles, never bigger ones). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size (the burro's). */
const MESH_H = 0.011
/** The body's simplification: about half a mesher cell, the normals weighed 3 (the cerdo's, the vaca's); only the
 * mouth's slit and lips are pinned (see lock in buildOso). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0055, weights: { normal: 3, planeBias: 4, ink: 3 } }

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
const dist3 = (x: number, y: number, z: number, c: V3) => Math.hypot(x - c[0], y - c[1], z - c[2])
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

// ── the build's numbers ───────────────────────────────────────────────────
/** [x, y, radius] */
type N3 = [number, number, number]
interface Shape {
  /** the barrel: a tube along the spine [x, y, r] from the rump to the withers (a level back, no hump) */
  spine: N3[]
  /** body masses (centre, radii): the round rump, the belly under the barrel, the shoulders, the chest */
  rump: { c: V3; r: V3 }
  belly: { c: V3; r: V3 }
  shoulder: { c: V3; r: V3 }
  chest: { c: V3; r: V3 }
  /** the neck's spine [x, y, r] from the shoulders to the back of the head */
  neck: N3[]
  /** the head's centre (the cranium), its pitch (+ = muzzle up) and its size (× the head-local numbers) */
  head: V3
  pitch: number
  headK: number
  /** the muzzle's length past the stop (× head-local), and the ears' size */
  muzzle: number
  ear: number
  /** legs: fore and hind x, z, the fore leg's spine [dx, y, r] and the hind leg's, the paws [dx, length, width, height] */
  foreX: number
  hindX: number
  foreZ: number
  hindZ: number
  fore: N3[]
  hind: N3[]
  forePaw: [number, number, number, number]
  hindPaw: [number, number, number, number]
  /** the hind thigh (offset from the hip, radii) */
  thigh: { at: V3; r: V3 }
  /** the eye's size (× the head's) */
  eye: number
  /** the chest crescent: its V's lowest point (y), how steeply its arms rise, half-thickness, how far out its arms reach */
  crescent: { y: number; rise: number; half: number; reach: number }
  /** the tail nub */
  tail: { c: V3; r: V3 }
}

/** the adult build: a long, level, deep barrel, a heavy, round rump and rolling shoulders, the head low and forward */
const SHAPE: Shape = {
  spine: [
    [-0.62, 0.9, 0.34],
    [-0.15, 0.89, 0.34],
    [0.3, 0.91, 0.34],
  ],
  rump: { c: [-0.64, 0.88, 0], r: [0.42, 0.39, 0.39] },
  belly: { c: [-0.02, 0.8, 0], r: [0.42, 0.25, 0.38] },
  shoulder: { c: [0.32, 0.91, 0], r: [0.34, 0.33, 0.39] },
  chest: { c: [0.46, 0.8, 0], r: [0.28, 0.28, 0.31] },
  neck: [
    [0.44, 0.94, 0.31],
    [0.62, 0.96, 0.27],
    [0.78, 0.99, 0.23],
  ],
  head: [0.96, 1.02, 0],
  pitch: -0.26,
  headK: 1.22,
  muzzle: 0.96,
  ear: 1.12,
  foreX: 0.44,
  hindX: -0.6,
  foreZ: 0.22,
  hindZ: 0.23,
  fore: [
    [0, 0.84, 0.2],
    [0.02, 0.46, 0.145],
    [0.04, 0.13, 0.107],
  ],
  hind: [
    [0, 0.82, 0.19],
    [0.1, 0.46, 0.145],
    [-0.06, 0.12, 0.107],
  ],
  forePaw: [0.05, 0.15, 0.118, 0.075],
  hindPaw: [0.02, 0.18, 0.112, 0.072],
  thigh: { at: [-0.05, -0.14, 0.0], r: [0.25, 0.31, 0.17] },
  eye: 0.53,
  crescent: { y: 0.66, rise: 0.55, half: 0.048, reach: 0.23 },
  tail: { c: [-1.04, 1.0, 0], r: [0.06, 0.055, 0.055] },
}

// ── the head (head-local: x forward along the muzzle, y up off it, z left) ───────────────────────────────────────
/** the stop: head-local x past which the muzzle is stretched by the shape's `muzzle` */
const STOP_X = 0.08
/** the cranium: broad and round */
const CRANIUM = { c: [0, 0, 0] as V3, r: [0.2, 0.18, 0.2] as V3 }
/** the brow over the stop, blended wide, so the profile runs from the forehead down the muzzle with almost no stop */
const BROW = { c: [0.085, 0.055, 0] as V3, r: [0.13, 0.1, 0.15] as V3, k: 0.08 }
/** the cheek ruffs: round masses under and behind the eyes, so head-on the face is broad and tapers to the muzzle */
const CHEEK = { c: [-0.02, -0.055, 0.125] as V3, r: [0.15, 0.13, 0.105] as V3, k: 0.08 }
/** the muzzle: a straight tapering tube from the stop to the nose (a Roman profile) */
const MUZZLE: N3[] = [
  [0.08, 0.005, 0.105],
  [0.33, -0.022, 0.07],
]
const MUZZLE_K = 0.07
/** the nose pad: a leathery dome on the muzzle's end, bulging a little past the lower jaw */
const PAD = { c: [0.352, -0.012, 0] as V3, past: 0.024, r: [0.05, 0.046, 0.056] as V3, k: 0.028 }
/** the lower jaw: a tube under the muzzle, tapering to the chin a little behind the nose pad, as wide as the muzzle
 * over it (flattened top to bottom instead: a jaw narrower than the upper lip left the shut lips' cut faces showing as
 * a dark wedge under the overhang) */
const JAW_T: N3[] = [
  [0.05, -0.1, 0.1],
  [0.3, -0.108, 0.068],
]
const JAW_FLAT = 0.9
const JAW_K = 0.06
const CHIN = { c: [0.28, -0.13, 0] as V3, r: [0.055, 0.038, 0.06] as V3, k: 0.04 }
/** the tan muzzle mask: a round envelope over the muzzle's front (head-local), cut by the sculpted muzzle's own
 * distance (so its edge is curved, following the form) */
const TAN = { c: [0.36, -0.07, 0] as V3, r: [0.31, 0.17, 0.14] as V3, skin: 0.022 }

/** the ears: round cupped discs on the crown's corners, facing forward and a little out, tipped up and out */
const EAR_BASE: V3 = [-0.06, 0.14, 0.12]
const EAR_DIR: V3 = [-0.15, 1, 0.55]
/** the disc (× the ear's size): its half-width across, its half-height along EAR_DIR, and its centre's lift off the
 * base; the lower half sinks into the crown, so what shows is a round half-disc a little taller than half its width
 * (a round tip: a cone chain's taper read as a mouse's or a rabbit's tall oval) */
const EAR_DISC = { r: 0.078, up: 0.073, lift: 0.024 }
/** front-to-back thickness as a fraction of the width: thick enough for a real rim round the cup */
const EAR_FLAT = 0.62
/** the cup: a smaller disc in front of the face, sunk in (fractions of the disc's radii; `rise` lifts it toward the
 * part of the ear that shows) */
const EAR_CUP = { r: 0.64, front: 0.55, depth: 0.72, rise: 0.1 }
/** the hollow's ink: its own band (see OSO_INK), by the hollow's signed distance, steep so its edge is a hairline */
const EAR_INK = { band: -0.097, floor: -0.1, slope: 18, margin: 0.002, near: 0.012 }

// ── the design: every number derived from the shape ───────────────────────────────────────────────────────────
function design() {
  const S = SHAPE
  const HC = S.head
  const HK = S.headK
  const hc = Math.cos(S.pitch)
  const hs = Math.sin(S.pitch)
  const hdir = (l: V3): V3 => [l[0] * hc - l[1] * hs, l[0] * hs + l[1] * hc, l[2]]
  /** head-local → oso space (the muzzle stretched past the stop) */
  const hat = (l: V3): V3 => add(HC, hdir([l[0] > STOP_X ? STOP_X + (l[0] - STOP_X) * S.muzzle : l[0], l[1], l[2]]), HK)
  const hr = (r: V3): V3 => mul(r, HK)
  /** oso space → head-local */
  const hlocal = (p: V3): V3 => {
    const q = mul(sub(p, HC), 1 / HK)
    const x = q[0] * hc + q[1] * hs
    return [x > STOP_X ? STOP_X + (x - STOP_X) / S.muzzle : x, -q[0] * hs + q[1] * hc, q[2]]
  }
  const HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
  /** the muzzle's parts' (stretched) ellipsoid: x radii along the muzzle scale with it */
  const mr = (r: V3): V3 => hr([r[0] * S.muzzle, r[1], r[2]])
  /** the nose pad's centre: a fixed way past the muzzle tube's end whatever the muzzle's stretch (stretched with it, a
   * short muzzle's tube end poked through the pad and the leather's ink was lost: a pig's tan disc) */
  const padC: V3 = [MUZZLE[1]![0] + PAD.past / S.muzzle, PAD.c[1], 0]
  return { S, HC, HK, hdir, hat, hr, mr, hlocal, HEAD_AXES, padC }
}
type Design = ReturnType<typeof design>

// ── shape ───────────────────────────────────────────────────────────────────
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
const isFore = (k: LegKey) => k[0] === 'F'
/** the leg's spine: shoulder/hip → elbow/knee → wrist/heel (the lower bone turns at the middle point) */
function legPts(D: Design, k: LegKey): V3[] {
  const S = D.S
  const x = isFore(k) ? S.foreX : S.hindX
  const z = (isFore(k) ? S.foreZ : S.hindZ) * legSide(k)
  return (isFore(k) ? S.fore : S.hind).map(([dx, y]): V3 => [x + dx, y, z])
}
const legR = (D: Design, k: LegKey) => (isFore(k) ? D.S.fore : D.S.hind).map(([, , r]) => r)
/** legs are unioned with each other this softly (no webs), and that union is blended onto the body by LEG_K */
const LEG_UNION_K = 0.008
const LEG_K = 0.07
/** the fore paws turn in this much (rad, pigeon-toed) */
const TOE_IN = 0.16

/** the paw: a broad flattened ellipsoid with four toe pads round its front, the sole cut flat on the ground; for a
 * hind paw the long sole runs back to the heel (plantigrade) */
function pawParts(D: Design, k: LegKey) {
  const pts = legPts(D, k)
  const [x, , z] = pts[pts.length - 1]!
  const [dx, len, wid, h] = isFore(k) ? D.S.forePaw : D.S.hindPaw
  const side = legSide(k)
  // the fore paws turn in toward the midline (their toes toward -side·z)
  const yaw = isFore(k) ? TOE_IN * side : 0.04 * side
  const fwd: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)]
  const lat: V3 = [Math.sin(yaw), 0, Math.cos(yaw)]
  const c: V3 = [x + dx + (isFore(k) ? 0 : 0.03), h * 0.72, z]
  const pad = ellipsoid('paw', c, [len, h, wid], 0, [fwd, [0, 1, 0], lat])
  const toes: Part[] = []
  for (let i = 0; i < 4; i++) {
    const a = (i - 1.5) * 0.42
    const tp = add(add(c, fwd, len * 0.82 * Math.cos(a * 0.8)), lat, wid * 0.78 * Math.sin(a))
    toes.push(ellipsoid('paw', [tp[0], h * 0.48, tp[2]], [0.042, 0.036, 0.036], 0, [fwd, [0, 1, 0], lat]))
  }
  return { pad, toes, c, fwd, len }
}

/** A leg: the tapered 3-point tube, the hind thigh, and the paw blended on, the sole cut flat on y = 0. */
function legPart(D: Design, k: LegKey): Part {
  const pts = legPts(D, k)
  const leg = tube(`leg${k}`, pts, legR(D, k), LEG_K)
  const side = legSide(k)
  const T = D.S.thigh
  const thigh = isFore(k) ? null : ellipsoid('thigh', add(pts[0]!, [T.at[0], T.at[1], T.at[2] * side]), T.r, 0)
  // the fore leg's elbow: a soft mass behind the upper arm, so from the side the leg is thick down to the wrist
  const elbow = isFore(k) ? ellipsoid('elbow', add(pts[1]!, [-0.04, 0.1, 0.01 * side]), [0.14, 0.17, 0.12], 0) : null
  const paw = pawParts(D, k)
  return {
    ...leg,
    br: leg.br + 0.2,
    dist: (px, py, pz) => {
      let d = leg.dist(px, py, pz)
      if (thigh) d = smin(d, thigh.dist(px, py, pz), 0.08)
      if (elbow) d = smin(d, elbow.dist(px, py, pz), 0.07)
      let pd = paw.pad.dist(px, py, pz)
      for (const t of paw.toes) pd = smin(pd, t.dist(px, py, pz), 0.02)
      d = smin(d, pd, 0.05)
      return -smin(-d, py, 0.008)
    },
  }
}

interface Ear {
  part: Part
  /** the ear before its cup is carved, and the cup itself */
  solid: Part
  cup: Part
  base: V3
  dir: V3
}

/** One ear: a round disc up and out off the crown, flattened front to back, its front face cupped by a smaller sunk
 * disc (so the outline is round from every side: a half-disc head-on, a round-topped lens edge-on). */
function earPart(D: Design, side: 1 | -1): Ear {
  const E = D.S.ear * D.HK
  const base = D.hat([EAR_BASE[0], EAR_BASE[1], EAR_BASE[2] * side])
  const d = norm([EAR_DIR[0], EAR_DIR[1], EAR_DIR[2] * side])
  // the cupped face looks forward (and a little out)
  const fv = norm(tangent([1, 0, 0.35 * side], d))
  const lat = norm(cross(d, fv))
  const R = EAR_DISC.r * E
  const Ru = EAR_DISC.up * E
  const c = add(base, d, EAR_DISC.lift * E)
  const solid = ellipsoid(side === 1 ? 'earL' : 'earR', c, [Ru, R, R * EAR_FLAT], 0.05, [d, lat, fv])
  const cupC = add(add(c, d, Ru * EAR_CUP.rise), fv, R * EAR_FLAT + R * EAR_CUP.front - R * EAR_CUP.depth)
  const cup = ellipsoid('cup', cupC, [Ru * EAR_CUP.r, R * EAR_CUP.r, R * EAR_CUP.front], 0, [d, lat, fv])
  return { part: { ...solid, dist: (x, y, z) => -smin(-solid.dist(x, y, z), cup.dist(x, y, z), 0.012) }, solid, cup, base, dir: d }
}
/** the hollow's signed distance (< 0 inside the cup's rim) */
const hollowDist = (e: Ear, p: V3) => {
  const c = e.cup.dist(...p)
  return Math.max(c + e.solid.dist(...p) + EAR_INK.margin, c - EAR_INK.near)
}

/** The head's parts (the ears apart). */
function headParts(D: Design): Part[] {
  const { hat, hr, mr, HEAD_AXES } = D
  const parts: Part[] = []
  parts.push(ellipsoid('cranium', hat(CRANIUM.c), hr(CRANIUM.r), 0.12, HEAD_AXES))
  parts.push(ellipsoid('cranium', hat(BROW.c), hr(BROW.r), BROW.k, HEAD_AXES))
  for (const side of [1, -1]) parts.push(ellipsoid('cheek', hat([CHEEK.c[0], CHEEK.c[1], CHEEK.c[2] * side]), hr(CHEEK.r), CHEEK.k, HEAD_AXES))
  const up = D.hdir([0, 1, 0])
  parts.push(squashed(tube('muzzle', MUZZLE.map(([x, y]) => hat([x, y, 0])), MUZZLE.map(([, , r]) => r * D.HK), MUZZLE_K, up), D.HC, [0, 0, 1], 0.94))
  parts.push(ellipsoid('pad', hat(D.padC), hr(PAD.r), PAD.k, HEAD_AXES))
  parts.push(squashed(tube('jaw', JAW_T.map(([x, y]) => hat([x, y, 0])), JAW_T.map(([, , r]) => r * D.HK), JAW_K, up), hat([0.2, -0.1, 0]), up, JAW_FLAT))
  parts.push(ellipsoid('chin', hat(CHIN.c), mr(CHIN.r), CHIN.k, HEAD_AXES))
  return parts
}

/** Everything but the legs (blended on after, see osoField). */
function bodyParts(D: Design, ears: readonly [Ear, Ear]): Part[] {
  const S = D.S
  const parts: Part[] = []
  parts.push(
    tube(
      'barrel',
      S.spine.map(([x, y]): V3 => [x, y, 0]),
      S.spine.map(([, , r]) => r),
      0,
    ),
  )
  parts.push(ellipsoid('rump', S.rump.c, S.rump.r, 0.12))
  parts.push(ellipsoid('barrel', S.belly.c, S.belly.r, 0.16))
  parts.push(ellipsoid('shoulder', S.shoulder.c, S.shoulder.r, 0.14))
  parts.push(ellipsoid('chest', S.chest.c, S.chest.r, 0.12))
  parts.push(ellipsoid('tail', S.tail.c, S.tail.r, 0.05))
  parts.push(
    tube(
      'neck',
      S.neck.map(([x, y]): V3 => [x, y, 0]),
      S.neck.map(([, , r]) => r),
      0.12,
    ),
  )
  parts.push(...headParts(D))
  for (const e of ears) parts.push(e.part)
  return parts
}

/** The body's field: the body parts in order, the legs unioned with each other (LEG_UNION_K), then that union blended
 * onto the body (LEG_K). */
function osoField(body: Part[], legs: Part[]): Field {
  const b0 = fieldOf(body)
  return (x, y, z) => {
    const b = b0(x, y, z)
    let l = Infinity
    for (const p of legs) {
      if (dist3(x, y, z, p.bc) - p.br > Math.min(l, b + LEG_K)) continue
      l = smin(l, p.dist(x, y, z), LEG_UNION_K)
    }
    return smin(b, l, LEG_K)
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['body', 'tan', 'cream', 'magenta', 'turquoise', 'marigold', 'pad'] as const
export type Region = (typeof REGIONS)[number]
/** a deep blue-black ink paper (not pure black: the relief still reads), a warm caramel muzzle, a cream chest V */
const PALETTE: Record<Region, Rgb> = {
  body: [0x26, 0x29, 0x40],
  tan: [0xc9, 0x8a, 0x4b],
  cream: [0xf3, 0xe6, 0xc8],
  magenta: [0xe8, 0x2a, 0x8a],
  turquoise: [0x1c, 0xbd, 0xbd],
  marigold: [0xfb, 0xb0, 0x1e],
  pad: [0x2a, 0x20, 0x26],
}
export const osoPalette = () => PALETTE
/** regions without paper (plain colour): the paw soles */
export const BARE_REGIONS: Region[] = ['pad']
export const osoPaper = (tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTE[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})
const BANDS: Region[] = ['marigold', 'magenta', 'turquoise']
/** the cuffs above the paws: whole rings from `from` (on a tile-row edge: rows are TILE_H from y = 0), each `rows`
 * tile rows tall, in BANDS order up the leg */
const CUFF = { from: 6 * TILE_H, rows: 2 }
/** the collar: three bands across the neck's own axis, whole rings (no jitter), each `band` wide, starting `at` of the
 * way from the neck's root to the head's pivot; only within `reach` of the neck's axis (not out onto the shoulders) */
const COLLAR = { at: 0.64, band: 0.045, reach: 0.08 }
/** the paw soles (bare pads): everything under this height on a paw */
const SOLE_Y = 0.022

/** The oso's neck frame: along its axis from the neck's pivot toward the head's, and how far along a point is (0 at
 * the neck's pivot, 1 at the head's). */
function neckFrame(D: Design) {
  const a = NECK_PIVOT(D)
  const b = POLL(D)
  const dir = norm(sub(b, a))
  const len = Math.hypot(...sub(b, a))
  const s = (p: V3) => dot(sub(p, a), dir) / len
  const off = (p: V3) => Math.hypot(...tangent(sub(p, a), dir))
  return { a, dir, len, s, off }
}

const HEAD_NAMES = new Set(['cranium', 'cheek', 'muzzle', 'pad', 'jaw', 'chin'])
const MUZZLE_NAMES = new Set(['muzzle', 'pad', 'jaw', 'chin'])

/** Region layout. `jit` is ±half a tile per region cell, for the edges that step. */
function regionOf(D: Design, name: string, p: V3, jit: number, parts: { tan: Part[]; neck: ReturnType<typeof neckFrame>; radius: (s: number) => number }): Region {
  const [x, y, z] = p
  if (name.startsWith('leg')) {
    if (y < SOLE_Y) return 'pad'
    const row = Math.floor((y - CUFF.from) / (CUFF.rows * TILE_H))
    if (y >= CUFF.from && row < BANDS.length) return BANDS[row]!
    return 'body'
  }
  if (name === 'earL' || name === 'earR') return 'body'
  // the collar: whole rings round the neck just behind the ears (over the skull's back and the cheek ruffs too)
  const N = parts.neck
  const s = N.s(p)
  const c0 = COLLAR.at
  const w = COLLAR.band / N.len
  if (name !== 'tail' && !MUZZLE_NAMES.has(name) && s >= c0 && s < c0 + BANDS.length * w && N.off(p) < parts.radius(s) + COLLAR.reach) return BANDS[BANDS.length - 1 - Math.floor((s - c0) / w)]!
  if (HEAD_NAMES.has(name)) {
    // the tan muzzle: inside the round envelope and on the muzzle's own skin (its distance), so the edge curves round
    // the form; the nose pad under its ink is tan too
    const l = D.hlocal(p)
    const env = Math.hypot((l[0] - TAN.c[0]) / TAN.r[0], (l[1] - TAN.c[1]) / TAN.r[1], l[2] / TAN.r[2])
    let near = Infinity
    for (const q of parts.tan) near = Math.min(near, q.dist(...p))
    if (env + jit * 0.8 < 1 && near < TAN.skin) return 'tan'
    return 'body'
  }
  // the chest crescent: a cream V on the chest's front, its arms rising outward
  const C = D.S.crescent
  if ((name === 'chest' || name === 'neck' || name === 'shoulder') && x > D.S.chest.c[0] - 0.02 && Math.abs(z) < C.reach) {
    const vy = C.y + C.rise * Math.abs(z)
    if (Math.abs(y - vy) + jit * 0.3 < C.half) return 'cream'
  }
  return 'body'
}

function paint(D: Design, parts: Part[], min: V3, dims: V3): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const neck = neckFrame(D)
  const nr = D.S.neck.map(([, , r]) => r)
  const radius = (s: number) => lerpTable([[0, nr[0]!], [0.5, nr[1]!], [1, nr[2]!]], s)
  const tan = parts.filter((q) => MUZZLE_NAMES.has(q.name))
  const ctx = { tan, neck, radius }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        // (cells a little way off the surface are painted too: a tile's centre laid back on its plane can land there)
        let best = VOX * 5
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
        const jit = (hash(i, j, k, 1) - 0.5) * TILE_H
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(D, part.name, p, jit, ctx))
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
/** root · neck · head · ears · upper legs (shoulders / hips) · lower legs (elbows / knees) · jaw */
export const BONES = ['root', 'neck', 'head', 'earL', 'earR', 'upFL', 'upFR', 'upBL', 'upBR', 'lowFL', 'lowFR', 'lowBL', 'lowBR', 'jaw'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 2, 0, 0, 0, 0, 5, 6, 7, 8, 2]
export const NECK_BONE = 1
export const HEAD_BONE = 2
export const JAW_BONE = 13
/** the neck's pivot: in the shoulders, at the neck's root */
const NECK_PIVOT = (D: Design): V3 => {
  const n = D.S.neck[0]!
  return [n[0] - 0.02, n[1] - 0.02, 0]
}
/** the head's pivot: the atlas, behind the skull at about the ears' height */
const POLL = (D: Design): V3 => D.hat([-0.14, 0.02, 0])

/** skinning groups: parts that move together (body, neck, head, each ear, each leg) */
const GROUP_OF: Record<string, number> = {
  rump: 0,
  barrel: 0,
  shoulder: 0,
  chest: 0,
  tail: 0,
  neck: 1,
  cranium: 2,
  cheek: 2,
  muzzle: 2,
  pad: 2,
  jaw: 2,
  chin: 2,
  earL: 3,
  earR: 4,
  ...Object.fromEntries(LEGS.map((k, i) => [`leg${k}`, 5 + i] as const)),
}
const GROUPS = 9
const SKIN_TAU = 0.03
/** along the neck (0 at its pivot, 1 at the head's): all body before `body[0]`, all neck from `body[1]`; all head
 * from `head[1]`; the collar (see COLLAR) lies in the neck's own stretch, so its rings never shear */
const NECK_RAMP = { body: [-0.12, 0.3] as [number, number], head: [0.98, 1.12] as [number, number] }

/** Bone weights (all 14) for a rest-pose point; `jawShare` is how much of the head's weight the jaw takes there. */
function skinner(D: Design, parts: Part[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const e = new Float64Array(GROUPS)
  const N = neckFrame(D)
  const knees = LEGS.map((k) => legPts(D, k)[1]![1])
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (dist3(...p, q.bc) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    // only the nearest leg counts (no webs between legs)
    let leg = 5
    for (let g = 6; g < 9; g++) if (d[g]! < d[leg]!) leg = g
    for (let g = 5; g < 9; g++) if (g !== leg) d[g] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    // the body's, the neck's and the head's shares by how far along the neck the point is
    const bnh = e[0]! + e[1]! + e[2]!
    const s = N.s(p)
    const toNeck = smooth(NECK_RAMP.body[0], NECK_RAMP.body[1], s)
    const toHead = smooth(NECK_RAMP.head[0], NECK_RAMP.head[1], s)
    // (the head's own parts stay the head's however far back they reach: the skull's back and the cheek ruffs)
    const headOwn = e[2]! / (bnh || 1)
    const head = Math.max(toHead, headOwn * smooth(0.97, 1.02, s))
    e[0] = bnh * (1 - toNeck) * (1 - head)
    e[1] = bnh * toNeck * (1 - head)
    e[2] = bnh * head
    w.fill(0)
    for (let g = 0; g < 5; g++) w[g] = e[g]! / sum
    // each leg splits between its upper and lower bone at the elbow / knee
    for (let i = 0; i < 4; i++) {
      const lw = e[5 + i]! / sum
      const ky = knees[i]!
      const low = smooth(ky + 0.06, ky - 0.06, p[1])
      w[5 + i] = lw * (1 - low)
      w[9 + i] = lw * low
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
/** how deep the eye sits in its socket and the socket's crater (× eye scale; the vaca's seating) */
const EYE_SINK = 0.034
const SOCKET = { out: -0.0045, r: 0.0588, k: 0.01 }
/** where the eyes sit: rays from inside the head out to the sides of the brow, turned well forward (a bear's eyes are
 * set wide and forward, at the top of the muzzle's root) */
const EYE_FROM: V3 = [0.06, 0.04, 0]
const EYE_DIR: V3 = [0.62, 0.3, 0.72]
/** the mouth, per side: [head-local x, angle below the side direction (rad), groove radius] from the corner forward
 * along the muzzle's lower side, where the upper lip meets the jaw; lower toward the corners, so with the head pitched
 * nose-down the line runs level head-on (a calm, flat mouth: corners higher than the middle read as a grin) */
const MOUTH_CTRL: [number, number, number][] = [
  [0.19, -0.72, 0.007],
  [0.22, -0.64, 0.0085],
  [0.25, -0.55, 0.009],
  [0.275, -0.47, 0.009],
  [0.295, -0.4, 0.009],
]
/** the front arc under the nose pad: [head-local x of the rays' centre, how far round (rad, each way), ray drop] */
const MOUTH_FRONT = { x: 0.26, th: 1.1, drop: -0.16, steps: 10, r: 0.0085 }
/** the rays leave from this head-local height */
const MOUTH_Y = -0.06
const MOUTH_STEPS = 72
/** the mouth's ink line (tileMaterial's `line`: more negative = wider) */
const MOUTH_LINE = { side: -0.0185, front: -0.019 }
/** the upper lip's bead, the lower lip's bead (radius, how far under the slit's edge), the lips' rolled edges */
const LIP = 0.0095
/** (fuller and further out than the upper: the muzzle's side curves in under the line, and shut, a lower lip set back
 * under the upper left the upper lip's cut face showing from below as a dark band) */
const LOWER_LIP = { r: 0.015, drop: 0.006, out: 0.007 }
/**
 * The mouth opens: a slab carved in along the mouth line (its mid-surface the line's head-local height, blended by
 * nearness across x, z). `h` its half-height at the lips (≥ SLIT_CELLS mesher cells, or the lips fuse into a curtain
 * when it opens), `corner` × that at the corners, growing by `grow` per unit of depth up to `hMax`; a shallow pocket
 * (`depth`, `depthCorner` at the corners) behind the corners, and right through the muzzle in front of them
 * (`through`, head-local x past `back`), so opened there is daylight between the jaws (the vaca's).
 */
const SLIT_CELLS = 1.5
const SLIT = {
  h: Math.max(0.0105, SLIT_CELLS * MESH_H),
  corner: 0.75,
  grow: 0.32,
  hMax: 0.03,
  depth: 0.05,
  depthCorner: 0.35,
  deepen: 0.06,
  back: 0.2,
  round: 0.02,
  k: 0.008,
  taper: 0.05,
  bowl: 0.45,
  through: [0.02, 0.06] as [number, number],
}
/** the upper lip's rolled edge laid along the slit's top edge after the cut, and the lower's along its bottom edge */
const ROLL = { r: 0.011, up: SLIT.h + 0.004, in: 0.006, k: 0.007 }
const LOW_ROLL = { r: 0.012, over: 0.001, in: 0.006, k: 0.008 }
/** the jaw's hinge (head-local): at the mouth's corners, a little above the slit (a hinge behind the corners gapes the
 * corners open as wide as the front: the cerdo's lesson) */
const JAW_HINGE: V3 = [SLIT.back - 0.02, -0.055, 0]
/** the jaw's rest: slid up (along the head's up) by the slit's whole gap, so the lips press shut and the closed mouth
 * is a thin line, not a grin; the eat clip opens it from there */
const JAW_SHUT = 2 * SLIT.h
/** the jaw's share of the head's weight: a step across the slit's mid-surface, fading out behind the corners */
const JAW = { ramp: 0.004, rampBack: 0.05, fade: [SLIT.back - 0.05, SLIT.back + 0.01] as [number, number], deep: { ramp: 0.015, from: 0.02, to: 0.04 } }
/** The mouth's, nostrils', nose pad's and ear cups' ink bands (the last, the cups', see osoInk). */
const MOUTH_INK: Ink = [
  // (the lips' band, index 0, is the muzzle's tan: see osoInk; a dark lip band stepped vertex by vertex along
  // the shut mouth, a jagged black seam, so the dark is the ink line's and the walls' only)
  { below: 0.008, color: [0, 0, 0] },
  { below: 0.0028, color: [0x2e, 0x1c, 0x24] },
  // the nose pad's leather and the slit's walls
  { below: -0.0045, color: [0x22, 0x18, 0x1e] },
  // the open mouth's back and the nostrils' insides, near black
  { below: -0.02, color: [0x12, 0x08, 0x0b] },
  // the tongue on the floor
  { below: -0.06, color: [0xc2, 0x5e, 0x74] },
]
/** the ear cups: a warm, lighter brown-pink, inked by the hollow's depth */
const EAR_CUP_COLOR: Rgb = [0xc9, 0x8a, 0x70]
export const osoInk = (): Ink => [
  { below: MOUTH_INK[0]!.below, color: PALETTE.tan.map((c) => c * 0.9) as Rgb },
  ...MOUTH_INK.slice(1),
  { below: -0.09, color: EAR_CUP_COLOR },
]
/** the nose pad's ink: by its distance, steep, so its edge is a clean curve with a hairline rim */
const PAD_INK = { at: 0.004, slope: 4, floor: -0.012 }
const WALL_INK_MIN = -0.045
/** (the walls' first `lipTo` of depth keep the lips' tan: the slit's edges step with the mesher's cells, and shut, a dark
 * wall showing between them drew a jagged black seam; the ink line draws the seam) */
const WALL_INK = { lip: 0.005, lipTo: [0.014, 0.024] as [number, number], rim: 0.001, dark: [0.4, 0.65] as [number, number] }
const LIP_INK = { value: 0.005, bead: 0.004, lower: 0.02 }
const TONGUE_INK = -0.075
/** (low on the floor, its top under the lower lip's: higher, it filled the open mouth seen from the side, with no
 * daylight through the gap) */
const TONGUE = { from: 0.022, drop: 0.022, k: 0.012 }
/** the nostrils: commas on the pad's front, splayed out */
const NOSTRIL_AT: V3 = [0.8, 0.12, 0.5]
const NOSTRIL_HEAD: V3 = [0.014, 0.011, 0.014]
const NOSTRIL_TAIL: V3 = [0.02, 0.007, 0.011]

/** Eyes, nostrils and mouth, placed on the plain body field `f`; `carve` cuts them in, `inkAt`, `lineAt` and
 * `shadeAt` colour them. */
function face(D: Design, f: Field, eyeScale: number) {
  const { hat, hdir, hlocal, HK } = D
  const S = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, hat(EYE_FROM), hdir([EYE_DIR[0], EYE_DIR[1], EYE_DIR[2] * side]))
    return { p: add(p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: norm(hdir([1, 0.1, 0])) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET.out) * S), r: SOCKET.r * S }))

  // the nose pad (its ink) and the nostrils: commas on its front, the tails slanting out and down
  const pad = ellipsoid('pad', hat(D.padC), D.hr(PAD.r), 0, D.HEAD_AXES)
  const up = hdir([0, 1, 0])
  const nostrils: Part[] = []
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, hat(D.padC), hdir(norm([NOSTRIL_AT[0], NOSTRIL_AT[1], NOSTRIL_AT[2] * side])))
    const along = norm(tangent(add(mul(up, -0.6), [0, 0, side], 1), n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.002), mul(NOSTRIL_HEAD, HK), 0, [along, across, n]))
    nostrils.push(ellipsoid('nostril', add(add(p, along, 0.018 * HK), n, 0.002), mul(NOSTRIL_TAIL, HK), 0, [along, across, n]))
  }

  // the mouth: one groove from the corner at one cheek, forward along the muzzle's lower side, round under the nose pad
  // and back to the other corner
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
      const { p } = hitSurface(f, hat([ctrl(0, t), MOUTH_Y, 0]), hdir([0, Math.sin(ang), Math.cos(ang) * side]), 0.6)
      out.push({ p, r: ctrl(2, t) })
    }
    return out
  }
  rough.push(...sideLine(1))
  for (let i = 1; i < MOUTH_FRONT.steps; i++) {
    const th = MOUTH_FRONT.th * (1 - (2 * i) / MOUTH_FRONT.steps)
    const { p } = hitSurface(f, hat([MOUTH_FRONT.x, MOUTH_Y, 0]), hdir(norm([Math.cos(th), MOUTH_FRONT.drop, Math.sin(th)])), 0.6)
    rough.push({ p, r: MOUTH_FRONT.r })
  }
  rough.push(...sideLine(-1).reverse())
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
  const lower: V3[] = []
  const roll: V3[] = []
  const lowRoll: V3[] = []
  const normals = line.map((p) => gradient(f, ...p))
  line.forEach((p, i) => {
    const n = normals[i]!
    const r = radii[i]!
    const u = norm(tangent(up, n))
    const P = add(p, n, -r * 0.3)
    upper.push(add(add(P, u, r * 0.95), n, r * 0.25 - LIP * 0.3))
    roll.push(add(add(p, u, ROLL.up), n, -ROLL.in))
    lowRoll.push(add(add(p, u, -(SLIT.h + LOW_ROLL.r - LOW_ROLL.over)), n, -LOW_ROLL.in))
    lower.push(add(add(P, u, -(SLIT.h + LOWER_LIP.drop)), n, r * 0.25 - LIP * 0.3 + LOWER_LIP.out))
    // the ink runs a little under the groove's middle, on the lower lip's top edge (the seam when shut)
    line[i] = add(p, u, -r * 0.45)
  })
  const lips: Part[] = [tube('lip', upper, radii.map((r) => Math.max(LIP, r * 0.8)), 0), tube('lip', lower, radii.map(() => LOWER_LIP.r), 0)]
  const rollLip = tube('lip', roll, roll.map((_, i) => ROLL.r * (0.55 + 0.45 * Math.sin((Math.PI * i) / (roll.length - 1)))), 0)
  const lowRollLip = tube('lip', lowRoll, lowRoll.map((_, i) => LOW_ROLL.r * (0.5 + 0.5 * Math.sin((Math.PI * i) / (lowRoll.length - 1)))), 0)
  const lineTaper = (t: number) => {
    const mid = Math.abs(t - 0.5) * 2
    return MOUTH_LINE.side + (MOUTH_LINE.front - MOUTH_LINE.side) * (1 - smooth(0.12, 0.34, mid)) + 0.012 * smooth(0.8, 1, mid)
  }
  const mouthC: V3 = mul(line.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / line.length)
  const mouthR = Math.max(...line.map((q) => Math.hypot(...sub(q, mouthC)))) + 0.06
  /** the pocket's reach at the slit's mid-surface: shallow at the corners, right through in front of them */
  const reachAt = (l: V3) => {
    const pocket = SLIT.depth * (SLIT.depthCorner + (1 - SLIT.depthCorner) * smooth(SLIT.back, SLIT.back + SLIT.deepen, l[0]))
    const t = smooth(SLIT.back + SLIT.through[0], SLIT.back + SLIT.through[1], l[0])
    return pocket + (1 - pocket) * t
  }
  const inkReachAt = (l: V3) => Math.min(SLIT.depth, reachAt(l))
  /** the slit: negative inside */
  const slit = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 1
    const l = hlocal(p)
    const depth = -f(...p)
    const h = Math.min(SLIT.hMax, SLIT.h * (SLIT.corner + (1 - SLIT.corner) * smooth(SLIT.back, SLIT.back + SLIT.taper, l[0])) + SLIT.grow * Math.max(0, depth))
    const off = Math.abs(l[1] - slitY(l[0], l[2])) * HK
    const dy = off - h
    const bowl = 1 - SLIT.bowl * Math.min(1, off / SLIT.hMax) ** 2
    const reach = bowl * reachAt(l)
    const back = SLIT.back + SLIT.round * (off / SLIT.hMax) ** 2
    return -smin(smin(-dy, reach - depth, SLIT.k), -(back - l[0]) * HK, SLIT.k)
  }
  /** the tongue: a soft mass on the jaw's side of the slit, forward of the corners (negative inside) */
  const tongue = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 1
    const l = hlocal(p)
    const below = (slitY(l[0], l[2]) - l[1]) * HK
    const smax = (a: number, b: number) => -smin(-a, -b, TONGUE.k)
    return smax(smax(TONGUE.drop - below, TONGUE.from + f(...p)), (SLIT.back + 0.03 - l[0]) * HK)
  }
  /** how much of the head's weight at p the jaw takes: all of it under the slit, none over it */
  const jawShare = (p: V3) => {
    const l = hlocal(p)
    const ramp = JAW.ramp + (JAW.rampBack - JAW.ramp) * (1 - smooth(SLIT.back - 0.03, SLIT.back + 0.02, l[0]))
    const upR = ramp + JAW.deep.ramp * smooth(JAW.deep.from, JAW.deep.to, -f(...p))
    return smooth(-upR, ramp, slitY(l[0], l[2]) - l[1]) * smooth(JAW.fade[0], JAW.fade[1], l[0])
  }
  const lineDist = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 1
    let bd = Infinity
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i]!
      const ab = sub(line[i + 1]!, a)
      const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
      const o = sub(add(a, ab, k), p)
      bd = Math.min(bd, dot(o, o))
    }
    return Math.sqrt(bd)
  }
  /** the mouth's ink line at p (tileMaterial's `line`): the offset to the nearest point of the line, and the taper */
  const lineAt = (p: V3): [number, number, number, number] => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR || jawShare(p) > 0.5) return [0.1, 0, 0, 0]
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

  const near = (g: Part, p: V3, m: number) => dist3(...p, g.bc) - g.br < m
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
      for (const s of sockets) d = -smin(-d, dist3(x, y, z, s.c) - s.r, SOCKET.k)
      if (Math.hypot(...sub(p, mouthC)) < mouthR + 0.03) {
        for (const l of lips) if (near(l, p, 0.05)) d = smin(d, l.dist(x, y, z), 0.014)
        d = -smin(-d, slit(p), 0.006)
        if (near(rollLip, p, 0.03)) d = smin(d, rollLip.dist(x, y, z), ROLL.k)
        if (near(lowRollLip, p, 0.03)) d = smin(d, lowRollLip.dist(x, y, z), LOW_ROLL.k)
        if (d > -0.01) d = smin(d, tongue(p), 0.006)
      }
      for (const o of nostrils) if (near(o, p, 0.03)) d = -smin(-d, o.dist(x, y, z), 0.006)
      return d
    }
  /** The ink: the nose pad's leather (by its distance), the nostrils deeper, and the slit's walls (a thin rim just
   * inside the lips, dark deeper, the tongue on the floor), so the open mouth shows a dark hollow. */
  const inkAt = (p: V3) => {
    const depth = Math.max(0, -f(...p))
    // the pad: dark leather within its dome, a hairline rim at its edge
    const pd = near(pad, p, 0.04) ? pad.dist(...p) : 1
    let nose = Math.max(PAD_INK.floor, (pd - PAD_INK.at) * PAD_INK.slope - 0.006)
    const o = nearest(nostrils, p, 0.03)
    if (o < 0.03) nose = Math.min(nose, Math.max(-0.035, o * 2 - 0.004 - 2 * depth))
    const low = near(lowRollLip, p, 0.02) ? lowRollLip.dist(...p) : 1
    const upD = near(rollLip, p, 0.02) ? rollLip.dist(...p) : 1
    const lowRim = lineDist(p) < LIP_INK.lower && jawShare(p) > 0.5
    if (slit(p) >= 0.008) return Math.min(low, upD) < LIP_INK.bead || lowRim ? Math.min(nose, LIP_INK.value) : nose
    const into = depth / inkReachAt(hlocal(p))
    let wall = Math.min(nose, WALL_INK.lip + (WALL_INK.rim - WALL_INK.lip) * smooth(WALL_INK.lipTo[0], WALL_INK.lipTo[1], depth))
    wall = wall + (WALL_INK_MIN - wall) * smooth(WALL_INK.dark[0], WALL_INK.dark[1], into)
    const lipD = Math.min(upD, low)
    wall = wall + (Math.max(wall, LIP_INK.value) - wall) * smooth(0.01, 0.002, lipD)
    const l = hlocal(p)
    const below = (slitY(l[0], l[2]) - l[1]) * HK
    const onTongue = smooth(0.004, 0, tongue(p)) * smooth(0.9, 0.99, jawShare(p)) * smooth(0.004, 0.009, below)
    return Math.min(wall, WALL_INK_MIN + (TONGUE_INK - WALL_INK_MIN) * onTongue)
  }
  /** a baked darkening deep in the nostrils */
  const shadeAt = (p: V3) => {
    if (nearest(nostrils, p, 0.03) > 0.01) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / 0.01))
    return 1 - 0.45 * k * k * (3 - 2 * k)
  }
  /** how much of the mouth's inside p is (its shading flattened there, see POCKET_NORMAL) */
  const pocketAt = (p: V3) => {
    if (slit(p) >= 0.008) return 0
    const into = -f(...p) / inkReachAt(hlocal(p))
    return smooth(WALL_INK.dark[0] - 0.15, WALL_INK.dark[0], into) * smooth(-0.002, 0.004, tongue(p))
  }
  const nose = hitSurface(f, hat(D.padC), hdir([1, 0, 0])).p
  // the front of the mouth, between the lips at the middle (the bite point: the berry bush is brought up to it)
  const front = line[Math.floor(line.length / 2)]!
  return { eyes, nose, front, mouth: line, carve, inkAt, lineAt, shadeAt, jawShare, pocketAt }
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept per bone (BONES order): the back line and rump (root), the cheek ruff (head), the
 * backs of the upper legs ('trousers'); none on the neck (the collar), the ears, the jaw or the lower legs (the cuffs
 * and paws) */
const FLAP_KEEP = [0.07, 0, 0.35, 0, 0, 0.25, 0.25, 0.25, 0.25, 0, 0, 0, 0, 0]
const NO_FLAP: Region[] = ['tan', 'cream', 'pad', ...BANDS]

/** Silhouette flaps, grouped by the bone they ride (only where that bone holds ≥ 95% of the skin). */
function bodyFlaps(D: Design, body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[], color: Record<Region, Rgb>): Flap[][] {
  const toward = norm([-1, -0.35, 0])
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => dist3(...p, a.p) < a.r)) return null
      const r = regionAt(tiles, p)
      if (NO_FLAP.includes(r)) return null
      const w = weights(p)
      const b = dominant(w)
      if (w[b]! < (b >= 5 && b <= 8 ? 0.9 : 0.95)) return null
      // the cheek ruff only: the head's skin behind and below the eyes, on the sides
      if (b === HEAD_BONE) {
        const l = D.hlocal(p)
        if (l[0] > 0.02 || l[1] > 0.02 || Math.abs(l[2]) < 0.1) return null
      }
      // the legs: only their backs, above the cuffs
      if (b >= 5 && b <= 8) {
        if (p[1] < CUFF.from + BANDS.length * CUFF.rows * TILE_H + 0.04) return null
      }
      // the body: the back line and the rump, not the belly or the chest's front
      if (b === 0 && (p[1] < D.S.belly.c[1] || p[0] > D.S.shoulder.c[0] + 0.1)) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? color[r] : null
    },
    (p) => {
      const b = dominant(weights(p))
      return b >= 5 ? [0, -1, 0] : b === HEAD_BONE ? [-0.4, -1, 0] : toward
    },
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    // the legs: only facing back
    if (b >= 5 && b <= 8 && f.n[0] > -0.3) continue
    if (b === 0 && f.n[1] > 0.7) {
      // the very top of the back: small and lying flat
      f.scale *= 0.7
      f.lift *= 0.5
    }
    out[b]!.push(f)
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Oso {
  /** the whole body, skinned to BONES; it carries `ink`, `inkLine`, `shade` and `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  eyeScale: number
  flaps: Flap[][]
  /** each bone's pivot (rest pose) and the jaw's rest position under the head (slid up to shut the mouth) */
  pivots: V3[]
  jawRest: V3
  /** the front of the mouth between the lips (rest pose): the bite point */
  bite: V3
  /** the mouth's line (rest pose) */
  mouth: V3[]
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
  min[2] = Math.max(min[2]!, -0.62)
  max[2] = Math.min(max[2]!, 0.62)
  return { min, max }
}

/** the muzzle's tiles lie on the forward plane where it faces up the head (the up and forward planes tie on its slope) */
const FACE_BIAS = 0.6
const EAR_BIAS = 0.5

export function buildOso(flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Oso {
  const D = design()
  const eyeScale = D.S.eye * D.HK
  const ears = [earPart(D, 1), earPart(D, -1)] as const
  const core = bodyParts(D, ears)
  const legs = LEGS.map((k) => legPart(D, k))
  const parts = [...core, ...legs]
  const plain = osoField(core, legs)
  const { eyes, nose, front, mouth, carve, inkAt, lineAt, shadeAt, jawShare, pocketAt } = face(D, plain, eyeScale)
  const f = carve(plain)
  const b = bounds(parts, 0.04)
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  const weights = skinner(D, parts, jawShare)
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const bias = new Float32Array(pos.count * 3)
  const lock = new Uint8Array(pos.count)
  const pocketNormal = norm(D.hdir([1, -0.4, 0]))
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    let k = inkAt(p)
    // the ear cups: their own ink band, by the hollow's depth (tiles in a cup tear into shards)
    for (const e of ears) if (dist3(...p, e.solid.bc) < e.solid.br + 0.02) k = Math.min(k, Math.max(EAR_INK.floor, EAR_INK.band + EAR_INK.slope * hollowDist(e, p)))
    ink[i] = k
    inkLine.set(lineAt(p), i * 4)
    let sh = shadeAt(p)
    // the cups darken toward their deepest point
    for (const e of ears) {
      if (dist3(...p, e.solid.bc) > e.solid.br) continue
      const t = Math.min(1, Math.max(0, -e.solid.dist(...p) / 0.03))
      sh = Math.min(sh, 1 - 0.3 * t * t * (3 - 2 * t))
    }
    shade[i] = sh
    const w = weights(p)
    const n: V3 = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]
    const l = D.hlocal(p)
    // the muzzle's top (facing up the head) lays its tiles on the forward plane
    const upH = dot(n, D.HEAD_AXES[1])
    const faceB = FACE_BIAS * (w[HEAD_BONE]! + w[JAW_BONE]!) * smooth(0.02, 0.12, l[0]) * smooth(-0.35, 0.05, upH)
    bias[i * 3] = faceB
    for (const [ei, e] of ears.entries()) {
      if (dist3(...p, e.solid.bc) > e.solid.br) continue
      bias[i * 3] = bias[i * 3]! + EAR_BIAS * w[3 + ei]! * smooth(-0.1, 0.3, n[0])
    }
    bias[i * 3 + 2] = 0.7 * faceB + 0.3 * w[NECK_BONE]!
    const pk = pocketAt(p)
    if (pk > 0) {
      const q = norm(add(mul(n, 1 - pk), pocketNormal, pk))
      nrm.setXYZ(i, q[0], q[1], q[2])
    }
    // pinned: only the mouth's slit, lips and line (and the nostrils, whose ink is interpolated tightly)
    const line = inkLine.subarray(i * 4, i * 4 + 3)
    lock[i] = Math.hypot(line[0]!, line[1]!, line[2]!) < 0.035 || (k < 0.008 && dist3(...p, front) < 0.18 * D.HK) ? 1 : 0
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  addSkin(body, weights)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(D, parts, b.min, dims)
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), { p: nose, r: 0.16 }, ...mouth.map((p) => ({ p, r: 0.05 }))]
  const flaps = bodyFlaps(D, body, tiles, flapSettings, weights, avoid, PALETTE)
  const pivots: V3[] = [
    [0, 0, 0],
    NECK_PIVOT(D),
    POLL(D),
    ears[0].base,
    ears[1].base,
    ...LEGS.map((k) => legPts(D, k)[0]!),
    ...LEGS.map((k) => legPts(D, k)[1]!),
    D.hat(JAW_HINGE),
  ]
  const jawRest = add(sub(pivots[JAW_BONE]!, pivots[HEAD_BONE]!), D.hdir([0, 1, 0]), JAW_SHUT)
  return {
    body: simplify ? simplifyMesh(body, simplify, lock) : body,
    tiles,
    eyes,
    eyeScale,
    flaps,
    pivots,
    jawRest,
    bite: front,
    mouth,
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface OsoPose {
  /** whole-body bob (world units) and breath (a tiny swell about the ground) */
  bob: number
  breath: number
  /** the body's roll (rad, + = leaning to its left): the shoulders and hips rolling over the planted legs */
  roll: number
  /** rearing up about the hind hips (rad, + = the front up), the hind feet pinned where they stand */
  rear: number
  /** neck raise and head nod (rad, + = up), head turn (+ = toward its left) */
  neck: number
  nod: number
  headYaw: number
  /** per ear [left, right]: tip back and tip out (rad) */
  earBack: [number, number]
  earOut: [number, number]
  /** per leg FL, FR, BL, BR: swing at the shoulder / hip (+ = forward) and bend at the elbow / knee (+ = paw back) */
  hip: [number, number, number, number]
  knee: [number, number, number, number]
  /** the jaw: open (rad, + = the lower lip drops) and a sideways grind */
  jaw: number
  jawSide: number
}

export const FROZEN: OsoPose = {
  bob: 0,
  breath: 1,
  roll: 0,
  rear: 0,
  neck: 0,
  nod: 0,
  headYaw: 0,
  earBack: [0, 0],
  earOut: [0, 0],
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
  jaw: 0,
  jawSide: 0,
}

/** How much of each motion (1 = as designed) and the rate (× the clip's). */
export interface OsoAmount {
  legs: number
  head: number
  ears: number
  roll: number
  bob: number
  rate: number
}
export const OSO_AMOUNT: OsoAmount = { legs: 1, head: 1, ears: 1, roll: 1, bob: 1, rate: 1 }

/** one stride (s): slow and heavy */
const STRIDE = 1.3
/** leg phases (FL, FR, BL, BR): a lateral-sequence walk (left hind, left fore, right hind, right fore) */
const LEG_PHASE = [-Math.PI / 2, Math.PI / 2, 0, Math.PI]

/**
 * The walk on the spot: a slow, heavy plantigrade walk. Each leg swings from the shoulder / hip; while it bears weight
 * the elbow / knee turns against the swing so the lower leg stays upright and the paw flat on the ground (no
 * tip-toe), and on the forward swing it folds back, lifting the paw sole-up. The head swings low from side to side,
 * the shoulders and hips roll over the planted legs.
 */
export function walkPose(t: number, headYaw = 0, a: OsoAmount = OSO_AMOUNT): OsoPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const hip = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.28 : 0.26) * Math.sin(ph + o)) as OsoPose['hip']
  const knee = LEG_PHASE.map((o, i) => hip[i]! + a.legs * (i < 2 ? 1.0 : 0.75) * Math.max(0, Math.cos(ph + o)) ** 1.4) as OsoPose['knee']
  const breath = Math.sin((2 * Math.PI * t) / 3.8)
  return {
    ...FROZEN,
    bob: -a.bob * 0.012 * (1 - Math.cos(2 * ph)),
    breath: 1 + 0.008 * breath,
    roll: -a.roll * 0.035 * Math.sin(ph + Math.PI / 4),
    // the head carried low, dipping with each step and swinging from side to side
    neck: a.head * (-0.06 + 0.04 * Math.sin(2 * ph + 1.1)),
    nod: a.head * 0.06 * Math.sin(2 * ph + 0.3),
    headYaw: headYaw + a.head * 0.14 * Math.sin(ph + 0.4),
    earBack: [a.ears * 0.05 * Math.sin(2 * ph - 0.6), a.ears * 0.05 * Math.sin(2 * ph - 0.2)],
    earOut: [a.ears * 0.04 * Math.sin(2 * ph - 1.2), a.ears * 0.04 * Math.sin(2 * ph - 0.9)],
    hip,
    knee,
  }
}

/** an ear flick: a quick swing and a slower settle, once every `period` s at phase `at` */
const flick = (t: number, period: number, at: number) => {
  const x = ((t % period) / period - at) * period
  return x > 0 ? Math.exp(-x * 5) * Math.min(1, x * 18) : 0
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

/** a sniff: the nose twitching up in quick small lifts while `on` */
const sniff = (t: number, on: number) => on * 0.03 * Math.max(0, Math.sin(2 * Math.PI * 5.5 * t))

/** Standing about: breathing, a slow look round, a sniff with the nose lifted, ear flicks (blinks: blinkAt). */
export function idlePose(t: number, headYaw = 0, a: OsoAmount = OSO_AMOUNT): OsoPose {
  const u = t % 9
  const looks: [number, number][] = [
    [0, 0],
    [0.35, 0.02],
    [0.35, 0.02],
    [-0.3, 0.0],
    [0, 0.0],
  ]
  const hold = 1.8
  const i = Math.floor(u / hold)
  const k = Math.min(1, (u - i * hold) / 0.7)
  const ease = k * k * (3 - 2 * k)
  const from = looks[(i + looks.length - 1) % looks.length]!
  const to = looks[i % looks.length]!
  const look = [from[0] + (to[0] - from[0]) * ease, from[1] + (to[1] - from[1]) * ease]
  // the sniff: the nose lifted and twitching (5.4–7.4 s of each 9 s)
  const lift = keyed(
    [
      [5.2, 0],
      [5.7, 1],
      [7.2, 1],
      [7.8, 0],
    ],
    u,
  )
  const breath = Math.sin((2 * Math.PI * t) / 3.6)
  const fl = [flick(t, 3.3, 0.25), flick(t, 4.7, 0.65)]
  return {
    ...FROZEN,
    bob: a.bob * -0.005 * (1 - breath),
    breath: 1 + a.bob * 0.014 * breath,
    neck: a.head * (0.02 * breath + look[1]! + 0.12 * lift),
    nod: a.head * (0.22 * lift + sniff(t, lift)),
    headYaw: headYaw * (1 - lift) + a.head * look[0]! * (1 - lift),
    earBack: [a.ears * (0.5 * fl[0]! - 0.1 * lift), a.ears * (0.5 * fl[1]! - 0.1 * lift)],
    earOut: [a.ears * 0.25 * fl[0]!, a.ears * 0.25 * fl[1]!],
  }
}

/** one feed (s): reach, three bites stripping the berries, back up, chewing, a pause */
export const EAT = 7
/** the reach: the neck lowered and the head nodded (rad) so the front of the mouth meets the berry cluster, the muzzle
 * pointing down and forward (not straight down: the opening turned back toward the chest) */
export const REACH = { neck: -0.3, nod: -0.16 }
/** the bites' times (s into the clip) and how wide the jaw opens (rad): a nibble with a visible gap, then chewing */
export const BITES = [1.0, 1.75, 2.5]
const JAW_OPEN = { bite: 0.34, chew: 0.09 }

/**
 * Eating berries off a bush: the head reaches down and forward to a cluster (–0.9 s), the jaw opens, three bites
 * (each a wide open, a snap shut and a tug back, stripping the cluster), the head comes up (–3.5 s) and chews with a
 * sideways grind (–6.2 s).
 */
export function eatPose(t: number, headYaw = 0, a: OsoAmount = OSO_AMOUNT): OsoPose {
  const u = (t * a.rate) % EAT
  const down = keyed(
    [
      [0, 0],
      [0.9, 1],
      [3.0, 1],
      [3.6, 0],
    ],
    u,
  )
  let bite = 0
  let tug = 0
  for (const at of BITES) {
    const x = u - at
    if (x < -0.3 || x > 0.7) continue
    bite = Math.max(bite, x < 0 ? smooth(-0.3, 0, x) : 1 - smooth(0.25, 0.4, x))
    tug = Math.max(tug, smooth(0.3, 0.42, x) * (1 - smooth(0.42, 0.7, x)))
  }
  const chewOn = smooth(3.4, 3.7, u) * (1 - smooth(5.9, 6.2, u))
  const cp = 2 * Math.PI * 1.8 * (u - 3.4)
  const chewOpen = chewOn * (0.5 - 0.5 * Math.cos(cp))
  const grind = chewOn * Math.sin(cp - 0.8)
  const breath = Math.sin((2 * Math.PI * t) / 3.6)
  return {
    ...FROZEN,
    bob: a.bob * -0.005 * (1 - breath),
    breath: 1 + a.bob * 0.012 * breath,
    neck: a.head * (REACH.neck * down + 0.05 * tug + 0.03 * chewOn),
    nod: a.head * (REACH.nod * down + 0.08 * tug + 0.06 * chewOn),
    headYaw: headYaw * (1 - down) + a.head * (0.06 * tug + 0.05 * grind),
    earBack: [a.ears * 0.12 * down, a.ears * 0.12 * down],
    earOut: [a.ears * 0.08 * down, a.ears * 0.08 * down],
    hip: [a.legs * 0.06 * down, a.legs * -0.04 * down, 0, 0],
    knee: [a.legs * 0.06 * down, a.legs * -0.04 * down, 0, 0],
    jaw: a.head * (JAW_OPEN.bite * bite + JAW_OPEN.chew * chewOpen),
    jawSide: a.head * 0.06 * grind,
  }
}

/** one stand (s): up, sniffing the air, down, a pause */
const STAND = 6.6
/** how far it rears (rad), and the fore legs' hang in front of the chest (shoulder, elbow; rad in the world) */
const REAR = { up: 1.05, foreHip: 0.35, foreKnee: 0.95 }

/**
 * Standing up: the bear rears onto its hind legs about the hind hips (–1.4 s), the hind feet pinned where they stand,
 * the fore paws hanging in front of the chest; it sniffs the air with the nose raised and looks round (–4.4 s), then
 * drops back onto all fours (–5.6 s).
 */
export function standPose(t: number, headYaw = 0, a: OsoAmount = OSO_AMOUNT): OsoPose {
  const u = (t * a.rate) % STAND
  const up = keyed(
    [
      [0.2, 0],
      [1.4, 1],
      [4.4, 1],
      [5.5, 0],
    ],
    u,
  )
  // an overshoot as it comes up, and a drop as it lands
  const r = REAR.up * up * a.legs
  const sn = keyed(
    [
      [1.2, 0],
      [1.6, 1],
      [4.1, 1],
      [4.5, 0],
    ],
    u,
  )
  const look = sn * 0.3 * Math.sin(2 * Math.PI * 0.35 * (u - 1.6))
  const land = smooth(5.2, 5.45, u) * (1 - smooth(5.45, 6.0, u))
  const hip = [-r + REAR.foreHip * up, -r + REAR.foreHip * up, -r, -r] as OsoPose['hip']
  const knee = [REAR.foreKnee * up, REAR.foreKnee * up, 0, 0] as OsoPose['knee']
  return {
    ...FROZEN,
    bob: -a.bob * 0.02 * land,
    breath: 1 + 0.01 * Math.sin((2 * Math.PI * t) / 3.4),
    rear: r,
    // the head levels out against the rear, then the nose lifts to test the air
    neck: a.head * (-0.5 * r + 0.1 * sn),
    nod: a.head * (-0.4 * r + 0.25 * sn + sniff(t, sn)),
    headYaw: headYaw * (1 - up) + a.head * look,
    earBack: [a.ears * -0.12 * sn, a.ears * -0.12 * sn],
    earOut: [a.ears * -0.06 * sn, a.ears * -0.06 * sn],
    hip,
    knee,
  }
}

/** The blinks: every 3–4 s at uneven gaps with the odd double blink, over one BLINK_PERIOD (s, repeating); each closes
 * fast, holds a moment and opens more slowly. */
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

/** Sets the rig's bones (in BONES order) to a pose; `rig` is the model's pivots and the jaw's rest. */
export function applyPose(bones: THREE.Bone[], pose: OsoPose, rig: { pivots: V3[]; jawRest: V3 }) {
  const [root, neck, head, earL, earR] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  // rearing turns the body about the hind hips (the hind legs turn back by as much, so their paws stay put)
  const hp = rig.pivots[7]!
  const c = Math.cos(pose.rear)
  const s = Math.sin(pose.rear)
  root.position.set(hp[0] - (hp[0] * c - hp[1] * s), hp[1] - (hp[0] * s + hp[1] * c) + pose.bob, 0)
  root.rotation.set(pose.roll, 0, pose.rear)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  neck.rotation.set(0, 0, pose.neck)
  head.rotation.set(0, -pose.headYaw, pose.nod, 'YZX')
  // the ears stand up: about z tips one back, about x tips it out (to its own side)
  earL.rotation.set(pose.earOut[0], 0, pose.earBack[0])
  earR.rotation.set(-pose.earOut[1], 0, pose.earBack[1])
  for (let i = 0; i < 4; i++) {
    bones[5 + i]!.rotation.set(0, 0, pose.hip[i]!)
    bones[9 + i]!.rotation.set(0, 0, -pose.knee[i]!)
  }
  bones[JAW_BONE]!.position.set(...rig.jawRest)
  bones[JAW_BONE]!.rotation.set(0, pose.jawSide, -pose.jaw, 'YZX')
}
