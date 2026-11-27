// PROTOTYPE — el ornitorrinco, the piñata platypus, built procedurally once, standing, then posed by bones.
// Two BODIES (`variant`, both kept) and three colourings (`palette`, any on either body, all kept); the echidna that was
// shape C is its own animal now (../equidna):
//   A  the real platypus (Ornithorhynchus anatinus), from the photos (docs/reference/animals/ornitorrinco): a long low
//      body flattened top to bottom, no neck, the soft flat bill ≈ 0.16 of nose-to-tail with a fleshy shield where it
//      meets the face, a broad flat furred paddle tail ≈ 0.25, short sprawling legs with the elbows out, webbed front
//      paddles whose webs run past the claws, clawed hind feet turned back.
//   B  a toy platypus: a round bean body, a big round head with big eyes, a big wide bill turned up in a smile, stubby
//      legs on big paddles, a round flat tail.
//   colours A the real one's (dark brown fur, a fawn belly, a blue-grey-black bill, dark feet), B pastel (caramel, a
//      cream belly, a periwinkle bill, peach feet), C alebrije (cobalt, marigold, fuchsia and turquoise accents, a coral
//      bill): every marking is laid on a part's own axis (the tail's length, the head's back), so any colours fit
//      either body.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): the torso (a tube squashed top to bottom), belly, head,
//             the bill (a flat lens-sectioned spatula in its own frame, the pato's, bent up a little and smiling for B),
//             the tail, the legs and the feet (a palm, claws, web lobes), all blended with smooth-min. Eye sockets in a
//             shallow groove behind the bill and the nostrils are carved in; the bill is meshed whole and cut along its
//             gape (the pato's splitBeak) so it opens.
//             Ornitorrinco space: +x forward (the bill), +y up (the ground is y = 0), +z the animal's left.
//   skin    — 21 bones (root, chest, head, jaw, a 3-bone tail, an upper, lower and foot bone per leg, a web bone per front
//             foot): softmax weights over part groups; the webs on their own bone, so they fold back under the claws on
//             land and spread to paddle.
//   flaps   — tile-sized paper sheets at the silhouette only (../paper/flaps.ts outline mode), very sparse.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type V3, ellipsoid, fieldOf, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (the platypus is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size. */
const MESH_H = 0.0105
/** The body's simplification: about half a mesher cell, the normals weighed 3 (the burro's); the gape's cut rim and the
 * mouth's inside keep the fine mesh (see lock in buildOrnitorrinco). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0055, weights: { normal: 3, ink: 3, shade: 2 } }

export const VARIANTS = ['A', 'B'] as const
export type OrniVariant = (typeof VARIANTS)[number]
export const PALETTE_KEYS = ['A', 'B', 'C'] as const
export type OrniPalette = (typeof PALETTE_KEYS)[number]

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
const dist3 = (x: number, y: number, z: number, c: V3) => Math.hypot(x - c[0], y - c[1], z - c[2])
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

// ── shapes ──────────────────────────────────────────────────────────────────
/**
 * The bill in its own frame (BeakFrame, the pato's): `o` inside the face at the gape's height, `pitch` (rad, − = tip
 * down), `len` from o to the tip; along it (0 … 1 of len) its half-width `w`, its top `top` and its underside `bot` (v,
 * over and under the gape, on the middle line; bot negative); its tip rounded in plan by `tipR`. A lens in section
 * (each mandible ends in a thin edge at the gape), inflated by `round`. `bend`: how far the tip turns up (v at the tip,
 * growing as the square of u: the platypus's slight upturn); `smile`: the gape rises toward the sides by smile × z².
 * `nostril`: how far out (× the half-width) the nostrils sit on the top, `nostrilAt` how far along (0 … 1 of the bare
 * bill). The shield: a soft flange round the bill's root (radii along the bill, up, across).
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
  bend: number
  smile: number
  nostril: number
  nostrilAt: number
  shield: V3
  /** the shield's centre over the gape (v): up, so its lower half never hangs under the chin */
  shieldV: number
}

/** A leg (the left one; z mirrored): shoulder / hip → elbow / knee (out to the side: a sprawl) → wrist / ankle; radii;
 * the foot's heading (rad from +x, turning out), its palm's radii (along, up, across), its claws (count, length,
 * root radius) and its web (each lobe's reach from the palm's front, its half-width; 0 = none). */
interface Leg {
  sh: V3
  el: V3
  wr: V3
  r: [number, number, number]
  yaw: number
  palm: V3
  claws: { n: number; len: number; r: number }
  web: { len: number; w: number }
}

interface Shape {
  /** the torso's spine (chest → rump) and radii (its half-width), squashed top to bottom to `flatY` */
  spine: V3[]
  spineR: number[]
  flatY: number
  belly: { c: V3; r: V3 }
  /** the head: the cranium's centre and radii, its pitch (+ = up); a jowl under the face's front; where the head bone
   * pivots (the back of the head: there's no neck) */
  head: { c: V3; r: V3; pitch: number; jowl: { at: V3; r: V3 } | null; pivot: V3 }
  bill: Bill
  /** the eye: hit from the head's centre + `from` toward `dir` (the left; z mirrored); its scale; the pale groove it sits
   * in (its length along the head and depth; null: none) */
  eye: { from: V3; dir: V3; scale: number; groove: { len: number; h: number; depth: number } | null }
  fore: Leg
  hind: Leg
  /** the tail, straight back from `root` along −x, `len` long: its half-width along it (fraction, half-width), flattened
   * top to bottom to `flatY`, its centre line dropping by `drop` toward the end */
  tail: { root: V3; len: number; prof: [number, number][]; flatY: number; drop: number }
  /** where the chest bone pivots (x): the waddle bends the body there */
  chestX: number
  /** the eat clip: how far the head nods down to the ground, and how wide the jaw opens (rad) */
  reach: { nod: number; jaw: number }
}

/** A: the real platypus. Nose to tail tip ≈ 1.6 (about half the fox's 3 with its tail), its back ≈ 0.29 (the fox's
 * knee), the body ≈ 0.38 across and ≈ 0.26 deep, the bill ≈ 0.25 long and ≈ 0.17 across, the tail ≈ 0.38 long and
 * ≈ 0.25 across. */
const SHAPE_A: Shape = {
  spine: [
    [0.3, 0.155, 0],
    [0.05, 0.16, 0],
    [-0.2, 0.158, 0],
    [-0.4, 0.14, 0],
  ],
  spineR: [0.16, 0.19, 0.185, 0.14],
  flatY: 0.78,
  belly: { c: [-0.02, 0.1, 0], r: [0.38, 0.08, 0.16] },
  head: {
    c: [0.42, 0.165, 0],
    r: [0.15, 0.095, 0.118],
    pitch: 0,
    jowl: { at: [0.06, -0.045, 0], r: [0.1, 0.055, 0.1] },
    pivot: [0.29, 0.165, 0],
  },
  bill: {
    o: [0.54, 0.138, 0],
    pitch: -0.05,
    len: 0.25,
    w: [
      [0, 0.07],
      [0.3, 0.08],
      [0.7, 0.088],
      [1, 0.086],
    ],
    top: [
      [0, 0.038],
      [0.3, 0.026],
      [0.7, 0.02],
      [1, 0.018],
    ],
    bot: [
      [0, -0.03],
      [0.5, -0.019],
      [1, -0.016],
    ],
    tipR: 0.08,
    round: 0.0035,
    dome: 0.032,
    domeLow: 0.028,
    p: 2,
    bend: 0.022,
    smile: 0,
    nostril: 0.18,
    nostrilAt: 0.82,
    shield: [0.02, 0.056, 0.116],
    shieldV: 0.006,
  },
  eye: { from: [0.05, 0.02, 0], dir: [0.3, 0.28, 0.91], scale: 0.42, groove: { len: 0.085, h: 0.024, depth: 0.0065 } },
  fore: {
    sh: [0.24, 0.13, 0.12],
    el: [0.27, 0.085, 0.25],
    wr: [0.3, 0.036, 0.285],
    r: [0.062, 0.043, 0.033],
    yaw: 0.35,
    palm: [0.045, 0.017, 0.04],
    claws: { n: 5, len: 0.06, r: 0.011 },
    web: { len: 0.088, w: 0.022 },
  },
  hind: {
    sh: [-0.26, 0.13, 0.12],
    el: [-0.29, 0.085, 0.24],
    wr: [-0.31, 0.036, 0.27],
    r: [0.066, 0.045, 0.033],
    yaw: 2.05,
    palm: [0.042, 0.016, 0.034],
    claws: { n: 5, len: 0.058, r: 0.01 },
    web: { len: 0.045, w: 0.016 },
  },
  tail: {
    root: [-0.46, 0.135, 0],
    len: 0.38,
    prof: [
      [0, 0.1],
      [0.22, 0.126],
      [0.55, 0.122],
      [0.85, 0.095],
      [1, 0.065],
    ],
    flatY: 0.38,
    drop: 0.045,
  },
  chestX: 0.02,
  reach: { nod: -0.22, jaw: 0.4 },
}

