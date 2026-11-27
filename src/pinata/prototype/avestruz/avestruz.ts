// PROTOTYPE — el avestruz, the piñata ostrich (a common ostrich male, Struthio camelus), built procedurally once,
// standing, then posed by bones. The tallest bird in the garden: its crown at ≈ 2.4–2.7 (the fox's ears ≈ 1.9).
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a big fluffy egg of a body tipped a little nose-down (its
//             depth ≈ a third of the bird's height, its underside at ≈ 0.4 of it), a feathered ruff wrapping up round the
//             neck's base, a drooping tail plume at the rear, the long thin bare neck rising from the egg's front top in a
//             gentle S, a small flat head (≈ 1.6× the real bird's, so the face reads) with a huge eye set high, and a flat
//             broad duck-like bill with a blunt round tip. The legs: a bare meaty drumstick out from under the egg down to
//             the backward "knee" (the ankle joint, ≈ a quarter of the height up), the long thin shank to a two-toed foot
//             (one big thick toe with a black hoof-like nail, a small outer one), soles cut flat on y = 0. The bill is
//             meshed whole and then cut along its gape (splitBeak, the pato's and the tecolote's), and the mouth's inside
//             (a rose roof, a floor with a tongue, the corners and the throat) is its own geometry merged in.
//   wings   — rigid pieces meshed on their own (a plate sculpted into the body can't flap): folded, each the plume skirt
//             hanging off the flank over the thigh exactly as the body's field shaped it (the shell between the body
//             with and without it, so the standing bird is unchanged); opening, it gives way to the open wing, a short
//             broad ostrich wing with long drooping plumes drawn in the wing's own frame and split at the wrist (the
//             pato's swap; see wingPieces and wingPose).
//             Avestruz space: +x forward (bill), +y up (the ground is y = 0), +z the bird's left.
//   design  — the user's pick: 'Avestruz de plumas' (the photo's neck, head and legs under a fuller plumage: a leaner egg,
//             big drooping plume skirts, a tall fanned tail, a full ruff round the neck's base, a wide open wing) in the
//             'Masai' colours (a charcoal-brown body, a hot-pink neck, face and legs, cream plumes, turquoise and marigold
//             bands). Every band sits on a part's own rows (the plumes' tips, the neck's base and top, the shank's foot end).
//   regions — a 3D grid of band regions painted per part; ../paper/tileMaterial.ts lays paper tiles over it, one region
//             per tile, the bare legs and feet papered too (the front of each shank and the toes' tops in rows of darker
//             scutes). The bill and the toe nails stay bare; the bill's colour, its nostrils, the gape's line and the
//             mouth's inside are ink (smooth edges).
//   skin    — body vertices are weighted to 18 bones (root, body, five neck bones, head, jaw, two wings (only the folded
//             skirts ride them), tail, a thigh, shank and foot per leg) by how near they are to each group of parts; the
//             neck's share (the ruff's too: the neck's feathered base) is split along its arc between the body, its five
//             bones and the head in wide soft steps, so it bends in one curve and keeps its section; the collar rides one
//             bone whole; only the nearest leg counts, so no web grows between the legs; the jaw takes the lower mandible,
//             split exactly along the gape.
//   pose    — the legs are posed by two-bone IK from foot targets on the ground, so planted feet stay put.
//   flaps   — tile-sized paper sheets at the silhouette only (../paper/flaps.ts outline mode), on the plumage (body, plume
//             skirts, tail) and a few short ones on the crown; none on the bare neck, legs, bill or face.
import * as THREE from 'three'
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'

/** Paper tile size — the fox's paper (the avestruz is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size: the shank is ~7 cells across at this size, the bill's thinnest lens ~4. */
const MESH_H = 0.011
/** The body's simplification: about half a mesher cell, the normals weighed 3 (the cerdo's, the vaca's), the ink weighed
 * so the nostrils and the bill's root line keep their shapes; only the gape's cut rim and the mouth's inside are pinned
 * (see buildAvestruz), and the jaw's share is weighed (JAW_WEIGHT) so the corners' fillet keeps the rows it bends on. */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0055, weights: { normal: 3, ink: 3, shade: 2 } }
/** how much the jaw's share of a vertex counts in the simplifier (a temporary attribute, dropped after it) */
const JAW_WEIGHT = 1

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
  if (t <= tab[0]![0]) return tab[0]![1]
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
/** a part's bounding sphere from its box */
const sphereOf = (lo: V3, hi: V3): { bc: V3; br: number } => ({
  bc: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2],
  br: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2,
})
/** y snapped down to a tile row's edge (side-plane rows are TILE_H tall from y = 0) */
const row = (y: number) => Math.round(y / TILE_H) * TILE_H

// ── paint regions ───────────────────────────────────────────────────────────
export const REGIONS = ['plumage', 'collar', 'plume', 'tail', 'skin', 'crown', 'eyering', 'bill', 'leg', 'scute', 'nail', 'band1', 'band2'] as const
export type Region = (typeof REGIONS)[number]
/** no paper on the bill and the toe nails (the bill's colour, nostrils and mouth are ink: AVESTRUZ_INK); the legs and
 * feet are papered like the neck */
export const BARE_REGIONS: Region[] = ['bill', 'nail']

/**
 * The palette: the colours, and where its bands go, all on the parts' own rows — `tips`: the plume skirts' and the
 * tail's bands from their tips up, two tile rows each (then the plume's own colour); `cuff`: the ring round each shank
 * just above the foot; `ring`: the ring round the neck under the head.
 */
interface Palette {
  colors: Record<Region, Rgb>
  tips: Region[]
  cuff: Region
  ring: Region
}

/** 'Masai': the Masai male's hot-pink neck, face and legs on a deep charcoal-brown body, cream plumes, turquoise and
 * marigold bands; the scutes down the shanks and over the toes a deeper pink */
const PALETTE: Palette = {
  colors: {
    plumage: [0x3a, 0x2c, 0x29],
    collar: [0xf8, 0xf1, 0xe0],
    plume: [0xf4, 0xe8, 0xcb],
    tail: [0xee, 0xde, 0xbb],
    skin: [0xf2, 0x6c, 0x8c],
    crown: [0xb9, 0x58, 0x70],
    eyering: [0xf7, 0xa4, 0xb6],
    bill: [0xf3, 0x94, 0x7e],
    leg: [0xec, 0x5e, 0x82],
    scute: [0xc8, 0x46, 0x6a],
    nail: [0x2e, 0x23, 0x26],
    band1: [0x1c, 0xb4, 0xae],
    band2: [0xf4, 0xb4, 0x1a],
  },
  tips: ['band1', 'band2'],
  cuff: 'band1',
  ring: 'band2',
}

/** The paper's colours (REGIONS order). */
export const AVESTRUZ_PAPER: Paper = { colors: REGIONS.map((r) => PALETTE.colors[r]), tileW: TILE_W, tileH: TILE_H, vox: VOX }
/** the face's skin (the eyes' lids) */
export const SKIN_COLOR: Rgb = PALETTE.colors.skin

// ── shape ───────────────────────────────────────────────────────────────────
/**
 * The bill in head-local units (the head frame: its centre, scaled by `head.s`): `o` inside the face at the gape's
 * height, `pitch` (rad, − = tip down), `len` from o to the tip; along it (0 … 1 of len) its half-width `w`, its top `top`
 * and its underside `bot` (v, over and under the gape plane, on the middle line); its tip rounded in plan by `tipR`.
 * In section it is a lens, never a box: from the rim (the gape's edge, v = 0) the top rises over `dome` (a depth in from
 * the outline) to its full height as 1 − (1 − x)^`p`, and the underside over `domeLow`, so each mandible ends in a thin
 * edge at the gape; the whole solid inflated by `round` (world units: every edge that soft). `nostril`: how far out (×
 * the half-width) the nostril slot sits on the top.
 */
interface Bill {
  o: V3
  pitch: number
  len: number
  w: [number, number][]
  top: [number, number][]
  bot: [number, number][]
  tipR: number
  round: number
  dome: number
  domeLow: number
  p: number
  nostril: number
}

interface Shape {
  /** the fluffy egg of a body, tipped by `tilt` (rad, − = its front down) */
  egg: { c: V3; r: V3; tilt: number }
  /** the chest rising to the neck's base */
  breast: { c: V3; r: V3 }
  /** the feathered ruff wrapping up round the neck's base */
  ruff: { c: V3; r: V3 }
  /** the tail plume: a tube from the rump, flattened side to side (`flat`) */
  tail: { pts: V3[]; r: number[]; flat: number }
  /** the bare neck, from inside the egg's front top to the head (a gentle S) */
  neck: { pts: V3[]; r: number[] }
  /** the head frame: its centre (world) and its scale over the head-local parts */
  head: { c: V3; s: number }
  /** head-local: the flat cranium, and the face under its front running into the bill */
  cranium: { c: V3; r: V3 }
  face: { c: V3; r: V3 }
  bill: Bill
  /** the eyes: cast from the head's centre + `from` along `dir` (head-local; the left one, z mirrored for the right) */
  eye: { from: V3; dir: V3 }
  /** each folded wing (the left; z mirrored): the plume skirt low on the flank's rear half, behind the thigh (so the
   * drumstick shows in front of it, as in side-male.jpg), its plumes' tips reaching down and back */
  wing: { c: V3; r: V3; tilt: number; tip: [V3, V3]; tipR: [number, number] }
  /** the open wing's shoulder (the left, rest pose: inside the body under the skirt's front top) and its size (× the
   * open wing drawn in OPEN) */
  shoulder: V3
  open: number
  /** the legs: hip (in the body) → hock (the backward "knee", the ankle joint) → ankle (the toes' root); z out from the
   * middle; the drumstick's radii (at the hip, a third and two thirds down, the hock), the hock's knob (its radii) and
   * the shank's radii; the feet's scale */
  leg: { hip: [number, number]; hock: [number, number]; ankle: [number, number]; z: number; thighR: [number, number, number, number]; knob: V3; shankR: [number, number]; foot: number }
}

/** 'Avestruz de plumas' (the user's pick): the photo's proportions (side-male.jpg, height 1 = 2.7) for the neck, head and
 * legs — the bare neck ≈ 0.3 rising from the egg's front top in a gentle S, the legs ≈ 0.4 from the underside to the
 * ground with the hock at ≈ 0.26, the head ≈ 1.6× the real bird's, the feet under the body's middle — under a fuller,
 * fluffier plumage over a leaner egg: bigger drooping plume skirts, a taller fanned tail plume, a full ruff. */
const SHAPE: Shape = {
  // a leaner egg under the fuller plumage
  egg: { c: [-0.22, 1.5, 0], r: [0.78, 0.39, 0.33], tilt: -0.13 },
  breast: { c: [0.27, 1.47, 0], r: [0.31, 0.28, 0.27] },
  // a full ruff round the neck's base
  ruff: { c: [0.44, 1.8, 0], r: [0.25, 0.19, 0.24] },
  // a tall fanned tail plume
  tail: {
    pts: [
      [-0.82, 1.66, 0],
      [-1.04, 1.84, 0],
      [-1.2, 1.76, 0],
    ],
    r: [0.17, 0.2, 0.12],
    flat: 0.42,
  },
  neck: {
    pts: [
      [0.3, 1.5, 0],
      [0.42, 1.73, 0],
      [0.56, 1.98, 0],
      [0.6, 2.23, 0],
      [0.555, 2.46, 0],
      [0.58, 2.62, 0],
    ],
    r: [0.14, 0.12, 0.088, 0.066, 0.056, 0.05],
  },
  head: { c: [0.625, 2.695, 0], s: 1 },
  cranium: { c: [0, 0, 0], r: [0.105, 0.078, 0.08] },
  face: { c: [0.07, -0.022, 0], r: [0.075, 0.052, 0.058] },
  bill: {
    o: [0.09, -0.03, 0],
    pitch: -0.05,
    len: 0.2,
    w: [
      [0, 0.05],
      [0.5, 0.044],
      [1, 0.042],
    ],
    top: [
      [0, 0.036],
      [0.35, 0.026],
      [1, 0.02],
    ],
    bot: [
      [0, -0.03],
      [0.5, -0.022],
      [1, -0.018],
    ],
    tipR: 0.042,
    round: 0.004,
    dome: 0.028,
    domeLow: 0.024,
    p: 2,
    nostril: 0.45,
  },
  eye: { from: [0.0, 0.015, 0], dir: [0.28, 0.32, 0.9] },
  // big drooping plume skirts, a wide open wing
  wing: {
    c: [-0.44, 1.26, 0.29],
    r: [0.52, 0.32, 0.12],
    tilt: 0.32,
    tip: [
      [-0.48, 1.04, 0.32],
      [-0.8, 0.84, 0.27],
    ],
    tipR: [0.15, 0.06],
  },
  shoulder: [0.1, 1.58, 0.2],
  open: 1.18,
  // a meaty drumstick tapering fast into the hock's knob, a slim shank
  leg: { hip: [-0.07, 1.28], hock: [-0.24, 0.7], ankle: [-0.07, 0.075], z: 0.155, thighR: [0.15, 0.14, 0.098, 0.05], knob: [0.056, 0.064, 0.05], shankR: [0.041, 0.034], foot: 1 },
}

/** head-local → world */
const toHead = (S: Shape, l: V3): V3 => [S.head.c[0] + l[0] * S.head.s, S.head.c[1] + l[1] * S.head.s, S.head.c[2] + l[2] * S.head.s]

/** the bill in world units */
function worldBill(S: Shape): Bill {
  const b = S.bill
  const s = S.head.s
  const sc = (tab: [number, number][]): [number, number][] => tab.map(([t, v]) => [t, v * s])
  return { ...b, o: toHead(S, b.o), len: b.len * s, w: sc(b.w), top: sc(b.top), bot: sc(b.bot), tipR: b.tipR * s, dome: b.dome * s, domeLow: b.domeLow * s }
}

