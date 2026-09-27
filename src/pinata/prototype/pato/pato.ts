// PROTOTYPE — el pato, the piñata mallard drake, built procedurally once, standing, then posed by bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a long low boat of a body (a full round breast in front, a
//             level back, a flat belly, the rear sweeping up to a short pointed tail fan cocked above the rump line), a
//             short thick neck carried upright over the breast's front, a rounded wedge of a head (flat crown, round
//             cheeks, a steep forehead running straight into the bill), a long flat spatula bill and two short legs under
//             the middle of the body with big webbed feet (three toes fanned forward and a thin scalloped web between
//             them, soles cut flat on y = 0). Eye sockets are carved in; the bill is meshed whole and then cut along its
//             gape (splitBeak, the tecolote's), and the mouth's inside (a rose roof, a floor with a pink tongue, the
//             corners and the throat) is its own geometry merged in.
//   wings   — rigid pieces meshed on their own (a plate sculpted into the body can't flap): folded, each the plate on the
//             upper flank exactly as the body's field shaped it (the shell between the body with and without it, so the
//             standing duck is unchanged); opening, it gives way to the open wing, a long pointed duck wing drawn in the
//             wing's own frame and split at the wrist (the tecolote's swap; see wingPieces and wingPose).
//             Pato space: +x forward (bill), +y up (the ground is y = 0), +z the pato's left.
//   take    — 'Patito juguete', the toy take (SHAPE): a big round head, a short plump body, a short wide bill, big eyes
//             and feet, the legs under the middle of the body, a marigold zig-zag across the flank.
//   regions — a 3D grid of band regions painted per part (an emerald head with a darker bottle-green crown dithered into
//             it, one crisp white collar ring on tile rows, a chestnut breast, pale silver flanks and belly, a taupe back
//             and wing plates with a darker fold, the violet-blue speculum between white rows, a black rump, a
//             white-edged grey tail fan); ../paper/tileMaterial.ts lays paper tiles over it, one region per tile. The
//             bill and the feet stay bare; the bill's yellow, its nail and nostrils, the gape's line and the mouth's
//             inside are ink (smooth edges).
//   skin    — body vertices are weighted to 15 bones (root, body, two neck bones, head, jaw, two wings (only the folded
//             plates ride them), tail, a thigh, shank and foot per leg) by how near they are to each group of parts; only the nearest leg counts, so no
//             web grows between the legs; the jaw takes the lower mandible, split from the head exactly along the gape.
//   pose    — the legs are posed by two-bone IK from foot targets on the ground, so planted feet stay put.
//   flaps   — tile-sized paper sheets at the silhouette only (../paper/flaps.ts outline mode), and only on the back,
//             the upper flanks and the tail region.
import * as THREE from 'three'
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'

/** Paper tile size — the fox's paper (the pato is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size: the webs are 3 cells through at this size. */
const MESH_H = 0.011
/** The body's simplification: about half a mesher cell, the normals weighed 3 (the cerdo's, the vaca's), the ink
 * weighed so the nostrils, the nail and the bill's root line keep their shapes. The bill is simplified like the rest of
 * the head: only the gape's cut rim and the mouth's inside are pinned (see buildPato), and the jaw's share is weighed
 * (JAW_WEIGHT) so the corners' fillet keeps the rows it bends on. */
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

// ── paint regions ───────────────────────────────────────────────────────────
export const REGIONS = ['head', 'crown', 'collar', 'breast', 'flank', 'back', 'fold', 'speculum', 'white', 'rump', 'fan', 'bill', 'foot', 'zigzag'] as const
export type Region = (typeof REGIONS)[number]
/** no paper on the bill and the feet (the bill's yellow, nail and nostrils and the mouth are ink: PATO_INK) */
export const BARE_REGIONS: Region[] = ['bill', 'foot']

/** the mallard drake's scheme, a touch bold, with a marigold zig-zag band across the pale flank */
const PALETTE: Record<Region, Rgb> = {
  head: [0x17, 0x7a, 0x58],
  crown: [0x0c, 0x4a, 0x3a],
  collar: [0xf7, 0xf5, 0xee],
  breast: [0x7c, 0x32, 0x2b],
  flank: [0xd9, 0xd9, 0xd1],
  back: [0x9c, 0x86, 0x6c],
  fold: [0x62, 0x52, 0x46],
  speculum: [0x4d, 0x3f, 0xc0],
  white: [0xf7, 0xf5, 0xee],
  rump: [0x1d, 0x1e, 0x27],
  fan: [0x9e, 0x9e, 0x9a],
  bill: [0xe8, 0xc2, 0x3c],
  foot: [0xf5, 0x7c, 0x22],
  zigzag: [0xf4, 0xb4, 0x1a],
}

// ── shape ───────────────────────────────────────────────────────────────────
interface Shape {
  torso: { c: V3; r: V3; tilt: number }
  breast: { c: V3; r: V3 }
  belly: { c: V3; r: V3 }
  /** the rear: a tapering tube from the flanks up to the tail */
  rear: { pts: V3[]; r: number[] }
  neck: { pts: V3[]; r: number[] }
  head: { c: V3; r: V3 }
  /** round cheeks, low and wide; the forehead that runs straight into the bill */
  cheek: { c: V3; r: V3 }
  brow: { c: V3; r: V3 }
  bill: Bill
  /** the eyes: cast from the head's centre + `from` along `dir` (the left one; z mirrored for the right) */
  eye: { from: V3; dir: V3 }
  /** each folded wing (the left; z mirrored): a plate on the upper flank, its primaries' tips crossing over the rump */
  wing: { c: V3; r: V3; tilt: number; tip: [V3, V3]; tipR: [number, number] }
  /** the tail fan: a flat pointed ellipsoid, its back end tilted up by −tilt (rad) */
  fan: { c: V3; r: V3; tilt: number }
  /** the legs: hip (in the body) → hock (under the belly) → ankle; z out from the middle; radii; the feet's scale */
  leg: { hip: [number, number]; hock: [number, number]; ankle: [number, number]; z: number; thighR: [number, number, number]; shankR: [number, number]; foot: number }
  /** where the feathers end on the leg (y): below it the leg is bare orange */
  cuff: number
  /** the collar's white rows (y, on tile-row edges) */
  collar: [number, number]
  /** the speculum's rows (y, tile-row edges), the white rows either side of it, and its reach along the wing (x) */
  speculum: [number, number]
  specX: [number, number]
  /** the chestnut breast's back edge: x at the breast's middle height, and how much further forward it runs low */
  breastX: number
  /** the pale flank rises to the back's taupe at this height (y) */
  backY: number
  /** where the rump turns black (x, at the tail's root height) */
  rumpX: number
  palette: Record<Region, Rgb>
}

/** 'Patito juguete': a mallard drake, the toy take. A big round head on a short plump boat of a body with a full breast,
 * a short, wide, round spatula bill, the tail cocked up, big feet; the markings a little bold (a three-row collar and
 * speculum) and a marigold zig-zag across the flank. The legs stand under the middle of the body (the user's call over
 * the real drake's set-back legs): the feet under the centre of mass, between the wing's front and the speculum. */
const SHAPE: Omit<Shape, 'bill'> = {
  torso: { c: [-0.08, 0.53, 0], r: [0.55, 0.29, 0.35], tilt: 0.07 },
  breast: { c: [0.28, 0.56, 0], r: [0.32, 0.32, 0.33] },
  belly: { c: [-0.05, 0.41, 0], r: [0.42, 0.17, 0.31] },
  // (the rear sweeps up to the tail, so its pointed tip rises above the rump line)
  rear: {
    pts: [
      [-0.4, 0.57, 0],
      [-0.62, 0.655, 0],
      [-0.77, 0.765, 0],
    ],
    r: [0.26, 0.15, 0.055],
  },
  neck: {
    pts: [
      [0.3, 0.76, 0],
      [0.37, 0.9, 0],
      [0.4, 1.0, 0],
    ],
    r: [0.22, 0.17, 0.16],
  },
  head: { c: [0.43, 1.16, 0], r: [0.225, 0.182, 0.172] },
  cheek: { c: [0.49, 1.09, 0], r: [0.168, 0.126, 0.178] },
  brow: { c: [0.575, 1.18, 0], r: [0.13, 0.116, 0.116] },
  eye: { from: [0.04, 0.035, 0], dir: [0.4, 0.24, 0.88] },
  wing: {
    c: [-0.15, 0.64, 0.21],
    r: [0.4, 0.17, 0.14],
    tilt: -0.04,
    tip: [
      [-0.38, 0.74, 0.18],
      [-0.66, 0.79, 0.035],
    ],
    tipR: [0.09, 0.032],
  },
  // (tilted back end up: the pointed tip cocked a little above the rump line)
  fan: { c: [-0.79, 0.775, 0], r: [0.15, 0.03, 0.12], tilt: -0.35 },
  leg: { hip: [0.06, 0.37], hock: [-0.01, 0.21], ankle: [0.03, 0.058], z: 0.14, thighR: [0.08, 0.064, 0.04], shankR: [0.037, 0.033], foot: 1.45 },
  cuff: 0.21,
  collar: [0.875, 0.95],
  speculum: [0.575, 0.65],
  specX: [-0.42, -0.1],
  breastX: 0.25,
  backY: 0.71,
  rumpX: -0.55,
  palette: PALETTE,
}