/** B: a toy platypus — a round bean body, a big round head with big eyes, a big wide bill turned up in a smile, stubby
 * legs on big paddles, a round flat tail. Nose to tail ≈ 1.2, its back ≈ 0.43. */
const SHAPE_B: Shape = {
  spine: [
    [0.1, 0.24, 0],
    [-0.12, 0.24, 0],
  ],
  spineR: [0.24, 0.23],
  flatY: 0.9,
  belly: { c: [0, 0.18, 0], r: [0.29, 0.14, 0.2] },
  head: {
    c: [0.36, 0.33, 0],
    r: [0.2, 0.18, 0.19],
    pitch: 0,
    jowl: { at: [0.08, -0.08, 0], r: [0.13, 0.08, 0.15] },
    pivot: [0.2, 0.3, 0],
  },
  bill: {
    o: [0.505, 0.27, 0],
    pitch: 0.02,
    len: 0.24,
    w: [
      [0, 0.09],
      [0.4, 0.104],
      [1, 0.11],
    ],
    top: [
      [0, 0.044],
      [0.4, 0.033],
      [1, 0.028],
    ],
    bot: [
      [0, -0.036],
      [1, -0.024],
    ],
    tipR: 0.1,
    round: 0.0045,
    dome: 0.042,
    domeLow: 0.036,
    p: 2,
    bend: 0.03,
    smile: 1.5,
    nostril: 0.2,
    nostrilAt: 0.8,
    shield: [0.02, 0.05, 0.128],
    shieldV: 0.018,
  },
  eye: { from: [0.06, 0.035, 0], dir: [0.5, 0.2, 0.84], scale: 0.95, groove: { len: 0.09, h: 0.05, depth: 0.006 } },
  fore: {
    sh: [0.17, 0.19, 0.15],
    el: [0.2, 0.12, 0.27],
    wr: [0.23, 0.046, 0.3],
    r: [0.078, 0.062, 0.05],
    yaw: 0.3,
    palm: [0.06, 0.021, 0.056],
    claws: { n: 4, len: 0.06, r: 0.013 },
    web: { len: 0.118, w: 0.032 },
  },
  hind: {
    sh: [-0.17, 0.18, 0.15],
    el: [-0.19, 0.11, 0.26],
    wr: [-0.2, 0.046, 0.28],
    r: [0.08, 0.062, 0.05],
    yaw: 1.95,
    palm: [0.055, 0.02, 0.05],
    claws: { n: 4, len: 0.045, r: 0.012 },
    web: { len: 0.085, w: 0.026 },
  },
  tail: {
    root: [-0.33, 0.2, 0],
    len: 0.28,
    prof: [
      [0, 0.1],
      [0.3, 0.15],
      [0.65, 0.155],
      [0.9, 0.11],
      [1, 0.06],
    ],
    flatY: 0.34,
    drop: 0.07,
  },
  chestX: 0,
  reach: { nod: -0.3, jaw: 0.42 },
}

export const SHAPES: Record<OrniVariant, Shape> = { A: SHAPE_A, B: SHAPE_B }

/** The head frame: head-local (x along the bill, y up, z left) ↔ ornitorrinco space. */
function headFrame(s: Shape) {
  const c = Math.cos(s.head.pitch)
  const sn = Math.sin(s.head.pitch)
  const C = s.head.c
  const hdir = (l: V3): V3 => [l[0] * c - l[1] * sn, l[0] * sn + l[1] * c, l[2]]
  const hat = (l: V3): V3 => add(C, hdir(l))
  const hlocal = (p: V3): V3 => {
    const q = sub(p, C)
    return [q[0] * c + q[1] * sn, -q[0] * sn + q[1] * c, q[2]]
  }
  const axes: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
  return { hdir, hat, hlocal, axes }
}

// ── bill frame ──────────────────────────────────────────────────────────────
/**
 * The bill's own frame: `o` inside the face at the gape's height, `u` along it, `v` square to it on the upper
 * mandible's side, z across. The gape is the surface v = 0, bent up toward the tip (`bend`) and toward the sides
 * (`smile`): the bill is meshed whole, then cut there (splitBeak), the upper mandible on the head and the lower on the
 * jaw.
 */
interface BeakFrame {
  o: V3
  u: V3
  v: V3
  len: number
  bend: number
  smile: number
}
const beakFrame = (B: Bill): BeakFrame => {
  const a = B.pitch
  return { o: B.o, u: [Math.cos(a), Math.sin(a), 0], v: [-Math.sin(a), Math.cos(a), 0], len: B.len, bend: B.bend, smile: B.smile }
}
/** how far the gape surface rises over the frame's plane at (u, z) */
const gapeLift = (F: BeakFrame, u: number, z: number) => F.bend * (Math.max(0, u) / F.len) ** 2 + F.smile * z * z
const toW = (F: BeakFrame, u: number, v: number, z: number): V3 => {
  const vv = v + gapeLift(F, u, z)
  return [F.o[0] + F.u[0] * u + F.v[0] * vv, F.o[1] + F.u[1] * u + F.v[1] * vv, F.o[2] + z]
}
const toL = (F: BeakFrame, p: V3): V3 => {
  const q = sub(p, F.o)
  const u = dot(q, F.u)
  return [u, dot(q, F.v) - gapeLift(F, u, q[2]), q[2]]
}

/** the section's rise from the rim: 0 at the edge (x = 0) to 1 at x = 1, as 1 − (1 − x)^p, running on as a wedge
 * outside the outline (x < 0); and its slope */
const domeOf = (x: number, p: number) => (x >= 1 ? 1 : x <= 0 ? p * x : 1 - (1 - x) ** p)
const domeSlope = (x: number, p: number) => (x >= 1 ? 0 : x <= 0 ? p : p * (1 - x) ** (p - 1))

/** The bill part (the pato's), plus its top's height (v) at (u, z). */
type BillPart = Part & { topAt: (u: number, z: number) => number }

/**
 * The bill: a flat spatula in its frame. In plan its half-width follows `w`, a little wider toward the rounded tip; in
 * profile its top follows `top` and its underside `bot`; in section a lens, each mandible's side curving down to a thin
 * edge at the gape. info: t along it.
 */
function billPart(B: Bill, F: BeakFrame): BillPart {
  const L = B.len
  const back = -0.08
  const cu = L - B.tipR
  const plan = (u: number, zz: number) => {
    const t = Math.min(1, Math.max(0, u / L))
    // (narrowing behind the face, so its root never pokes out of the cheeks)
    const w = lerpTable(B.w, t) * (1 - 0.45 * smooth(0.03, back, u)) - B.round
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
    k: 0.03,
    bc: mul(add(tip, root), 0.5),
    br: (L - back) / 2 + 0.16,
    dist,
    info(x, y, z, out) {
      out.t = toL(F, [x, y, z])[0] / L
      out.a = 0
      out.r = dist(x, y, z)
    },
    topAt: (u, zz) => top(u, -plan(u, zz)) + B.round,
  }
}

/** The shield: a soft flange round the bill's root, as wide as the face, standing a little proud of it. */
function shieldPart(B: Bill, F: BeakFrame): Part {
  return ellipsoid('shield', toW(F, 0.004, B.shieldV, 0), B.shield, 0.012, [F.u, F.v, [0, 0, 1]])
}

// ── legs ────────────────────────────────────────────────────────────────────
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
const legOf = (s: Shape, k: LegKey) => (k[0] === 'F' ? s.fore : s.hind)
const mirror = (p: V3, side: number): V3 => [p[0], p[1], p[2] * side]
/** shoulder → elbow → wrist (a sprawl: the elbow well out to the side) */
const legPts = (s: Shape, k: LegKey): [V3, V3, V3] => {
  const L = legOf(s, k)
  const side = legSide(k)
  return [mirror(L.sh, side), mirror(L.el, side), mirror(L.wr, side)]
}
/** the foot's heading on the ground (unit, horizontal) */
export const footDirOf = (s: Shape, k: LegKey): V3 => {
  const a = legOf(s, k).yaw
  return [Math.cos(a), 0, Math.sin(a) * legSide(k)]
}
/** the palm's centre and its front (where the claws and webs start) */
function palmAt(s: Shape, k: LegKey) {
  const L = legOf(s, k)
  const wr = legPts(s, k)[2]
  const d = footDirOf(s, k)
  const c: V3 = [wr[0] + d[0] * L.palm[0] * 0.45, L.palm[1] * 0.9, wr[2] + d[2] * L.palm[0] * 0.45]
  const front = add(c, d, L.palm[0] * 0.75)
  return { c, front, d }
}