/** where the white collar ring starts (y, a tile-row edge two rows over the ruff's top, clear of the neck's fillet into
 * it at the back, so the whole ring shows at every angle: lower, the ruff cut it into a slanted sliver) and the ring
 * under the head */
const collarY = (S: Shape) => Math.ceil((S.ruff.c[1] + S.ruff.r[1] * 0.9) / TILE_H) * TILE_H + 2 * TILE_H
const ringY = (S: Shape) => row(S.head.c[1] - S.cranium.r[1] * S.head.s - 0.1 * S.head.s)
/** the shank's cuff: three rows, just above the toes */
const CUFF: [number, number] = [0.15, 0.15 + 3 * TILE_H]

// ── bill ────────────────────────────────────────────────────────────────────
/**
 * The bill's own frame: `o` inside the face at the gape's height, `u` along it (forward, a little down), `v` square to
 * it on the upper mandible's side; z across. The gape is the plane v = 0: the bill is meshed whole, then cut there
 * (splitBeak), the upper mandible on the head and the lower on the jaw.
 */
interface BeakFrame {
  o: V3
  u: V3
  v: V3
}
const beakFrame = (B: Bill): BeakFrame => {
  const a = B.pitch
  return { o: B.o, u: [Math.cos(a), Math.sin(a), 0], v: [-Math.sin(a), Math.cos(a), 0] }
}
const toW = (F: BeakFrame, u: number, v: number, z: number): V3 => [F.o[0] + F.u[0] * u + F.v[0] * v, F.o[1] + F.u[1] * u + F.v[1] * v, F.o[2] + z]
const toL = (F: BeakFrame, p: V3): V3 => {
  const q = sub(p, F.o)
  return [dot(q, F.u), dot(q, F.v), q[2]]
}

/** the section's rise from the rim: 0 at the edge (x = 0) to 1 at x = 1, as 1 − (1 − x)^p, running on as a wedge
 * outside the outline (x < 0); and its slope */
const domeOf = (x: number, p: number) => (x >= 1 ? 1 : x <= 0 ? p * x : 1 - (1 - x) ** p)
const domeSlope = (x: number, p: number) => (x >= 1 ? 0 : x <= 0 ? p : p * (1 - x) ** (p - 1))

/** The bill part, plus its top's height (v) at (u, z). */
type BillPart = Part & { topAt: (u: number, z: number) => number }

/**
 * The bill: a flat, broad spatula in its frame, tapering a little to a blunt round tip; in section a lens (see Bill):
 * each mandible's side curves down to a thin edge at the gape. info: t along it.
 */
function billPart(B: Bill, F: BeakFrame): BillPart {
  const L = B.len
  const back = -0.08 * (L / 0.2)
  const cu = L - B.tipR
  /** the planform's signed distance (− inside) at (u, z), shrunk by `round` (the inflation gives it back) */
  const plan = (u: number, zz: number) => {
    const t = Math.min(1, Math.max(0, u / L))
    // (narrowing behind the face, so its root never pokes out of the cheeks)
    const w = lerpTable(B.w, t) * (1 - 0.45 * smooth(0.02, back, u)) - B.round
    const az = Math.abs(zz)
    let dp: number
    if (u <= cu) dp = az - w
    else {
      const r = Math.min(B.tipR, w)
      const dz = Math.max(az - (w - r), 0)
      dp = Math.hypot(u - cu, dz) - r
    }
    return Math.max(dp, back - u)
  }
  const top = (u: number, dIn: number) => {
    const t = Math.min(1, Math.max(0, u / L))
    return (lerpTable(B.top, t) - B.round) * domeOf(dIn / B.dome, B.p)
  }
  const dist = (x: number, y: number, z: number) => {
    const [u, v, zz] = toL(F, [x, y, z])
    const t = Math.min(1, Math.max(0, u / L))
    const dp = plan(u, zz)
    const dIn = -dp
    const hT = lerpTable(B.top, t) - B.round
    const hB = -lerpTable(B.bot, t) - B.round
    const T = top(u, dIn)
    const Bt = hB * domeOf(dIn / B.domeLow, B.p)
    const dUp = (v - T) / Math.hypot(1, (hT * domeSlope(dIn / B.dome, B.p)) / B.dome)
    const dLo = (-v - Bt) / Math.hypot(1, (hB * domeSlope(dIn / B.domeLow, B.p)) / B.domeLow)
    return Math.max(dUp, dLo, dp) - B.round
  }
  const tip = toW(F, L, 0, 0)
  const root = toW(F, back, 0, 0)
  return {
    name: 'bill',
    k: 0.025,
    bc: mul(add(tip, root), 0.5),
    br: (L - back) / 2 + 0.1,
    dist,
    info(x, y, z, out) {
      out.t = toL(F, [x, y, z])[0] / L
      out.a = 0
      out.r = dist(x, y, z)
    },
    topAt: (u, zz) => top(u, -plan(u, zz)) + B.round,
  }
}

// ── body parts ──────────────────────────────────────────────────────────────
/** leg sub-parts (PartInfo.a of a leg) */
const LEG_SUB = { thigh: 0, shank: 1, toe: 2, nail: 3, knob: 4 } as const
/** the legs are joined to each other with only a hair of blend (the fox's), then that union onto the body */
const LEG_UNION_K = 0.008
const LEG_K = 0.06

/**
 * One leg (side +1 = left) as a single part: the meaty drumstick from the hip (inside the egg) down and back, full under
 * the plumage and tapering fast to the hock (the backward "knee"), a knobbly joint there (the heel bulging back, the
 * condyles a bump in front), the long slim shank down to the ankle, and the two-toed foot: one big thick toe pointing
 * forward with a black hoof-like nail on its tip, and a much smaller outer toe splayed out. The sole is cut flat on y = 0.
 */
function legPart(S: Shape, side: 1 | -1): Part {
  const L = S.leg
  const z = L.z * side
  const fs = L.foot
  const hip: V3 = [L.hip[0], L.hip[1], z * 1.1]
  const hock: V3 = [L.hock[0], L.hock[1], z]
  const ankle: V3 = [L.ankle[0], L.ankle[1], z]
  // the drumstick: fullest just under the egg, a little forward of the straight line (the muscle's belly), then
  // tapering fast to the hock
  const along = (k: number, fwd: number): V3 => add(add(hip, sub(hock, hip), k), [fwd, 0, 0])
  const pieces: { part: Part; sub: number; k: number }[] = [
    { part: tube('thigh', [hip, along(0.33, 0.03), along(0.64, 0.02), hock], L.thighR, 0), sub: LEG_SUB.thigh, k: 0 },
    // the hock's knob: the heel bulging back and a little out, the condyles a smaller bump in front under it
    { part: ellipsoid('knob', add(hock, [-0.012, -0.004, 0.004 * side]), L.knob, 0), sub: LEG_SUB.knob, k: 0.022 },
    { part: ellipsoid('knob', add(hock, [0.02, -0.03, 0]), [0.036, 0.04, 0.036], 0), sub: LEG_SUB.knob, k: 0.02 },
    // the shank down to the ankle
    { part: tube('shank', [add(hock, [0.004, 0.012, 0]), ankle], L.shankR, 0), sub: LEG_SUB.shank, k: 0.03 },
  ]
  const foot: V3 = [ankle[0], 0.045 * fs, z]
  // the big toe: forward, a hair inward, thick; the nail over its tip
  const bigD: V3 = norm([1, 0, -0.08 * side])
  const bigLen = 0.22 * fs
  const bigTip: V3 = [foot[0] + bigD[0] * bigLen, 0.03 * fs, z + bigD[2] * bigLen]
  pieces.push({ part: tube('toe', [add(ankle, [-0.01, 0, 0]), foot], [L.shankR[1], 0.05 * fs], 0), sub: LEG_SUB.toe, k: 0.02 })
  pieces.push({ part: tube('toe', [foot, add(foot, sub(bigTip, foot), 0.5), bigTip], [0.05 * fs, 0.043 * fs, 0.034 * fs], 0), sub: LEG_SUB.toe, k: 0.016 })
  const nailC: V3 = add(bigTip, bigD, 0.018 * fs)
  pieces.push({ part: ellipsoid('nail', [nailC[0], 0.032 * fs, nailC[2]], [0.042 * fs, 0.03 * fs, 0.034 * fs], 0, [bigD, [0, 1, 0], cross(bigD, [0, 1, 0])]), sub: LEG_SUB.nail, k: 0.01 })
  // the small outer toe
  const smallD: V3 = norm([Math.cos(0.6), 0, Math.sin(0.6) * side])
  const smallTip: V3 = [foot[0] + smallD[0] * 0.12 * fs, 0.022 * fs, z + smallD[2] * 0.12 * fs]
  pieces.push({ part: tube('toe', [add(foot, [0, -0.008, 0]), smallTip], [0.03 * fs, 0.021 * fs], 0), sub: LEG_SUB.toe, k: 0.014 })
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const { part: q } of pieces)
    for (let j = 0; j < 3; j++) {
      lo[j] = Math.min(lo[j]!, q.bc[j]! - q.br)
      hi[j] = Math.max(hi[j]!, q.bc[j]! + q.br)
    }
  return {
    name: side === 1 ? 'legL' : 'legR',
    k: 0,
    ...sphereOf(lo, hi),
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

/** The body's parts without the head, in blend order; `wings`: with the folded plume skirts (the field the folded wing
 * pieces are cut from, see wingPieces) or without (the body under them). */
function trunkParts(S: Shape, wings: boolean): Part[] {
  const parts: Part[] = []
  parts.push(ellipsoid('egg', S.egg.c, S.egg.r, 0, tilted(S.egg.tilt)))
  parts.push(ellipsoid('breast', S.breast.c, S.breast.r, 0.22))
  // the tail plume: flattened side to side, drooping from the rump
  {
    const t = S.tail
    const mid = t.pts[1]!
    parts.push({ ...squashed(tube('tail', t.pts, t.r, 0), mid, [0, 0, 1], t.flat), k: 0.1 })
  }
  // the plume skirts: a plate proud of each flank low down (a small blend, so its edge shows as a step), the plumes'
  // tips hanging down and back over the thigh
  for (const side of wings ? [1, -1] : []) {
    const name = side === 1 ? 'wingL' : 'wingR'
    const W = S.wing
    const c: V3 = [W.c[0], W.c[1], W.c[2] * side]
    parts.push(ellipsoid(name, c, W.r, 0.035, tilted(W.tilt)))
    const [a, b] = W.tip
    const tipA: V3 = [a[0], a[1], a[2] * side]
    const tipB: V3 = [b[0], b[1], b[2] * side]
    parts.push({ ...squashed(tube(name, [tipA, tipB], W.tipR, 0), mul(add(tipA, tipB), 0.5), [0, 0, 1], 0.55), k: 0.04 })
  }
  parts.push(ellipsoid('ruff', S.ruff.c, S.ruff.r, 0.1))
  return parts
}

/** The head's parts (after the neck). */
function headParts(S: Shape): Part[] {
  const s = S.head.s
  const at = (e: { c: V3; r: V3 }) => ({ c: toHead(S, e.c), r: mul(e.r, s) })
  const cr = at(S.cranium)
  const fa = at(S.face)
  return [ellipsoid('cranium', cr.c, cr.r, 0.05), ellipsoid('face', fa.c, fa.r, 0.045)]
}

function bodyParts(S: Shape, wings: boolean): Part[] {
  return [...trunkParts(S, wings), tube('neck', S.neck.pts, S.neck.r, 0.08), ...headParts(S)]
}

/** The whole field: the body's parts blended in order, the legs unioned with each other, then onto the body. */
function birdField(parts: Part[], legs: Part[]): Field {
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

// ── neck ────────────────────────────────────────────────────────────────────
/** the neck polyline's arc: each point's share of the whole length */
function neckArc(S: Shape): number[] {
  const p = S.neck.pts
  const cum = [0]
  for (let i = 1; i < p.length; i++) cum.push(cum[i - 1]! + Math.hypot(...sub(p[i]!, p[i - 1]!)))
  const total = cum[cum.length - 1]!
  return cum.map((c) => c / total)
}
/** the point at arc share q along the neck */
function neckAt(S: Shape, arc: number[], q: number): V3 {
  const p = S.neck.pts
  for (let i = 1; i < p.length; i++)
    if (q <= arc[i]! || i === p.length - 1) {
      const k = (q - arc[i - 1]!) / (arc[i]! - arc[i - 1]! || 1)
      return add(p[i - 1]!, sub(p[i]!, p[i - 1]!), k)
    }
  return p[0]!
}
/** the arc share of the neck's point nearest p */
function neckParam(S: Shape, arc: number[], p: V3): number {
  const pts = S.neck.pts
  let best = Infinity
  let q = 0
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!
    const ab = sub(pts[i]!, a)
    const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
    const d = dist3(...p, add(a, ab, k))
    if (d < best) {
      best = d
      q = arc[i - 1]! + (arc[i]! - arc[i - 1]!) * k
    }
  }
  return q
}
/**
 * Where the neck's five bones pivot (arc shares) and how wide each joint's blend is (± arc share). The first is deep in
 * the chest and the second inside the ruff, so the neck's feathered base (the ruff riding on it) swings down out of the
 * chest's front as it pecks, as the real bird's does, the bend spread wide; the collar's rows (≈ 0.40–0.52) ride the
 * second bone whole, so the band never squashes; the other three sit close together up the bare neck, their blends
 * meeting, so it bends in one curve with no elbow. (Four bones, a narrow blend and the ruff left on the body pinched the
 * neck where it left the collar and kinked it in the peck: the user's "the neck deforms".)
 */
const NECK_Q = [0.07, 0.26, 0.6, 0.695, 0.785]
const NECK_BLEND = [0.08, 0.09, 0.045, 0.045, 0.045]
/** the head's joint on the neck (arc share) and its blend: the head nods about the top of the neck, over a stretch of
 * it (not in one crease at the throat), the ring under the head riding the head whole */
const HEAD_Q = 0.87
const HEAD_BLEND = 0.04

// ── paint ───────────────────────────────────────────────────────────────────
const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

interface PaintCtx {
  S: Shape
  P: Palette
  F: BeakFrame
  /** where the bill's bare horn starts, in its frame (u at height v) */
  billRoot: (v: number) => number
  /** the eyes' centres and the bare ring's radius round them */
  eyes: V3[]
  ringR: number
  /** the trunk's field (egg, breast, ruff, tail: no legs): the feathers reach down over the thigh's top */
  trunk: Field
  /** the bare neck tube's own distance (the collar's rows only on it, not on the ruff's top) */
  neck: Field
  /** the plume skirts' lowest row (y), the tail's tip and the way it points */
  skirtY: number
  tailTip: V3
  tailDir: V3
}

/** a band from the palette's tip bands, two tile rows each, `q` up from the tip (the first band takes the tip's own row
 * too: seen from the side, the tip's lowest row faces the ground) */
const tipBand = (P: Palette, q: number, base: Region): Region => {
  const k = Math.max(0, Math.floor((q - TILE_H) / (2 * TILE_H)))
  return k < P.tips.length ? P.tips[k]! : base
}

/**
 * Band layout. `jit` is ±half a tile per region cell (band edges step); `dither` 0 … 1 per cell (the crown's soft edge).
 * Rings and rows (collar, neck ring, cuffs, plume tips) have no jitter and sit on tile-row edges (side-plane rows are
 * TILE_H tall from y = 0).
 */
function regionOf(name: string, info: PartInfo, jit: number, dither: number, p: V3, ctx: PaintCtx): Region {
  const { S, P } = ctx
  if (name === 'legL' || name === 'legR') {
    if (info.a === LEG_SUB.nail) return 'nail'
    // the feathers reach a little down over the drumstick's top
    if (ctx.trunk(...p) < 0.03 + jit * 0.4) return 'plumage'
    if (p[1] >= CUFF[0] && p[1] < CUFF[1] && info.a === LEG_SUB.shank) return P.cuff
    return onScute(S, p, info.a) ? 'scute' : 'leg'
  }
  if (name === 'bill') {
    const l = toL(ctx.F, p)
    // the bare horn a tile inside its root line (see the ink), so no bare tile pokes out onto the face
    if (l[0] > ctx.billRoot(l[1]) + 0.02) return 'bill'
  }
  const headish = name === 'cranium' || name === 'face' || name === 'bill'
  if (headish) {
    // the bare ring round each eye
    for (const e of ctx.eyes) if (dist3(...p, e) < ctx.ringR) return 'eyering'
    // the fuzzy crown over the top and back of the head, dithered into the skin
    const s = S.head.s
    const l = sub(p, S.head.c)
    const k = l[1] / (S.cranium.r[1] * s) + 0.35 * (-l[0] / (S.cranium.r[0] * s))
    if (k + (dither - 0.5) * 0.5 > 0.62) return 'crown'
    // the ring under the head (on the neck's rows, where the head's skin runs down onto it)
    const r0 = ringY(S)
    if (p[1] >= r0 && p[1] < r0 + 2 * TILE_H) return P.ring
    return 'skin'
  }
  if (name === 'tail') {
    // banded back from the tip along the plume's own end
    const q = dot(sub(p, ctx.tailTip), mul(ctx.tailDir, -1))
    return tipBand(P, q, 'tail')
  }
  if (name === 'wingL' || name === 'wingR') {
    // the coverts over the top of the skirt in the body's colour, the plumes hanging under them, banded at their tips
    const W = S.wing
    if (p[1] > W.c[1] + 0.3 * W.r[1] + jit * 0.8 + 0.25 * (p[0] - W.c[0])) return 'plumage'
    return tipBand(P, p[1] - ctx.skirtY, 'plume')
  }
  // the bare neck: plumage up to the collar, the collar's rows, the skin, the ring under the head
  const c0 = collarY(S)
  if (name === 'neck' || name === 'ruff' || p[1] >= c0) {
    if (p[1] < c0) return 'plumage'
    // (a level band round the tilted neck is as wide along it all the way round: an even band at any angle; on the
    // ruff's top beside the neck its rows made a cream wedge)
    if (p[1] < c0 + 2 * TILE_H) return ctx.neck(...p) < 0.02 ? 'collar' : 'plumage'
    const r0 = ringY(S)
    if (p[1] >= r0 && p[1] < r0 + 2 * TILE_H) return P.ring
    return 'skin'
  }
  return 'plumage'
}

/**
 * The scutes (the broad plates down the front of an ostrich's shank and over its big toe, toes.jpg): on the shank's
 * front (within ~65° of straight ahead), from over the cuff to under the hock's knob, and on the big toe's top, rows of
 * plates two tile rows tall with a row of the leg's own colour between. The rows are the tiles' own: on y down the shank
 * (its front faces x, its sides z: both planes' rows run on y), on x along the toe (its top faces y).
 */
function onScute(S: Shape, p: V3, part: number): boolean {
  const L = S.leg
  const plate = (u: number) => ((Math.floor(u / TILE_H) % 3) + 3) % 3 !== 0
  const z = Math.abs(p[2]) - L.z
  if (part === LEG_SUB.shank) {
    if (p[1] < CUFF[1] || p[1] > L.hock[1] - 0.075) return false
    const d = norm([L.ankle[0] - L.hock[0], L.ankle[1] - L.hock[1], 0])
    const o: V3 = [p[0] - L.hock[0], p[1] - L.hock[1], z]
    const perp = norm(tangent(o, d))
    // (straight ahead, square to the shank)
    return perp[0] * -d[1] + perp[1] * d[0] > 0.42 && plate(p[1])
  }
  if (part === LEG_SUB.toe) return p[0] > L.ankle[0] + 0.035 && Math.abs(z) < 0.04 && p[1] > 0.058 * L.foot && plate(p[0])
  return false
}

const cellInfo: PartInfo = { t: 0, a: 0, r: 0 }
/** The region of the cell (i, j, k) centred at p, from the nearest of `parts` (−1: none near). */
function cellRegion(parts: Part[], p: V3, i: number, j: number, k: number, ctx: PaintCtx): number {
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
  if (!part) return -1
  part.info(...p, cellInfo)
  const jit = (hash(i, j, k, 1) - 0.5) * TILE_H
  return REGIONS.indexOf(regionOf(part.name, cellInfo, jit, hash(i, j, k, 3), p, ctx))
}

const isWing = (q: Part) => q.name === 'wingL' || q.name === 'wingR'

/** The body's paper: every cell from its nearest part of the body without the folded skirts (they are pieces of their
 * own with their own paper), so the flank's plumage runs on under and round them: skirt colours painted on the body
 * round the skirts' rims showed as stray cream tiles on the flank when the wings opened. */
function paint(parts: Part[], min: V3, dims: V3, ctx: PaintCtx): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        const r = cellRegion(parts, p, i, j, k, ctx)
        if (r >= 0) data[i + ni * (j + nj * k)] = r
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
/** root · body (pivoting at the hips) · five neck bones · head · jaw · wings · tail · thigh, shank and foot per leg */
export const BONES = ['root', 'body', 'neck1', 'neck2', 'neck3', 'neck4', 'neck5', 'head', 'jaw', 'wingL', 'wingR', 'tail', 'thighL', 'thighR', 'shankL', 'shankR', 'footL', 'footR'] as const
/** (the thighs hang from the root, not the body, so the body's pitch and sway never swing the feet: see applyPose) */
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 3, 4, 5, 6, 7, 1, 1, 1, 0, 0, 12, 13, 14, 15]
export const BODY_BONE = 1
export const NECK_BONES = [2, 3, 4, 5, 6] as const
export const HEAD_BONE = 7
export const JAW_BONE = 8
const WING_L = 9
export const TAIL_BONE = 11
const THIGH = 12
const SHANK = 14
const FOOT = 16