/**
 * The bill in its own frame (BeakFrame): `o` inside the face at the gape's height, `pitch` (rad, − = tip down), `len`
 * from o to the tip; along it (0 … 1 of len) its half-width `w`, its top `top` and its underside `bot` (v, over and
 * under the gape plane, on the middle line); its tip rounded in plan by `tipR`.
 * In section it is a lens, never a box: from the rim (the gape's edge, v = 0) the top rises over `dome` (a depth in
 * from the outline) to its full height as 1 − (1 − x)^`p`, and the underside over `domeLow`, so the upper and lower
 * mandibles each end in a thin edge at the gape (opened, thin edges and the pink inside, not slab walls); the whole
 * solid inflated by `round` (the rim's half-thickness: every edge that soft). `nostril`: how far out (× the
 * half-width) the nostrils sit on the top.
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

// (loop pass 5: the user picked 'Limpia' — today's outline, length, width and profile; its section a lens with thin gape
// edges and a clean mesh)
const BILL: Bill = {
  o: [0.6, 1.06, 0],
  pitch: -0.08,
  len: 0.35,
  w: [
    [0, 0.098],
    [0.35, 0.09],
    [0.7, 0.094],
    [1, 0.095],
  ],
  top: [
    [0, 0.11],
    [0.3, 0.078],
    [0.6, 0.058],
    [0.85, 0.052],
    [1, 0.04],
  ],
  bot: [
    [0, -0.055],
    [0.4, -0.044],
    [1, -0.034],
  ],
  tipR: 0.09,
  round: 0.004,
  dome: 0.045,
  domeLow: 0.04,
  p: 2,
  nostril: 0.68,
}


export const PATO_PAPER: Paper = { colors: REGIONS.map((r) => SHAPE.palette[r]), tileW: TILE_W, tileH: TILE_H, vox: VOX }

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
const beakFrame = (S: Shape): BeakFrame => {
  const a = S.bill.pitch
  return { o: S.bill.o, u: [Math.cos(a), Math.sin(a), 0], v: [-Math.sin(a), Math.cos(a), 0] }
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

/** The bill part, plus its planform's depth (how far in from the outline, in the gape plane; − outside) and its top's
 * height (v) at (u, z). */
type BillPart = Part & { depth: (u: number, z: number) => number; topAt: (u: number, z: number) => number }

/**
 * The bill: a flat spatula in its frame. In plan its half-width follows `w` (a slight waist, a little wider toward the
 * rounded tip), the tip rounded by `tipR`; in profile its top follows `top` (steep at the forehead, dished through the
 * middle) and its underside `bot`; in section a lens (see Bill): each mandible's side curves down to a thin edge at the
 * gape. info: t along it.
 */
function billPart(S: Shape, F: BeakFrame): BillPart {
  const B = S.bill
  const L = B.len
  const back = -0.08
  const cu = L - B.tipR
  /** the planform's signed distance (− inside) at (u, z), shrunk by `round` (the inflation gives it back) */
  const plan = (u: number, zz: number) => {
    const t = Math.min(1, Math.max(0, u / L))
    // (narrowing behind the face, so its root never pokes out of the cheeks)
    const w = lerpTable(B.w, t) * (1 - 0.45 * smooth(0.03, back, u)) - B.round
    const az = Math.abs(zz)
    // the planform: straight sides, a round tip
    let dp: number
    if (u <= cu) dp = az - w
    else {
      const r = Math.min(B.tipR, w)
      const dz = Math.max(az - (w - r), 0)
      dp = Math.hypot(u - cu, dz) - r
    }
    return Math.max(dp, back - u)
  }
  const top = (u: number, zz: number, dIn: number) => {
    const t = Math.min(1, Math.max(0, u / L))
    return (lerpTable(B.top, t) - B.round) * domeOf(dIn / B.dome, B.p)
  }
  const dist = (x: number, y: number, z: number) => {
    const [u, v, zz] = toL(F, [x, y, z])
    const t = Math.min(1, Math.max(0, u / L))
    const dp = plan(u, zz)
    const dIn = -dp
    // the top and the underside as heights over the gape plane, each a distance by its slope
    const hT = lerpTable(B.top, t) - B.round
    const hB = -lerpTable(B.bot, t) - B.round
    const T = top(u, zz, dIn)
    const Bt = hB * domeOf(dIn / B.domeLow, B.p)
    const dUp = (v - T) / Math.hypot(1, (hT * domeSlope(dIn / B.dome, B.p)) / B.dome)
    const dLo = (-v - Bt) / Math.hypot(1, (hB * domeSlope(dIn / B.domeLow, B.p)) / B.domeLow)
    return Math.max(dUp, dLo, dp) - B.round
  }
  const tip = toW(F, L, 0, 0)
  const root = toW(F, back, 0, 0)
  return {
    name: 'bill',
    k: 0.03,
    bc: mul(add(tip, root), 0.5),
    br: (L - back) / 2 + 0.14,
    dist,
    info(x, y, z, out) {
      out.t = toL(F, [x, y, z])[0] / L
      out.a = 0
      out.r = dist(x, y, z)
    },
    depth: (u, zz) => -plan(u, zz) + B.round,
    topAt: (u, zz) => top(u, zz, -plan(u, zz)) + B.round,
  }
}

// ── body parts ──────────────────────────────────────────────────────────────
/** leg sub-parts (PartInfo.a of a leg) */
const LEG_SUB = { thigh: 0, shank: 1, toe: 2, web: 3 } as const
/** the three front toes: [direction angle (rad, 0 = forward, + = outward), length (× the foot's scale)] and the small
 * hind toe */
const TOES: [number, number][] = [
  [0, 0.2],
  [0.5, 0.18],
  [-0.5, 0.18],
]
const TOE_R: [number, number] = [0.022, 0.016]
/** the web's half-thickness: a slab 3 mesh cells through */
const WEB_TH = 0.0165
/** the legs are joined to each other with only a hair of blend (the fox's), then that union onto the body */
const LEG_UNION_K = 0.008
const LEG_K = 0.05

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

/**
 * One leg (side +1 = left) as a single part: the thigh from the hip down to the hock (inside the belly), the short bare
 * shank to the ankle, and the webbed foot: three toes fanned forward joined by a thin web whose front edge is scalloped
 * between the toes' tips. The sole is cut flat on y = 0.
 */
function legPart(S: Shape, side: 1 | -1): Part {
  const L = S.leg
  const z = L.z * side
  const hip: V3 = [L.hip[0], L.hip[1], z * 0.95]
  const hock: V3 = [L.hock[0], L.hock[1], z]
  const ankle: V3 = [L.ankle[0], L.ankle[1], z]
  const fs = L.foot
  const pieces: { part: Part; sub: number; k: number }[] = [
    { part: tube('thigh', [hip, add(hip, sub(hock, hip), 0.45), hock], L.thighR, 0), sub: LEG_SUB.thigh, k: 0 },
    { part: tube('shank', [add(hock, [0.004, 0.015, 0]), ankle], L.shankR, 0), sub: LEG_SUB.shank, k: 0.024 },
  ]
  const foot: V3 = [ankle[0], 0.026, z]
  const tips: [number, number][] = []
  for (const [a, len0] of TOES) {
    const len = len0 * fs
    const d: V3 = [Math.cos(a), 0, Math.sin(a) * side]
    const tip: V3 = [foot[0] + d[0] * len, 0.018, z + d[2] * len]
    tips.push([tip[0], tip[2]])
    pieces.push({ part: tube('toe', [foot, add(foot, sub(tip, foot), 0.5), tip], [TOE_R[0] * Math.sqrt(fs), 0.019 * Math.sqrt(fs), TOE_R[1] * Math.sqrt(fs)], 0), sub: LEG_SUB.toe, k: 0.012 })
  }
  // the small hind toe, a nub behind the ankle
  pieces.push({ part: tube('toe', [foot, [foot[0] - 0.05 * fs, 0.014, z]], [0.018, 0.011], 0), sub: LEG_SUB.toe, k: 0.01 })
  // the web: from just behind the toes' root out to their tips, its front edge sagging back between them in scallops
  const [mid, outer, inner] = tips as [[number, number], [number, number], [number, number]]
  const [o0, i0] = side === 1 ? [outer, inner] : [inner, outer]
  const scallop = (a: [number, number], b: [number, number], n: number): [number, number][] => {
    const out: [number, number][] = []
    for (let i = 1; i < n; i++) {
      const k = i / n
      const sag = 0.028 * fs * Math.sin(Math.PI * k)
      out.push([a[0] + (b[0] - a[0]) * k - sag, a[1] + (b[1] - a[1]) * k])
    }
    return out
  }
  // (points in order round the outline, z increasing across the front: outer/inner by side)
  const lz: [number, number] = o0[1] < i0[1] ? o0 : i0
  const hz: [number, number] = o0[1] < i0[1] ? i0 : o0
  const web: [number, number][] = [[foot[0] - 0.02 * fs, foot[2]], [lz[0] - 0.01, lz[1]], ...scallop(lz, mid, 6), [mid[0] + 0.004, mid[1]], ...scallop(mid, hz, 6), [hz[0] - 0.01, hz[1]]]
  const web2 = outlineSdf(web)
  const WR = 0.009
  const webPart: Part = {
    name: 'web',
    k: 0,
    bc: [foot[0] + 0.1 * fs, 0.015, z],
    br: 0.25 * fs,
    dist(x, y, zz) {
      const a = web2(x, zz) + WR
      const b = Math.abs(y - WEB_TH) - WEB_TH + WR
      return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - WR
    },
    info(_x, _y, _z, out) {
      out.t = 0
      out.a = 0
      out.r = 0
    },
  }
  pieces.push({ part: webPart, sub: LEG_SUB.web, k: 0.01 })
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

/** The body's parts, in blend order (the bill comes last, see buildPato); `wings`: with the folded wings' plates (the
 * field the folded wing pieces are cut from, see wingPieces) or without (the body under them). */
function bodyParts(S: Shape, wings: boolean): Part[] {
  const parts: Part[] = []
  parts.push(ellipsoid('torso', S.torso.c, S.torso.r, 0, tilted(S.torso.tilt)))
  parts.push(ellipsoid('breast', S.breast.c, S.breast.r, 0.12))
  // the flat belly: a wide low ellipsoid, so the underside runs flat between the breast and the rear
  parts.push(ellipsoid('belly', S.belly.c, S.belly.r, 0.1))
  parts.push(tube('rear', S.rear.pts, S.rear.r, 0.12))
  parts.push(ellipsoid('fan', S.fan.c, S.fan.r, 0.04, tilted(S.fan.tilt)))
  // the folded wings: a plate proud of each upper flank (a small blend, so its lower edge shows as a step), the
  // primaries' tips tapering back over the rump
  for (const side of wings ? [1, -1] : []) {
    const name = side === 1 ? 'wingL' : 'wingR'
    const c: V3 = [S.wing.c[0], S.wing.c[1], S.wing.c[2] * side]
    parts.push(ellipsoid(name, c, S.wing.r, 0.035, tilted(S.wing.tilt)))
    const [a, b] = S.wing.tip
    const tipA: V3 = [a[0], a[1], a[2] * side]
    const tipB: V3 = [b[0], b[1], b[2] * side]
    parts.push({ ...squashed(tube(name, [tipA, tipB], S.wing.tipR, 0), mul(add(tipA, tipB), 0.5), [0, 1, 0], 0.45), k: 0.03 })
  }
  parts.push(tube('neck', S.neck.pts, S.neck.r, 0.1))
  parts.push(ellipsoid('head', S.head.c, S.head.r, 0.08))
  parts.push(ellipsoid('cheek', S.cheek.c, S.cheek.r, 0.06))
  parts.push(ellipsoid('brow', S.brow.c, S.brow.r, 0.05))
  return parts
}

/** The whole field: the body's parts blended in order, the legs unioned with each other, then onto the body. */
function patoField(parts: Part[], legs: Part[]): Field {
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
const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

interface PaintCtx {
  S: Shape
  F: BeakFrame
  /** where the bill's bare yellow starts, in its frame (u at height v) */
  billRoot: (v: number) => number
}

/** the neck's middle (x) at a height, for the collar's front and back */
const neckX = (S: Shape, y: number) => {
  const p = S.neck.pts
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1]!
    const b = p[i]!
    if (y <= b[1] || i === p.length - 1) return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1] || 1)
  }
  return p[0]![0]
}