/** a part cut flat on the ground, its edge just rounded */
const onGround = (p: Part): Part => ({ ...p, dist: (x, y, z) => -smin(-p.dist(x, y, z), y, 0.01) })

/** One leg: the limb tube, the palm on the ground, the claws fanned from its front and (front feet, and a little on
 * the hind) the web's lobes between and past them. */
function legParts(s: Shape, k: LegKey): Part[] {
  const L = legOf(s, k)
  const out: Part[] = [tube(`leg${k}`, legPts(s, k), L.r, 0.05)]
  const { c, front, d } = palmAt(s, k)
  const up: V3 = [0, 1, 0]
  const lat = cross(d, up)
  out.push(onGround(ellipsoid(`palm${k}`, c, L.palm, 0.03, [d, up, lat])))
  const fan = (i: number, n: number, spread: number): V3 => {
    const a = n > 1 ? (i / (n - 1) - 0.5) * spread : 0
    return norm(add(mul(d, Math.cos(a)), lat, Math.sin(a)))
  }
  const C = L.claws
  const clawY = L.palm[1] * 1.55
  for (let i = 0; i < C.n; i++) {
    const di = fan(i, C.n, 1.05)
    const len = C.len * (1 - 0.25 * Math.abs(i / Math.max(1, C.n - 1) - 0.5) * 2)
    const root = add(add(front, di, -L.palm[0] * 0.35), [0, clawY - front[1], 0])
    const mid = add(add(front, di, len * 0.55), [0, clawY * 0.75 - front[1], 0])
    const tip = add(add(front, di, len), [0, Math.max(0.011, C.r * 0.75) - front[1], 0])
    out.push(tube(`claw${k}`, [root, mid, tip], [C.r, C.r * 0.75, C.r * 0.42], 0.01))
  }
  if (L.web.len > 0) {
    const n = 5
    for (let i = 0; i < n; i++) {
      const di = fan(i, n, 1.2)
      const li = cross(di, up)
      const reach = L.web.len * (1 - 0.18 * Math.abs(i / (n - 1) - 0.5) * 2)
      const cc: V3 = [front[0] + di[0] * reach * 0.42, 0.0135, front[2] + di[2] * reach * 0.42]
      out.push(ellipsoid(`web${k}`, cc, [reach * 0.62, 0.0125, L.web.w], 0.014, [di, up, li]))
    }
  }
  return out
}

// ── tail ────────────────────────────────────────────────────────────────────
type TailSpec = Shape['tail']
const tailAt = (T: TailSpec, u: number): V3 => [T.root[0] - T.len * u, T.root[1] - T.drop * smooth(0.05, 1, u), 0]

function tailPart(T: TailSpec): Part {
  const n = 14
  const pts: V3[] = []
  const radii: number[] = []
  for (let i = 0; i <= n; i++) {
    const u = i / n
    pts.push(tailAt(T, u))
    radii.push(lerpTable(T.prof, u))
  }
  return squashed(tube('tail', pts, radii, 0.07), T.root, [0, 1, 0], T.flatY)
}

// ── body ────────────────────────────────────────────────────────────────────
function bodyParts(s: Shape): Part[] {
  const H = headFrame(s)
  const parts: Part[] = []
  parts.push(squashed(tube('torso', s.spine, s.spineR, 0), s.spine[1]!, [0, 1, 0], s.flatY))
  parts.push(ellipsoid('belly', s.belly.c, s.belly.r, 0.1))
  parts.push(ellipsoid('cranium', s.head.c, s.head.r, 0.13, H.axes))
  if (s.head.jowl) parts.push(ellipsoid('jowl', H.hat(s.head.jowl.at), s.head.jowl.r, 0.08, H.axes))
  parts.push(shieldPart(s.bill, beakFrame(s.bill)))
  parts.push(tailPart(s.tail))
  for (const k of LEGS) parts.push(...legParts(s, k))
  return parts
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['body', 'belly', 'bill', 'foot', 'web', 'claw', 'tail', 'tailUnder', 'groove', 'acc1', 'acc2', 'acc3'] as const
export type Region = (typeof REGIONS)[number]
/** regions without paper (plain colour): the bill and the claws */
export const BARE_REGIONS: Region[] = ['bill', 'claw']

interface Palette {
  colors: Record<Region, Rgb>
  /** the bill's paler underside (ink: the lower mandible) and its nostrils and gape line */
  under: Rgb
  dark: Rgb
  /** fiesta marks on a platypus body: bands across the tail and a collar behind the head, in the accents */
  fiesta: boolean
}

const PALETTES: Record<OrniPalette, Palette> = {
  // the real platypus: dense dark brown fur, a fawn-grey belly, a blue-grey-black bill with a paler underside, dark feet
  // with lighter webs
  A: {
    fiesta: false,
    under: [0x86, 0x8a, 0x94],
    dark: [0x14, 0x14, 0x18],
    colors: {
      body: [0x4e, 0x36, 0x27],
      belly: [0xb8, 0xa2, 0x86],
      bill: [0x3a, 0x3e, 0x48],
      foot: [0x3c, 0x30, 0x2c],
      web: [0x5e, 0x4e, 0x48],
      claw: [0x2a, 0x24, 0x22],
      tail: [0x58, 0x3e, 0x2c],
      tailUnder: [0x8c, 0x74, 0x5e],
      groove: [0xa8, 0x96, 0x7e],
      acc1: [0xcc, 0xb4, 0x8c],
      acc2: [0xe8, 0xd8, 0xb6],
      acc3: [0xa2, 0x86, 0x62],
    },
  },
  // the toy: caramel with a cream belly, a periwinkle bill, peach feet
  B: {
    fiesta: false,
    under: [0xc8, 0xcc, 0xf4],
    dark: [0x3c, 0x34, 0x6a],
    colors: {
      body: [0xd6, 0x9e, 0x64],
      belly: [0xf8, 0xea, 0xca],
      bill: [0x9c, 0xa6, 0xea],
      foot: [0xf6, 0xb4, 0x96],
      web: [0xfb, 0xcc, 0xb4],
      claw: [0xe8, 0x86, 0x74],
      tail: [0xc8, 0x8e, 0x58],
      tailUnder: [0xf0, 0xd8, 0xb0],
      groove: [0xf8, 0xea, 0xca],
      acc1: [0xf8, 0xea, 0xca],
      acc2: [0xf6, 0xb4, 0x96],
      acc3: [0xae, 0xb6, 0xf0],
    },
  },
  // alebrije: a cobalt body, marigold, fuchsia and turquoise accents (tail bands, collar), a coral bill
  C: {
    fiesta: true,
    under: [0xff, 0xbc, 0xa6],
    dark: [0x2a, 0x10, 0x30],
    colors: {
      body: [0x2a, 0x4a, 0xba],
      belly: [0x4c, 0x76, 0xde],
      bill: [0xff, 0x78, 0x5a],
      foot: [0x1c, 0xb8, 0xb8],
      web: [0x7a, 0xe0, 0xd4],
      claw: [0xff, 0xf0, 0xd2],
      tail: [0x2a, 0x4a, 0xba],
      tailUnder: [0x4c, 0x76, 0xde],
      groove: [0xf4, 0xb6, 0x30],
      acc1: [0xf4, 0xb6, 0x30],
      acc2: [0xee, 0x2a, 0x8a],
      acc3: [0x1c, 0xbd, 0xbd],
    },
  },
}

export const ornitorrincoPaper = (palette: OrniPalette): Paper => ({
  colors: REGIONS.map((r) => PALETTES[palette].colors[r]),
  tileW: TILE_W,
  tileH: TILE_H,
  vox: VOX,
})
export const paletteColor = (palette: OrniPalette, r: Region) => PALETTES[palette].colors[r]

/**
 * The ink: the lower mandible's paler underside, the nostrils' and the closed gape's near-black, then the mouth's
 * inside (dusky, a deep throat, a grey-pink tongue: it grinds, no teeth).
 */
export function inkOf(palette: OrniPalette): Ink {
  const P = PALETTES[palette]
  return [
    { below: UNDER_INK + 0.001, color: P.under },
    { below: 0.006, color: P.dark },
    { below: 0.0, color: [0x6a, 0x36, 0x44] },
    { below: -0.008, color: [0x2a, 0x12, 0x1a] },
    { below: -0.02, color: [0xa8, 0x66, 0x76] },
  ]
}

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

const BODY_PARTS = new Set(['torso', 'belly'])
const HEAD_PARTS = new Set(['cranium', 'jowl', 'shield', 'bill'])
/** two tile rows: each fiesta band */
const BAND = 2 * TILE_H
const ACC: Region[] = ['acc1', 'acc2', 'acc3']

interface PaintCtx {
  s: Shape
  pal: Palette
  groove: (p: V3) => number
  H: ReturnType<typeof headFrame>
  F: BeakFrame
}

/** Band layout. `jit` is ±half a tile per region cell, so edges step; fiesta bands have none (whole rows). */
function regionOf(name: string, jit: number, p: V3, ctx: PaintCtx): Region {
  const { s, pal } = ctx
  const [x, y] = p
  if (name.startsWith('claw')) return 'claw'
  if (name.startsWith('web')) return 'web'
  if (name.startsWith('palm')) return 'foot'
  if (name.startsWith('leg')) {
    // furred to the wrist; the wrist and below bare skin (tiled)
    const L = name[3] === 'F' ? s.fore : s.hind
    return y < L.wr[1] + L.r[2] * 0.6 + jit * 0.3 ? 'foot' : 'body'
  }
  if (name === 'tail') {
    const T = s.tail
    const u = (T.root[0] - x) / T.len
    // fiesta: three bands across the tail on its own length (accents in order, a body-coloured row between)
    if (pal.fiesta && u > 0.18) {
      const k = Math.floor(((u - 0.18) * T.len) / (BAND * 1.5))
      if (k % 2 === 0 && k < 6) return ACC[(k / 2) % 3]!
    }
    return y + jit * 0.3 < tailAt(T, Math.min(1, Math.max(0, u)))[1] - 0.004 ? 'tailUnder' : 'tail'
  }
  if (HEAD_PARTS.has(name)) {
    const l0 = ctx.H.hlocal(p)
    // (the bill's root runs on back into the face: fur there)
    if (name === 'bill' && toL(ctx.F, p)[0] < -0.004) return l0[1] + jit * 0.5 < -s.head.r[1] * 0.45 ? 'belly' : 'body'
    if (name === 'bill' || name === 'shield') return 'bill'
    if (ctx.groove(p) < 0) return 'groove'
    // a pale chin and throat
    const l = ctx.H.hlocal(p)
    if (l[1] + jit * 0.5 < -s.head.r[1] * 0.45) return 'belly'
    // fiesta: a collar round the back of the head, on the head's own length (whole rows, no jitter)
    if (pal.fiesta) {
      const back = -s.head.r[0] * 0.55
      if (l[0] < back && l[0] > back - BAND) return 'acc2'
      if (l[0] <= back - BAND && l[0] > back - 2 * BAND) return 'acc1'
    }
    return 'body'
  }
  if (BODY_PARTS.has(name)) {
    const cy = s.spine[1]![1]
    const half = s.spineR[1]! * s.flatY
    if (y + jit < cy - half * 0.42) return 'belly'
    if (pal.fiesta) {
      const l = ctx.H.hlocal(p)
      const back = -s.head.r[0] * 0.55
      if (l[0] < back && l[0] > back - BAND) return 'acc2'
      if (l[0] <= back - BAND && l[0] > back - 2 * BAND) return 'acc1'
    }
    return 'body'
  }
  return 'body'
}

function paint(parts: Part[], min: V3, dims: V3, ctx: PaintCtx): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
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
        const jit = (hash(i, j, k, 1) - 0.5) * TILE_H
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(part.name, jit, p, ctx))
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
/** root · chest · head · jaw · tail (3) · upper legs · lower legs · feet · front webs */
export const BONES = [
  'root',
  'chest',
  'head',
  'jaw',
  'tail0',
  'tail1',
  'tail2',
  'upFL',
  'upFR',
  'upBL',
  'upBR',
  'lowFL',
  'lowFR',
  'lowBL',
  'lowBR',
  'footFL',
  'footFR',
  'footBL',
  'footBR',
  'webFL',
  'webFR',
] as const
export const CHEST_BONE = 1
export const HEAD_BONE = 2
export const JAW_BONE = 3
export const TAIL_BONE = 4
export const TAIL_N = 3
export const UP_BONE = 7
export const LOW_BONE = 11
export const FOOT_BONE = 15
export const WEB_BONE = 19
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 0, 4, 5, 1, 1, 0, 0, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]