/** The rig a pose needs: every bone's rest pivot, the legs' joints (side plane) and how far out they sit, and the open
 * wing's shoulder and folded turn. */
export interface AvestruzRig {
  pivots: V3[]
  hip: [number, number]
  hock: [number, number]
  ankle: [number, number]
  legZ: number
  shoulder: V3
  /** the folded turn the open wing opens from (a quaternion: its span back along the skirt, its upper face out) */
  foldQ: [number, number, number, number]
}

/** where the jaw hinges, in the bill's frame (× the head's scale): just behind and a hair under the gape's corners
 * (`back`), so the lower mandible drops as a V from the corners */
const JAW_HINGE_L: [number, number] = [-0.02, -0.005]

function rigFrom(S: Shape, F: BeakFrame, back: number): AvestruzRig {
  const L = S.leg
  const arc = neckArc(S)
  const W = S.wing
  const s = S.head.s
  const pivots: V3[] = [
    [0, 0, 0],
    [L.hip[0], L.hip[1], 0],
    ...NECK_Q.map((q) => neckAt(S, arc, q)),
    neckAt(S, arc, HEAD_Q),
    toW(F, back + JAW_HINGE_L[0] * s, JAW_HINGE_L[1] * s, 0),
    [W.c[0] + W.r[0] * 0.55, W.c[1] + W.r[1] * 0.75, W.c[2] * 0.85],
    [W.c[0] + W.r[0] * 0.55, W.c[1] + W.r[1] * 0.75, -W.c[2] * 0.85],
    [S.tail.pts[0]![0] + 0.04, S.tail.pts[0]![1], 0],
    [L.hip[0], L.hip[1], L.z],
    [L.hip[0], L.hip[1], -L.z],
    [L.hock[0], L.hock[1], L.z],
    [L.hock[0], L.hock[1], -L.z],
    [L.ankle[0], L.ankle[1], L.z],
    [L.ankle[0], L.ankle[1], -L.z],
  ]
  // the folded turn: the open wing's span back along the skirt from the shoulder to the plumes' tips, its upper face out
  const d = norm(sub(W.tip[1], S.shoulder))
  const up = norm(tangent([0, 0, 1], d))
  const le = cross(up, d)
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...le), new THREE.Vector3(...up), new THREE.Vector3(...d)))
  return { pivots, hip: L.hip, hock: L.hock, ankle: L.ankle, legZ: L.z, shoulder: S.shoulder, foldQ: [q.x, q.y, q.z, q.w] }
}

/** skinning groups: parts that move together */
const GROUP_OF: Record<string, number> = {
  egg: 0,
  breast: 0,
  // (the ruff is the neck's feathered base: it bends with the neck)
  ruff: 1,
  neck: 1,
  cranium: 2,
  face: 2,
  bill: 2,
  wingL: 3,
  wingR: 4,
  tail: 5,
  legL: 6,
  legR: 7,
}
const GROUPS = 8
/** how quickly a vertex's weight falls off with its distance to a group, past the nearest one; the neck's (and the
 * ruff's) more slowly, so the chest takes a wide share of the neck's base and the bend spreads into it */
const SKIN_TAU = 0.03
const NECK_TAU = 0.06

/** Bone weights (all 17) for a rest-pose point; `jawShare` is how much of the head's weight the jaw takes there, unless
 * the vertex's own share `jaw` is given (not NaN). */
function skinner(S: Shape, rig: AvestruzRig, parts: Part[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const arc = neckArc(S)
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
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / (g === 1 ? NECK_TAU : SKIN_TAU))
    w.fill(0)
    w[BODY_BONE] = e[0]! / sum
    // the neck's share along its arc: the body's below the first joint, then each bone's, then the head's; each joint a
    // wide soft step (so it bends in one curve)
    const nw = e[1]! / sum
    let nodded = 0
    if (nw > 1e-6) {
      const q = neckParam(S, arc, p)
      // (how far past each joint q is: 0 below its blend, 1 above; the head's joint last)
      const past = (i: number) => (i < NECK_BONES.length ? smooth(NECK_Q[i]! - NECK_BLEND[i]!, NECK_Q[i]! + NECK_BLEND[i]!, q) : smooth(HEAD_Q - HEAD_BLEND, HEAD_Q + HEAD_BLEND, q))
      w[BODY_BONE] = w[BODY_BONE]! + nw * (1 - past(0))
      for (let i = 0; i < NECK_BONES.length; i++) w[NECK_BONES[i]!] = nw * (past(i) - past(i + 1))
      nodded = nw * past(NECK_BONES.length)
    }
    const head = e[2]! / sum
    const j = head > 1e-4 ? (Number.isNaN(jaw) ? jawShare(p) : jaw) : 0
    w[HEAD_BONE] = nodded + head * (1 - j)
    w[JAW_BONE] = head * j
    w[WING_L] = e[3]! / sum
    w[WING_L + 1] = e[4]! / sum
    w[TAIL_BONE] = e[5]! / sum
    // each leg: the thigh above the hock, the shank, the foot below the ankle
    for (let s = 0; s < 2; s++) {
      const lw = e[6 + s]! / sum
      if (lw < 1e-6) continue
      const shank = smooth(rig.hock[1] + 0.04, rig.hock[1] - 0.03, p[1])
      const foot = smooth(rig.ankle[1] + 0.015, rig.ankle[1] - 0.02, p[1])
      w[THIGH + s] = lw * (1 - shank)
      w[SHANK + s] = lw * (shank - foot)
      w[FOOT + s] = lw * foot
    }
    return w
  }
}

/** The four biggest weights, renormalised, as skinIndex / skinWeight. */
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
/** the mouth's inside: the throat and corners a deep rose, the roof and floor rose, the tongue pink */
const MOUTH_DEEP = -0.012
const MOUTH_ROSE = -0.004
const MOUTH_TONGUE = -0.03
/**
 * The bill's ink, in order (each over the last): its colour over the whole bill from its root line (so the face's
 * tiles stop on a smooth curve), the nostrils' near-black, the mouth's rose, the throat's deep rose, the tongue's pink.
 */