/** the zig-zag band across the flank: its lower edge (y) along x, stepped to whole tile rows (a zig-zag of two-row
 * steps, one tooth every ZIGZAG.period from just ahead of the black rump to just behind the chestnut breast) */
const ZIGZAG = { from: 0.06, period: 0.18 }
const zigzagY = (S: Shape, x: number) => {
  const q = ((((x - S.rumpX - ZIGZAG.from) / ZIGZAG.period) % 1) + 1) % 1
  const tri = 1 - Math.abs(2 * q - 1)
  return 0.4 + TILE_H * Math.round(3 * tri)
}

/**
 * Band layout. `jit` is ±half a tile per region cell (band edges step); `dither` 0 … 1 per cell (the crown's soft
 * edge). Rings and rows (collar, speculum, zig-zag) have no jitter and sit on tile-row edges (side-plane rows are
 * TILE_H tall from y = 0).
 */
function regionOf(name: string, info: PartInfo, jit: number, dither: number, p: V3, ctx: PaintCtx): Region {
  const { S } = ctx
  if (name === 'legL' || name === 'legR') return info.a === LEG_SUB.thigh && p[1] > S.cuff ? 'flank' : 'foot'
  if (name === 'bill') {
    const l = toL(ctx.F, p)
    // the bare horn a tile inside its root line (see billInk), so no bare tile pokes out onto the face
    if (l[0] > ctx.billRoot(l[1]) + 0.03) return 'bill'
  }
  if (name === 'fan') {
    // white-edged: the fan's rim in its own plane
    const q = sub(p, S.fan.c)
    const ax = tilted(S.fan.tilt)
    const e = Math.hypot(dot(q, ax[0]) / S.fan.r[0], q[2] / S.fan.r[2])
    return e > 0.7 ? 'white' : 'fan'
  }
  const inRows = (rows: [number, number]) => p[1] >= rows[0] && p[1] < rows[1]
  const headish = name === 'head' || name === 'cheek' || name === 'brow' || name === 'bill' || name === 'neck'
  if (headish) {
    if (inRows(S.collar)) return 'collar'
    if (p[1] >= S.collar[1]) {
      // the head's green; the darker crown over the top and back of the head, dithered into it (never a hard edge)
      const l = sub(p, S.head.c)
      const s = l[1] / S.head.r[1] + 0.35 * (-l[0] / S.head.r[0]) - 0.35
      return s + (dither - 0.5) * 0.9 > 0 ? 'crown' : 'head'
    }
    // under the collar: the breast's chestnut in front, the mantle's taupe behind
    return p[0] > neckX(S, p[1]) - 0.03 + jit ? 'breast' : 'back'
  }
  if (name === 'wingL' || name === 'wingR') {
    // the speculum: a violet-blue bar between two white rows, low on the fold toward the back
    if (p[0] > S.specX[0] && p[0] < S.specX[1]) {
      if (inRows(S.speculum)) return 'speculum'
      if (inRows([S.speculum[0] - TILE_H, S.speculum[0]]) || inRows([S.speculum[1], S.speculum[1] + TILE_H])) return 'white'
    }
    // the primaries over the rump, and the fold's lower edge: the darker grey-brown
    if (p[0] < S.wing.tip[0][0] + 0.02 || p[1] < S.speculum[1] + TILE_H + jit * 0.6) return 'fold'
    return 'back'
  }
  // the black rump and undertail, behind a line slanting back as it rises
  if (p[0] < S.rumpX - 0.25 * (p[1] - 0.6) + jit * 0.5) return 'rump'
  // the chestnut breast, down the front to the waterline, its back edge bowed back a little at mid-height
  const mid = S.breast.c[1]
  const bx = S.breastX + 0.35 * Math.max(0, mid - 0.08 - p[1]) - 0.1 * Math.max(0, p[1] - mid - 0.1)
  if (p[0] > bx + jit && p[1] > 0.3) return 'breast'
  // the back's taupe along the top between the wings (the mantle)
  if (p[1] > S.backY + jit) return 'back'
  // the marigold zig-zag, two tile rows tall, across the pale flank
  if (p[0] > S.rumpX + ZIGZAG.from && p[0] < bx - 0.04) {
    const y0 = zigzagY(S, p[0])
    if (p[1] >= y0 && p[1] < y0 + 2 * TILE_H) return 'zigzag'
  }
  return 'flank'
}