/** Rest pivots and what a pose needs (plain data: it is baked). */
export interface OrniRig {
  pivots: V3[]
  /** each foot's heading (FL, FR, BL, BR): the toes lift about the axis square to it */
  footDir: V3[]
  /** the water's height for the swim (the back and the head just out of it, afloat: see SWIM_RISE) */
  water: number
  /** the body's length (for the stage's shadow) and its middle */
  len: number
  cx: number
}

/** where the bill's jaw hinges, in the bill's frame: just behind and a hair under the gape's corners (`back`) */
const JAW_HINGE_L: [number, number] = [-0.02, -0.006]

function rigOf(s: Shape, jawPivot: V3): OrniRig {
  const T = s.tail
  const pivots: V3[] = [
    [0, 0, 0],
    [s.chestX, s.spine[1]![1], 0],
    s.head.pivot,
    jawPivot,
    ...[0, 1, 2].map((i) => tailAt(T, i / TAIL_N)),
    ...LEGS.map((k) => legPts(s, k)[0]),
    ...LEGS.map((k) => legPts(s, k)[1]),
    ...LEGS.map((k) => legPts(s, k)[2]),
    palmAt(s, 'FL').c,
    palmAt(s, 'FR').c,
  ]
  const back = s.spine.reduce((m, p, i) => Math.max(m, p[1] + s.spineR[i]! * s.flatY), 0)
  const nose = s.bill.o[0] + s.bill.len
  const tailEnd = T.root[0] - T.len
  return { pivots, footDir: LEGS.map((k) => footDirOf(s, k)), water: back * 0.45 + SWIM_RISE, len: nose - tailEnd, cx: (nose + tailEnd) / 2 }
}

/** skinning groups: body, head, tail, each leg's tube, each foot (palm + claws), each front web */
const GROUPS = 13
const groupOf = (name: string): number | undefined => {
  if (BODY_PARTS.has(name)) return 0
  if (HEAD_PARTS.has(name)) return 1
  if (name === 'tail') return 2
  const k = name.slice(-2) as LegKey
  const li = LEGS.indexOf(k)
  if (li < 0) return undefined
  if (name.startsWith('leg')) return 3 + li
  if (name.startsWith('palm') || name.startsWith('claw')) return 7 + li
  if (name.startsWith('web')) return li < 2 ? 11 + li : 7 + li
  return undefined
}
const SKIN_TAU = 0.03
/** the tail's bones hand over across this much either side of each joint */
const TAIL_BLEND = 0.04

/** distance from p to the segment a–b */
const segDist = (p: V3, a: V3, b: V3) => {
  const ab = sub(b, a)
  const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
  return Math.hypot(...sub(p, add(a, ab, k)))
}

/**
 * Bone weights for a rest-pose point: per group, the distance to its nearest part, softmaxed (τ = SKIN_TAU); only the
 * nearest leg counts (no webs between them); the body splits between root and chest across the chest's pivot, the tail
 * along its own length, each leg tube between its upper and lower bone by which segment it is nearer; the jaw takes
 * the head's weight under the gape (`jawShare`, or the vertex's own share `jaw` when given).
 */