export const AVESTRUZ_INK: Ink = [
  { below: 0.012, color: PALETTE.colors.bill },
  { below: 0.006, color: [0x3a, 0x2c, 0x30] },
  { below: 0.0, color: [0xc4, 0x5c, 0x74] },
  { below: -0.008, color: [0x8c, 0x2c, 0x46] },
  { below: -0.02, color: [0xf2, 0x9c, 0xb0] },
]
/** the bill's colour never drops into the nostrils' band */
const BILL_INK = 0.009
/** the closed gape's line: the amount added to the distance from it, so the dark band is a hairline (under 0.006) */
const LINE_W = 0.0042
/** how fast the ink rises across the bill's root line (per unit) */
const BILL_INK_SLOPE = 3

/** The bill's outline in its gape plane (on the plain field `f`): per u from the gape's corners forward, the
 * half-width there; where the corners are (`back`: where the gape plane leaves the face), and the u where it ends. */
function billOutline(B: Bill, f: Field, F: BeakFrame): { side: [number, number][]; back: number; tipU: number } {
  const zOut = lerpTable(B.w, 0) * 1.35
  let back = 0
  while (back < B.len * 0.6 && f(...toW(F, back, 0, zOut)) < 0) back += 0.0005
  const edgeZ = (u: number) => {
    let z = zOut
    while (z > 0 && f(...toW(F, u, 0, z)) > 0) z -= 0.0005
    return z
  }
  const side: [number, number][] = []
  for (let u = back; u < 2 * B.len; u += 0.004) {
    const z = edgeZ(u)
    if (z > 0) side.push([u, z])
    else break
  }
  let tipU = side[side.length - 1]![0]
  while (f(...toW(F, tipU, 0, 0)) < 0) tipU += 0.0005
  return { side, back, tipU }
}

/** Eyes, sockets, the bill's ink and the gape, on the plain body field `f`. */
function face(S: Shape, B: Bill, f: Field, eyeScale: number, F: BeakFrame, bill: BillPart) {
  const sc = eyeScale
  const hs = S.head.s
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    // high on the head's sides, a little forward, so both show from the front past the bill's root
    const { p, n } = hitSurface(f, toHead(S, S.eye.from), [S.eye.dir[0], S.eye.dir[1], S.eye.dir[2] * side])
    return { p: add(p, n, -EYE_SINK * sc), n, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * sc), r: 0.078 * sc }))
  const { side, back, tipU } = billOutline(B, f, F)
  const billMid = toW(F, B.len * 0.5, 0, 0)
  /** on the bill itself (where the mesh is cut along the gape) */
  const onBill = (l: V3, d: number) => l[0] >= back && l[0] < tipU + 0.01 && d < 0.008
  /** how much of the head's weight at p the jaw takes: all of it under the gape on the bill (a clean step, the mesh is
   * cut there), a ramp round it on the bill's own fillet, none behind the hinge */
  const hingeU = back + JAW_HINGE_L[0] * hs
  const jawShare = (p: V3) => {
    if (dist3(...p, billMid) > B.len * 0.75 + 0.08) return 0
    const l = toL(F, p)
    const d = bill.dist(...p)
    const below = onBill(l, d) ? (l[1] < 0 ? 1 : 0) : smooth(0.006, -0.014, l[1])
    return below * smooth(hingeU + 0.004, back + 0.012, l[0]) * smooth(0.016, 0.006, d)
  }
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      let d = base(x, y, z)
      for (const s of sockets) if (dist3(x, y, z, s.c) < s.r + 0.03) d = -smin(-d, dist3(x, y, z, s.c) - s.r, 0.02)
      return d
    }
  /** where the bare bill starts (u) at height v: the skin reaches further forward over the top than at the gape */
  const billRoot = (v: number) => back + 0.01 + 0.45 * Math.max(0, v)
  /** the nostril: a long slot halfway along the upper bill's top */
  const L = B.len
  const nostrilU = back + 0.42 * (L - back)
  const nostrilZ = lerpTable(B.w, nostrilU / L) * B.nostril
  const nostrilV = bill.topAt(nostrilU, nostrilZ)
  const NOSTRIL: [number, number] = [0.022 * hs, 0.007 * hs]
  const nostrilE = (l: V3) => Math.hypot((l[0] - nostrilU) / NOSTRIL[0], Math.hypot(l[1] - nostrilV, Math.abs(l[2]) - nostrilZ) / NOSTRIL[1]) - 1
  const inkAt = (p: V3) => {
    const d = bill.dist(...p)
    if (d > 0.03) return 1
    const l = toL(F, p)
    // (only on the bill itself: its fillet into the face stays the face's paper)
    const out = Math.max(billRoot(l[1]) - l[0], d - 0.004)
    let ink = 0.012 + Math.min(0.05, Math.max(BILL_INK - 0.012, BILL_INK_SLOPE * out))
    if (ink > BILL_INK + 0.0005) return ink
    // the nostril (the ink rises evenly through the oval's edge, so the edge falls between the vertices where it is)
    ink = Math.min(ink, 0.006 + 0.003 * nostrilE(l))
    return Math.max(0.0045, Math.min(BILL_INK, ink))
  }
  /** the gape's line: from under one eye along the head's side to the corner, round the bill's rim to the other corner,
   * and back under the other eye (the ostrich's long smile). `line` is the meshed rim's (see rimLine), the extensions are
   * laid on the head's surface at the gape's height, rising a little at their ends. */
  const extension = (sideZ: 1 | -1): V3[] => {
    const pts: V3[] = []
    const ext = 0.085 * hs
    for (let k = 0; k <= 12; k++) {
      const u = back - (ext * k) / 12
      const v = 0.012 * hs * (k / 12) ** 2
      const from = toW(F, u, v, 0)
      pts.push(hitSurface(f, from, [0, 0, sideZ]).p)
    }
    return pts
  }
  const lineAtOf = (rim: V3[]) => {
    const line = [...extension(1).reverse(), ...rim, ...extension(-1)]
    const cum = [0]
    for (let i = 1; i < line.length; i++) cum.push(cum[i - 1]! + dist3(...line[i]!, line[i - 1]!))
    const total = cum[cum.length - 1]!
    let lo: V3 = [Infinity, Infinity, Infinity]
    let hi: V3 = [-Infinity, -Infinity, -Infinity]
    for (const q of line) {
      lo = [Math.min(lo[0], q[0]), Math.min(lo[1], q[1]), Math.min(lo[2], q[2])]
      hi = [Math.max(hi[0], q[0]), Math.max(hi[1], q[1]), Math.max(hi[2], q[2])]
    }
    const { bc, br } = sphereOf(lo, hi)
    return (p: V3): [number, number, number, number] => {
      if (dist3(...p, bc) > br + 0.04) return [0.1, 0, 0, 0]
      let best: [number, number, number, number] = [0.1, 0, 0, 0]
      let bd = Infinity
      for (let i = 0; i < line.length - 1; i++) {
        const a = line[i]!
        const ab = sub(line[i + 1]!, a)
        const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
        const q = add(a, ab, k)
        const off = sub(q, p)
        const dd = dot(off, off)
        if (dd >= bd) continue
        bd = dd
        // (tapering out at the ends under the eyes)
        const along = cum[i]! + (cum[i + 1]! - cum[i]!) * k
        const fade = smooth(0.035 * hs, 0, Math.min(along, total - along))
        best = [off[0], off[1], off[2], LINE_W + 0.006 * fade]
      }
      return best
    }
  }
  /** the nostrils' vertices (a cell round each oval) are pinned: ovals a few cells across, simplified, went jagged */
  const inOval = (p: V3) => {
    if (bill.dist(...p) > 0.01) return false
    return nostrilE(toL(F, p)) < 1.3
  }
  return { eyes, carve, inkAt, lineAtOf, jawShare, side, back, tipU, onBill, billRoot, inOval }
}

/**
 * The meshed gape's rim in plan (its upper copies): per 4 mm of u from `back`, the rim's half-width, and where its tip
 * is. The mouth's sheets are laid out on it, not on the field's outline.
 */
function rimSide(geo: THREE.BufferGeometry, cut: Int8Array, F: BeakFrame, back: number): { side: [number, number][]; tipU: number } {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const bins: [number, number][] = []
  let tipU = back
  for (let i = 0; i < cut.length; i++) {
    if (cut[i] !== 1) continue
    const l = toL(F, [pos.getX(i), pos.getY(i), pos.getZ(i)])
    if (l[0] < back) continue
    tipU = Math.max(tipU, l[0])
    const b = Math.floor((l[0] - back) / 0.004)
    const had = bins[b]
    if (!had || Math.abs(l[2]) > had[1]) bins[b] = [l[0], Math.abs(l[2])]
  }
  return { side: bins.filter((x): x is [number, number] => !!x), tipU }
}

/**
 * The meshed gape's rim as a polyline (its upper copies, `cut` = +1, or the lower's, −1), from a little in front of one
 * corner (+z) round the tip and back along the other side: ordered by their angle seen from well behind the corners,
 * thinned to ~4 mm steps.
 */
function rimLine(geo: THREE.BufferGeometry, cut: Int8Array, F: BeakFrame, back: number, side: 1 | -1): V3[] {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const pts: { p: V3; a: number }[] = []
  for (let i = 0; i < cut.length; i++) {
    if (cut[i] !== side) continue
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const l = toL(F, p)
    if (l[0] < back + 0.004) continue
    pts.push({ p, a: Math.atan2(l[2], l[0] - (back - 0.3)) })
  }
  pts.sort((x, y) => y.a - x.a)
  const line: V3[] = []
  for (const { p } of pts) if (!line.length || dist3(...p, line[line.length - 1]!) > 0.004) line.push(p)
  return line
}

/**
 * Cuts the mesh along the bill's gape (the plane v = 0 of its frame): every triangle of the bill crossing it
 * (`inBill`) is split there, and each cut edge's new vertex is doubled, one copy for each side. Returns the new
 * geometry and each vertex's side of the cut (+1 the upper copy, −1 the lower, 0 elsewhere). (The tecolote's.)
 */
function splitBeak(geo: THREE.BufferGeometry, F: BeakFrame, inBill: (c: V3) => boolean): { geo: THREE.BufferGeometry; cut: Int8Array } {
  const pos = Array.from(geo.attributes.position!.array as Float32Array)
  const nrm = Array.from(geo.attributes.normal!.array as Float32Array)
  const index = Array.from(geo.index!.array)
  const cut: number[] = new Array(pos.length / 3).fill(0)
  const P = (v: number): V3 => [pos[v * 3]!, pos[v * 3 + 1]!, pos[v * 3 + 2]!]
  const vOf = (v: number) => toL(F, P(v))[1]
  const up = (v: number) => vOf(v) >= 0
  const made = new Map<string, [number, number]>()
  const crossing = (a: number, b: number): [number, number] => {
    const key = a < b ? `${a},${b}` : `${b},${a}`
    const had = made.get(key)
    if (had) return had
    const t = (0 - vOf(a)) / (vOf(b) - vOf(a))
    const p = [0, 1, 2].map((j) => pos[a * 3 + j]! + (pos[b * 3 + j]! - pos[a * 3 + j]!) * t)
    const n = norm([0, 1, 2].map((j) => nrm[a * 3 + j]! + (nrm[b * 3 + j]! - nrm[a * 3 + j]!) * t) as V3)
    const pair: [number, number] = [pos.length / 3, pos.length / 3 + 1]
    for (const s of [1, -1]) {
      pos.push(p[0]!, p[1]!, p[2]!)
      nrm.push(...n)
      cut.push(s)
    }
    made.set(key, pair)
    return pair
  }
  const out: number[] = []
  const uses = new Map<string, { n: number; fill: number[] }>()
  const use = (a: number, b: number, fill: number[]) => {
    const key = a < b ? `${a},${b}` : `${b},${a}`
    const e = uses.get(key)
    if (e) e.n++
    else uses.set(key, { n: 1, fill })
  }
  for (let i = 0; i < index.length; i += 3) {
    const tri = [index[i]!, index[i + 1]!, index[i + 2]!]
    const ups = tri.filter(up).length
    const c = mul(add(add(P(tri[0]!), P(tri[1]!)), P(tri[2]!)), 1 / 3)
    if (ups === 0 || ups === 3 || !inBill(c)) {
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
    use(l, p, [l, p, xo, l, xo, xl])
    use(l, q, [l, zl, zo, l, zo, q])
  }
  // where the cut ends, an edge cut on one side only would open a chink of sky as the jaw drops: stitch it
  for (const e of uses.values()) if (e.n === 1) out.push(...e.fill)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nrm), 3))
  g.setIndex(out)
  return { geo: g, cut: Int8Array.from(cut) }
}

/** A piece of the mouth's inside, meshed on its own: vertices, normals, triangles, each vertex's share of the jaw, its
 * ink and its baked light. */
interface MouthPiece {
  pos: number[]
  nrm: number[]
  idx: number[]
  jaw: number[]
  ink: number[]
  shade: number[]
}

/**
 * The mouth's inside, hidden in the closed bill and showing only as it opens: the roof (the upper mandible's cut face,
 * on the head) and the floor (the lower's, on the jaw, the same width: a broad scoop), rose, a pink tongue lying on the
 * floor toward the back, small rose sheets closing only the corners near the hinge (so the V is open to the camera from
 * the side: no dark sail filling it), and a deep rose wall across the throat.
 */