const cellInfo: PartInfo = { t: 0, a: 0, r: 0 }
/** The region of the cell (i, j, k) centred at p, from the nearest of `parts` (−1: none near); `skip` leaves a part out. */
function cellRegion(parts: Part[], p: V3, i: number, j: number, k: number, ctx: PaintCtx, skip?: (q: Part) => boolean): number {
  let best = VOX * 3
  let part: Part | null = null
  for (const q of parts) {
    if (dist3(...p, q.bc) - q.br > best || skip?.(q)) continue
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

/** The body's paper: every cell from its nearest part, except under the folded wings (`under`: where the plates stand
 * well proud of the flank), where the flank's own bands run on (they show when a wing lifts or opens). */
function paint(parts: Part[], min: V3, dims: V3, ctx: PaintCtx, under: (p: V3) => boolean): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        const r = cellRegion(parts, p, i, j, k, ctx, under(p) ? isWing : undefined)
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
/** root · body (pivoting at the hips) · two neck bones · head · jaw · wings · tail · thigh, shank and foot per leg */
export const BONES = ['root', 'body', 'neck1', 'neck2', 'head', 'jaw', 'wingL', 'wingR', 'tail', 'thighL', 'thighR', 'shankL', 'shankR', 'footL', 'footR'] as const
/** (the thighs hang from the root, not the body, so the waddle's roll never swings the feet: see applyPose) */
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 3, 4, 1, 1, 1, 0, 0, 9, 10, 11, 12]
export const BODY_BONE = 1
export const HEAD_BONE = 4
export const JAW_BONE = 5
export const TAIL_BONE = 8

/** The rig a pose needs: every bone's rest pivot, and the legs' joints (side plane) and how far out they sit. */
export interface PatoRig {
  pivots: V3[]
  hip: [number, number]
  hock: [number, number]
  ankle: [number, number]
  legZ: number
}

/** where the jaw hinges, in the bill's frame: just behind and a hair under the gape's corners (`back`), so the lower
 * mandible drops as a V from the corners */
const JAW_HINGE_L: [number, number] = [-0.02, -0.006]

function rigFrom(S: Shape, F: BeakFrame, back: number): PatoRig {
  const L = S.leg
  const [n0, n1, n2] = S.neck.pts as [V3, V3, V3]
  const pivots: V3[] = [
    [0, 0, 0],
    [L.hip[0], L.hip[1], 0],
    [n0[0] + 0.03, n0[1] + 0.05, 0],
    [n1[0], n1[1], 0],
    [n2[0] + 0.01, n2[1] - 0.01, 0],
    toW(F, back + JAW_HINGE_L[0], JAW_HINGE_L[1], 0),
    [S.wing.c[0] + S.wing.r[0] * 0.7, S.wing.c[1] + 0.05, S.wing.c[2]],
    [S.wing.c[0] + S.wing.r[0] * 0.7, S.wing.c[1] + 0.05, -S.wing.c[2]],
    [S.rear.pts[1]![0] + 0.04, S.rear.pts[1]![1] + 0.04, 0],
    [L.hip[0], L.hip[1], L.z],
    [L.hip[0], L.hip[1], -L.z],
    [L.hock[0], L.hock[1], L.z],
    [L.hock[0], L.hock[1], -L.z],
    [L.ankle[0], L.ankle[1], L.z],
    [L.ankle[0], L.ankle[1], -L.z],
  ]
  return { pivots, hip: L.hip, hock: L.hock, ankle: L.ankle, legZ: L.z }
}

/** skinning groups: parts that move together */
const GROUP_OF: Record<string, number> = {
  torso: 0,
  breast: 0,
  belly: 0,
  rear: 0,
  neck: 1,
  head: 2,
  cheek: 2,
  brow: 2,
  bill: 2,
  wingL: 3,
  wingR: 4,
  fan: 5,
  legL: 6,
  legR: 7,
}
const GROUPS = 8
/** how quickly a vertex's weight falls off with its distance to a group, past the nearest one */
const SKIN_TAU = 0.03

/** Bone weights (all 15) for a rest-pose point; `jawShare` is how much of the head's weight the jaw takes there, unless
 * the vertex's own share `jaw` is given (not NaN). */
function skinner(S: Shape, rig: PatoRig, parts: Part[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const neck2 = rig.pivots[3]!
  const neckDir = norm(sub(S.neck.pts[2]!, S.neck.pts[0]!))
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
    const n2 = smooth(-0.05, 0.05, dot(sub(p, neck2), neckDir))
    w[2] = (e[1]! / sum) * (1 - n2)
    w[3] = (e[1]! / sum) * n2
    const head = e[2]! / sum
    const j = head > 1e-4 ? (Number.isNaN(jaw) ? jawShare(p) : jaw) : 0
    w[4] = head * (1 - j)
    w[5] = head * j
    w[6] = e[3]! / sum
    w[7] = e[4]! / sum
    w[8] = e[5]! / sum
    // each leg: the thigh above the hock, the shank, the foot below the ankle
    for (let s = 0; s < 2; s++) {
      const lw = e[6 + s]! / sum
      if (lw < 1e-6) continue
      const shank = smooth(rig.hock[1] + 0.03, rig.hock[1] - 0.02, p[1])
      const foot = smooth(rig.ankle[1] + 0.012, rig.ankle[1] - 0.012, p[1])
      w[9 + s] = lw * (1 - shank)
      w[11 + s] = lw * (shank - foot)
      w[13 + s] = lw * foot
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
 * The bill's ink, in order (each over the last): its yellow over the whole bill from its root line (so the face's
 * tiles stop on a smooth curve), the nail's, nostrils' and gape line's near-black, the mouth's rose, the throat's deep
 * rose, the tongue's pink.
 */
export const PATO_INK: Ink = [
  { below: 0.012, color: [0xe8, 0xc2, 0x3c] },
  { below: 0.006, color: [0x3a, 0x33, 0x2c] },
  { below: 0.0, color: [0xc4, 0x5c, 0x74] },
  { below: -0.008, color: [0x8c, 0x2c, 0x46] },
  { below: -0.02, color: [0xf2, 0x9c, 0xb0] },
]
/** the bill's yellow never drops into the nail's band */
const BILL_INK = 0.009
/** the closed gape's line: the amount added to the distance from it, so the dark band is a hairline (under 0.006) */
const LINE_W = 0.0042
/** a nostril's radii: along the bill, and across (on the surface) */
const NOSTRIL: [number, number] = [0.024, 0.01]
/** how fast the ink rises across the bill's root line (per unit) */
const BILL_INK_SLOPE = 3

/** The bill's outline in its gape plane (on the plain field `f`): per u from the gape's corners forward, the
 * half-width there; where the corners are (`back`: where the gape plane leaves the face), and the u where it ends. */
function billOutline(S: Shape, f: Field, F: BeakFrame): { side: [number, number][]; back: number; tipU: number } {
  const zOut = lerpTable(S.bill.w, 0) * 1.35
  let back = 0
  while (back < S.bill.len * 0.6 && f(...toW(F, back, 0, zOut)) < 0) back += 0.0005
  const edgeZ = (u: number) => {
    let z = zOut
    while (z > 0 && f(...toW(F, u, 0, z)) > 0) z -= 0.0005
    return z
  }
  const side: [number, number][] = []
  for (let u = back; u < 2 * S.bill.len; u += 0.004) {
    const z = edgeZ(u)
    if (z > 0) side.push([u, z])
    else break
  }
  let tipU = side[side.length - 1]![0]
  while (f(...toW(F, tipU, 0, 0)) < 0) tipU += 0.0005
  return { side, back, tipU }
}

/** Eyes, sockets, the bill's ink and the gape, on the plain body field `f`. */
function face(S: Shape, f: Field, eyeScale: number, F: BeakFrame, bill: BillPart) {
  const sc = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    // high on the head's sides, a little behind and above the gape's corner, turned forward enough that both show
    // past the bill's root from the front
    const { p, n } = hitSurface(f, add(S.head.c, S.eye.from), [S.eye.dir[0], S.eye.dir[1], S.eye.dir[2] * side])
    return { p: add(p, n, -EYE_SINK * sc), n, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * sc), r: 0.078 * sc }))
  const { side, back, tipU } = billOutline(S, f, F)
  const billMid = toW(F, S.bill.len * 0.5, 0, 0)
  /** on the bill itself (where the mesh is cut along the gape) */
  const onBill = (l: V3, d: number) => l[0] >= back && l[0] < tipU + 0.01 && d < 0.008
  /** how much of the head's weight at p the jaw takes: all of it under the gape on the bill (a clean step, the mesh is
   * cut there), a ramp round it on the bill's own fillet, none behind the hinge */
  const jawShare = (p: V3) => {
    if (dist3(...p, billMid) > S.bill.len * 0.75 + 0.1) return 0
    const l = toL(F, p)
    const d = bill.dist(...p)
    const below = onBill(l, d) ? (l[1] < 0 ? 1 : 0) : smooth(0.006, -0.014, l[1])
    return below * smooth(back + JAW_HINGE_L[0] + 0.004, back + 0.012, l[0]) * smooth(0.016, 0.006, d)
  }
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      let d = base(x, y, z)
      for (const s of sockets) if (dist3(x, y, z, s.c) < s.r + 0.03) d = -smin(-d, dist3(x, y, z, s.c) - s.r, 0.02)
      return d
    }
  /** where the bare bill starts (u) at height v: the feathers reach further forward over the top than at the gape
   * (a line slanting back and down to the corners) */
  const billRoot = (v: number) => back + 0.012 + 0.5 * Math.max(0, v)
  /** the nostrils: small ovals on the upper mandible's top near its root; the nail: an oval on its tip */
  const L = S.bill.len
  const nostrilU = back + 0.3 * (L - back)
  const nostrilT = nostrilU / L
  /** the nostril's centre in the bill's frame: on the top, `nostril` of the half-width out */
  const nostrilZ = lerpTable(S.bill.w, nostrilT) * S.bill.nostril
  const nostrilV = bill.topAt(nostrilU, nostrilZ)
  /** the nail's oval on the tip: set back over the tip's top and longer along the bill than across (the lens's top
   * curves down to the thin edge there and foreshortens it: at tipU − 0.01, round in plan, it read as a short dark
   * stripe), running on over the tip's end */
  const nailU = tipU - 0.03
  const nailR: [number, number] = [0.034, lerpTable(S.bill.w, 1) * 0.25]
  /** where l (the bill's frame) is in a nostril's oval: < 0 inside */
  const nailE = (l: V3) => Math.hypot((l[0] - nailU) / nailR[0], l[2] / nailR[1]) - 1
  const nostrilE = (l: V3) => Math.hypot((l[0] - nostrilU) / NOSTRIL[0], Math.hypot(l[1] - nostrilV, Math.abs(l[2]) - nostrilZ) / NOSTRIL[1]) - 1
  const inkAt = (p: V3) => {
    const d = bill.dist(...p)
    if (d > 0.03) return 1
    const l = toL(F, p)
    // (only on the bill itself: its fillet into the face stays the face's paper)
    const out = Math.max(billRoot(l[1]) - l[0], d - 0.004)
    let ink = 0.012 + Math.min(0.05, Math.max(BILL_INK - 0.012, BILL_INK_SLOPE * out))
    if (ink > BILL_INK + 0.0005) return ink
    // the nostrils: small ovals on the upper mandible's top near its root (seen from the side and above)
    // (the ink rises evenly through the oval's edge, a radius each way, so the edge falls between the vertices where it
    // really is: clamped just outside it, the ovals went ragged at the cell size)
    ink = Math.min(ink, 0.006 + 0.003 * nostrilE(l))
    // the nail: a small dark oval on the tip of the upper mandible, over its end
    if (l[1] > 0.006) {
      ink = Math.min(ink, 0.006 + 0.003 * nailE(l))
    }
    return Math.max(0.0045, Math.min(BILL_INK, ink))
  }
  /** the gape's line (the `inkLine` for tileMaterial) along `line`: from a little in front of one corner round the tip
   * and back along the other side. (buildPato draws it along the meshed cut rim itself, see rimLine: the mesher rounds
   * the lens's thin edge off a little inside the field's outline, and a line drawn there broke into dashes.) */
  const lineAtOf = (line: V3[]) => (p: V3): [number, number, number, number] => {
    if (dist3(...p, lineC) > lineR) return [0.1, 0, 0, 0]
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
      // (fading out into the gape's corners)
      const fade = smooth(back + 0.03, back + 0.012, toL(F, q)[0])
      best = [off[0], off[1], off[2], LINE_W + 0.006 * fade]
    }
    return best
  }
  const lineC = toW(F, (back + tipU) / 2, 0, 0)
  const lineR = (tipU - back) / 2 + 0.06
  /** the nostrils' and the nail's vertices (a cell round each oval) are pinned: ovals a few cells across, simplified,
   * went to jagged triangles */
  const inOval = (p: V3) => {
    if (bill.dist(...p) > 0.01) return false
    const l = toL(F, p)
    return nostrilE(l) < 1.2 || (l[1] > 0.006 && nailE(l) < 1)
  }
  return { eyes, carve, inkAt, lineAtOf, jawShare, side, back, tipU, onBill, billRoot, inOval }
}

/**
 * The meshed gape's rim in plan (its upper copies): per 4 mm of u from `back`, the rim's half-width, and where its tip
 * is. The mouth's sheets are laid out on it, not on the field's outline: the mesher rounds the lens's thin edge off a
 * little inside that, and sheets out to the field's outline stuck out along the closed gape as a second line.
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
 * corner round the tip and back along the other side: ordered by their angle seen from well behind the corners,
 * thinned to ~4 mm steps.
 */