function skinner(s: Shape, rig: OrniRig, parts: Part[], jawShare: (p: V3) => number) {
  const named = parts.map((q) => ({ q, g: groupOf(q.name) }))
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const T = s.tail
  const seg = T.len / TAIL_N
  const legD = (i: number) => Math.min(d[3 + i]!, d[7 + i]!, i < 2 ? d[11 + i]! : Infinity)
  const pts = LEGS.map((k) => legPts(s, k))
  return (p: V3, jaw: number): Float64Array => {
    d.fill(Infinity)
    for (const { q, g } of named) {
      if (g === undefined) continue
      if (dist3(...p, q.bc) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    let leg = 0
    for (let i = 1; i < 4; i++) if (legD(i) < legD(leg)) leg = i
    for (let i = 0; i < 4; i++)
      if (i !== leg) {
        d[3 + i] = Infinity
        d[7 + i] = Infinity
        if (i < 2) d[11 + i] = Infinity
      }
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    const body = e[0]! / sum
    const ch = smooth(s.chestX - 0.14, s.chestX + 0.14, p[0])
    w[0] = body * (1 - ch)
    w[CHEST_BONE] = body * ch
    const head = e[1]! / sum
    const j = head > 1e-4 ? (Number.isNaN(jaw) ? jawShare(p) : jaw) : 0
    w[HEAD_BONE] = head * (1 - j)
    w[JAW_BONE] = head * j
    const tw = e[2]! / sum
    if (tw > 1e-6) {
      const along = T.root[0] - p[0]
      let prev = smooth(-TAIL_BLEND, TAIL_BLEND, along)
      w[0] = w[0]! + tw * (1 - prev)
      for (let i = 0; i < TAIL_N; i++) {
        const next = i + 1 < TAIL_N ? smooth(seg * (i + 1) - TAIL_BLEND, seg * (i + 1) + TAIL_BLEND, along) : 0
        w[TAIL_BONE + i] = tw * (prev - next)
        prev = next
      }
    }
    for (let i = 0; i < 4; i++) {
      const lw = e[3 + i]! / sum
      if (lw > 1e-6) {
        const [a, b, c] = pts[i]!
        const low = smooth(-0.015, 0.015, segDist(p, a, b) - segDist(p, b, c))
        w[UP_BONE + i] = lw * (1 - low)
        w[LOW_BONE + i] = lw * low
      }
      w[FOOT_BONE + i] = e[7 + i]! / sum
      if (i < 2) w[WEB_BONE + i] = e[11 + i]! / sum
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
      wt[v * 4 + j] = w[order[j]!]! / (s || 1)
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
/** how deep the eye sits in its socket, and the socket's sphere centre out from the surface (× eye scale) */
const EYE_SINK = 0.03
const SOCKET_OUT = 0.035
/** the lower mandible's ink (its paler underside) */
const UNDER_INK = 0.0075
/** the nostrils' and gape line's dark band sits under this */
const DARK_INK = 0.006
/** the mouth's inside (see inkOf) */
const MOUTH_DEEP = -0.012
const MOUTH_ROSE = -0.004
const MOUTH_TONGUE = -0.03
/** the closed gape's line: added to the distance from it, so the dark band is a hairline */
const LINE_W = 0.0042
/** a nostril's radii: along the bill, and across */
const NOSTRIL: [number, number] = [0.017, 0.0095]

interface Face {
  eyes: EyeSpec[]
  carve: (f: Field) => Field
  jawShare: (p: V3) => number
  inkAt: (p: V3) => number
  /** where the silhouette flaps keep off (the mouth) */
  inMouth: (p: V3) => boolean
  /** the eye groove's signed distance (< 0 inside it), for its pale paint */
  groove: (p: V3) => number
  /** pinned when simplifying */
  keep: (p: V3) => boolean
}

/** The groove: a shallow furrow along the head's side through the eye, from just behind it to the shield. */
function grooveOf(s: Shape, f: Field): { carveG: (d: number, x: number, y: number, z: number) => number; groove: (p: V3) => number } {
  const H = headFrame(s)
  const G = s.eye.groove
  if (!G) return { carveG: (d) => d, groove: () => Infinity }
  const gs = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, add(s.head.c, s.eye.from), [s.eye.dir[0], s.eye.dir[1], s.eye.dir[2] * side])
    const a1 = norm(tangent(H.hdir([1, 0, 0]), n))
    const a3 = cross(a1, n)
    const c = add(add(p, a1, G.len * 0.3), n, G.h - G.depth)
    return ellipsoid('groove', c, [G.len, G.h, G.h * 1.15], 0, [a1, n, a3])
  })
  return {
    carveG: (d, x, y, z) => {
      for (const g of gs) if (dist3(x, y, z, g.bc) < g.br + 0.02) d = -smin(-d, g.dist(x, y, z), 0.008)
      return d
    },
    groove: (p: V3) => Math.min(...gs.map((g) => g.dist(...p) - 0.022)),
  }
}

function eyesOn(s: Shape, f: Field): EyeSpec[] {
  const H = headFrame(s)
  const S = s.eye.scale
  return [1, -1].map((side) => {
    const { p, n } = hitSurface(f, add(s.head.c, s.eye.from), [s.eye.dir[0], s.eye.dir[1], s.eye.dir[2] * side])
    return { p: add(p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: H.hdir([1, 0, 0]) }
  })
}

/** The bill's outline in its gape (on the plain field `f`): per u from the gape's corners forward, the half-width
 * there; where the corners are (`back`: where the gape leaves the face), and the u where it ends. (The pato's.) */
function billOutline(B: Bill, f: Field, F: BeakFrame): { back: number; tipU: number } {
  const zOut = lerpTable(B.w, 0) * 1.35
  let back = 0
  while (back < B.len * 0.6 && f(...toW(F, back, 0, zOut)) < 0) back += 0.0005
  let tipU = B.len * 0.8
  while (f(...toW(F, tipU, 0, 0)) < 0 && tipU < 2 * B.len) tipU += 0.0005
  return { back, tipU }
}

/** The bill's face: eyes in the groove, nostrils carved and inked near the tip, the underside's ink, the gape's
 * jaw share and its line (drawn along the meshed cut rim, see rimLine). */
function billFace(s: Shape, B: Bill, F: BeakFrame, bill: BillPart, plain: Field) {
  const { carveG, groove } = grooveOf(s, plain)
  const fg: Field = (x, y, z) => carveG(plain(x, y, z), x, y, z)
  const eyes = eyesOn(s, fg)
  const S = s.eye.scale
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * S), r: 0.078 * S }))
  const { back, tipU } = billOutline(B, plain, F)
  const billMid = toW(F, B.len * 0.5, 0, 0)
  const onBill = (l: V3, d: number) => l[0] >= back && l[0] < tipU + 0.01 && d < 0.008
  // the nostrils: two small ovals close together on the top near the tip, inked (a carve finer than the mesher's cell
  // only tore the top)
  const nU = back + B.nostrilAt * (tipU - back)
  const nZ = lerpTable(B.w, nU / B.len) * B.nostril
    const nostrilE = (l: V3) => Math.hypot((l[0] - nU) / NOSTRIL[0], (Math.abs(l[2]) - nZ) / NOSTRIL[1]) - 1
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      let d = carveG(base(x, y, z), x, y, z)
      for (const sk of sockets) if (dist3(x, y, z, sk.c) < sk.r + 0.03) d = -smin(-d, dist3(x, y, z, sk.c) - sk.r, 0.02)
      return d
    }
  /** the jaw's share: all of the head under the gape on the bill (a clean step: the mesh is cut there), a ramp round it
   * on the bill's own fillet, none behind the hinge */
  const jawShare = (p: V3) => {
    if (dist3(...p, billMid) > B.len * 0.75 + 0.1) return 0
    const l = toL(F, p)
    const d = bill.dist(...p)
    const below = onBill(l, d) ? (l[1] < 0 ? 1 : 0) : smooth(0.006, -0.014, l[1])
    return below * smooth(back + JAW_HINGE_L[0] + 0.004, back + 0.012, l[0]) * smooth(0.016, 0.006, d)
  }
  const inkAt = (p: V3) => {
    const d = bill.dist(...p)
    if (d > 0.012) return 1
    const l = toL(F, p)
    if (l[0] < back) return 1
    // the underside of the lower mandible paler; the nostrils dark (rising evenly through their edge)
    let ink = l[1] < -0.002 ? UNDER_INK : 1
    // (a step at the oval's edge: a ramp through it crossed the underside's band and drew a pale ring round each)
    if (l[1] > 0 && nostrilE(l) < 0) ink = Math.min(ink, DARK_INK - 0.0015 + 0.0015 * nostrilE(l))
    return Math.max(0.0045, ink)
  }
  const lineC = toW(F, (back + tipU) / 2, 0, 0)
  const lineR = (tipU - back) / 2 + 0.08
  const lineAtOf =
    (line: V3[]) =>
    (p: V3): [number, number, number, number] => {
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
        const fade = smooth(back + 0.03, back + 0.012, toL(F, q)[0])
        best = [off[0], off[1], off[2], LINE_W + 0.006 * fade]
      }
      return best
    }
  const face: Face = {
    eyes,
    carve,
    jawShare,
    inkAt,
    inMouth: (p) => dist3(...p, billMid) < B.len * 0.7 && bill.dist(...p) < 0.02,
    groove,
    keep: (p) => {
      if (bill.dist(...p) > 0.012) return false
      const l = toL(F, p)
      return l[1] > 0 && nostrilE(l) < 1.4
    },
  }
  return { face, back, tipU, onBill, lineAtOf }
}