function mouthParts(F: BeakFrame, side: [number, number][], back: number, tipU: number, f: Field): MouthPiece {
  const m: MouthPiece = { pos: [], nrm: [], idx: [], jaw: [], ink: [], shade: [] }
  /** the throat's and the corners' sheets stay a hair inside the face (their ends poked out of the cheek as a dot) */
  let tuck = false
  const vert = (l: V3, n: V3, jaw: number, ink: number, shade: number) => {
    if (tuck) for (let i = 0; i < 30 && Math.abs(l[2]) > 0.004 && f(...toW(F, l[0], l[1], l[2])) > -0.003; i++) l = [l[0], l[1], l[2] * 0.97]
    m.pos.push(...toW(F, l[0], l[1], l[2]))
    m.nrm.push(...norm([F.u[0] * n[0] + F.v[0] * n[1], F.u[1] * n[0] + F.v[1] * n[1], n[2]]))
    m.jaw.push(jaw)
    m.ink.push(ink)
    m.shade.push(shade)
    return m.jaw.length - 1
  }
  const tri = (a: number, b: number, c: number) => {
    const P = (i: number): V3 => [m.pos[i * 3]!, m.pos[i * 3 + 1]!, m.pos[i * 3 + 2]!]
    const N: V3 = [m.nrm[a * 3]!, m.nrm[a * 3 + 1]!, m.nrm[a * 3 + 2]!]
    const fc = cross(sub(P(b), P(a)), sub(P(c), P(a)))
    if (dot(fc, N) >= 0) m.idx.push(a, b, c)
    else m.idx.push(a, c, b)
  }
  const grid = (rows: number, cols: number, at: (r: number, c: number) => V3, n: V3 | ((r: number, c: number) => V3), jaw: (r: number, c: number) => number, ink: (r: number, c: number) => number, shade: (r: number, c: number) => number) => {
    const base = m.jaw.length
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) vert(at(r, c), typeof n === 'function' ? n(r, c) : n, jaw(r, c), ink(r, c), shade(r, c))
    for (let r = 0; r < rows - 1; r++)
      for (let c = 0; c < cols - 1; c++) {
        const a = base + r * cols + c
        tri(a, a + cols, a + 1)
        tri(a + 1, a + cols, a + cols + 1)
      }
  }
  const len = tipU - back
  /** darker toward the throat */
  const deep = (u: number) => 0.55 + 0.45 * smooth(back, back + 0.5 * len, u)
  // the roof and the floor: the bill's outline in the gape plane, out to the cut rim itself so no chink into the hollow
  // mandibles opens beside them; the outer ring the bill's colour (the edges' undersides), the rest rose
  const outline: [number, number][] = []
  for (const [u, z] of side) {
    if (u <= back + 0.002 || u >= tipU - 0.004) continue
    const last = outline[outline.length - 1]
    if (!last || Math.hypot(u - last[0], z - last[1]) > (u > tipU - 0.05 ? 0.007 : 0.016)) outline.push([u, z])
  }
  outline.push([tipU - 0.001, 0])
  const RING = [0.998, 0.93, 0.8, 0.45, 0, -0.45, -0.8, -0.93, -0.998]
  const across = (r: number, c: number): V3 => [outline[c]![0], 0, outline[c]![1] * RING[r]!]
  const ringInk = (r: number, c: number) => {
    const [u, z] = outline[c]!
    const depth = Math.min(z * (1 - Math.abs(RING[r]!)), tipU - u)
    return BILL_INK + (MOUTH_ROSE - BILL_INK) * smooth(0.007, 0.014, depth)
  }
  grid(RING.length, outline.length, across, [0, -1, 0], () => 0, ringInk, (_r, c) => deep(outline[c]![0]))
  grid(RING.length, outline.length, across, [0, 1, 0], () => 1, ringInk, (_r, c) => deep(outline[c]![0]))
  // the tongue: a low rounded pad on the floor toward the throat, narrower than the floor
  const tu0 = back + 0.015
  const tu1 = back + 0.5 * len
  const halfZ = (u: number) => {
    const i = side.findIndex(([su]) => su >= u)
    return i < 0 ? side[side.length - 1]![1] : side[i]![1]
  }
  const TR = 7
  const TC = 10
  grid(
    TR,
    TC,
    (r, c) => {
      const u = tu0 + ((tu1 - tu0) * c) / (TC - 1)
      const a = -1 + (2 * r) / (TR - 1)
      const w = halfZ(u) * 0.5 * Math.sqrt(Math.max(0, 1 - ((u - tu1) / (tu1 - tu0)) ** 8))
      const h = 0.008 * Math.sqrt(Math.max(0, 1 - a * a)) * Math.min(1, ((tu1 - u) / (tu1 - tu0)) * 4)
      return [u, 0.0015 + h, a * w]
    },
    (r) => norm([0, 1, -(-1 + (2 * r) / (TR - 1)) * 0.6]),
    () => 1,
    () => MOUTH_TONGUE,
    (_r, c) => 0.75 + 0.25 * (c / (TC - 1)),
  )
  /** the corners: a small sheet each side standing in the gape near the hinge, its rows fanning from the head to the
   * jaw, only over the first stretch of the gape (a notch toward the tip: the V stays open) */
  const rows = 7
  const cols = 7
  const u0 = back - 0.004
  tuck = true
  const uEnd = back + 0.22 * len
  const sideZ = (u: number) => {
    const i = side.findIndex(([su]) => su >= u)
    if (i <= 0) return side[Math.max(0, i)]?.[1] ?? 0
    const [ua, za] = side[i - 1]!
    const [ub, zb] = side[i]!
    return za + ((zb - za) * (u - ua)) / (ub - ua || 1)
  }
  for (const s of [1, -1])
    grid(
      rows,
      cols,
      (r, c) => {
        const k = Math.abs(1 - (2 * r) / (rows - 1))
        const ue = u0 + (uEnd - u0) * (0.35 + 0.65 * k ** 1.5)
        const u = u0 + ((ue - u0) * c) / (cols - 1)
        return [u, 0.003 * (1 - (2 * r) / (rows - 1)), s * sideZ(u) * 0.93]
      },
      [0, 0, s],
      (r) => r / (rows - 1),
      () => MOUTH_DEEP,
      () => 0.7,
    )
  // the throat: a wall across the back, facing forward, curving back into the head at its ends
  const zb = sideZ(back + 0.006)
  grid(
    rows,
    11,
    (r, c) => {
      const k = (c / 5 - 1) * 1.15
      const out = Math.max(0, Math.abs(k) - 1)
      return [back - 0.002 - 0.05 * out, 0.003 * (1 - (2 * r) / (rows - 1)), zb * k]
    },
    [1, 0, 0],
    (r, c) => (r / (rows - 1)) * smooth(1.1, 0.95, Math.abs((c / 5 - 1) * 1.15)),
    () => MOUTH_DEEP,
    () => 0.55,
  )
  return m
}

/** `geo` with the mouth's inside merged in, after its own vertices. */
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
/** the share of sampled flaps kept, per bone (BONES order): a sparse fringe on the body's plumage and the ruff (on the
 * neck's first two bones; only its plumage carries flaps, never the bare neck), the plume skirts and the tail
 * (fluffier), a few on the crown; none on the bare neck, legs or jaw */
const FLAP_KEEP = [0, 0.14, 0.14, 0.14, 0, 0, 0, 0.3, 0, 0.3, 0.3, 0.45, 0, 0, 0, 0, 0, 0]
/** regions that may carry flaps (the plumage and plumes; the crown on the head) */
const FLAP_REGIONS: Region[] = ['plumage', 'plume', 'tail', 'band1', 'band2', 'crown']

/**
 * The flaps over `geo` (the body, or the left folded skirt: `wing`), each on its bone: the body's by their skin, the
 * skirt's all on the left wing's bone (and mirrored onto the right's). `hidden(p)`: under something (the body under the
 * skirts, the skirt's inside), no flap.
 */
function bodyFlaps(S: Shape, P: Palette, geo: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, hidden: (p: V3) => boolean, wing: boolean, out: Flap[][]) {
  const toward = norm([-0.6, -0.8, 0])
  const boneOf = (p: V3) => (wing ? BONES.indexOf('wingL') : dominant(weights(p)))
  const flaps = outlineFlaps(
    geo,
    s,
    (p) => {
      const r = regionAt(tiles, p)
      if (!FLAP_REGIONS.includes(r) || hidden(p)) return null
      const b = boneOf(p)
      // the head: only the crown's fuzz
      if (b === HEAD_BONE && r !== 'crown') return null
      if (b !== HEAD_BONE && r === 'crown') return null
      // (only where one bone holds the skin: shared skin stretches under a flap riding one bone)
      if (!wing && weights(p)[b]! < 0.95) return null
      // none low on the chest in front of the thighs (the belly's underside faces the ground)
      if (!wing && b === BODY_BONE && p[1] < S.egg.c[1] - 0.6 * S.egg.r[1]) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? P.colors[r] : null
    },
    () => toward,
    wing ? 29 : 23,
  )
  const mirror = (a: V3): V3 => [a[0], a[1], -a[2]]
  for (const f of flaps) {
    const b = boneOf(f.p)
    if (b === HEAD_BONE) {
      // the crown's fuzz: short and close
      f.scale *= 0.6
      f.lift *= 0.6
    } else if (f.n[1] > 0.6) {
      // the top of the back: small and nearly flat, so the outline stays smooth
      f.scale *= 0.75
      f.lift *= 0.5
    }
    out[b]!.push(f)
    if (wing) out[b + 1]!.push({ ...f, p: mirror(f.p), n: mirror(f.n), dir: mirror(f.dir), spin: -(f.spin ?? 0), tilt: -(f.tilt ?? 0) })
  }
}

// ── wings ───────────────────────────────────────────────────────────────────
/**
 * Each wing is rigid pieces meshed on their own (a plate sculpted into the body can't open and beat: the gallo's, the
 * tecolote's and the pato's lesson). Folded, it is the plume skirt on the flank exactly as the body's field shapes it:
 * the shell between the field with the skirts and the field without them, cut a hair proud of the flank round its rim
 * and reaching well inside the body, so the standing bird is the same surface as before and the flank under it is whole
 * when it lifts. As it starts to open it gives way to the open wing (the tecolote's swap), a short broad ostrich wing
 * with long plumes drawn in the wing's own frame and split at the wrist. The open frame: the shoulder at the origin, the
 * span along +z (the left wing), the leading edge toward +x, the upper face toward +y; its midsurface lies flat on a
 * plane between two rows of region cells (`openY`), so the upper face and the underwing fall in different cells.
 */
/** the folded skirt's shell: how far inside the flank it reaches, and how proud of the flank it must stand to count */
const SHELL_IN = 0.03
const SHELL_EPS = 0.004
/** the flank under a skirt is sunk this much (where the skirt stands SINK_AT proud and more), so it never pokes through
 * the skirt's thin rim */
const SINK = 0.01
const SINK_AT: [number, number] = [0.004, 0.014]
/** the open wing's mesher cell and its thinning (a flat slab) */
const WING_H = 0.0075
const WING_SIMPLIFY: SimplifySettings = { error: 0.006, weights: { normal: 1 } }
const PLATE_SIMPLIFY: SimplifySettings = { error: 0.0055, weights: { normal: 3, shade: 2 } }
/**
 * The open wing (× the shape's `open`), along its span z from the root (inside the body) to the rounded tip: the
 * leading edge x (the short arm and hand) and the trailing edge through the plumes' tips (long, drooping back: the
 * plumes' round tips scalloped deeply, one plume every `pitch`); its half-thickness at the root and the tip, the rims'
 * rounding. About 0.78 per side and 0.55 deep: a short broad wing, all plume.
 */
const OPEN = {
  z: [-0.05, 0.78] as [number, number],
  le: [
    [-0.05, 0.1],
    [0.25, 0.13],
    [0.5, 0.1],
    [0.68, 0.03],
    [0.78, -0.06],
  ] as [number, number][],
  te: [
    [-0.05, -0.3],
    [0.2, -0.42],
    [0.45, -0.46],
    [0.62, -0.4],
    [0.72, -0.28],
    [0.78, -0.16],
  ] as [number, number][],
  plume: { pitch: 0.085, depth: 0.05 },
  th: [0.02, 0.012] as [number, number],
  rim: 0.008,
}
/** where the hand is hinged (z in the open frame, before `open`): the wing is cut there */
const WRIST = 0.4
/** below this much spread the folded skirt shows, above it the open wing */
const WING_SWAP = 0.16
/** opening, the open wing starts this much further out (on the flank, where the skirt was) and comes in to the shoulder */
const OPEN_OUT = 0.12
/** the open wing's twist about its span (the leading edge up, so its face, not its edge, shows head-on) */
const WING_TWIST = 0.8
/** opening, the wing first swings down along the flank, face out (to this stroke, rad), then rises and spreads; this
 * share of the opening is the swing */
const DOWN_FLAP = -1.1
const SWING = 0.4
/** folded, the skirt also lifts off the flank this much (rad) as the wing starts to open, before the swap */
const FOLD_LIFT = 0.8
/** a hidden piece's bone scale (it shrinks to a point inside the body) */
const HIDDEN = 1e-4

/** the open wing's edges at z (x), scaled by `k` */
const openLe = (z: number, k: number) => lerpTable(OPEN.le, z / k) * k
const openTe = (z: number, k: number) => lerpTable(OPEN.te, z / k) * k

/** The open wing's outline in the open frame's (x, z): the leading edge out to the tip, then back along the trailing
 * edge, notched between the plumes' round tips. */
function openOutline(k: number): [number, number][] {
  const z0 = OPEN.z[0] * k
  const z1 = OPEN.z[1] * k
  const pts: [number, number][] = []
  for (let z = z0; z < z1 - 0.004; z += 0.008) pts.push([openLe(z, k), z])
  pts.push([(openLe(z1, k) + openTe(z1, k)) / 2, z1 + 0.006])
  const pitch = OPEN.plume.pitch * k
  const depth = OPEN.plume.depth * k
  for (let z = z1 - 0.004; z > z0; z -= 0.003) {
    const q = ((((z1 - z) / pitch) % 1) + 1) % 1
    const chord = openLe(z, k) - openTe(z, k)
    pts.push([openTe(z, k) + depth * Math.min(1, chord / 0.2) * (1 - Math.sqrt(Math.max(0, 1 - (q * 2 - 1) ** 2))), z])
  }
  pts.push([openTe(z0, k), z0])
  return pts
}