function rimLine(geo: THREE.BufferGeometry, cut: Int8Array, F: BeakFrame, back: number, side: 1 | -1): V3[] {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const pts: { p: V3; a: number }[] = []
  for (let i = 0; i < cut.length; i++) {
    if (cut[i] !== side) continue
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const l = toL(F, p)
    if (l[0] < back + 0.01) continue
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
 * floor's middle toward the back, small rose sheets closing only the corners near the hinge (so the V is open to the
 * camera from the side: no dark sail filling it), and a deep rose wall across the throat.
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
    const f = cross(sub(P(b), P(a)), sub(P(c), P(a)))
    if (dot(f, N) >= 0) m.idx.push(a, b, c)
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
  // the roof and the floor: the bill's outline in the gape plane (every third sample: flat sheets need few rows), out
  // to the cut rim itself so no chink into the hollow mandibles opens beside them; the outer ring the bill's yellow
  // (the edges' undersides), the rest rose
  // (the columns closer round the tip, where the outline turns)
  const outline: [number, number][] = []
  for (const [u, z] of side) {
    if (u <= back + 0.002 || u >= tipU - 0.004) continue
    const last = outline[outline.length - 1]
    if (!last || Math.hypot(u - last[0], z - last[1]) > (u > tipU - 0.05 ? 0.007 : 0.016)) outline.push([u, z])
  }
  outline.push([tipU - 0.001, 0])
  const RING = [0.998, 0.93, 0.8, 0.45, 0, -0.45, -0.8, -0.93, -0.998]
  const across = (r: number, c: number): V3 => [outline[c]![0], 0, outline[c]![1] * RING[r]!]
  /** yellow (the edge's underside) a centimetre in from the rim, round the tip too, then rose */
  const ringInk = (r: number, c: number) => {
    const [u, z] = outline[c]!
    const depth = Math.min(z * (1 - Math.abs(RING[r]!)), tipU - u)
    return BILL_INK + (MOUTH_ROSE - BILL_INK) * smooth(0.009, 0.017, depth)
  }
  grid(RING.length, outline.length, across, [0, -1, 0], () => 0, ringInk, (_r, c) => deep(outline[c]![0]))
  grid(RING.length, outline.length, across, [0, 1, 0], () => 1, ringInk, (_r, c) => deep(outline[c]![0]))
  // the tongue: a low rounded pad on the floor, from the throat most of the way to the tip, narrower than the floor
  const tu0 = back + 0.02
  const tu1 = back + 0.62 * len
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
      const endK = Math.sin((Math.PI * Math.min(1, (u - tu0) / (tu1 - tu0) * 1.0 + 0.001)) ** 1)
      const w = halfZ(u) * 0.55 * Math.sqrt(Math.max(0, 1 - ((u - tu1) / (tu1 - tu0)) ** 8)) * (0.6 + 0.4 * Math.min(1, endK * 3))
      const h = 0.012 * Math.sqrt(Math.max(0, 1 - a * a)) * Math.min(1, ((tu1 - u) / (tu1 - tu0)) * 4)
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
/** the share of sampled flaps kept, per bone (BONES order): a sparse fringe on the back and upper flanks (body and
 * wings) and the tail region; none on the neck, head, legs */
const FLAP_KEEP = [0, 0.14, 0, 0, 0, 0, 0.2, 0.2, 0.3, 0, 0, 0, 0, 0, 0]
/** regions that may carry flaps (never the collar, breast, belly underside, bill or feet) */
const FLAP_REGIONS: Region[] = ['back', 'fold', 'flank', 'rump', 'fan', 'white', 'zigzag']

/**
 * The flaps over `geo` (the body, or the left folded wing plate: `wing`), each on its bone: the body's by their skin,
 * the plate's all on the left wing's bone (and mirrored onto the right's). `hidden(p)`: under something (the body under
 * the wing plates, the plate's inside), no flap.
 */
function bodyFlaps(S: Shape, geo: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, hidden: (p: V3) => boolean, wing: boolean, out: Flap[][]) {
  const toward = norm([-1, -0.3, 0])
  const boneOf = (p: V3) => (wing ? BONES.indexOf('wingL') : dominant(weights(p)))
  const flaps = outlineFlaps(
    geo,
    s,
    (p) => {
      const r = regionAt(tiles, p)
      if (!FLAP_REGIONS.includes(r)) return null
      // the upper flanks only (none on the belly), and clear of the breast
      if (p[1] < S.torso.c[1] + 0.02 || p[0] > S.breastX - 0.05 || hidden(p)) return null
      const b = boneOf(p)
      // (only where one bone holds the skin: shared skin stretches under a flap riding one bone)
      if (!wing && weights(p)[b]! < 0.95) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? S.palette[r] : null
    },
    () => toward,
    wing ? 29 : 23,
  )
  const mirror = (a: V3): V3 => [a[0], a[1], -a[2]]
  for (const f of flaps) {
    if (f.n[1] > 0.6) {
      // the top of the back: small and nearly flat, so the outline stays smooth
      f.scale *= 0.7
      f.lift *= 0.5
    }
    const b = boneOf(f.p)
    out[b]!.push(f)
    if (wing) out[b + 1]!.push({ ...f, p: mirror(f.p), n: mirror(f.n), dir: mirror(f.dir), spin: -(f.spin ?? 0), tilt: -(f.tilt ?? 0) })
  }
}

// ── wings ───────────────────────────────────────────────────────────────────
/**
 * Each wing is rigid pieces meshed on their own (a plate sculpted into the body can't open and beat: the gallo's and the
 * tecolote's lesson). Folded, it is the plate on the flank exactly as the body's field shapes it: the shell between the
 * field with the plates and the field without them, cut a hair proud of the flank round its rim and reaching well
 * inside the body, so the standing duck is the same surface as before and the flank under it is whole when it lifts.
 * As it starts to open it gives way to the open wing (the tecolote's swap), a long pointed duck wing drawn in the
 * wing's own frame and split at the wrist. The open frame: the shoulder at the origin, the span along +z (the left
 * wing), the leading edge toward +x, the upper face toward +y; its midsurface lies flat on a plane between two rows of
 * region cells (`openY`), so the upper face and the underwing fall in different cells and take their own colours.
 */
/** the folded plate's shell: how far inside the flank it reaches, and how proud of the flank it must stand to count */
const SHELL_IN = 0.03
const SHELL_EPS = 0.004
/** under a plate standing this proud, the body's paper is the flank's own (see paint: no ghost of the speculum or the
 * fold on the flank when the wing opens; where the flank pokes through the plate's rim it is the colour beside it) */
const UNDER = 0.006
/** the flank under a plate is sunk this much (where the plate stands SINK_AT proud and more), so it never pokes through
 * the plate's thin rim */
const SINK = 0.01
const SINK_AT: [number, number] = [0.004, 0.014]
/** the open wing's mesher cell and its thinning (a flat slab: its faces collapse to a few big triangles, the error
 * half its thickness at the root, which keeps the feathers' scallops; 12k → 7k triangles for all the pieces); the
 * folded plates are thinned like the body */
const WING_H = 0.0065
const WING_SIMPLIFY: SimplifySettings = { error: 0.006, weights: { normal: 1 } }
const PLATE_SIMPLIFY: SimplifySettings = { error: 0.0055, weights: { normal: 3, shade: 2 } }
/**
 * The open wing, along its span z from the root (inside the body) to the pointed tip: the leading edge x (a little
 * forward at the wrist, sweeping back into the tip) and the trailing edge (the secondaries' tips scalloped finely, the
 * long primaries' more deeply: pitch, depth); its half-thickness at the root and the tip, the rims' rounding. About
 * 1.1 per side, a little under the body's length: a duck's long narrow wing.
 */
const OPEN = {
  z: [-0.05, 1.12] as [number, number],
  le: [
    [-0.05, 0.07],
    [0.2, 0.09],
    [0.46, 0.1],
    [0.72, 0.055],
    [0.95, -0.03],
    [1.12, -0.12],
  ] as [number, number][],
  te: [
    [-0.05, -0.17],
    [0.25, -0.195],
    [0.46, -0.198],
    [0.72, -0.178],
    [0.95, -0.145],
    [1.12, -0.125],
  ] as [number, number][],
  sec: { pitch: 0.042, depth: 0.011 },
  prim: { pitch: 0.06, depth: 0.018 },
  th: [0.012, 0.0065] as [number, number],
  rim: 0.006,
}
/** where the hand is hinged (z in the open frame): the wing is cut there */
export const WRIST = 0.46
/** below this much spread the folded plate shows, above it the open wing */
const WING_SWAP = 0.16
/** the open wing's shoulder (the left, rest pose): inside the body under the plate's front top */
const SHOULDER: V3 = [0.12, 0.7, 0.16]
/** opening, the open wing starts this much further out (on the flank, where the plate was) and comes in to the shoulder */
const OPEN_OUT = 0.17
/** the open wing's twist about its span (the leading edge up, so its face, not its edge, shows head-on) */
const WING_TWIST = 1.0
/** opening, the wing first swings down along the flank, face out (to this stroke, rad), then rises and spreads; this
 * share of the opening is the swing */
const DOWN_FLAP = -1.25
const SWING = 0.45
/** folded, the plate also lifts off the flank this much (rad) as the wing starts to open, before the swap */
const FOLD_LIFT = 1.0
/** a hidden piece's bone scale (it shrinks to a point inside the body) */
const HIDDEN = 1e-4

/** the trailing edge's line through the feather tips at z (x) */
const openLe = (z: number) => lerpTable(OPEN.le, z)
const openTe = (z: number) => lerpTable(OPEN.te, z)
/** where across the chord x lies at z (0 the leading edge … 1 the trailing edge) */
const openAcross = (x: number, z: number) => {
  const le = openLe(z)
  return Math.min(1, Math.max(0, (le - x) / (le - openTe(z) || 1)))
}

/** The open wing's outline in the open frame's (x, z): the leading edge out to the pointed tip, then back along the
 * trailing edge, notched between the feathers' round tips (less toward the tip, where the chord runs out). */
function openOutline(): [number, number][] {
  const [z0, z1] = OPEN.z
  const pts: [number, number][] = []
  for (let z = z0; z < z1 - 0.004; z += 0.008) pts.push([openLe(z), z])
  pts.push([(openLe(z1) + openTe(z1)) / 2, z1 + 0.006])
  for (let z = z1 - 0.004; z > z0; z -= 0.003) {
    const f = z < WRIST ? OPEN.sec : OPEN.prim
    const q = (((((z < WRIST ? WRIST : z1) - z) / f.pitch) % 1) + 1) % 1
    const chord = openLe(z) - openTe(z)
    pts.push([openTe(z) + f.depth * Math.min(1, chord / 0.1) * (1 - Math.sqrt(Math.max(0, 1 - (q * 2 - 1) ** 2))), z])
  }
  pts.push([openTe(z0), z0])
  return pts
}

/** The open wing's field (the left) in the open frame, its midsurface on y = `openY`: a slab thinning toward the tip,
 * cut to its outline, with rounded rims. */
function openWingField(openY: number): Field {
  const d2 = outlineSdf(openOutline())
  const [z0, z1] = OPEN.z
  const half = (z: number) => OPEN.th[0] + (OPEN.th[1] - OPEN.th[0]) * Math.min(1, Math.max(0, (z - z0) / (z1 - z0)))
  return (x, y, z) => {
    const b = Math.abs(y - openY) - half(z) + OPEN.rim
    // (far off the slab, its height alone: the outline is the dear part)
    if (b > 0.02) return b
    const a = d2(x, z) + OPEN.rim
    return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - OPEN.rim
  }
}

/**
 * The open wing's colours at a point of the open frame (z ≥ 0): above, the taupe-grey coverts, then a white row, the
 * violet-blue speculum and a white row along the secondaries' tips (a band across the secondaries, the arm only), the
 * primaries dark grey-brown with taupe coverts at their root; under, the underwing white with grey flight feathers.
 */
function openRegion(x: number, y: number, z: number, openY: number): Region {
  const v = openAcross(x, z)
  if (y < openY) return v < 0.45 ? 'white' : 'fan'
  if (z < 0.1) return 'back'
  if (z < WRIST) {
    const fromTe = x - openTe(z)
    if (fromTe < 0.045) return 'white'
    if (fromTe < 0.12) return 'speculum'
    if (fromTe < 0.16) return 'white'
    return 'back'
  }
  return z < WRIST + 0.16 && v < 0.34 ? 'back' : 'fold'
}

/** the folded turn the open wing opens from (the left): its span back along the plate from the shoulder to the
 * primaries' tips over the rump, its upper face out, so its leading edge lies low (the tecolote's) */
const FOLD_Q = (() => {
  const d = norm(sub(SHAPE.wing.tip[1], SHOULDER))
  const up = norm(tangent([0, 0, 1], d))
  const le = cross(up, d)
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...le), new THREE.Vector3(...up), new THREE.Vector3(...d)))
})()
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