// ── the bill's cut and mouth (the pato's) ───────────────────────────────────
/** The meshed gape's rim in plan (its upper copies): per 4 mm of u from `back`, the rim's half-width, and its tip. */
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

/** The meshed gape's rim as a polyline (upper copies `cut` = +1, or the lower's, −1), corner round the tip to corner. */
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
 * Cuts the mesh along the bill's gape (v = 0 of its frame): every triangle of the bill crossing it (`inBill`) is split
 * there, and each cut edge's new vertex doubled, one copy for each side. Returns the new geometry and each vertex's side
 * of the cut (+1 the upper copy, −1 the lower, 0 elsewhere). (The tecolote's and the pato's.)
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

interface MouthPiece {
  pos: number[]
  nrm: number[]
  idx: number[]
  jaw: number[]
  ink: number[]
}

/**
 * The mouth's inside, hidden in the shut bill and showing only as it opens: the roof (on the head) and the floor (on
 * the jaw) over the bill's outline, a low grey-pink tongue on the floor's middle toward the back, small dusky sheets
 * closing only the corners near the hinge (the V stays open to the camera from the side: no wall filling it), and a
 * deep wall across the throat. No teeth: a platypus grinds with horny pads.
 */
function mouthParts(F: BeakFrame, side: [number, number][], back: number, tipU: number, f: Field): MouthPiece {
  const m: MouthPiece = { pos: [], nrm: [], idx: [], jaw: [], ink: [] }
  let tuck = false
  const vert = (l: V3, n: V3, jaw: number, ink: number) => {
    if (tuck) for (let i = 0; i < 30 && Math.abs(l[2]) > 0.004 && f(...toW(F, l[0], l[1], l[2])) > -0.003; i++) l = [l[0], l[1], l[2] * 0.97]
    m.pos.push(...toW(F, l[0], l[1], l[2]))
    m.nrm.push(...norm([F.u[0] * n[0] + F.v[0] * n[1], F.u[1] * n[0] + F.v[1] * n[1], n[2]]))
    m.jaw.push(jaw)
    m.ink.push(ink)
    return m.jaw.length - 1
  }
  const tri = (a: number, b: number, c: number) => {
    const P = (i: number): V3 => [m.pos[i * 3]!, m.pos[i * 3 + 1]!, m.pos[i * 3 + 2]!]
    const N: V3 = [m.nrm[a * 3]!, m.nrm[a * 3 + 1]!, m.nrm[a * 3 + 2]!]
    const fn = cross(sub(P(b), P(a)), sub(P(c), P(a)))
    if (dot(fn, N) >= 0) m.idx.push(a, b, c)
    else m.idx.push(a, c, b)
  }
  const grid = (rows: number, cols: number, at: (r: number, c: number) => V3, n: V3 | ((r: number, c: number) => V3), jaw: (r: number, c: number) => number, ink: (r: number, c: number) => number) => {
    const base = m.jaw.length
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) vert(at(r, c), typeof n === 'function' ? n(r, c) : n, jaw(r, c), ink(r, c))
    for (let r = 0; r < rows - 1; r++)
      for (let c = 0; c < cols - 1; c++) {
        const a = base + r * cols + c
        tri(a, a + cols, a + 1)
        tri(a + 1, a + cols, a + cols + 1)
      }
  }
  const len = tipU - back
  const outline: [number, number][] = []
  for (const [u, z] of side) {
    if (u <= back + 0.002 || u >= tipU - 0.004) continue
    const last = outline[outline.length - 1]
    if (!last || Math.hypot(u - last[0], z - last[1]) > (u > tipU - 0.05 ? 0.007 : 0.016)) outline.push([u, z])
  }
  outline.push([tipU - 0.001, 0])
  const RING = [0.998, 0.93, 0.8, 0.45, 0, -0.45, -0.8, -0.93, -0.998]
  const across = (r: number, c: number): V3 => [outline[c]![0], 0, outline[c]![1] * RING[r]!]
  /** the bill's underside colour a centimetre in from the rim, then dusky */
  const ringInk = (r: number, c: number) => {
    const [u, z] = outline[c]!
    const depth = Math.min(z * (1 - Math.abs(RING[r]!)), tipU - u)
    return UNDER_INK + (MOUTH_ROSE - UNDER_INK) * smooth(0.009, 0.017, depth)
  }
  grid(RING.length, outline.length, across, [0, -1, 0], () => 0, ringInk)
  grid(RING.length, outline.length, across, [0, 1, 0], () => 1, ringInk)
  const halfZ = (u: number) => {
    const i = side.findIndex(([su]) => su >= u)
    return i < 0 ? side[side.length - 1]![1] : side[i]![1]
  }
  // the tongue: a low pad on the floor toward the back
  const tu0 = back + 0.02
  const tu1 = back + 0.5 * len
  const TR = 7
  const TC = 9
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
  )
  const rows = 7
  const cols = 7
  const u0 = back - 0.004
  tuck = true
  const uEnd = back + 0.2 * len
  const sideZ = (u: number) => {
    const i = side.findIndex(([su]) => su >= u)
    if (i <= 0) return side[Math.max(0, i)]?.[1] ?? 0
    const [ua, za] = side[i - 1]!
    const [ub, zb] = side[i]!
    return za + ((zb - za) * (u - ua)) / (ub - ua || 1)
  }
  for (const sgn of [1, -1])
    grid(
      rows,
      cols,
      (r, c) => {
        const k = Math.abs(1 - (2 * r) / (rows - 1))
        const ue = u0 + (uEnd - u0) * (0.35 + 0.65 * k ** 1.5)
        const u = u0 + ((ue - u0) * c) / (cols - 1)
        return [u, 0.003 * (1 - (2 * r) / (rows - 1)), sgn * sideZ(u) * 0.93]
      },
      [0, 0, sgn],
      (r) => r / (rows - 1),
      () => MOUTH_DEEP,
    )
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
const NO_FLAPS = new Set<Region>(['bill', 'claw', 'web', 'foot', 'groove', 'belly'])

/** the share of sampled flaps kept per bone: very sparse on the body and tail edge, none on the head, jaw, legs and feet */
const FLAP_KEEP = BONES.map((b) => (b === 'root' || b === 'chest' ? 0.05 : b.startsWith('tail') ? 0.1 : b.startsWith('up') ? 0.03 : 0))