/** The signed distance (− inside) to a closed outline, (x, z) points. */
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

/** The open wing's field (the left) in the open frame, its midsurface on y = `openY`: a slab thinning toward the tip,
 * cut to its outline, with rounded rims. */
function openWingField(openY: number, k: number): Field {
  const d2 = outlineSdf(openOutline(k))
  const z0 = OPEN.z[0] * k
  const z1 = OPEN.z[1] * k
  const half = (z: number) => OPEN.th[0] + (OPEN.th[1] - OPEN.th[0]) * Math.min(1, Math.max(0, (z - z0) / (z1 - z0)))
  return (x, y, z) => {
    const b = Math.abs(y - openY) - half(z) + OPEN.rim
    if (b > 0.02) return b
    const a = d2(x, z) + OPEN.rim
    return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - OPEN.rim
  }
}

/**
 * The open wing's colours at a point of the open frame (z ≥ 0): above, the coverts along the leading edge and the root
 * in the body's colour, the plumes behind them, banded at their tips (the palette's tip bands, from the trailing edge
 * in); under, the plumes all over.
 */
function openRegion(x: number, y: number, z: number, openY: number, k: number, P: Palette): Region {
  const fromTe = x - openTe(z, k) - OPEN.plume.depth * k * 0.5
  const band = tipBand(P, fromTe, 'plume')
  if (y < openY) return band
  const le = openLe(z, k)
  if (z < 0.12 * k || le - x < 0.13 * k) return 'plumage'
  return band
}

/** hanging down along the flank, face out, the leading edge forward */
const DOWN_Q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -DOWN_FLAP)

/** the left piece mirrored to the right (z → −z, the triangles turned over so they still face out) */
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

/** The pieces merged into one geometry, each vertex bound whole to its piece's bone (`bone[i]`, see WING_BONES). */
function mergedPieces(pieces: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let n = 0
  for (const g of pieces) n += g.attributes.position!.count
  const pos = new Float32Array(n * 3)
  const nrm = new Float32Array(n * 3)
  const shade = new Float32Array(n)
  const skinIndex = new Uint16Array(n * 4)
  const skinWeight = new Float32Array(n * 4)
  const index: number[] = []
  let base = 0
  pieces.forEach((g, b) => {
    const c = g.attributes.position!.count
    pos.set(g.attributes.position!.array as Float32Array, base * 3)
    nrm.set(g.attributes.normal!.array as Float32Array, base * 3)
    const sh = g.attributes.shade
    for (let v = 0; v < c; v++) {
      shade[base + v] = sh ? sh.getX(v) : 1
      skinIndex[(base + v) * 4] = b
      skinWeight[(base + v) * 4] = 1
    }
    for (const i of Array.from(g.index!.array)) index.push(i + base)
    base += c
  })
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
  out.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  out.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4))
  out.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4))
  out.setIndex(index)
  return out
}

/** The wing pieces' bones, in the order their vertices are bound: the folded skirts ride the body's wing bones, the
 * open wing and its hand bones of their own (the stage makes them, see wingPose). */
export const WING_BONES = ['wingL', 'wingR', 'openL', 'openR', 'handL', 'handR'] as const

export interface AvestruzWings {
  /** [skirt left, skirt right, arm left, arm right, hand left, hand right] merged, bound to WING_BONES: the skirts in
   * their rest place, the open wing in its frame (its midsurface on y = openY), the hands too (hinged at `wrist`) */
  geo: THREE.BufferGeometry
  tiles: Tiles
  openY: number
  wrist: number
}

/**
 * The wings: the folded skirts cut from the field with them (`withWings`) and without (`body`), their occlusion as the
 * body's (`shadeField`); the open wing; and their paper on the body's own lattice (so the skirts' tiles are the ones
 * they always had): the skirts' cells from the nearest part as before, the open wing's in its frame below them.
 * Returns the left skirt unthinned too, for its flaps.
 */
function wingPieces(S: Shape, withWings: Field, body: Field, shadeField: Field, parts: Part[], b: { min: V3; max: V3 }, ctx: PaintCtx, simplify: boolean): { wings: AvestruzWings; plate: THREE.BufferGeometry } {
  const W = S.wing
  const k = S.open
  const plateField: Field = (x, y, z) => {
    const a = withWings(x, y, z)
    const c = body(x, y, z)
    return Math.max(a, -c - SHELL_IN, a - c + SHELL_EPS, -z)
  }
  const plo: V3 = [W.c[0] - W.r[0] - 0.12, ctx.skirtY - 0.06, -MESH_H]
  const phi: V3 = [W.c[0] + W.r[0] + 0.1, W.c[1] + W.r[1] + 0.08, W.c[2] + W.r[2] + 0.1]
  const plate = surfaceNets(plateField, plo, phi, MESH_H)
  {
    // occlusion as the body's had it (the skirt's inside, hidden under it at rest, a little dim)
    const pos = plate.attributes.position as THREE.BufferAttribute
    const nrm = plate.attributes.normal as THREE.BufferAttribute
    const shade = new Float32Array(pos.count)
    for (let i = 0; i < pos.count; i++) {
      const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      if (body(...p) < -0.006) {
        shade[i] = 0.75
        continue
      }
      const n: V3 = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]
      let occ = 0
      for (const [h, w] of AO_STEPS) occ += (w * Math.max(0, h - shadeField(...add(p, n, h)))) / h
      shade[i] = 1 - Math.min(1 - AO_MIN, AO_K * occ)
    }
    plate.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  }
  // the open wing's midsurface on the lattice plane nearest y = 0
  const openY = b.min[1] + Math.round(-b.min[1] / VOX) * VOX
  const open = openWingField(openY, k)
  const wrist = WRIST * k
  const teMin = Math.min(...OPEN.te.map(([, x]) => x)) * k - 0.03
  const leMax = Math.max(...OPEN.le.map(([, x]) => x)) * k + 0.03
  const lo: V3 = [teMin, openY - 0.035, OPEN.z[0] * k - 0.02]
  const hi: V3 = [leMax, openY + 0.035, OPEN.z[1] * k + 0.03]
  const arm = surfaceNets((x, y, z) => Math.max(open(x, y, z), z - wrist), lo, [hi[0], hi[1], wrist + 0.02], WING_H)
  // (the hand a hair thinner and reaching in under the arm, so no seam opens at the wrist as it flexes)
  const hand = surfaceNets((x, y, z) => Math.max(open(x, y, z) + 0.0015, wrist - 0.016 - z), [lo[0], lo[1], wrist - 0.04], hi, WING_H)
  const [plateGeo, armGeo, handGeo] = [
    simplify ? simplifyMesh(plate, PLATE_SIMPLIFY) : plate,
    simplify ? simplifyMesh(arm, WING_SIMPLIFY) : arm,
    simplify ? simplifyMesh(hand, WING_SIMPLIFY) : hand,
  ] as [THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry]
  const geo = mergedPieces([plateGeo, mirrored(plateGeo), armGeo, mirrored(armGeo), handGeo, mirrored(handGeo)])
  // the paper: the body's lattice, reaching out to both wing tips and down to the open wing
  const zMax = Math.max(OPEN.z[1] * k + 0.1, phi[2])
  const dk = Math.ceil((zMax + b.min[2]) / VOX)
  const min: V3 = [b.min[0], b.min[1], b.min[2] - dk * VOX]
  const dims: V3 = [Math.ceil((Math.max(phi[0], leMax) + 0.05 - min[0]) / VOX) + 1, Math.ceil((phi[1] + 0.05 - min[1]) / VOX) + 1, Math.ceil((zMax - min[2]) / VOX) + 1]
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const plates = parts.filter(isWing)
  for (let kk = 0; kk < nk; kk++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (kk + 0.5) * VOX]
        let r = -1
        if (Math.abs(p[1] - openY) < 0.06) r = REGIONS.indexOf(openRegion(p[0], p[1], Math.abs(p[2]), openY, k, ctx.P))
        // (the skirts' cells as the body painted them, the same cell and jitter)
        else if (plates.some((q) => dist3(...p, q.bc) < q.br + 0.08)) r = cellRegion(parts, p, i, j, kk - dk, ctx)
        if (r >= 0) data[i + ni * (j + nj * kk)] = r
      }
  return { wings: { geo, tiles: { data, min, dims }, openY, wrist }, plate }
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Avestruz {
  /** the whole body, skinned to BONES; it carries `ink`, `inkLine` and `shade` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  /** silhouette flaps per bone (the folded skirts' on the wing bones) */
  flaps: Flap[][]
  rig: AvestruzRig
  /** the bill's tip at rest (for the peck's reach) */
  billTip: V3
  /** the wing pieces (their own paper: `wings.tiles`) */
  wings: AvestruzWings
  /** the crown's height at rest (for framing) */
  crown: number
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
  min[2] = Math.max(min[2]!, -0.55)
  max[2] = Math.min(max[2]!, 0.55)
  min[0] = Math.max(min[0]!, -1.45)
  max[0] = Math.min(max[0]!, 1.2)
  max[1] = Math.min(max[1]!, 2.9)
  return { min, max }
}

/**
 * Baked occlusion (the `shade` attribute): the field sampled a few steps out along each vertex's normal; where it is
 * nearer than the step (another surface over this one) the paper darkens: under the skirts' edges, where the legs meet
 * the belly, under the ruff. [step, weight]; the head and the bill are left out.
 */
const AO_STEPS: [number, number][] = [
  [0.012, 0.5],
  [0.024, 0.3],
  [0.04, 0.2],
]
const AO_K = 0.9
const AO_MIN = 0.5

/** `simplify`: null keeps the mesher's full grid. */
export function buildAvestruz(eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Avestruz {
  const S = SHAPE
  const P = PALETTE
  const B = worldBill(S)
  const F = beakFrame(B)
  const bill = billPart(B, F)
  // the field with the folded skirts (the standing bird's surface) and without them (the body under them)
  const partsW = [...bodyParts(S, true), bill]
  const parts = [...bodyParts(S, false), bill]
  const legs = [legPart(S, 1), legPart(S, -1)]
  const plainW = birdField(partsW, legs)
  const plain = birdField(parts, legs)
  const plates = partsW.filter(isWing)
  const nearPlate = (x: number, y: number, z: number) => plates.some((q) => dist3(x, y, z, q.bc) < q.br + 0.06)
  /** how far under the folded skirts' surface p lies (0 away from them) */
  const under = (p: V3) => (nearPlate(...p) ? Math.max(0, -plainW(...p)) : 0)
  // the body meshed with the flank sunk a hair under the skirts
  const sunk: Field = (x, y, z) => {
    const d = plain(x, y, z)
    return nearPlate(x, y, z) ? d + SINK * smooth(SINK_AT[0], SINK_AT[1], d - plainW(x, y, z)) : d
  }
  const fc = face(S, B, plainW, eyeScale, F, bill)
  const fW = fc.carve(plainW)
  const f = fc.carve(sunk)
  const allW = [...partsW, ...legs]
  const all = [...parts, ...legs]
  const b = bounds(allW, 0.03)
  const rig = rigFrom(S, F, fc.back)
  // the bill meshed whole, then cut along its gape; the mouth's inside merged in
  const { geo: whole, cut } = splitBeak(surfaceNets(f, b.min, b.max, MESH_H), F, (c) => {
    const l = toL(F, c)
    return fc.onBill(l, bill.dist(...c)) && Math.abs(l[2]) < lerpTable(B.w, l[0] / B.len) + 0.02
  })
  const rim = rimSide(whole, cut, F, fc.back)
  const mouth = mouthParts(F, rim.side, fc.back, rim.tipU, f)
  const body = withMouth(whole, mouth)
  const jawOf = new Float32Array(body.attributes.position!.count).fill(NaN)
  cut.forEach((c, i) => c && (jawOf[i] = c > 0 ? 0 : 1))
  mouth.jaw.forEach((j, i) => (jawOf[cut.length + i] = j))
  const skin = skinner(S, rig, all, fc.jawShare)
  const weights = (p: V3) => skin(p, NaN)
  const weightsOf = (i: number, p: V3) => skin(p, jawOf[i]!)
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const jawW = new Float32Array(pos.count)
  // pinned: only the gape's cut rim (both copies), the mouth's inside and the nostrils
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const mi = i - cut.length
    const mouthIn = mi >= 0
    ink[i] = mouthIn ? mouth.ink[mi]! : fc.inkAt(p)
    const w = weightsOf(i, p)
    lock[i] = mouthIn || cut[i] !== 0 || fc.inOval(p) ? 1 : 0
    jawW[i] = w[JAW_BONE]! / Math.max(1e-6, w[HEAD_BONE]! + w[JAW_BONE]!)
    shade[i] = mouthIn ? mouth.shade[mi]! : 1
    const onHead = w[HEAD_BONE]! + w[JAW_BONE]!
    if (!mouthIn && onHead < 0.9) {
      const n: V3 = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]
      // (the flank under a skirt, hidden until the wing lifts, by its own surface; the rest as the standing bird's)
      const g = under(p) > 0.004 ? f : fW
      let occ = 0
      for (const [h, k] of AO_STEPS) occ += (k * Math.max(0, h - g(...add(p, n, h)))) / h
      shade[i] = 1 - (1 - onHead) * Math.min(1 - AO_MIN, AO_K * occ)
    }
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  addSkin(body, weightsOf)
  // the gape's line along each lip's own rim (the head's side along the upper's, the jaw's along the lower's), running on
  // back under the eyes
  {
    const upper = fc.lineAtOf(rimLine(body, cut, F, fc.back, 1))
    const lower = fc.lineAtOf(rimLine(body, cut, F, fc.back, -1))
    for (let i = 0; i < pos.count; i++) {
      const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      inkLine.set(i >= cut.length ? [0.1, 0, 0, 0] : (jawW[i]! > 0.5 ? lower : upper)(p), i * 4)
    }
  }
  body.setAttribute('jaw', new THREE.BufferAttribute(jawW, 1))
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  // the tail's tip and the way its end points (its bands count back from there)
  const tp = S.tail.pts
  const tailDir = norm(sub(tp[tp.length - 1]!, tp[tp.length - 2]!))
  const tailTip = add(tp[tp.length - 1]!, tailDir, S.tail.r[S.tail.r.length - 1]! * 0.9)
  const W = S.wing
  const skirtY = row(Math.min(W.tip[1][1] - W.tipR[1] * 0.9, W.c[1] - W.r[1] * 0.95))
  const ctx: PaintCtx = {
    S,
    P,
    F,
    billRoot: fc.billRoot,
    eyes: fc.eyes.map((e) => e.p),
    ringR: 0.058 * eyeScale * 1.3,
    trunk: fieldOf(trunkParts(S, false)),
    neck: tube('neck', S.neck.pts, S.neck.r, 0).dist,
    skirtY,
    tailTip,
    tailDir,
  }
  const tiles = paint(all, b.min, dims, ctx)
  const { wings, plate } = wingPieces(S, plainW, plain, fW, allW, b, ctx, simplify !== null)
  // the flaps are scattered over the full meshes, so they sit the same with or without simplification
  const flaps: Flap[][] = BONES.map(() => [])
  bodyFlaps(S, P, body, tiles, flapSettings, weights, (p) => under(p) > 0.004, false, flaps)
  bodyFlaps(S, P, plate, wings.tiles, flapSettings, weights, (p) => plain(...p) < 0.002, true, flaps)
  const simple = simplify ? simplifyMesh(body, { ...simplify, weights: { ...simplify.weights, jaw: JAW_WEIGHT } }, lock) : body
  simple.deleteAttribute('jaw')
  const crown = S.head.c[1] + S.cranium.r[1] * S.head.s
  return { body: simple, tiles, eyes: fc.eyes, flaps, rig, billTip: toW(F, fc.tipU, 0, 0), wings, crown }
}