/** The wing pieces' bones, in the order their vertices are bound: the folded plates ride the body's wing bones, the
 * open wing and its hand bones of their own (the stage makes them, see wingPose). */
export const WING_BONES = ['wingL', 'wingR', 'openL', 'openR', 'handL', 'handR'] as const

export interface PatoWings {
  /** [plate left, plate right, arm left, arm right, hand left, hand right] merged, bound to WING_BONES: the plates in
   * their rest place, the open wing in its frame (its midsurface on y = openY), the hands too (hinged at WRIST) */
  geo: THREE.BufferGeometry
  tiles: Tiles
  openY: number
}

/**
 * The wings: the folded plates cut from the field with them (`withWings`) and without (`body`), their occlusion as the
 * body's (`shadeField`); the open wing; and their paper on the body's own lattice (so the plates' tiles are the ones
 * they always had): the plates' cells from the nearest part as before, the open wing's in its frame below them.
 * Returns the left plate unthinned too, for its flaps.
 */
function wingPieces(withWings: Field, body: Field, shadeField: Field, parts: Part[], b: { min: V3; max: V3 }, ctx: PaintCtx, simplify: boolean): { wings: PatoWings; plate: THREE.BufferGeometry } {
  const plateField: Field = (x, y, z) => {
    const a = withWings(x, y, z)
    const c = body(x, y, z)
    return Math.max(a, -c - SHELL_IN, a - c + SHELL_EPS, -z)
  }
  const plate = surfaceNets(plateField, [-0.86, 0.4, -MESH_H], [0.36, 0.93, 0.43], MESH_H)
  {
    // occlusion as the body's had it (the plate's inside, hidden under it at rest, a little dim)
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
      for (const [h, k] of AO_STEPS) occ += (k * Math.max(0, h - shadeField(...add(p, n, h)))) / h
      shade[i] = 1 - Math.min(1 - AO_MIN, AO_K * occ)
    }
    plate.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  }
  // the open wing's midsurface on the lattice plane nearest y = 0
  const openY = b.min[1] + Math.round(-b.min[1] / VOX) * VOX
  const open = openWingField(openY)
  const lo: V3 = [-0.24, openY - 0.03, OPEN.z[0] - 0.02]
  const hi: V3 = [0.16, openY + 0.03, OPEN.z[1] + 0.03]
  const arm = surfaceNets((x, y, z) => Math.max(open(x, y, z), z - WRIST), lo, [hi[0], hi[1], WRIST + 0.02], WING_H)
  // (the hand a hair thinner and reaching in under the arm, so no seam opens at the wrist as it flexes)
  const hand = surfaceNets((x, y, z) => Math.max(open(x, y, z) + 0.0015, WRIST - 0.016 - z), [lo[0], lo[1], WRIST - 0.04], hi, WING_H)
  const [plateGeo, armGeo, handGeo] = [
    simplify ? simplifyMesh(plate, PLATE_SIMPLIFY) : plate,
    simplify ? simplifyMesh(arm, WING_SIMPLIFY) : arm,
    simplify ? simplifyMesh(hand, WING_SIMPLIFY) : hand,
  ] as [THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry]
  const geo = mergedPieces([plateGeo, mirrored(plateGeo), armGeo, mirrored(armGeo), handGeo, mirrored(handGeo)])
  // the paper: the body's lattice, reaching out to both wing tips and down to the open wing
  const dk = Math.ceil((OPEN.z[1] + 0.1 + b.min[2]) / VOX)
  const min: V3 = [b.min[0], b.min[1], b.min[2] - dk * VOX]
  const dims: V3 = [Math.ceil((0.4 - min[0]) / VOX) + 1, Math.ceil((0.96 - min[1]) / VOX) + 1, Math.ceil((OPEN.z[1] + 0.1 - min[2]) / VOX) + 1]
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const plates = parts.filter(isWing)
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        let r = -1
        if (p[1] > 0.3) {
          // (the plates' cells as the body painted them, the same cell and jitter)
          if (plates.some((q) => dist3(...p, q.bc) < q.br + 0.08)) r = cellRegion(parts, p, i, j, k - dk, ctx)
        } else if (Math.abs(p[1] - openY) < 0.06) r = REGIONS.indexOf(openRegion(p[0], p[1], Math.abs(p[2]), openY))
        if (r >= 0) data[i + ni * (j + nj * k)] = r
      }
  return { wings: { geo, tiles: { data, min, dims }, openY }, plate }
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Pato {
  /** the whole body, skinned to BONES; it carries `ink`, `inkLine` and `shade` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  /** silhouette flaps per bone (the folded plates' on the wing bones) */
  flaps: Flap[][]
  rig: PatoRig
  /** the bill's tip at rest (for the dabble's reach) */
  billTip: V3
  /** the wing pieces (their own paper: `wings.tiles`) */
  wings: PatoWings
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
  min[2] = Math.max(min[2]!, -0.42)
  max[2] = Math.min(max[2]!, 0.42)
  min[0] = Math.max(min[0]!, -1.1)
  max[0] = Math.min(max[0]!, 1.15)
  max[1] = Math.min(max[1]!, 1.55)
  return { min, max }
}

/**
 * Baked occlusion (the `shade` attribute): the field sampled a few steps out along each vertex's normal; where it is
 * nearer than the step (another surface over this one) the paper darkens: under the wing plates' edges, where the
 * legs meet the belly. [step, weight]; the head and the bill are left out.
 */
const AO_STEPS: [number, number][] = [
  [0.012, 0.5],
  [0.024, 0.3],
  [0.04, 0.2],
]
const AO_K = 0.9
const AO_MIN = 0.5