function bodyFlaps(
  pal: Palette,
  body: THREE.BufferGeometry,
  tiles: Tiles,
  settings: OutlineFlapSettings,
  weights: (p: V3) => Float64Array,
  avoid: { p: V3; r: number }[],
  inMouth: (p: V3) => boolean,
): Flap[][] {
  const flaps = outlineFlaps(
    body,
    settings,
    (p) => {
      if (avoid.some((a) => dist3(...p, a.p) < a.r) || inMouth(p)) return null
      const r = regionAt(tiles, p)
      if (NO_FLAPS.has(r)) return null
      const b = dominant(weights(p))
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? pal.colors[r] : null
    },
    (p) => {
      const b = dominant(weights(p))
      return b >= TAIL_BONE && b < TAIL_BONE + TAIL_N ? [-1, 0, 0] : norm([-1, -0.3, 0])
    },
    29,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    if (f.n[1] < -0.4) continue
    if (f.n[1] > 0.6) {
      f.scale *= 0.65
      f.lift *= 0.5
    }
    out[b]!.push(f)
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Ornitorrinco {
  variant: OrniVariant
  palette: OrniPalette
  /** the whole body, skinned to BONES; `ink`, `inkLine` and `shade` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  eyeScale: number
  flaps: Flap[][]
  rig: OrniRig
  reach: Shape['reach']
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
  return { min, max }
}

/** `variant`: the body (A, B); `palette`: its colours (A, B, C). `simplify`: null keeps the mesher's full grid. */
export function buildOrnitorrinco(
  variant: OrniVariant,
  palette: OrniPalette,
  flapSettings: OutlineFlapSettings,
  simplify: SimplifySettings | null,
): Ornitorrinco {
  const s = SHAPES[variant] ?? SHAPE_A
  const pal = PALETTES[palette] ?? PALETTES.A
  const B = s.bill
  const F = beakFrame(B)
  const bill = billPart(B, F)
  const parts = [...bodyParts(s), bill]
  const plain = fieldOf(parts)
  const H = headFrame(s)
  const bf = billFace(s, B, F, bill, plain)
  const fc = bf.face
  const f = fc.carve(plain)
  const b = bounds(parts, 0.03)
  // the bill meshed whole, then cut along its gape; the mouth's inside merged in
  const sp = splitBeak(surfaceNets(f, b.min, b.max, MESH_H), F, (c) => {
    const l = toL(F, c)
    return bf.onBill(l, bill.dist(...c)) && Math.abs(l[2]) < lerpTable(B.w, l[0] / B.len) + 0.02
  })
  const cut = sp.cut
  const rim = rimSide(sp.geo, cut, F, bf.back)
  const mouth = mouthParts(F, rim.side, bf.back, rim.tipU, f)
  const geo = withMouth(sp.geo, mouth)
  const jawPivot = toW(F, bf.back + JAW_HINGE_L[0], JAW_HINGE_L[1], 0)
  const rig = rigOf(s, jawPivot)
  const nCut = cut.length
  const jawOf = new Float32Array(geo.attributes.position!.count).fill(NaN)
  cut.forEach((c, i) => c && (jawOf[i] = c > 0 ? 0 : 1))
  mouth.jaw.forEach((j, i) => (jawOf[nCut + i] = j))
  const skin = skinner(s, rig, parts, fc.jawShare)
  const weights = (p: V3) => skin(p, NaN)
  const weightsOf = (i: number, p: V3) => skin(p, jawOf[i]!)
  const pos = geo.attributes.position as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count).fill(1)
  const jawW = new Float32Array(pos.count)
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const mi = i - nCut
    const mouthIn = mi >= 0
    ink[i] = mouthIn ? mouth.ink[mi]! : cut[i]! < 0 ? Math.min(UNDER_INK, fc.inkAt(p)) : fc.inkAt(p)
    const w = weightsOf(i, p)
    jawW[i] = w[JAW_BONE]! / Math.max(1e-6, w[HEAD_BONE]! + w[JAW_BONE]!)
    lock[i] = mouthIn || cut[i] !== 0 || fc.keep(p) ? 1 : 0
    inkLine.set([0.1, 0, 0, 0], i * 4)
  }
  // the lower mandible's own vertices (not just the cut copies) carry the paler underside: by their jaw share
  for (let i = 0; i < nCut; i++) if (jawW[i]! > 0.5 && ink[i]! >= 1) ink[i] = bill.dist(pos.getX(i), pos.getY(i), pos.getZ(i)) < 0.012 ? UNDER_INK : ink[i]!
  geo.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  geo.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  addSkin(geo, weightsOf)
  // the gape's line along each lip's own rim: the head's side along the upper's, the jaw's along the lower's
  const upper = bf.lineAtOf(rimLine(geo, cut, F, bf.back, 1))
  const lower = bf.lineAtOf(rimLine(geo, cut, F, bf.back, -1))
  for (let i = 0; i < nCut; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    inkLine.set((jawW[i]! > 0.5 ? lower : upper)(p), i * 4)
  }
  geo.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  geo.setAttribute('jaw', new THREE.BufferAttribute(jawW, 1))
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(parts, b.min, dims, { s, pal, groove: fc.groove, H, F })
  const avoid = fc.eyes.map((e) => ({ p: e.p, r: 0.1 * s.eye.scale + 0.03 }))
  const flaps = bodyFlaps(pal, geo, tiles, flapSettings, weights, avoid, fc.inMouth)
  const simple = simplify ? simplifyMesh(geo, { ...simplify, weights: { ...simplify.weights, jaw: 1 } }, lock) : geo
  simple.deleteAttribute('jaw')
  return { variant, palette, body: simple, tiles, eyes: fc.eyes, eyeScale: s.eye.scale, flaps, rig, reach: s.reach }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface OrniPose {
  /** whole-body bob and rise (model units), breath (a tiny swell); the root's yaw, roll and pitch (rad) */
  bob: number
  breath: number
  yaw: number
  roll: number
  pitch: number
  /** the chest's turn against the root (the waddle's bend) */
  chestYaw: number
  /** the head: turn (+ = toward the animal's left), nod (+ = up), roll */
  headYaw: number
  nod: number
  headRoll: number
  /** the jaw (rad, + = the lower bill drops) and its sideways grind */
  jaw: number
  grind: number
  /** the tail: turn (+ = toward the left), lift (+ = up), a side wave and its phase */
  tailYaw: number
  tailLift: number
  tailWave: number
  tailPhase: number
  /** per leg FL, FR, BL, BR: swing (+ = foot forward, about the vertical: a sprawler's stride), lift (+ = foot up and
   * out, about the leg's length), elbow (+ = foot tucked down and in), toes (+ = up) */
  swing: [number, number, number, number]
  lift: [number, number, number, number]
  elbow: [number, number, number, number]
  toes: [number, number, number, number]
  /** each front web: 0 spread (swimming) … 1 folded back under the claws (on land) */
  web: [number, number]
}

/** A clean standing pose: square on its legs, the webs spread (the signature paddles). */
export const FROZEN: OrniPose = {
  bob: 0,
  breath: 1,
  yaw: 0,
  roll: 0,
  pitch: 0,
  chestYaw: 0,
  headYaw: 0,
  nod: 0,
  headRoll: 0,
  jaw: 0,
  grind: 0,
  tailYaw: 0,
  tailLift: 0,
  tailWave: 0,
  tailPhase: 0,
  swing: [0, 0, 0, 0],
  lift: [0, 0, 0, 0],
  elbow: [0, 0, 0, 0],
  toes: [0, 0, 0, 0],
  web: [0, 0],
}

/** How much of each motion (1 = as designed) and the clip's rate. */
export interface OrniAmount {
  legs: number
  head: number
  tail: number
  body: number
  rate: number
}
export const AMOUNT: OrniAmount = { legs: 1, head: 1, tail: 1, body: 1, rate: 1 }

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

/** one stride (s) */
const STRIDE = 0.95
/** diagonal pairs: FL with BR, FR with BL */
const LEG_PHASE = [0, Math.PI, Math.PI, 0]

/**
 * The sprawling waddle on the spot: each foot swings forward round the shoulder (a lizard's stride, the elbows out),
 * lifting as it comes forward; the body bends and rolls side to side with the diagonal pairs, the tail and head
 * countering; the front webs folded back under the claws (on land).
 */
export function walkPose(t: number, headYaw = 0, a: OrniAmount = AMOUNT): OrniPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const swing = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.42 : 0.36) * Math.sin(ph + o)) as OrniPose['swing']
  const lift = LEG_PHASE.map((o) => a.legs * 0.32 * Math.max(0, Math.cos(ph + o)) ** 1.4) as OrniPose['lift']
  const toes = LEG_PHASE.map((o) => a.legs * 0.25 * Math.max(0, Math.cos(ph + o)) ** 2) as OrniPose['toes']
  const bend = Math.sin(ph)
  return {
    ...FROZEN,
    bob: a.body * 0.008 * Math.abs(Math.cos(ph)),
    breath: 1 + 0.006 * Math.sin((2 * Math.PI * t) / 3.2),
    yaw: a.body * 0.08 * bend,
    roll: a.body * 0.06 * bend,
    chestYaw: -a.body * 0.14 * bend,
    headYaw: headYaw + a.head * 0.1 * bend,
    nod: a.head * 0.03 * Math.sin(2 * ph),
    tailYaw: -a.tail * 0.22 * bend,
    tailWave: a.tail * 0.08,
    tailPhase: ph,
    swing,
    lift,
    toes,
    web: [1, 1],
  }
}

/** how far the body rises off the ground to float for the swim (the feet hang and paddle under the water) */
const SWIM_RISE = 0.05
/** one stroke of the swim (s) */
const STROKE = 1.1

/**
 * The swim (its special): the body level and afloat, the front paddles stroking alternately (spread on the power
 * stroke back, folded on the way forward), the hind feet trailing as rudders, the tail steering in slow sweeps, and the
 * bill sweeping side to side as it hunts by its electric sense.
 */