// ── pose ────────────────────────────────────────────────────────────────────
/** A foot's target: the ankle moved (dx, dy) from its rest place and swung out (dz, away from the middle), and the
 * toes curled (rad, − = toes down). */
export interface Foot {
  dx: number
  dy: number
  dz: number
  curl: number
}

export interface AvestruzPose {
  /** the body's lift (model units), roll (rad, + = leans onto its left), turn about y (rad, + = toward its left) and
   * pitch (rad, + = breast up) */
  bob: number
  roll: number
  yaw: number
  pitch: number
  /** the breath (1 = at rest) */
  breath: number
  /** the neck's five bends from its base up (rad, + = back) and its sway to the side (rad, spread along it, + = toward
   * its left); the head's nod (+ = bill up), turn (+ = toward its left) and tilt (+ = toward its left shoulder) */
  neck: Neck
  sway: number
  nod: number
  headYaw: number
  tilt: number
  /** the bill open (rad, + = the lower mandible drops) */
  jaw: number
  /** each wing [left, right]: folded, lifted off the flank (rad); opened out to the side (0 folded … 1 open) and, open,
   * its stroke (rad, + = up), its hand flexed at the wrist (rad, + = up); both swept (rad, + = the tips forward). See
   * wingPose. */
  wing: [number, number]
  spread: [number, number]
  flap: [number, number]
  hand: [number, number]
  sweep: number
  /** the tail lifted (rad, + = up) and wagged (rad, + = toward its left) */
  tail: number
  wag: number
  /** the feet [left, right] */
  feet: [Foot, Foot]
}

/** the neck's bends, one per neck bone from the base up */
type Neck = [number, number, number, number, number]

const PLANTED: Foot = { dx: 0, dy: 0, dz: 0, curl: 0 }

/** Standing: square on its feet, head level. */
export const FROZEN: AvestruzPose = {
  bob: 0,
  roll: 0,
  yaw: 0,
  pitch: 0,
  breath: 1,
  neck: [0, 0, 0, 0, 0],
  sway: 0,
  nod: 0,
  headYaw: 0,
  tilt: 0,
  jaw: 0,
  wing: [0, 0],
  spread: [0, 0],
  flap: [0, 0],
  hand: [0, 0],
  sweep: 0,
  tail: 0,
  wag: 0,
  // one foot a little ahead of the other
  feet: [
    { dx: 0.05, dy: 0, dz: 0, curl: 0 },
    { dx: -0.05, dy: 0, dz: 0, curl: 0 },
  ],
}

/** How much of each motion (1 = as designed, 0 = still) and the rate (× the clip's). */
export interface AvestruzAmount {
  legs: number
  neck: number
  wings: number
  tail: number
  bob: number
  rate: number
}

export const AVESTRUZ_AMOUNT: AvestruzAmount = { legs: 1, neck: 1, wings: 1, tail: 1, bob: 1, rate: 1 }

/** A gait: one full stride (s: a step with each foot), the step's length, how high a foot lifts, how far it swings
 * out, how far its toes curl as it lifts, the share of the stride a foot is planted */
interface Gait {
  t: number
  len: number
  lift: number
  out: number
  curl: number
  stance: number
}
/** the walk: a long, high-stepping stride */
const WALK: Gait = { t: 1.2, len: 0.46, lift: 0.2, out: 0.02, curl: 1.0, stance: 0.58 }
/** the run: a huge stride, both feet off the ground between steps */
const RUN: Gait = { t: 0.66, len: 0.7, lift: 0.34, out: 0.025, curl: 1.3, stance: 0.4 }

/** A foot through one stride (u 0 … 1): planted and sliding back under the body, then lifted (the shank folding up at
 * the hock, the toes curling under), swung forward and set down flat. */
function strideFoot(g: Gait, u: number, a: number): Foot {
  if (u < g.stance) return { dx: a * g.len * (0.5 - u / g.stance), dy: 0, dz: 0, curl: 0 }
  const v = (u - g.stance) / (1 - g.stance)
  const s = Math.sin(Math.PI * v)
  return {
    dx: a * g.len * (-0.5 + v * v * (3 - 2 * v)),
    // (lifting early and high: the foot leaves the ground heel first, the toes last)
    dy: a * g.lift * Math.sin(Math.PI * Math.min(1, v * 1.1)) ** 0.7,
    dz: a * g.out * s,
    // the toes curl as the foot lifts and open out flat before it lands
    curl: -a * g.curl * Math.sin(Math.PI * Math.min(1, v * 1.4)) ** 1.3,
  }
}

/**
 * The walk, on the spot: a long high-stepping stride, the planted foot sliding back under the body while the other
 * lifts (the shank folding up at the hock, the toes curling), swings forward and sets down; the body sways a little over
 * the planted foot and dips as the feet pass; the neck swings a little forward and back against the stride (not a
 * chicken's head-bob), the head staying level; the plumes stir.
 */
export function walkPose(t: number, headYaw = 0, a: AvestruzAmount = AVESTRUZ_AMOUNT): AvestruzPose {
  const u = ((((t * a.rate) / WALK.t) % 1) + 1) % 1
  const ph = 2 * Math.PI * (u - WALK.stance / 2)
  const step = (u * 2) % 1
  const swing = Math.sin(2 * Math.PI * step)
  const n = a.neck * 0.05 * swing
  return {
    ...FROZEN,
    bob: -0.012 - a.bob * 0.022 * (0.5 + 0.5 * Math.cos(4 * Math.PI * (u - 0.04))),
    roll: a.bob * 0.035 * Math.cos(ph),
    yaw: a.bob * 0.04 * Math.sin(ph),
    pitch: -0.03 + a.bob * 0.015 * Math.sin(4 * Math.PI * u),
    neck: [-n, 0.4 * n, 0.3 * n, 0.3 * n, 0],
    nod: 0.03 - 0.9 * n,
    headYaw: headYaw - a.neck * 0.03 * Math.sin(ph),
    tilt: -a.bob * 0.5 * 0.035 * Math.cos(ph),
    wing: [a.wings * 0.03 * (1 + Math.sin(4 * Math.PI * u)), a.wings * 0.03 * (1 + Math.sin(4 * Math.PI * u + 0.6))],
    tail: a.tail * (0.04 + 0.04 * Math.sin(4 * Math.PI * u - 1)),
    wag: a.tail * 0.12 * Math.sin(ph - 0.9),
    feet: [strideFoot(WALK, u, a.legs), strideFoot(WALK, (u + 0.5) % 1, a.legs)],
  }
}

/**
 * The run (the ostrich's own): a huge stride with both feet off the ground between steps, the body lower and bobbing
 * with each step, the neck pulled back in an S with the head level, the wings held half open out to the sides for
 * balance and rocking against the stride.
 */