/** `simplify`: null keeps the mesher's full grid. */
export function buildPato(eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Pato {
  const S: Shape = { ...SHAPE, bill: BILL }
  const F = beakFrame(S)
  const bill = billPart(S, F)
  // the field with the folded plates (the standing duck's surface) and without them (the body under them)
  const partsW = [...bodyParts(S, true), bill]
  const parts = [...bodyParts(S, false), bill]
  const legs = [legPart(S, 1), legPart(S, -1)]
  const plainW = patoField(partsW, legs)
  const plain = patoField(parts, legs)
  const plates = partsW.filter(isWing)
  const nearPlate = (x: number, y: number, z: number) => plates.some((q) => dist3(x, y, z, q.bc) < q.br + 0.06)
  /** how far under the folded plates' surface p lies (0 away from them) */
  const under = (p: V3) => (nearPlate(...p) ? Math.max(0, -plainW(...p)) : 0)
  // the body meshed with the flank sunk a hair under the plates
  const sunk: Field = (x, y, z) => {
    const d = plain(x, y, z)
    return nearPlate(x, y, z) ? d + SINK * smooth(SINK_AT[0], SINK_AT[1], d - plainW(x, y, z)) : d
  }
  const fc = face(S, plainW, eyeScale, F, bill)
  const fW = fc.carve(plainW)
  const f = fc.carve(sunk)
  const allW = [...partsW, ...legs]
  const all = [...parts, ...legs]
  const b = bounds(allW, 0.03)
  const rig = rigFrom(S, F, fc.back)
  // the bill meshed whole, then cut along its gape; the mouth's inside merged in
  const { geo: whole, cut } = splitBeak(surfaceNets(f, b.min, b.max, MESH_H), F, (c) => {
    const l = toL(F, c)
    return fc.onBill(l, bill.dist(...c)) && Math.abs(l[2]) < lerpTable(S.bill.w, l[0] / S.bill.len) + 0.02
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
  // pinned: only the gape's cut rim (both copies) and the mouth's inside; the rest of the bill simplifies like the head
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
      // (the flank under a plate, hidden until the wing lifts, by its own surface; the rest as the standing duck's)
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
  // the gape's line along each lip's own rim: the head's side along the upper's, the jaw's along the lower's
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
  const ctx: PaintCtx = { S, F, billRoot: fc.billRoot }
  const tiles = paint(allW, b.min, dims, ctx, (p) => under(p) > UNDER)
  const { wings, plate } = wingPieces(plainW, plain, fW, allW, b, ctx, simplify !== null)
  // the flaps are scattered over the full meshes, so they sit the same with or without simplification
  const flaps: Flap[][] = BONES.map(() => [])
  bodyFlaps(S, body, tiles, flapSettings, weights, (p) => under(p) > 0.004, false, flaps)
  bodyFlaps(S, plate, wings.tiles, flapSettings, weights, (p) => plain(...p) < 0.002, true, flaps)
  const simple = simplify ? simplifyMesh(body, { ...simplify, weights: { ...simplify.weights, jaw: JAW_WEIGHT } }, lock) : body
  simple.deleteAttribute('jaw')
  return { body: simple, tiles, eyes: fc.eyes, flaps, rig, billTip: toW(F, fc.tipU, 0, 0), wings }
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

export interface PatoPose {
  /** the body's lift (model units), roll (rad, + = leans onto its left), turn about y (rad, + = toward its left) and
   * pitch (rad, + = breast up) */
  bob: number
  roll: number
  yaw: number
  pitch: number
  /** the breath (1 = at rest) */
  breath: number
  /** the neck's two bends (rad, + = back), the head's nod (+ = bill up), turn (+ = toward its left) and tilt (+ =
   * toward its left shoulder) */
  neck: [number, number]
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

const PLANTED: Foot = { dx: 0, dy: 0, dz: 0, curl: 0 }

/** Standing: square on its feet, head level. */
export const FROZEN: PatoPose = {
  bob: 0,
  roll: 0,
  yaw: 0,
  pitch: 0,
  breath: 1,
  neck: [0, 0],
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
    { dx: 0.03, dy: 0, dz: 0, curl: 0 },
    { dx: -0.03, dy: 0, dz: 0, curl: 0 },
  ],
}

/** How much of each motion (1 = as designed, 0 = still) and the rate (× the clip's). */
export interface PatoAmount {
  legs: number
  head: number
  wings: number
  tail: number
  bob: number
  rate: number
}

export const PATO_AMOUNT: PatoAmount = { legs: 1, head: 1, wings: 1, tail: 1, bob: 1, rate: 1 }

/** one full stride (s: a step with each foot), the step's length, how high a foot lifts, how far it swings out, how far
 * its toes droop as it lifts, the share of the stride a foot is planted */
const STRIDE = { t: 0.8, len: 0.15, lift: 0.07, out: 0.035, curl: 0.45, stance: 0.56 }
/** the waddle: the body's roll over the planted foot (rad) and its turn (rad) */
const WADDLE = { roll: 0.12, yaw: 0.06 }

/** A foot through one stride (u 0 … 1): planted and sliding back under the body, then lifted, swung out and forward
 * with its toes drooping, and slapped down flat. */
function strideFoot(u: number, a: number): Foot {
  if (u < STRIDE.stance) return { dx: a * STRIDE.len * (0.5 - u / STRIDE.stance), dy: 0, dz: 0, curl: 0 }
  const v = (u - STRIDE.stance) / (1 - STRIDE.stance)
  const s = Math.sin(Math.PI * v)
  return {
    dx: a * STRIDE.len * (-0.5 + v * v * (3 - 2 * v)),
    dy: a * STRIDE.lift * s ** 0.8,
    dz: a * STRIDE.out * s,
    // the toes droop as the foot lifts and flatten before it lands
    curl: -a * STRIDE.curl * Math.sin(Math.PI * Math.min(1, v * 1.35)) ** 1.5,
  }
}

/**
 * The waddle, on the spot: short quick steps, the planted foot sliding back while the other lifts, swings out and
 * forward and slaps down flat; the body rolls over the planted foot and turns a little with it, dipping as the feet
 * pass; the head bobs forward with each step; the tail wags side to side.
 */
export function walkPose(t: number, headYaw = 0, a: PatoAmount = PATO_AMOUNT): PatoPose {
  const u = ((((t * a.rate) / STRIDE.t) % 1) + 1) % 1
  // the left foot's stance is centred on u = stance / 2, the right's half a stride later
  const ph = 2 * Math.PI * (u - STRIDE.stance / 2)
  const step = (u * 2) % 1
  const thrust = Math.sin(2 * Math.PI * step)
  return {
    ...FROZEN,
    bob: -0.006 - a.bob * 0.012 * (0.5 + 0.5 * Math.cos(4 * Math.PI * (u - 0.03))),
    roll: a.bob * WADDLE.roll * Math.cos(ph),
    yaw: a.bob * WADDLE.yaw * Math.sin(ph),
    pitch: 0.02 + a.bob * 0.015 * Math.sin(4 * Math.PI * u),
    neck: [-a.head * 0.1 * thrust, a.head * 0.04 * thrust],
    nod: a.head * 0.05 * thrust,
    headYaw: headYaw - a.head * 0.5 * WADDLE.yaw * Math.sin(ph),
    // the head stays about level while the body rolls under it
    tilt: -a.bob * 0.6 * WADDLE.roll * Math.cos(ph),
    wing: [a.wings * 0.02 * (1 + Math.sin(4 * Math.PI * u)), a.wings * 0.02 * (1 + Math.sin(4 * Math.PI * u))],
    tail: a.tail * (0.06 + 0.04 * Math.sin(4 * Math.PI * u - 1)),
    wag: a.tail * 0.22 * Math.sin(ph - 0.9),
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

/** Looks round: [yaw, nod, tilt] targets the head turns to and holds (the stage damps toward them). */
const LOOKS: [number, number, number][] = [
  [0, 0, 0],
  [0.4, 0.04, 0],
  [0.35, 0.1, 0.32],
  [-0.1, 0, 0],
  [-0.45, -0.05, -0.1],
  [-0.2, 0.08, -0.3],
  [0.15, -0.06, 0],
]
const LOOK_HOLD = 1.1

/**
 * Standing about: a slow breath, the head looking round (a tilt now and then, one eye to the sky), a quick tail
 * wiggle every few seconds and a wing shuffle (both plates lift and settle, the body shaking).
 */
export function idlePose(t: number, headYaw = 0, a: PatoAmount = PATO_AMOUNT): PatoPose {
  const look = LOOKS[Math.floor(t / LOOK_HOLD) % LOOKS.length]!
  const breath = Math.sin((2 * Math.PI * t) / 2.8)
  const wt = t % 3.7
  const wiggle = smooth(2.9, 3.0, wt) * (1 - smooth(3.35, 3.5, wt))
  const st = t % 7.3
  const shuffle = smooth(5.2, 5.4, st) * (1 - smooth(5.9, 6.3, st))
  const shiver = shuffle * Math.sin(2 * Math.PI * 9 * st)
  return {
    ...FROZEN,
    bob: a.bob * (0.004 * breath + 0.006 * shuffle),
    breath: 1 + a.bob * 0.012 * breath,
    pitch: a.bob * (0.01 * breath + 0.04 * shuffle),
    roll: a.bob * 0.03 * shiver,
    neck: [-0.02 * a.head * breath, 0.02 * a.head * shuffle],
    nod: a.head * look[1],
    headYaw: headYaw + a.head * look[0],
    tilt: a.head * look[2],
    wing: [a.wings * (0.16 * shuffle + 0.05 * shiver), a.wings * (0.16 * shuffle + 0.05 * shiver)],
    tail: a.tail * (0.03 * breath + 0.08 * shuffle),
    wag: a.tail * (0.3 * wiggle * Math.sin(2 * Math.PI * 7 * wt) + 0.12 * shiver),
  }
}

/** one dabble (s) */
export const EAT = 4.8
/** the reach: the body tips forward over its feet, the neck folds down and the bill noses down into the grass */
const DABBLE = { pitch: -0.3, neck: [-0.85, -0.45] as [number, number], nod: 0.55 }
/** how wide the bill opens (rad): the chatter's widest, and the swallow's */
const JAW_OPEN = { chatter: 0.42, swallow: 0.14 }

/**
 * Dabbling: the body tips forward and the head goes down into the grass (–0.7 s), the tail rising; the bill opens
 * and chatters open-shut quickly (a dabbler's sieve, 6 a second, –2.9 s) as the head sweeps a little side to side; the
 * head comes up (–3.5 s) and tips back to swallow, the bill opening a little twice; then it stands a moment.
 */
export function eatPose(t: number, headYaw = 0, a: PatoAmount = PATO_AMOUNT): PatoPose {
  const u = (((t * a.rate) % EAT) + EAT) % EAT
  const down = keyed(
    [
      [0, 0],
      [0.7, 1],
      [2.9, 1],
      [3.5, 0],
    ],
    u,
  )
  const on = smooth(0.6, 0.8, u) * (1 - smooth(2.75, 2.95, u))
  const chatter = on * (0.55 + 0.45 * Math.cos(2 * Math.PI * 6 * (u - 0.8)))
  const sweep = on * Math.sin(2 * Math.PI * 0.9 * (u - 0.8))
  const swOn = smooth(3.5, 3.65, u) * (1 - smooth(4.2, 4.4, u))
  const swallow = swOn * (0.5 - 0.5 * Math.cos(2 * Math.PI * 2.8 * (u - 3.5)))
  const breath = Math.sin((2 * Math.PI * t) / 2.8)
  return {
    ...FROZEN,
    bob: a.bob * (0.003 * breath - 0.01 * down),
    pitch: a.bob * DABBLE.pitch * down,
    neck: [a.head * (DABBLE.neck[0] * down), a.head * (DABBLE.neck[1] * down - 0.12 * swOn)],
    nod: a.head * (DABBLE.nod * down + 0.3 * swOn),
    headYaw: headYaw * (1 - down) + a.head * 0.18 * sweep,
    jaw: a.head * (JAW_OPEN.chatter * chatter + JAW_OPEN.swallow * swallow),
    wing: [a.wings * 0.04 * down, a.wings * 0.04 * down],
    tail: a.tail * (0.2 * down),
    wag: a.tail * 0.12 * on * Math.sin(2 * Math.PI * 3 * u),
    feet: [PLANTED, PLANTED],
  }
}

/** one round of quacks (s) */
export const QUACK = 2.8
/**
 * Quacking: three quick quacks (0.4 s apart): each pumps the head forward, the bill opening wide and snapping shut, the
 * body bobbing and the tail wagging on the beat; then a pause.
 */
export function quackPose(t: number, headYaw = 0, a: PatoAmount = PATO_AMOUNT): PatoPose {
  const u = (((t * a.rate) % QUACK) + QUACK) % QUACK
  let q = 0
  let open = 0
  for (const at of [0.3, 0.72, 1.14]) {
    const x = u - at
    if (x < -0.1 || x > 0.36) continue
    q = Math.max(q, smooth(-0.1, 0.06, x) * (1 - smooth(0.14, 0.34, x)))
    open = Math.max(open, smooth(-0.02, 0.07, x) * (1 - smooth(0.13, 0.24, x)))
  }
  const breath = Math.sin((2 * Math.PI * t) / 2.8)
  return {
    ...FROZEN,
    bob: a.bob * (0.004 * breath - 0.014 * q),
    pitch: a.bob * (0.02 * q),
    breath: 1 + a.bob * 0.03 * q,
    neck: [-a.head * 0.18 * q, a.head * 0.05 * q],
    nod: a.head * 0.16 * q,
    headYaw,
    jaw: a.head * 0.62 * open,
    tail: a.tail * (0.05 + 0.1 * q),
    wag: a.tail * 0.2 * q * Math.sin(2 * Math.PI * 5 * u),
  }
}

/** one wing-flapping display (s) */
export const FLAP = 4.6
/** the display: how far the body tips up (rad, breast up), how high it rises on its toes (the hips, model units; the
 * ankles lift by `ankle` and the toes tilt down to stay on the ground by `toes` rad), the neck stretched up (its two
 * bends, rad) and the head nodded down to keep the bill level */
const DISPLAY = { pitch: 0.56, rise: 0.055, ankle: 0.035, toes: -0.13, neck: [-0.36, -0.1] as [number, number], nod: -0.08 }
/** the beats: the stroke's top (the tips nearly meeting over the back) and bottom (rad), the downstroke's share of a
 * beat (fast; the upstroke slower), one beat (s), how many, from when */
const BEAT = { top: 1.62, bottom: -0.3, down: 0.36, period: 0.44, n: 4, from: 0.8 }

/**
 * Flapping (the drake's wing-flap display): it rises onto its toes, the body tipping up with the breast out and the neck
 * stretched up (–0.5 s), swings both wings out and open to the top of the stroke (–0.8 s), beats them four times (each
 * downstroke fast, the hand lagging up; each upstroke slower, the hand trailing down; the tips nearly meeting over
 * the back at the top) (–2.56 s), folds them back onto the flanks (–3.1 s), wags its tail and shakes its feathers
 * into place as the body settles (–3.8 s), then stands a moment.
 */
export function flapPose(t: number, headYaw = 0, a: PatoAmount = PATO_AMOUNT): PatoPose {
  const u = (((t * a.rate) % FLAP) + FLAP) % FLAP
  const rise = keyed(
    [
      [0, 0],
      [0.5, 1],
      [3.0, 1],
      [3.7, 0],
    ],
    u,
  )
  const open = keyed(
    [
      [0.3, 0],
      [0.78, 1],
      [2.6, 1],
      [3.1, 0],
    ],
    u,
  )
  const end = BEAT.from + BEAT.n * BEAT.period
  // the stroke: up to the top as the wings open, the beats from the top, and from the top down onto the flanks
  let stroke = BEAT.top * smooth(0.3, 0.75, u) * (1 - smooth(end, 3.05, u))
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
      hand = 0.14 * s
      sweep = 0.2 * s
      push = s
    } else {
      const k = (ph - BEAT.down) / (1 - BEAT.down)
      stroke = BEAT.bottom + span * k * k * (3 - 2 * k)
      const s = Math.sin(Math.PI * k)
      hand = -0.5 * s
      sweep = -0.12 * s
    }
  }
  const wagOn = smooth(3.05, 3.15, u) * (1 - smooth(3.6, 3.8, u))
  const shake = smooth(3.0, 3.1, u) * (1 - smooth(3.4, 3.6, u)) * Math.sin(2 * Math.PI * 11 * u)
  const w = a.wings
  const toes: Foot = { dx: 0, dy: a.bob * DISPLAY.ankle * rise, dz: 0, curl: a.bob * DISPLAY.toes * rise }
  return {
    ...FROZEN,
    // up on its toes, lifted a touch more on each downstroke
    bob: a.bob * (DISPLAY.rise * rise + 0.008 * push),
    pitch: a.bob * (DISPLAY.pitch * rise - 0.04 * push),
    roll: a.bob * 0.03 * shake,
    breath: 1 + a.bob * 0.035 * rise,
    neck: [a.head * DISPLAY.neck[0] * rise, a.head * DISPLAY.neck[1] * rise],
    nod: a.head * (DISPLAY.nod * rise + 0.05 * push),
    headYaw: headYaw * (1 - rise),
    wing: [w * 0.06 * shake, w * 0.06 * shake],
    spread: [w * open, w * open],
    flap: [w * stroke, w * stroke],
    hand: [w * hand, w * hand],
    sweep: w * sweep,
    tail: a.tail * (0.12 * rise + 0.06 * push),
    wag: a.tail * (0.35 * wagOn * Math.sin(2 * Math.PI * 7 * u) + 0.1 * shake),
    feet: [
      { ...toes, dx: 0.03 },
      { ...toes, dx: -0.03 },
    ],
  }
}

/** The blinks: every 3–4 s at uneven gaps with the odd double blink, over one BLINK_PERIOD (s, repeating); each closes
 * fast, holds a moment and opens more slowly (the oso's). */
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

/**
 * The wings for a pose: each folded plate (on the body's wing bone) lifted off the flank, and as the wing starts to open
 * lifted further and then swapped for the open wing (`open[side]`, a bone on the body bone at the shoulder). That swings
 * from the folded turn (its span back along the flank) down along the flank, face out (a turn in the flank's plane, so
 * it never cuts through the body), then rises out to the side into its stroke (`flap`), twisted so its face shows
 * head-on, swept (`sweep`), undoing the body's pitch so it stays level as the body tips up; it comes in from the flank
 * to the shoulder and grows out along its span as it goes, and its hand (`hand[side]`, on the open bone at the wrist)
 * flexes. Folding runs the same way back. The right wing mirrors the left (z → −z).
 */
export function wingPose(bones: THREE.Bone[], open: [THREE.Bone, THREE.Bone], hand: [THREE.Bone, THREE.Bone], pose: PatoPose, rig: PatoRig) {
  const bp = rig.pivots[BODY_BONE]!
  for (const side of [0, 1] as const) {
    const s = pose.spread[side]
    const m = side ? -1 : 1
    const shown = s >= WING_SWAP
    const fold = bones[BONES.indexOf(side ? 'wingR' : 'wingL')]!
    // − about x swings the left plate's lower edge out; the right mirrors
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
    if (k === 0) _q.copy(FOLD_Q).slerp(DOWN_Q, e / SWING)
    else {
      _q.setFromAxisAngle(Z_AXIS, WING_TWIST * k)
      _t.setFromAxisAngle(Y_AXIS, pose.sweep * k)
      _q.premultiply(_t)
      _t.setFromAxisAngle(X_AXIS, -(DOWN_FLAP + (pose.flap[side] - DOWN_FLAP) * k))
      _q.premultiply(_t)
      _t.setFromAxisAngle(Z_AXIS, -pose.pitch * k)
      _q.premultiply(_t)
    }
    ob.position.set(SHOULDER[0] - bp[0], SHOULDER[1] - bp[1], m * (SHOULDER[2] + OPEN_OUT * (1 - smooth(SWING, 1, e))))
    ob.quaternion.set(m * _q.x, m * _q.y, _q.z, _q.w)
    ob.scale.set(1, 1, 0.55 + 0.45 * smooth(SWING, 0.9, e))
    _t.setFromAxisAngle(X_AXIS, -pose.hand[side] * k)
    hb.position.set(0, 0, m * WRIST)
    hb.quaternion.set(m * _t.x, m * _t.y, _t.z, _t.w)
  }
}

/** Sets the rig's bones (in BONES order) to a pose (the wings: see wingPose). */
export function applyPose(bones: THREE.Bone[], pose: PatoPose, rig: PatoRig) {
  const [, body, neck1, neck2, head, jaw, , , tail] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  const bp = rig.pivots[BODY_BONE]!
  body.position.set(bp[0], bp[1] + pose.bob, 0)
  body.rotation.set(pose.roll, pose.yaw, pose.pitch, 'YXZ')
  body.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  const back = 1 / pose.breath
  neck1.scale.set(1, back, 1)
  neck1.rotation.set(0, 0, pose.neck[0])
  neck2.rotation.set(0, 0, pose.neck[1])
  head.rotation.set(pose.tilt, pose.headYaw - pose.yaw, pose.nod, 'YZX')
  // − about z drops the lower mandible
  jaw.rotation.set(0, 0, -pose.jaw)
  // the tail reaches back from its pivot: − about z lifts it, about y wags it
  tail.rotation.set(0, pose.wag, -pose.tail)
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
    bones[9 + s]!.position.set(rig.hip[0], hy, z * Math.cos(pose.roll))
    const [a1, a2] = legIK(L1, L2, rig.hip[0], hy, rig.ankle[0] + foot.dx, rig.ankle[1] + foot.dy)
    // swung out (away from the middle) about the hip, the foot turned back level under it
    const out = -side * Math.atan2(foot.dz, hy - rig.ankle[1])
    bones[9 + s]!.rotation.set(out, 0, a1 - thighA)
    bones[11 + s]!.rotation.set(0, 0, a2 - shankA - (a1 - thighA))
    bones[13 + s]!.rotation.set(-out, 0, foot.curl - (a2 - shankA))
  }
}