export function swimPose(t: number, headYaw = 0, a: OrniAmount = AMOUNT): OrniPose {
  const ph = (2 * Math.PI * t * a.rate) / STROKE
  const st = [Math.sin(ph), Math.sin(ph + Math.PI)]
  // forward on the way back up (the recovery), the web folded; back on the power stroke, spread
  const rec = [Math.max(0, Math.cos(ph)), Math.max(0, Math.cos(ph + Math.PI))]
  const sweep = Math.sin(2 * Math.PI * 0.42 * t)
  const steer = Math.sin(2 * Math.PI * 0.21 * t)
  return {
    ...FROZEN,
    bob: SWIM_RISE + a.body * 0.01 * Math.sin(2 * ph),
    breath: 1 + 0.006 * Math.sin((2 * Math.PI * t) / 3.2),
    yaw: a.body * 0.06 * steer,
    roll: a.body * 0.03 * st[0]!,
    chestYaw: a.body * 0.05 * steer,
    headYaw: headYaw + a.head * 0.42 * sweep,
    nod: a.head * (-0.04 + 0.03 * Math.sin(2 * Math.PI * 0.84 * t)),
    headRoll: a.head * 0.08 * sweep,
    tailYaw: -a.tail * 0.3 * steer,
    tailWave: a.tail * 0.1,
    tailPhase: ph * 0.5,
    swing: [a.legs * 0.55 * st[0]!, a.legs * 0.55 * st[1]!, -a.legs * (0.35 + 0.08 * st[1]!), -a.legs * (0.35 + 0.08 * st[0]!)],
    lift: [a.legs * (0.18 + 0.3 * rec[0]!), a.legs * (0.18 + 0.3 * rec[1]!), a.legs * 0.25, a.legs * 0.25],
    elbow: [0, 0, -a.legs * 0.15, -a.legs * 0.15],
    toes: [a.legs * 0.15 * st[0]!, a.legs * 0.15 * st[1]!, -a.legs * 0.35, -a.legs * 0.35],
    web: [rec[0]! ** 0.7, rec[1]! ** 0.7],
  }
}

/** one round of the idle (s) */
const IDLE = 9

/** Standing about: the bill noses round the ground (turns and dips), then a scratch with the left hind foot raking the
 * flank (the body leaning off it), then a look round. */
export function idlePose(t: number, headYaw = 0, a: OrniAmount = AMOUNT): OrniPose {
  const u = (t * a.rate) % IDLE
  const nose = 1 - smooth(3.2, 3.6, u) + smooth(7.0, 7.6, u)
  const sniff = Math.sin(2 * Math.PI * 0.45 * t)
  const dip = Math.max(0, Math.sin(2 * Math.PI * 0.3 * t)) ** 2
  // the scratch: the left hind lifts forward up to the flank, rakes, sets down
  const sc = smooth(3.6, 4.0, u) * (1 - smooth(6.4, 6.8, u))
  const rake = Math.sin(2 * Math.PI * 5 * (u - 4))
  const breath = Math.sin((2 * Math.PI * t) / 3.4)
  return {
    ...FROZEN,
    bob: a.body * -0.003 * (1 - breath),
    breath: 1 + a.body * 0.01 * breath,
    roll: -a.body * 0.07 * sc,
    headYaw: headYaw + a.head * (0.35 * sniff * nose + 0.25 * sc),
    nod: a.head * (-0.14 * dip * nose + 0.06 * sc),
    headRoll: a.head * 0.06 * sc,
    tailYaw: a.tail * (0.08 * Math.sin(2 * Math.PI * 0.2 * t) + 0.12 * sc),
    // (forward along the flank at the belly's height, tucked in to it: lifted higher, it stood up over the back like a fin)
    swing: [0, 0, a.legs * 0.75 * sc, 0],
    lift: [0, 0, a.legs * sc * (0.28 + 0.08 * rake), 0],
    elbow: [0, 0, a.legs * sc * (0.3 + 0.12 * rake), 0],
    toes: [0, 0, a.legs * sc * 0.4 * rake, 0],
    web: [1, 1],
  }
}

/** one meal (s): two scoops, then grinding */
export const EAT = 8

/**
 * Eating at the bottom: the bill dips to the ground and opens wide, scoops forward as it shuts, twice, then the head
 * comes up and the jaw grinds (small openings with a sideways grind: it has horny pads, no teeth), and back to rest.
 */
export function eatPose(t: number, headYaw = 0, a: OrniAmount = AMOUNT, reach: Shape['reach'] = SHAPE_A.reach): OrniPose {
  const u = (t * a.rate) % EAT
  // per scoop (2.2 s): down, up a little and open wide, down again shutting with a push forward
  const scoop = (at: number) => {
    const x = u - at
    if (x < 0 || x > 2.2) return { down: 0, open: 0, push: 0 }
    return {
      down: keyed(
        [
          [0, 0],
          [0.5, 1],
          [0.85, 0.72],
          [1.35, 0.72],
          [1.75, 1],
          [2.2, 0.35],
        ],
        x,
      ),
      open: keyed(
        [
          [0.45, 0],
          [0.85, 1],
          [1.35, 1],
          [1.75, 0],
        ],
        x,
      ),
      push: keyed(
        [
          [1.3, 0],
          [1.75, 1],
          [2.2, 0],
        ],
        x,
      ),
    }
  }
  const s1 = scoop(0)
  const s2 = scoop(2.2)
  const down = Math.max(s1.down, s2.down)
  const open = Math.max(s1.open, s2.open)
  const push = Math.max(s1.push, s2.push)
  // grinding, head up: small openings with a sideways grind
  const g = smooth(4.4, 4.7, u) * (1 - smooth(7.2, 7.6, u))
  const chew = Math.max(0, Math.sin(2 * Math.PI * 2.1 * (u - 4.5)))
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  return {
    ...FROZEN,
    bob: a.body * -0.003 * (1 - breath),
    breath: 1 + a.body * 0.01 * breath,
    pitch: -a.body * 0.03 * down,
    chestYaw: a.body * 0.03 * push,
    headYaw: headYaw * (1 - down) + a.head * 0.05 * Math.sin(2 * Math.PI * 0.9 * u) * g,
    nod: a.head * (reach.nod * down + 0.08 * g + 0.02 * chew * g),
    jaw: reach.jaw * open + 0.13 * chew * g,
    grind: 0.07 * Math.sin(2 * Math.PI * 1.05 * (u - 4.5)) * g,
    tailYaw: a.tail * 0.06 * Math.sin(2 * Math.PI * 0.3 * t),
    swing: [a.legs * 0.08 * push, a.legs * 0.08 * push, 0, 0],
    web: [1, 1],
  }
}

const _axis = new THREE.Vector3()

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: OrniPose, rig: OrniRig) {
  const root = bones[0]!
  root.position.set(0, pose.bob, 0)
  root.rotation.set(pose.roll, pose.yaw, pose.pitch, 'YXZ')
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  bones[CHEST_BONE]!.rotation.set(0, pose.chestYaw, 0)
  bones[HEAD_BONE]!.rotation.set(pose.headRoll, pose.headYaw, pose.nod, 'YZX')
  bones[JAW_BONE]!.rotation.set(0, pose.grind, -pose.jaw, 'YZX')
  // the tail runs back along −x: − about z lifts it
  for (let i = 0; i < TAIL_N; i++) {
    const wave = pose.tailWave * Math.sin(pose.tailPhase - i * 0.8) * (0.5 + 0.4 * i)
    bones[TAIL_BONE + i]!.rotation.set(0, pose.tailYaw / TAIL_N + wave, -pose.tailLift / TAIL_N, 'YZX')
  }
  for (let i = 0; i < 4; i++) {
    const side = i % 2 === 0 ? 1 : -1
    // the stride swings round the vertical (a front foot forward is + about y on the left, − on the right; a hind foot,
    // pointing back, the same), the lift turns the leg about its length (up and out)
    bones[UP_BONE + i]!.rotation.set(-pose.lift[i]! * side, pose.swing[i]! * side, 0, 'YXZ')
    bones[LOW_BONE + i]!.rotation.set(pose.elbow[i]! * side, 0, 0)
    // the toes lift about the horizontal axis square to the foot's heading
    const d = rig.footDir[i]!
    _axis.set(-d[2], 0, d[0]).normalize()
    bones[FOOT_BONE + i]!.quaternion.setFromAxisAngle(_axis, pose.toes[i]!)
  }
  // the front webs fold back under the claws: shrunk toward the palm and tucked down a hair
  for (let i = 0; i < 2; i++) {
    const w = Math.min(1, Math.max(0, pose.web[i]!))
    const bone = bones[WEB_BONE + i]!
    const p = rig.pivots[WEB_BONE + i]!
    const q = rig.pivots[FOOT_BONE + i]!
    bone.position.set(p[0] - q[0], p[1] - q[1] - 0.005 * w, p[2] - q[2])
    // (shrunk evenly in the ground's plane, so along the heading and across it alike, never in thickness)
    const k = 1 - 0.62 * w
    bone.scale.set(k, 1, k)
  }
}