export function runPose(t: number, headYaw = 0, a: AvestruzAmount = AVESTRUZ_AMOUNT): AvestruzPose {
  const u = ((((t * a.rate) / RUN.t) % 1) + 1) % 1
  const ph = 2 * Math.PI * (u - RUN.stance / 2)
  const step = (u * 2) % 1
  const push = Math.sin(2 * Math.PI * step)
  const w = a.wings
  return {
    ...FROZEN,
    // lowest as the planted foot passes under, up as it pushes off (both feet off the ground)
    bob: -0.06 + a.bob * 0.045 * Math.sin(2 * Math.PI * (step - 0.1)),
    roll: a.bob * 0.05 * Math.cos(ph),
    yaw: a.bob * 0.05 * Math.sin(ph),
    pitch: -0.1 + a.bob * 0.03 * push,
    // the S pulled back: the base leaning forward, the middle back, the top forward again, the head level
    neck: [-0.12 * a.neck, 0.28 * a.neck, 0.14 * a.neck, 0, -0.24 * a.neck + 0.03 * push],
    nod: -0.06 * a.neck,
    headYaw,
    tilt: -a.bob * 0.03 * Math.cos(ph),
    spread: [w * 0.72, w * 0.72],
    flap: [w * (0.05 + 0.1 * Math.sin(ph)), w * (0.05 - 0.1 * Math.sin(ph))],
    hand: [-w * 0.35, -w * 0.35],
    sweep: -w * 0.1,
    tail: a.tail * (0.12 + 0.06 * push),
    wag: a.tail * 0.1 * Math.sin(ph),
    feet: [strideFoot(RUN, u, a.legs), strideFoot(RUN, (u + 0.5) % 1, a.legs)],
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

/** Looks round: [yaw, nod, tilt] targets the head turns to and holds (the stage damps toward them). */
const LOOKS: [number, number, number][] = [
  [0, 0, 0],
  [0.5, 0.05, 0],
  [0.45, -0.05, 0.25],
  [-0.1, 0, 0],
  [-0.55, 0.06, -0.1],
  [-0.25, -0.04, -0.25],
  [0.15, 0.08, 0],
]
const LOOK_HOLD = 1.3

/**
 * Standing about: a slow breath, the neck swaying in a lazy S, the head looking round (a tilt now and then), and every
 * few seconds a plume shuffle (both skirts lift and settle, the body shaking) and a tail flick.
 */
export function idlePose(t: number, headYaw = 0, a: AvestruzAmount = AVESTRUZ_AMOUNT): AvestruzPose {
  const look = LOOKS[Math.floor(t / LOOK_HOLD) % LOOKS.length]!
  const breath = Math.sin((2 * Math.PI * t) / 3.4)
  const s1 = Math.sin((2 * Math.PI * t) / 4.3)
  const s2 = Math.sin((2 * Math.PI * t) / 4.3 - 1.4)
  const st = t % 7.9
  const shuffle = smooth(5.2, 5.45, st) * (1 - smooth(6.0, 6.5, st))
  const shiver = shuffle * Math.sin(2 * Math.PI * 8 * st)
  const wt = t % 4.1
  const flick = smooth(3.2, 3.3, wt) * (1 - smooth(3.6, 3.8, wt))
  return {
    ...FROZEN,
    bob: a.bob * (0.006 * breath + 0.008 * shuffle),
    breath: 1 + a.bob * 0.014 * breath,
    pitch: a.bob * (0.012 * breath + 0.03 * shuffle),
    roll: a.bob * 0.03 * shiver,
    // the lazy S: the base and the top out of phase
    neck: [a.neck * 0.05 * s1, -a.neck * 0.05 * s2, a.neck * 0.02 * s2, a.neck * 0.02 * s2, -a.neck * 0.03 * s1],
    sway: a.neck * 0.05 * Math.sin((2 * Math.PI * t) / 6.1),
    nod: a.neck * look[1],
    headYaw: headYaw + a.neck * look[0],
    tilt: a.neck * look[2],
    wing: [a.wings * (0.18 * shuffle + 0.05 * shiver), a.wings * (0.18 * shuffle + 0.05 * shiver)],
    tail: a.tail * (0.03 * breath + 0.1 * shuffle + 0.08 * flick),
    wag: a.tail * (0.2 * flick * Math.sin(2 * Math.PI * 6 * wt) + 0.1 * shiver),
  }
}

/** one peck-and-swallow (s) */
export const EAT = 5.6
/**
 * The peck's reach (eating.jpg): the body tips forward only ≈ 20° over its feet and sinks on its legs (the hocks bend
 * a little), and the neck swings down out of the chest's front in one smooth curve (its five bends, rad, from the base
 * in the chest: most at the feathered base, then less and less up the bare neck), the head nodding back up so the bill
 * points down into the grass ahead of the feet. Checked by forward kinematics: the tip at x ≈ 1.27, y ≈ 0.27, the feet
 * at x ≈ −0.07; the stage logs it in dev and sets the grass tuft there. (Round 1 tipped the body 37° and bent the neck
 * 1.15 rad at its base: the rump stood up and the neck crumpled. At 20° the neck can't reach bare ground, so the bird
 * crops a tall tuft, as the llama does.)
 */
export const PECK = { pitch: -0.35, bob: -0.25, neck: [-0.9, -0.55, -0.45, -0.3, -0.15] as Neck, nod: 0.85 }
/** how wide the bill opens (rad): each peck's, and the swallow's */
const JAW_OPEN = { peck: 0.42, swallow: 0.16 }
/** the pecks: when each strikes (s) */
const PECKS = [1.2, 1.75, 2.3]

/**
 * Pecking: the body tips forward a little and the neck swings down in one curve until the bill is in the grass well
 * ahead of the feet (–1.0 s); three pecks, the bill opening wide as it drops the last bit and snapping shut on the
 * ground; the neck swings back up (–3.6 s) and the head tips back to swallow, the bill opening a little twice and the
 * neck gulping; then it stands a moment.
 */
export function eatPose(t: number, headYaw = 0, a: AvestruzAmount = AVESTRUZ_AMOUNT): AvestruzPose {
  const u = (((t * a.rate) % EAT) + EAT) % EAT
  const down = keyed(
    [
      [0, 0],
      [1.0, 1],
      [2.9, 1],
      [3.6, 0],
    ],
    u,
  )
  let peck = 0
  let open = 0
  for (const at of PECKS) {
    const x = u - at
    if (x < -0.3 || x > 0.3) continue
    // (lifting a touch with the bill opening, then striking down as it shuts)
    peck = Math.max(peck, smooth(-0.3, -0.12, x) * (1 - smooth(-0.02, 0.2, x)))
    open = Math.max(open, smooth(-0.26, -0.1, x) * (1 - smooth(-0.04, 0.06, x)))
  }
  const swOn = smooth(3.6, 3.75, u) * (1 - smooth(4.6, 4.8, u))
  const swallow = swOn * (0.5 - 0.5 * Math.cos(2 * Math.PI * 2.4 * (u - 3.6)))
  const gulp = swOn * Math.sin(2 * Math.PI * 2.4 * (u - 3.6))
  const breath = Math.sin((2 * Math.PI * t) / 3.4)
  const n = a.neck
  const lift = 0.1 * peck
  return {
    ...FROZEN,
    bob: a.bob * (0.004 * breath + PECK.bob * down),
    pitch: a.bob * PECK.pitch * down,
    neck: [n * (PECK.neck[0] * down + lift), n * (PECK.neck[1] * down + 0.5 * lift + 0.04 * gulp), n * (PECK.neck[2] * down - 0.03 * swOn), n * (PECK.neck[3] * down - 0.03 * swOn), n * (PECK.neck[4] * down + 0.03 * gulp)],
    nod: n * (PECK.nod * down + 0.12 * peck + 0.3 * swOn),
    headYaw: headYaw * (1 - down),
    jaw: n * (JAW_OPEN.peck * open + JAW_OPEN.swallow * swallow),
    wing: [a.wings * 0.06 * down, a.wings * 0.06 * down],
    tail: a.tail * (0.18 * down),
    wag: a.tail * 0.08 * swOn * Math.sin(2 * Math.PI * 4 * u),
    feet: [
      { ...PLANTED, dx: 0.05 },
      { ...PLANTED, dx: -0.05 },
    ],
  }
}

/** one wing display (s) */
export const FLAP = 4.8
/** the display: how far the body tips up (rad, breast up), how high it hops at the top of the first beat, the neck held
 * up (its bends, rad) */
const DISPLAY = { pitch: 0.16, neck: [0.1, -0.08, -0.04, -0.04, 0.04] as Neck, nod: 0 }
/** the beats: the stroke's top and bottom (rad), the downstroke's share of a beat (fast; the upstroke slower), one beat
 * (s), how many, from when */
const BEAT = { top: 1.05, bottom: -0.35, down: 0.4, period: 0.5, n: 4, from: 0.85 }

/**
 * The wing display: the body tips up with the breast out and the neck up (–0.5 s), the wings lift off the flanks and
 * swing out and open to the top of the stroke (–0.85 s), beat four times (each downstroke fast, the body bobbing up with
 * it and a little hop on the second; the plumes' hand lagging; each upstroke slower), fold back onto the flanks
 * (–3.4 s), the body shakes its plumes into place (–4.0 s), then stands a moment.
 */
export function flapPose(t: number, headYaw = 0, a: AvestruzAmount = AVESTRUZ_AMOUNT): AvestruzPose {
  const u = (((t * a.rate) % FLAP) + FLAP) % FLAP
  const rise = keyed(
    [
      [0, 0],
      [0.5, 1],
      [3.2, 1],
      [3.9, 0],
    ],
    u,
  )
  const open = keyed(
    [
      [0.25, 0],
      [0.8, 1],
      [2.85, 1],
      [3.4, 0],
    ],
    u,
  )
  const end = BEAT.from + BEAT.n * BEAT.period
  let stroke = BEAT.top * smooth(0.25, 0.8, u) * (1 - smooth(end, 3.35, u))
  let hand = 0
  let sweep = 0
  let push = 0
  if (u >= BEAT.from && u < end) {
    const ph = ((u - BEAT.from) / BEAT.period) % 1
    const span = BEAT.top - BEAT.bottom
    if (ph < BEAT.down) {
      const k = ph / BEAT.down
      stroke = BEAT.top - span * k * k * (3 - 2 * k)
      const s = Math.sin(Math.PI * k)
      hand = 0.25 * s
      sweep = 0.15 * s
      push = s
    } else {
      const k = (ph - BEAT.down) / (1 - BEAT.down)
      stroke = BEAT.bottom + span * k * k * (3 - 2 * k)
      const s = Math.sin(Math.PI * k)
      hand = -0.45 * s
      sweep = -0.1 * s
    }
  }
  // a little hop on the second beat's downstroke
  const hopAt = BEAT.from + BEAT.period
  const hop = smooth(hopAt, hopAt + 0.18, u) * (1 - smooth(hopAt + 0.2, hopAt + 0.42, u))
  const shake = smooth(3.3, 3.4, u) * (1 - smooth(3.8, 4.0, u)) * Math.sin(2 * Math.PI * 10 * u)
  const w = a.wings
  const n = a.neck
  const hopY = a.bob * 0.12 * hop
  return {
    ...FROZEN,
    bob: a.bob * (0.02 * push) + hopY,
    pitch: a.bob * (DISPLAY.pitch * rise - 0.04 * push),
    roll: a.bob * 0.03 * shake,
    breath: 1 + a.bob * 0.03 * rise,
    neck: [n * DISPLAY.neck[0] * rise, n * DISPLAY.neck[1] * rise, n * (DISPLAY.neck[2] * rise + 0.02 * push), n * (DISPLAY.neck[3] * rise + 0.02 * push), n * DISPLAY.neck[4] * rise],
    nod: n * (DISPLAY.nod * rise - 0.05 * push),
    headYaw: headYaw * (1 - rise),
    wing: [w * 0.06 * shake, w * 0.06 * shake],
    spread: [w * open, w * open],
    flap: [w * stroke, w * stroke],
    hand: [w * hand, w * hand],
    sweep: w * sweep,
    tail: a.tail * (0.2 * rise + 0.08 * push),
    wag: a.tail * 0.12 * shake,
    // (the feet leave the ground with the hop: the ankles lift, the toes droop)
    feet: [
      { dx: 0.05, dy: hopY, dz: 0, curl: -0.5 * hop },
      { dx: -0.05, dy: hopY, dz: 0, curl: -0.5 * hop },
    ],
  }
}

/** The blinks: every 3–4 s at uneven gaps with the odd double blink, over one BLINK_PERIOD (s, repeating); each closes
 * fast, holds a moment and opens more slowly (the oso's). */
const BLINKS = [1.3, 4.6, 7.9, 8.22, 11.6]
const BLINK_PERIOD = 14.2
const BLINK = { close: 0.08, hold: 0.05, open: 0.15 }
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

/** Two-bone IK in the side plane: the thigh's and shank's angles that put the ankle at (x, y) from the hip at (hx, hy),
 * the hock bending back (a bird's). */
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

const X_AXIS = new THREE.Vector3(1, 0, 0)
const Y_AXIS = new THREE.Vector3(0, 1, 0)
const Z_AXIS = new THREE.Vector3(0, 0, 1)
const _q = new THREE.Quaternion()
const _t = new THREE.Quaternion()
const _f = new THREE.Quaternion()

/**
 * The wings for a pose: each folded skirt (on the body's wing bone) lifted off the flank, and as the wing starts to open
 * lifted further and then swapped for the open wing (`open[side]`, a bone on the body bone at the shoulder). That swings
 * from the folded turn (its span back along the skirt) down along the flank, face out (a turn in the flank's plane, so
 * it never cuts through the body), then rises out to the side into its stroke (`flap`), twisted so its face shows
 * head-on, swept (`sweep`), undoing the body's pitch so it stays level as the body tips; it comes in from the flank to
 * the shoulder and grows out along its span as it goes, and its hand (`hand[side]`, on the open bone at the wrist)
 * flexes. Folding runs the same way back. The right wing mirrors the left (z → −z).
 */
export function wingPose(bones: THREE.Bone[], open: [THREE.Bone, THREE.Bone], hand: [THREE.Bone, THREE.Bone], pose: AvestruzPose, rig: AvestruzRig, wrist: number) {
  const bp = rig.pivots[BODY_BONE]!
  const sh = rig.shoulder
  _f.set(...rig.foldQ)
  for (const side of [0, 1] as const) {
    const s = pose.spread[side]
    const m = side ? -1 : 1
    const shown = s >= WING_SWAP
    const fold = bones[BONES.indexOf(side ? 'wingR' : 'wingL')]!
    // − about x swings the left skirt's lower edge out; the right mirrors
    fold.rotation.set(-m * (pose.wing[side] + FOLD_LIFT * Math.min(s, WING_SWAP)), 0, 0)
    fold.scale.setScalar(shown ? HIDDEN : 1)
    const ob = open[side]
    const hb = hand[side]
    if (!shown) {
      ob.scale.setScalar(HIDDEN)
      continue
    }
    const e = smooth(WING_SWAP, 1, s)
    // the swing down the flank, then the rise into the stroke
    const k = Math.max(0, (e - SWING) / (1 - SWING))
    if (k === 0) _q.copy(_f).slerp(DOWN_Q, e / SWING)
    else {
      _q.setFromAxisAngle(Z_AXIS, WING_TWIST * k)
      _t.setFromAxisAngle(Y_AXIS, pose.sweep * k)
      _q.premultiply(_t)
      _t.setFromAxisAngle(X_AXIS, -(DOWN_FLAP + (pose.flap[side] - DOWN_FLAP) * k))
      _q.premultiply(_t)
      _t.setFromAxisAngle(Z_AXIS, -pose.pitch * k)
      _q.premultiply(_t)
    }
    ob.position.set(sh[0] - bp[0], sh[1] - bp[1], m * (sh[2] + OPEN_OUT * (1 - smooth(SWING, 1, e))))
    ob.quaternion.set(m * _q.x, m * _q.y, _q.z, _q.w)
    ob.scale.set(1, 1, 0.55 + 0.45 * smooth(SWING, 0.9, e))
    _t.setFromAxisAngle(X_AXIS, -pose.hand[side] * k)
    hb.position.set(0, 0, m * wrist)
    hb.quaternion.set(m * _t.x, m * _t.y, _t.z, _t.w)
  }
}

/** Sets the rig's bones (in BONES order) to a pose (the wings: see wingPose). */
export function applyPose(bones: THREE.Bone[], pose: AvestruzPose, rig: AvestruzRig) {
  const body = bones[BODY_BONE]!
  const bp = rig.pivots[BODY_BONE]!
  body.position.set(bp[0], bp[1] + pose.bob, 0)
  body.rotation.set(pose.roll, pose.yaw, pose.pitch, 'YXZ')
  body.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  NECK_BONES.forEach((b, i) => {
    const bone = bones[b]!
    bone.rotation.set(0, pose.sway / NECK_BONES.length, pose.neck[i]!)
    bone.scale.set(1, i === 0 ? 1 / pose.breath : 1, 1)
  })
  const head = bones[HEAD_BONE]!
  head.rotation.set(pose.tilt, pose.headYaw - pose.yaw - pose.sway, pose.nod, 'YZX')
  // − about z drops the lower mandible
  bones[JAW_BONE]!.rotation.set(0, 0, -pose.jaw)
  // the tail reaches back from its pivot: − about z lifts it, about y wags it
  bones[TAIL_BONE]!.rotation.set(0, pose.wag, -pose.tail)
  // the legs hang from the root at the hips, which ride the body's bob and roll (not its pitch: it turns about them)
  const L1 = Math.hypot(rig.hock[0] - rig.hip[0], rig.hock[1] - rig.hip[1])
  const L2 = Math.hypot(rig.ankle[0] - rig.hock[0], rig.ankle[1] - rig.hock[1])
  const thighA = Math.atan2(rig.hock[1] - rig.hip[1], rig.hock[0] - rig.hip[0])
  const shankA = Math.atan2(rig.ankle[1] - rig.hock[1], rig.ankle[0] - rig.hock[0])
  for (let s = 0; s < 2; s++) {
    const side = s === 0 ? 1 : -1
    const z = rig.legZ * side
    const foot = pose.feet[s]!
    const hy = rig.hip[1] + pose.bob - z * Math.sin(pose.roll)
    bones[THIGH + s]!.position.set(rig.hip[0], hy, z * Math.cos(pose.roll))
    const [a1, a2] = legIK(L1, L2, rig.hip[0], hy, rig.ankle[0] + foot.dx, rig.ankle[1] + foot.dy)
    // swung out (away from the middle) about the hip, the foot turned back level under it
    const out = -side * Math.atan2(foot.dz, hy - rig.ankle[1])
    bones[THIGH + s]!.rotation.set(out, 0, a1 - thighA)
    bones[SHANK + s]!.rotation.set(0, 0, a2 - shankA - (a1 - thighA))
    bones[FOOT + s]!.rotation.set(-out, 0, foot.curl - (a2 - shankA))
  }
}
