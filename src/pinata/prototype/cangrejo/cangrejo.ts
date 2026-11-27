// PROTOTYPE — el cangrejo, the piñata shore crab (round 3, final: the user kept all three shapes, each in the lilac
// colours — the variants AC, BC, CC): built procedurally once, standing, then posed by bones.
//   shapes  — A a Sally Lightfoot (Grapsus grapsus: flat squarish shell, long spread legs, chunky small claws), B a blue
//             crab (Callinectes: lens shell with lateral spines, one big claw, swimming paddles), C a ghost crab
//             (Ocypode: a deep round-boxed shell standing high on long legs, tall club eye stalks, two equal claws).
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a domed carapace (a rounded superellipse slab cut flat
//             underneath, so its rim overhangs), the soft underbody (sternum) under it and the buccal block under its
//             front edge. The orbits (notches in the front edge where the eye stalks stand) and the buccal frame (a
//             squared recess the mouthplates sit flush in, its back the mouth) are carved into it. B adds a sharp
//             lateral spine and a row of small teeth each side.
//   pieces  — everything that moves on its own is a rigid piece meshed on its own and riding one bone (the alacrán's
//             legs and pincers): 8 walking legs (the coxa on the body; merus, carpus-propodus and dactyl each a piece,
//             their own tube chain, so no web grows between them), two chelipeds (merus, carpus, the hand with its fixed
//             finger, the movable finger on top), two eye stalks (the eye seated flush in a socket at the stalk's tip)
//             and the two mouthplates (third maxillipeds, each two segments with a crease) that part sideways like
//             doors. Each joint is a sphere about its pivot shared by both pieces, so a bend never opens a gap.
//             Cangrejo space: +x forward (the face), +y up (the ground is y = 0), +z the crab's left.
//   regions — a 3D grid of band regions painted per part by each part's own coordinates (the shell's pattern in its own
//             normalised plan, the cuffs from each leg joint), so the colours land the same on every shape.
//   skin    — rigid: every vertex rides its piece's bone (weight 1); the stage poses the bones.
//   flaps   — a few short outline flaps along the carapace's rim only.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, hitSurface, smin, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** The kept variants (the user's picks, ?variant=): a shape, then the colours it wears (C, the lilac, on all three). */
export const VARIANTS = ['AC', 'BC', 'CC'] as const
export type CangrejoVariant = (typeof VARIANTS)[number]
export type CangrejoShape = 'A' | 'B' | 'C'
export const shapeOf = (v: CangrejoVariant) => v[0] as CangrejoShape

/** Paper tile size — the fox's paper (tiles stay the fox's size on every piñata). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cells: the body, and the rigid pieces (at least ~2 cells across their thinnest radius, see pieceH). */
const BODY_H = 0.0085
const PIECE_H = 0.0058
/** The body's simplification (about half a body cell, the normals weighed 3, the mouth's ink 3) and the pieces'. */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.004, weights: { normal: 3, ink: 3 } }
const PIECE_SIMPLIFY: SimplifySettings = { error: 0.0024, weights: { normal: 2.5 } }

// ── vectors ─────────────────────────────────────────────────────────────────
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
const norm = (a: V3): V3 => {
  const l = len(a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const lerp3 = (a: V3, b: V3, k: number): V3 => add(mul(a, 1 - k), b, k)
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const deg = (d: number) => (d * Math.PI) / 180
const UP: V3 = [0, 1, 0]

// ── shape ───────────────────────────────────────────────────────────────────
/**
 * One shape's proportions, in model units (built at its real size: the tiles stay the fox's). Measured from the photos
 * (docs/reference/animals/cangrejo, see SOURCES.md): Sally's carapace ≈ 1.1× as wide as long with legs spanning ≈ 2.5×
 * its width; the blue crab's ≈ 2.3× as wide as long counting its lateral spines; a ghost crab's nearly square and deep,
 * the body carried high, the eyes long clubs on their stalks.
 */
interface Shape {
  /** the eyes' scale (EyeStyle.scale) */
  eye: number
  /** the carapace: centre, radii (half-length, half-height, half-width), widening toward the front (taper < 0), plan
   * roundness (2 = an ellipse, higher = squarer) and how much its height falls off toward the sides */
  cara: { c: V3; r: V3; taper: number; n: number; dome: number }
  /** the carapace is cut flat here (its rim overhangs the underbody) */
  cutY: number
  /** the underbody (sternum) under the carapace, and the buccal block under its front edge (the mouth's face) */
  under: { c: V3; r: V3 }
  front: { c: V3; r: V3 }
  /** B's lateral spine (x of its root, length past the rim, root radius) and small anterolateral teeth per side */
  spine: { x: number; len: number; r: number } | null
  teeth: number
  /** the eye stalks: base across the front (fraction of the front's half-width) and its height above the cut, length,
   * radius, lean (left side), and the bulb drawn out along the stalk (1 = round, more = a ghost crab's club) */
  stalk: { z: number; h: number; len: number; r: number; lean: V3; club: number }
  /** the walking legs, front pair (0) to back (3): roots (x), headings (deg from +x, outward), reach (× the layout),
   * the coxa's end (out from the root), knee, ankle and foot as [out, height]; radii [merus, carpus, dactyl, tip];
   * paddle: the last pair's dactyl a flat swimming paddle (the blue crab's), held a little off the ground */
  legs: { x: number[]; y: number; heading: number[]; reach: number[]; coxa: number; knee: [number, number]; ankle: [number, number]; foot: [number, number]; r: [number, number, number, number]; paddle: boolean }
  /** the chelipeds (left; the right mirrors it, scaled `big` about its root and its hand carried `bigOut` further out to
   * the side, clear of the face): root → merus end (elbow) → carpus end (wrist) → the hand's front; radii [merus,
   * carpus], the hand [half-length past its ends, half-height, half-thickness], the fingers' length and root radius */
  claw: { root: V3; p1: V3; p2: V3; p3: V3; r: [number, number]; hand: [number, number, number]; finger: number; fingerR: number; big: number; bigOut: number }
  /** the mouthplates: centre height, each plate's half-width and half-height */
  mouth: { y: number; w: number; h: number }
}

const SHAPES: Record<CangrejoShape, Shape> = {
  // A · Sally Lightfoot: the real proportions — a flat, squarish shell a touch wider than long, long flattened legs
  // spread wide with the knees standing above the shell's rim, short eye stalks at the front corners, and the small
  // claws chunky (deep palms, thick fingers) so it reads crab, not spider, from the side
  A: {
    eye: 0.68,
    cara: { c: [0, 0.215, 0], r: [0.31, 0.085, 0.38], taper: -0.1, n: 2.8, dome: 0.45 },
    cutY: 0.19,
    under: { c: [-0.01, 0.165, 0], r: [0.26, 0.058, 0.3] },
    front: { c: [0.22, 0.158, 0], r: [0.09, 0.052, 0.14] },
    spine: null,
    teeth: 0,
    stalk: { z: 0.56, h: 0.02, len: 0.075, r: 0.022, lean: [0.35, 1, 0.25], club: 1 },
    legs: { x: [0.13, 0.04, -0.06, -0.15], y: 0.14, heading: [52, 80, 106, 134], reach: [0.9, 1, 1.02, 0.94], coxa: 0.15, knee: [0.38, 0.31], ankle: [0.6, 0.16], foot: [0.73, 0], r: [0.04, 0.034, 0.025, 0.01], paddle: false },
    claw: { root: [0.2, 0.13, 0.15], p1: [0.33, 0.125, 0.27], p2: [0.43, 0.12, 0.22], p3: [0.5, 0.115, 0.13], r: [0.043, 0.05], hand: [0.03, 0.074, 0.048], finger: 0.076, fingerR: 0.026, big: 1, bigOut: 0 },
    mouth: { y: 0.152, w: 0.037, h: 0.03 },
  },
  // B · Blue crab: a broad lens-shaped shell sweeping out to a sharp spine each side with small teeth along its front
  // edges, carried low on shorter legs, the eyes closer together, the right claw much bigger (held forward and out to
  // the side, clear of the face), the back pair's dactyls flat swimming paddles
  B: {
    eye: 0.66,
    cara: { c: [0, 0.2, 0], r: [0.23, 0.08, 0.45], taper: -0.28, n: 2.3, dome: 0.5 },
    cutY: 0.175,
    under: { c: [-0.02, 0.15, 0], r: [0.22, 0.056, 0.3] },
    front: { c: [0.17, 0.145, 0], r: [0.085, 0.05, 0.13] },
    spine: { x: 0.0, len: 0.27, r: 0.06 },
    teeth: 6,
    stalk: { z: 0.3, h: 0.02, len: 0.06, r: 0.022, lean: [0.4, 1, 0.22], club: 1 },
    legs: { x: [0.1, 0.02, -0.07, -0.15], y: 0.13, heading: [58, 84, 110, 142], reach: [0.95, 1, 1, 0.88], coxa: 0.15, knee: [0.31, 0.245], ankle: [0.48, 0.12], foot: [0.58, 0], r: [0.037, 0.031, 0.023, 0.01], paddle: true },
    claw: { root: [0.16, 0.13, 0.15], p1: [0.33, 0.135, 0.31], p2: [0.45, 0.13, 0.26], p3: [0.56, 0.125, 0.15], r: [0.036, 0.04], hand: [0.02, 0.052, 0.033], finger: 0.085, fingerR: 0.019, big: 1.6, bigOut: 0.13 },
    mouth: { y: 0.137, w: 0.036, h: 0.03 },
  },
  // C · Ghost crab: a deep, round-boxed shell (nearly square in plan, tall) standing high on long legs, the knees above
  // the shell's middle; long club eyes on tall stalks rising from the front corners; two equal mid-size claws
  C: {
    eye: 0.72,
    cara: { c: [0, 0.34, 0], r: [0.26, 0.15, 0.29], taper: -0.12, n: 2.7, dome: 0.12 },
    cutY: 0.255,
    under: { c: [-0.01, 0.255, 0], r: [0.21, 0.07, 0.23] },
    front: { c: [0.19, 0.23, 0], r: [0.085, 0.06, 0.13] },
    spine: null,
    teeth: 0,
    stalk: { z: 0.5, h: 0.11, len: 0.11, r: 0.024, lean: [0.18, 1, 0.12], club: 1.55 },
    legs: { x: [0.12, 0.04, -0.05, -0.13], y: 0.23, heading: [54, 80, 104, 130], reach: [0.95, 1, 1, 0.95], coxa: 0.13, knee: [0.3, 0.45], ankle: [0.5, 0.25], foot: [0.6, 0], r: [0.047, 0.04, 0.03, 0.013], paddle: false },
    claw: { root: [0.18, 0.235, 0.14], p1: [0.31, 0.245, 0.25], p2: [0.41, 0.235, 0.21], p3: [0.48, 0.225, 0.12], r: [0.042, 0.048], hand: [0.028, 0.068, 0.044], finger: 0.078, fingerR: 0.024, big: 1, bigOut: 0 },
    mouth: { y: 0.218, w: 0.036, h: 0.028 },
  },
}

/**
 * The size against the fox: the shapes above are laid out a little small; built at SIZE × (every length, never the
 * tiles or the mesher's cells), the carapace comes out about as wide as the fox's body is long and its top near the
 * fox's elbow.
 */
const SIZE = 1.18
function sized(sh: Shape, k: number): Shape {
  const v = (a: V3): V3 => mul(a, k)
  const two = (a: [number, number]): [number, number] => [a[0] * k, a[1] * k]
  return {
    eye: sh.eye * k,
    cara: { ...sh.cara, c: v(sh.cara.c), r: v(sh.cara.r) },
    cutY: sh.cutY * k,
    under: { c: v(sh.under.c), r: v(sh.under.r) },
    front: { c: v(sh.front.c), r: v(sh.front.r) },
    spine: sh.spine && { x: sh.spine.x * k, len: sh.spine.len * k, r: sh.spine.r * k },
    teeth: sh.teeth,
    stalk: { ...sh.stalk, h: sh.stalk.h * k, len: sh.stalk.len * k, r: sh.stalk.r * k },
    legs: {
      ...sh.legs,
      x: sh.legs.x.map((x) => x * k),
      y: sh.legs.y * k,
      coxa: sh.legs.coxa * k,
      knee: two(sh.legs.knee),
      ankle: two(sh.legs.ankle),
      foot: two(sh.legs.foot),
      r: sh.legs.r.map((r) => r * k) as [number, number, number, number],
    },
    claw: { ...sh.claw, root: v(sh.claw.root), p1: v(sh.claw.p1), p2: v(sh.claw.p2), p3: v(sh.claw.p3), r: two(sh.claw.r), hand: v(sh.claw.hand), finger: sh.claw.finger * k, fingerR: sh.claw.fingerR * k, bigOut: sh.claw.bigOut * k },
    mouth: { y: sh.mouth.y * k, w: sh.mouth.w * k, h: sh.mouth.h * k },
  }
}

/** the eye scale per shape (the stage's EyeStyle takes it; the build seats the sockets with it) */
export const EYE_SCALE: Record<CangrejoShape, number> = { A: SHAPES.A.eye * SIZE, B: SHAPES.B.eye * SIZE, C: SHAPES.C.eye * SIZE }

/**
 * A soft rounded slab (the carapace): an ellipsoid whose plan is a superellipse of power `n`, narrowing toward its
 * front by `taper` (negative widens it), its height falling off toward the sides by `dome`, and cut flat underneath at
 * `cutY` (a smooth max), so its rim overhangs what lies under it. Its distance is a lower bound (exact enough at the
 * surface for blends and painting). The alacrán's.
 */
function slab(name: string, c: V3, r: V3, k: number, o: { n: number; taper: number; dome: number; cutY: number }): Part {
  const raw = (x: number, y: number, z: number) => {
    const lx = x - c[0]
    const ly = y - c[1]
    const lz = z - c[2]
    const g = Math.min(1.6, Math.max(0.45, 1 - (o.taper * lx) / r[0]))
    const zz = Math.abs(lz / (r[2] * g))
    const ry = r[1] * (1 - o.dome * Math.min(1, zz * zz))
    const q = Math.hypot(lx / r[0], ly / ry)
    const F = (q ** o.n + zz ** o.n) ** (1 / o.n)
    return (F - 1) * Math.min(r[0], ry, r[2] * g)
  }
  return {
    name,
    k,
    bc: c,
    br: Math.max(...r) * 1.6,
    dist: (x, y, z) => -smin(-raw(x, y, z), y - o.cutY, 0.006),
    info(x, y, z, out) {
      out.t = ((x - c[0]) / r[0] + 1) / 2
      out.a = Math.atan2(z - c[2], y - c[1])
      out.r = Math.hypot(y - c[1], z - c[2])
    },
  }
}

/**
 * A rounded-rectangle plate facing +x: its outline in the y–z plane a rectangle (half-sizes h, w) with corners rounded
 * by `corner`, `t` thick (half) with its edges rounded, its front bulging by `bulge` at the middle (a gentle pillow, so
 * it reads sculpted, never a box). The mouthplates, and (deep, no bulge) the buccal frame's recess they sit in. A lower
 * bound on the distance, exact enough at the surface.
 */
function plateSdf(name: string, c: V3, t: number, h: number, w: number, corner: number, bulge: number, k: number): Part {
  const edge = Math.min(t * 0.9, corner)
  return {
    name,
    k,
    bc: c,
    br: Math.hypot(t + bulge, h, w),
    dist(x, y, z) {
      const ly = y - c[1]
      const lz = z - c[2]
      // the outline: a rounded rectangle
      const qy = Math.abs(ly) - (h - corner)
      const qz = Math.abs(lz) - (w - corner)
      const d2 = Math.hypot(Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qy, qz), 0) - corner
      // the thickness, the front pillowed toward the middle
      const fy = Math.min(1, Math.abs(ly) / h)
      const fz = Math.min(1, Math.abs(lz) / w)
      const lx = x - c[0]
      const front = t + bulge * (1 - fy * fy) * (1 - fz * fz)
      const dx = lx > 0 ? lx - front : -lx - t
      // extruded with rounded edges
      const a = d2 + edge
      const b = dx + edge
      return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - edge
    },
    info(x, y, z, out) {
      out.t = (y - c[1] + h) / (2 * h)
      out.a = Math.atan2(z - c[2], y - c[1])
      out.r = Math.hypot(y - c[1], z - c[2])
    },
  }
}

/** The carapace's normalised plan at (x, z): u along its length (−1 back … 1 front), v across its width at that u
 * (−1 … 1, the taper undone), q the superellipse radius (0 at the middle, 1 at the rim). */
function plan(sh: Shape, x: number, z: number) {
  const { c, r, taper, n } = sh.cara
  const u = (x - c[0]) / r[0]
  const g = Math.min(1.6, Math.max(0.45, 1 - taper * u))
  const v = z / (r[2] * g)
  return { u, v, q: (Math.abs(u) ** n + Math.abs(v) ** n) ** (1 / n), g }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['shell', 'ridge', 'under', 'claw', 'palm', 'tip', 'leg', 'band1', 'band2', 'stalk', 'mouth'] as const
export type Region = (typeof REGIONS)[number]

/** The colours (the user's pick, round 2's palette C): a lilac shell with soft peach cross-ridges (Sally's pattern,
 * laid in the shell's own normalised plan, so they fit any shape), a peach underside and palms, lilac legs and claws
 * with mint and peach cuffs, mint stalks, violet fingertips. */
export const COLOURS: Record<Region, Rgb> = {
  shell: [0xc4, 0xae, 0xe6],
  ridge: [0xfc, 0xcb, 0xa0],
  under: [0xfd, 0xd6, 0xbc],
  claw: [0xbc, 0xa2, 0xe2],
  palm: [0xfd, 0xdc, 0xc0],
  tip: [0x6c, 0x48, 0x8c],
  leg: [0xc6, 0xb2, 0xe8],
  band1: [0xa8, 0xe2, 0xc4],
  band2: [0xfc, 0xcb, 0xa0],
  stalk: [0xa8, 0xe2, 0xc4],
  mouth: [0xb4, 0x8a, 0xb4],
}
/** regions without paper (plain colour): none — the mouthplates are tiled like the rest (round 1's bare plates read as
 * two buttons) */
export const BARE_REGIONS: Region[] = []
export const CANGREJO_PAPER: Paper = {
  colors: REGIONS.map((r) => COLOURS[r]),
  tileW: TILE_W,
  tileH: TILE_H,
  vox: VOX,
}

/** what each part is, for painting */
type Kind = 'cara' | 'under' | 'front' | 'spine' | 'tooth' | 'coxa' | 'merus' | 'carpus' | 'dactyl' | 'paddle' | 'cmerus' | 'ccarpus' | 'hand' | 'fixed' | 'finger' | 'stalk' | 'bulb' | 'plate'
interface Tag {
  kind: Kind
  /** a part's length along its axis (absolute units) */
  len: number
}

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

// ── bones ───────────────────────────────────────────────────────────────────
/** legs: front pair (0) to back (3), left before right */
const LEG_KEYS = ['L0', 'R0', 'L1', 'R1', 'L2', 'R2', 'L3', 'R3'] as const
export const legSide = (li: number) => (li % 2 === 0 ? 1 : -1)
/** root · eye stalks · mouthplates · each leg's merus, carpus-propodus, dactyl · each cheliped's merus, carpus, hand,
 * movable finger */
export const BONES = [
  'root',
  'eyeL',
  'eyeR',
  'mxL',
  'mxR',
  ...LEG_KEYS.flatMap((k) => [`mer${k}`, `pro${k}`, `dac${k}`]),
  ...['L', 'R'].flatMap((s) => [`cmer${s}`, `ccar${s}`, `hand${s}`, `finger${s}`]),
] as const
export const EYE_BONE = 1
export const MX_BONE = 3
export const LEG_BONE = 5
export const CLAW_BONE = 29
export const BONE_PARENT: number[] = BONES.map((_, i) => {
  if (i === 0) return -1
  if (i < LEG_BONE) return 0
  if (i < CLAW_BONE) return (i - LEG_BONE) % 3 === 0 ? 0 : i - 1
  return (i - CLAW_BONE) % 4 === 0 ? 0 : i - 1
})

// ── layout ──────────────────────────────────────────────────────────────────
interface Piece {
  bone: number
  parts: Part[]
  h: number
  /** carved after blending (an eye socket) */
  carve?: (base: Field) => Field
}

interface Layout {
  body: Part[]
  pieces: Piece[]
  tags: Map<string, Tag>
  pivots: V3[]
  /** each leg's heading (horizontal, outward) and each cheliped merus's */
  legDir: V3[]
  clawDir: V3[]
  /** each hand's hinge (the movable finger opens, and the hand pitches up, about it; + lifts) */
  clawHinge: V3[]
  /** the points between the finger tips, rest, left and right */
  clawTips: V3[]
  eyes: EyeSpec[]
  /** the mouthplates' front, at the middle (where food goes) */
  mouth: V3
  /** the buccal frame's seat the plates sit in, and the mouth's cavity behind them */
  pocket: Part[]
  /** the orbits (notches the stalks stand in) */
  orbits: { c: V3; r: number }[]
  /** each leg's foot (the dactyl's tip), rest */
  feet: V3[]
}

/** how deep the eye sits in its socket, and how far out the socket's sphere sits (× eye scale), as the burro's */
const EYE_SINK = 0.045
const SOCKET_OUT = 0.035
/** the eyes look forward and out, a little up, so both show head-on */
const EYE_DIR: V3 = [0.72, 0.3, 0.62]

function layout(sh: Shape): Layout {
  const tags = new Map<string, Tag>()
  const tag = (name: string, kind: Kind, l = 0) => tags.set(name, { kind, len: l })
  const pivots: V3[] = BONES.map(() => [0, 0, 0])

  // the body: the underbody and the buccal block first, then the carapace over them (a crisp blend, so its rim reads
  // as an overhanging lip), C's spines and teeth blended into the rim
  const body: Part[] = []
  body.push(ellipsoid('under', sh.under.c, sh.under.r, 0))
  tag('under', 'under')
  body.push(ellipsoid('front', sh.front.c, sh.front.r, 0.04))
  tag('front', 'front')
  body.push(slab('cara', sh.cara.c, sh.cara.r, 0.012, { n: sh.cara.n, taper: sh.cara.taper, dome: sh.cara.dome, cutY: sh.cutY }))
  tag('cara', 'cara')
  const plain0 = fieldOf(body)
  const rimY = sh.cutY + 0.012
  /** the rim's edge at plan direction (forward, sideways) */
  const rimAt = (d: V3) => hitSurface(plain0, [sh.cara.c[0], rimY, 0], norm(d), 1.2).p
  if (sh.spine) {
    const sp = sh.spine
    for (const s of [1, -1] as const) {
      const edge = rimAt([sp.x - sh.cara.c[0], 0, s])
      const root = add(edge, [0, 0, -s * sp.r * 1.2])
      const tip = add(edge, [-sp.len * 0.12, 0.012, s * sp.len])
      const name = `spine${s > 0 ? 'L' : 'R'}`
      body.push(tube(name, [root, lerp3(root, tip, 0.55), tip], [sp.r, sp.r * 0.5, 0.0095], 0.022))
      tag(name, 'spine', len(sub(tip, root)))
    }
  }
  if (sh.teeth > 0) {
    // small triangular teeth along each anterolateral margin, from beside the orbit to the spine's root
    for (const s of [1, -1] as const)
      for (let i = 0; i < sh.teeth; i++) {
        const a = deg(30 + (i * 52) / Math.max(1, sh.teeth - 1))
        const edge = rimAt([Math.cos(a) * sh.cara.r[0], 0, s * Math.sin(a) * sh.cara.r[2]])
        const out = norm([Math.cos(a) * 0.8, 0, s * Math.sin(a)])
        const name = `tooth${s > 0 ? 'L' : 'R'}${i}`
        body.push(tube(name, [add(edge, out, -0.022), add(add(edge, out, 0.038), [0, 0.004, 0])], [0.021, 0.0095], 0.012))
        tag(name, 'tooth', 0.06)
      }
  }
  const plain = fieldOf(body)

  const pieces: Piece[] = []
  const pieceH = (rMin: number) => Math.min(PIECE_H, rMin / 2.3)

  // the eye stalks: from inside a notch in the front edge, up and a little forward and out, ending in a bulb with the
  // eye seated flush in a socket on its front-outer face
  const eyes: EyeSpec[] = []
  const orbits: { c: V3; r: number }[] = []
  const E = sh.eye
  const st = sh.stalk
  for (const s of [1, -1] as const) {
    const fz = s * st.z * sh.cara.r[2] * plan(sh, sh.cara.c[0] + sh.cara.r[0], 0).g
    const edge = hitSurface(plain, [sh.cara.c[0], sh.cutY + st.h, fz], [1, 0, 0], 1).p
    const base = add(edge, [-0.035, -0.008, 0])
    const dir = norm([st.lean[0], st.lean[1], st.lean[2] * s])
    const bulbR = 0.078 * E
    const top = add(base, dir, 0.03 + st.len)
    const bc = add(top, dir, bulbR * (0.55 + 0.9 * (st.club - 1)))
    const bone = s === 1 ? EYE_BONE : EYE_BONE + 1
    pivots[bone] = base
    const side = s === 1 ? 'L' : 'R'
    const stalk = tube(`stalk${side}`, [base, lerp3(base, top, 0.5), top], [st.r * 1.15, st.r, st.r * 0.95], 0)
    // the bulb drawn out along the stalk into a club (C's), its eye on the club's upper front-outer face
    const bulb = ellipsoid(`bulb${side}`, bc, [bulbR, bulbR * 1.06 * st.club, bulbR], 0.02, [norm(cross(dir, [0, 0, 1])), dir, norm(cross(cross(dir, [0, 0, 1]), dir))])
    tag(`stalk${side}`, 'stalk', len(sub(top, base)))
    tag(`bulb${side}`, 'bulb')
    const bf = fieldOf([stalk, bulb])
    const n0 = norm([EYE_DIR[0], EYE_DIR[1], EYE_DIR[2] * s])
    const { p: ps, n } = hitSurface(bf, bc, n0, 0.3)
    const e: EyeSpec = { p: add(ps, n, -EYE_SINK * E), n, up: norm([0, 1, 0.3 * s]), fwd: [1, 0, 0] }
    eyes.push(e)
    const sc = add(ps, n, SOCKET_OUT * E)
    const sr = 0.078 * E * 0.92
    pieces.push({
      bone,
      parts: [stalk, bulb],
      h: pieceH(st.r * 0.95),
      carve: (f) => (x, y, z) => -smin(-f(x, y, z), Math.hypot(x - sc[0], y - sc[1], z - sc[2]) - sr, 0.012),
    })
    orbits.push({ c: add(edge, [-0.006, 0.004, 0]), r: st.r * 1.7 })
  }

  // the mouthplates (third maxillipeds): two flat squarish plates side by side, sunk flush in the buccal frame (a squared
  // recess carved into the face, a hair bigger than the plates, so a dark seam outlines them), each of two segments with
  // a crease between (the long ischium below, the shorter merus above, set a little out), tiled like the rest; each is
  // hinged at its outer edge, so they swing forward and out like double doors on the dark mouth behind
  const mo = sh.mouth
  const face = hitSurface(plain, [sh.front.c[0], mo.y, 0], [1, 0, 0], 0.5).p
  const fx = face[0]
  const PLATE_T = 0.011
  for (const s of [1, -1] as const) {
    const zc = s * mo.w * 1.06
    const side = s === 1 ? 'L' : 'R'
    const bone = s === 1 ? MX_BONE : MX_BONE + 1
    pivots[bone] = [fx - PLATE_T, mo.y, s * mo.w * 2.06]
    const isch = plateSdf(`plate${side}`, [fx - PLATE_T - 0.002, mo.y - mo.h * 0.3, zc], PLATE_T, mo.h * 0.7, mo.w, mo.w * 0.45, 0.006, 0)
    const merus = plateSdf(`merus${side}`, [fx - PLATE_T - 0.001, mo.y + mo.h * 0.66, zc + s * mo.w * 0.06], PLATE_T, mo.h * 0.32, mo.w * 0.9, mo.h * 0.3, 0.005, 0.003)
    pieces.push({ bone, parts: [isch, merus], h: pieceH(PLATE_T) })
    tag(`plate${side}`, 'plate')
    tag(`merus${side}`, 'plate')
  }
  // the buccal frame: a shallow seat a hair bigger than both plates (as deep as they are thick, so shut they leave only a
  // thin dark seam), and the mouth: a deep cavity behind them, inside their outline, that shows when they part
  const pocket = [
    plateSdf('seat', [fx - 0.004, mo.y - 0.001, 0], 0.024, mo.h + 0.004, mo.w * 2.06 + 0.005, mo.w * 0.5, 0, 0),
    plateSdf('cavity', [fx - 0.05, mo.y, 0], 0.03, mo.h - 0.004, mo.w * 2.06 - 0.01, mo.w * 0.45, 0, 0),
  ]
  const mouth: V3 = [fx + 0.02, mo.y, 0]

  // the walking legs: the coxa out under the rim (on the body), the merus up and out to the knee (the highest point,
  // above the rim), the carpus-propodus down and out, the dactyl to the ground
  const L = sh.legs
  const legDir: V3[] = []
  const feet: V3[] = []
  LEG_KEYS.forEach((key, li) => {
    const j = li >> 1
    const s = legSide(li)
    const th = deg(L.heading[j]!)
    const h: V3 = [Math.cos(th), 0, Math.sin(th) * s]
    legDir.push(h)
    // the root inside the underbody's edge at this x
    const ux = (L.x[j]! - sh.under.c[0]) / sh.under.r[0]
    const rz = sh.under.r[2] * Math.sqrt(Math.max(0.05, 1 - ux * ux)) * 0.85
    const root: V3 = [L.x[j]!, L.y, rz * s]
    const k = L.reach[j]!
    const at = ([u, y]: [number, number]): V3 => [root[0] + h[0] * u * k, y, root[2] + h[2] * u * k]
    const mid = at([L.coxa / k, L.y + 0.008])
    const knee = at(L.knee)
    const ankle = at(L.ankle)
    const foot = at(L.foot)
    const [rm, rc, rd, rp] = L.r
    const paddle = L.paddle && j === 3
    foot[1] = paddle ? 0.06 : rp
    feet.push(foot)
    const b = LEG_BONE + li * 3
    pivots[b] = mid
    pivots[b + 1] = knee
    pivots[b + 2] = ankle
    pieces.push({ bone: 0, parts: [tube(`coxa${key}`, [root, mid], [rm * 1.12, rm * 1.05], 0)], h: pieceH(rm) })
    tag(`coxa${key}`, 'coxa')
    pieces.push({ bone: b, parts: [ellipsoid(`knuckle${key}`, mid, [rm * 1.05, rm * 1.05, rm * 1.05], 0), { ...tube(`merus${key}`, [mid, lerp3(mid, knee, 0.5), knee], [rm, rm * 1.06, rm * 0.86], 0), k: 0.01 }], h: pieceH(rm * 0.86) })
    tag(`knuckle${key}`, 'merus', len(sub(knee, mid)))
    tag(`merus${key}`, 'merus', len(sub(knee, mid)))
    pieces.push({ bone: b + 1, parts: [tube(`carpus${key}`, [knee, lerp3(knee, ankle, 0.35), ankle], [rm * 0.9, rc, rc * 0.88], 0)], h: pieceH(rc * 0.88) })
    tag(`carpus${key}`, 'carpus', len(sub(ankle, knee)))
    if (paddle) {
      // the blue crab's swimming paddle: a flat oval blade along the leg, its broad face up
      const d = norm(sub(foot, ankle))
      const sideAx = norm(cross(UP, d))
      const thin = norm(cross(d, sideAx))
      const l = len(sub(foot, ankle))
      pieces.push({
        bone: b + 2,
        parts: [ellipsoid(`knob${key}`, ankle, [rc * 0.9, rc * 0.9, rc * 0.9], 0), { ...ellipsoid(`dactyl${key}`, lerp3(ankle, foot, 0.55), [l * 0.6, 0.058, 0.016], 0, [d, sideAx, thin]), k: 0.02 }],
        h: pieceH(0.016),
      })
      tag(`knob${key}`, 'dactyl', l)
      tag(`dactyl${key}`, 'paddle', l)
    } else {
      pieces.push({ bone: b + 2, parts: [tube(`dactyl${key}`, [ankle, lerp3(ankle, foot, 0.55), foot], [rc * 0.92, rd, rp], 0)], h: pieceH(rp) })
      tag(`dactyl${key}`, 'dactyl', len(sub(foot, ankle)))
    }
  })

  // the chelipeds: merus out to the elbow, carpus in to the wrist, the hand (a deep flattened palm) pointing inward
  // and forward in front of the face with the fixed finger along its lower front and the movable finger hinged on top
  const cp = sh.claw
  const clawDir: V3[] = []
  const clawHinge: V3[] = []
  const clawTips: V3[] = []
  for (const s of [1, -1] as const) {
    // the big claw (C's right, a fiddler's): the arm a little longer, the hand and fingers much bigger
    const big = s === 1 ? 1 : cp.big
    const arm = 1 + (big - 1) * 0.35
    const root: V3 = [cp.root[0], cp.root[1], cp.root[2] * s]
    const m = (v: V3): V3 => add(root, sub([v[0], v[1], v[2] * s], root), arm)
    const p1 = m(cp.p1)
    // the big claw's wrist and hand carried out to the side, so it rests forward of the shell's corner, clear of the face
    const out = big > 1 ? cp.bigOut : 0
    const p2 = add(m(cp.p2), [0, 0, s * out * 0.5])
    const p3a = add(m(cp.p3), [0, 0, s * out * 1.4])
    // the hand's front: the hand grows forward with its size
    const p3 = add(p3a, norm(sub(p3a, p2)), len(sub(p3a, p2)) * (big - arm) * 0.8)
    const [rM, rC] = [cp.r[0] * arm, cp.r[1] * arm * (1 + (big - 1) * 0.6)]
    const f = norm(sub(p3, p2))
    const up2 = norm(sub(UP, mul(f, dot(f, UP))))
    const side2 = norm(cross(f, up2))
    const hinge = norm(cross(f, UP))
    const fl = cp.finger * big
    const fr = cp.fingerR * big
    const [hx, hy, hz] = [cp.hand[0] * big, cp.hand[1] * big, cp.hand[2] * big]
    const hlen = len(sub(p3, p2))
    const side = s === 1 ? 'L' : 'R'
    const b = CLAW_BONE + (s === 1 ? 0 : 4)
    clawDir.push(norm([p1[0] - root[0], 0, p1[2] - root[2]]))
    clawHinge.push(hinge)
    pivots[b] = root
    pivots[b + 1] = p1
    pivots[b + 2] = p2
    pieces.push({ bone: b, parts: [tube(`cmerus${side}`, [root, lerp3(root, p1, 0.5), p1], [rM * 0.9, rM * 1.05, rM], 0)], h: pieceH(rM * 0.9) })
    tag(`cmerus${side}`, 'cmerus', len(sub(p1, root)))
    pieces.push({ bone: b + 1, parts: [ellipsoid(`elbow${side}`, p1, [rM * 1.05, rM * 1.05, rM * 1.05], 0), { ...tube(`ccarpus${side}`, [p1, lerp3(p1, p2, 0.5), p2], [rM, rC * 1.08, rC], 0), k: 0.01 }], h: pieceH(rM) })
    tag(`elbow${side}`, 'ccarpus', len(sub(p2, p1)))
    tag(`ccarpus${side}`, 'ccarpus', len(sub(p2, p1)))
    // the hand: deep (tall) and flattened side to side, from just behind the wrist to just past p3; the fixed finger
    // grows out of its lower front, curving up a little at the tip
    const hc = lerp3(p2, p3, 0.55)
    const hand = ellipsoid(`hand${side}`, add(hc, f, hx * 0.3), [hlen / 2 + hx, hy, hz], 0, [f, up2, side2])
    const fixed0 = add(add(p3, up2, -hy * 0.4), f, -hx * 0.4)
    const fixedTip = add(add(fixed0, f, fl), up2, fr * 0.55)
    const fixedMid = add(add(fixed0, f, fl * 0.55), up2, -fr * 0.15)
    const tipR = Math.max(fr * 0.4, 0.0085)
    const fixed = tube(`fixed${side}`, [fixed0, fixedMid, fixedTip], [fr * 1.3, fr * 0.95, tipR], 0)
    const wrist = ellipsoid(`wrist${side}`, p2, [rC * 1.06, rC * 1.06, rC * 1.06], 0)
    pieces.push({ bone: b + 2, parts: [wrist, { ...hand, k: 0.03 }, { ...fixed, k: 0.02 }], h: pieceH(tipR) })
    tag(`wrist${side}`, 'hand', hlen)
    tag(`hand${side}`, 'hand', hlen)
    tag(`fixed${side}`, 'fixed', fl)
    // the movable finger: hinged on the hand's upper front, arching over the fixed finger, the tips meeting
    const piv = add(add(p3, up2, hy * 0.45), f, -hx * 0.5)
    const movTip = add(add(fixedTip, up2, tipR * 1.7), f, -tipR * 0.3)
    const movMid = add(lerp3(piv, movTip, 0.5), up2, fr * 0.55)
    pivots[b + 3] = piv
    pieces.push({ bone: b + 3, parts: [tube(`finger${side}`, [piv, movMid, movTip], [fr * 1.2, fr * 0.95, tipR], 0)], h: pieceH(tipR) })
    tag(`finger${side}`, 'finger', len(sub(movTip, piv)))
    clawTips.push(lerp3(lerp3(fixedTip, movTip, 0.5), lerp3(fixed0, piv, 0.5), 0.3))
  }

  return { body, pieces, tags, pivots, legDir, clawDir, clawHinge, clawTips, eyes, mouth, pocket, orbits, feet }
}

// ── paint ───────────────────────────────────────────────────────────────────
/**
 * Band layout. `jit` is ±half a tile (model units) per region cell. Every marking is placed by its part's own
 * coordinates (the shell's normalised plan, a leg segment's distance from its joint), never by absolute position, so
 * it lands the same on every shape.
 */
function regionOf(t: Tag, info: PartInfo, p: V3, jit: number, sh: Shape): Region {
  switch (t.kind) {
    case 'under':
    case 'front':
    case 'coxa':
      return 'under'
    case 'cara': {
      if (p[1] < sh.cutY + 0.01) return 'under'
      const { u, v, q } = plan(sh, p[0], p[2])
      const qj = q + jit * 0.6
      // Sally's wavy cross-ridges: peach bands running side to side, thinning toward the rim
      const w = u * 3.4 + 0.22 * Math.sin(v * 5.5) + jit * 3
      const f = w - Math.floor(w)
      if (qj < 0.9 && f < 0.36 - 0.18 * q) return 'ridge'
      return 'shell'
    }
    case 'spine':
      return info.t > 0.62 ? 'ridge' : 'shell'
    case 'tooth':
      return 'shell'
    case 'merus':
      // a cuff at the knee, two tile rows long
      return (1 - info.t) * t.len < 0.05 ? 'band1' : 'leg'
    case 'carpus':
      return (1 - info.t) * t.len < 0.045 ? 'band2' : 'leg'
    case 'dactyl':
      return (1 - info.t) * t.len < 0.035 ? 'tip' : 'leg'
    case 'paddle':
      // the swimming paddle in the knee cuff's colour, edged in the tip's at its end
      return info.t > 0.9 ? 'tip' : 'band1'
    case 'cmerus':
      return 'claw'
    case 'ccarpus':
      // a cuff at the elbow
      return info.t * t.len < 0.045 ? 'band1' : 'claw'
    case 'hand':
      // the palm (lower half and the inner face) paler
      return Math.abs(info.a) > 1.75 ? 'palm' : 'claw'
    case 'fixed':
      return info.t > 0.55 ? 'tip' : 'palm'
    case 'finger':
      return info.t > 0.55 ? 'tip' : 'claw'
    case 'stalk':
      return 'stalk'
    case 'bulb':
      return 'stalk'
    case 'plate':
      return 'mouth'
  }
}

function paint(all: Part[], tags: Map<string, Tag>, min: V3, dims: V3, sh: Shape, orbits: { c: V3; r: number }[]): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  const plates = all.filter((q) => tags.get(q.name)?.kind === 'plate')
  const stalks = all.filter((q) => tags.get(q.name)?.kind === 'stalk')
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        let best = VOX * 3
        let part: Part | null = null
        for (const q of all) {
          if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > best) continue
          const d = q.dist(...p)
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part) continue
        // the mouthplates win the cells they touch (the coarse grid would otherwise paint their tops in the face's colour)
        for (const q of plates) if (q.dist(...p) < VOX * 0.9) part = q
        part.info(...p, info)
        const jit = (hash(i, j, k, 1) - 0.5) * TILE_H
        const tag = tags.get(part.name)!
        // an orbit (the notch a stalk stands in) and its walls are the stalk's colour, a socket the stalk rises from;
        // the stalk wins the cells it touches (the coarse grid otherwise strews slivers of the rim's colour up its
        // foot), so the socket stays a tight ring round the foot instead of a blocky patch stepping onto the shell
        const notch = ['cara', 'under', 'front', 'stalk'].includes(tag.kind) && (stalks.some((q) => q.dist(...p) < VOX * 0.9) || orbits.some((o) => Math.hypot(p[0] - o.c[0], p[1] - o.c[1], p[2] - o.c[2]) < o.r * 1.1))
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(notch ? 'stalk' : regionOf(tag, info, p, jit, sh))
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

// ── mouth ───────────────────────────────────────────────────────────────────
/** the pocket's walls inked by depth under the plain surface: a dark rim, then near black (the deepest band drawn
 * flat, after the lights, by the stage: see flatMouth) */
export const MOUTH_INK: Ink = [
  { below: 0.0, color: [0x4a, 0x1c, 0x2a] },
  { below: -0.006, color: [0x1a, 0x08, 0x10] },
  { below: -0.014, color: [0x0a, 0x03, 0x06] },
]
const POCKET_INK = 2.6

function carver(lay: Layout, f: Field) {
  const [seat, cavity] = lay.pocket as [Part, Part]
  const pc = seat.bc
  const pr = seat.br * 1.6
  const pocketDist = (x: number, y: number, z: number) => Math.min(seat.dist(x, y, z), cavity.dist(x, y, z))
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      let d = base(x, y, z)
      for (const o of lay.orbits) d = -smin(-d, Math.hypot(x - o.c[0], y - o.c[1], z - o.c[2]) - o.r, 0.012)
      if (Math.hypot(x - pc[0], y - pc[1], z - pc[2]) < pr) d = -smin(-d, pocketDist(x, y, z), 0.004)
      return d
    }
  /** the pocket's walls: dark by depth under the plain surface */
  const inkAt = (p: V3) => {
    if (Math.hypot(p[0] - pc[0], p[1] - pc[1], p[2] - pc[2]) > pr || pocketDist(...p) > 0.006) return 1
    return 0.003 - POCKET_INK * Math.max(0, -f(...p))
  }
  return { carve, inkAt }
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept along the rim (very sparse) */
const RIM_FLAPS = 0.3

/** Short outline flaps along the carapace's rim only (a band just above the cut), hanging down, all on the root. */
function rimFlaps(geo: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, sh: Shape): Flap[][] {
  const flaps = outlineFlaps(
    geo,
    s,
    (p) => {
      if (p[1] < sh.cutY - 0.002 || p[1] > sh.cutY + 0.03) return null
      if (plan(sh, p[0], p[2]).q < 0.85) return null
      // not on the front between the orbits (the face)
      if (p[0] > sh.cara.c[0] + sh.cara.r[0] * 0.55 && Math.abs(p[2]) < sh.cara.r[2] * 0.7) return null
      if (hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) > RIM_FLAPS) return null
      return COLOURS[regionAt(tiles, p)]
    },
    () => [0, -1, 0],
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    f.scale *= 0.7
    f.lift *= 0.7
    out[0]!.push(f)
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Cangrejo {
  /** everything in one geometry, each vertex riding one bone (skinIndex / skinWeight); `ink` colours the mouth */
  body: THREE.BufferGeometry
  tiles: Tiles
  /** eye specs in rest space; each rides its stalk bone (EYE_BONE + i) */
  eyes: EyeSpec[]
  /** the rim's outline flaps per bone */
  flaps: Flap[][]
  /** rest pivots (BONES order), each leg's and cheliped's outward heading, each hand's hinge */
  pivots: V3[]
  legDir: V3[]
  clawDir: V3[]
  clawHinge: V3[]
  /** the points between the finger tips, left and right, rest */
  clawTips: V3[]
  /** the mouth (in front of the plates), rest */
  mouth: V3
  /** the eat clip's left-claw reach (the small one on C, as a fiddler eats), solved by forward kinematics on this shape: at the scrap on the ground, and at
   * the mouth ([out, up, fold, wrist up, turn, pitch] rad), the display's raised claw; and where the scrap lies */
  reach: EatReach
}

export interface EatReach {
  ground: number[]
  mouth: number[]
  /** the claw display's raised claws, left and right (each solved on its own claw: B's big one is longer) */
  display: [number[], number[]]
  scrap: V3
  /** the scuttle's sideways speed (model units per second of gait, + = toward the crab's left), measured from the
   * planted feet so they don't slide */
  walk: number
}

function bounds(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  min[1] = Math.max(min[1]!, -0.01)
  return { min, max }
}

/** one rigid piece meshed, simplified, every vertex riding `bone`, with no ink */
function meshPiece(pc: Piece, simplify: SimplifySettings | null): THREE.BufferGeometry {
  const f0 = fieldOf(pc.parts)
  const f = pc.carve ? pc.carve(f0) : f0
  const b = bounds(pc.parts, pc.h * 2)
  const g = surfaceNets(f, b.min, b.max, pc.h)
  const ink = new Float32Array((g.attributes.position as THREE.BufferAttribute).count).fill(1)
  g.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  return simplify ? simplifyMesh(g, PIECE_SIMPLIFY) : g
}

/** All pieces into one indexed geometry with skinIndex / skinWeight (one bone each). */
function merge(geos: { g: THREE.BufferGeometry; bone: number }[]): THREE.BufferGeometry {
  let nv = 0
  let ni = 0
  for (const { g } of geos) {
    nv += (g.attributes.position as THREE.BufferAttribute).count
    ni += g.index!.count
  }
  const pos = new Float32Array(nv * 3)
  const nrm = new Float32Array(nv * 3)
  const ink = new Float32Array(nv)
  const idx = new Uint32Array(ni)
  const si = new Uint16Array(nv * 4)
  const sw = new Float32Array(nv * 4)
  let v0 = 0
  let i0 = 0
  for (const { g, bone } of geos) {
    const n = (g.attributes.position as THREE.BufferAttribute).count
    pos.set((g.attributes.position as THREE.BufferAttribute).array as Float32Array, v0 * 3)
    nrm.set((g.attributes.normal as THREE.BufferAttribute).array as Float32Array, v0 * 3)
    ink.set((g.attributes.ink as THREE.BufferAttribute).array as Float32Array, v0)
    const index = g.index!.array
    for (let i = 0; i < index.length; i++) idx[i0 + i] = index[i]! + v0
    for (let v = 0; v < n; v++) {
      si[(v0 + v) * 4] = bone
      sw[(v0 + v) * 4] = 1
    }
    v0 += n
    i0 += index.length
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
  geo.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4))
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4))
  geo.setIndex(new THREE.BufferAttribute(idx, 1))
  geo.computeBoundingSphere()
  return geo
}

/**
 * The cangrejo: `variant` is a kept variant, its shape (A Sally Lightfoot, B blue crab, C ghost crab) in the lilac
 * colours. `simplify`: null keeps the mesher's full grid.
 */
export function buildCangrejo(variant: CangrejoVariant, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Cangrejo {
  const sh = sized(SHAPES[shapeOf(variant)], SIZE)
  const lay = layout(sh)
  const plain = fieldOf(lay.body)
  const { carve, inkAt } = carver(lay, plain)
  const f = carve(plain)
  const bb = bounds(lay.body, 0.02)
  const body = surfaceNets(f, bb.min, bb.max, BODY_H)
  const bpos = body.attributes.position as THREE.BufferAttribute
  const ink = new Float32Array(bpos.count)
  const lock = new Uint8Array(bpos.count)
  for (let i = 0; i < bpos.count; i++) {
    ink[i] = inkAt([bpos.getX(i), bpos.getY(i), bpos.getZ(i)])
    // the pocket's rim keeps the fine mesh (its ink edge)
    lock[i] = ink[i]! < 0.008 && ink[i]! > -0.01 ? 1 : 0
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  const bodyGeo = simplify ? simplifyMesh(body, simplify, lock) : body
  const geos = [{ g: bodyGeo, bone: 0 }]
  for (const pc of lay.pieces) geos.push({ g: meshPiece(pc, simplify), bone: pc.bone })
  const geo = merge(geos)

  const all = [...lay.body, ...lay.pieces.flatMap((p) => p.parts)]
  const b = bounds(all, 0.04)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(all, lay.tags, b.min, dims, sh, lay.orbits)
  const flaps = rimFlaps(bodyGeo, tiles, flapSettings, sh)
  const reach = solveReach(lay)
  return { body: geo, tiles, eyes: lay.eyes, flaps, pivots: lay.pivots, legDir: lay.legDir, clawDir: lay.clawDir, clawHinge: lay.clawHinge, clawTips: lay.clawTips, mouth: lay.mouth, reach }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface CangrejoPose {
  /** whole-body bob (model units), sideways sway (z), roll (about x) and breath (a tiny swell of the body) */
  bob: number
  sway: number
  roll: number
  breath: number
  /** per leg (LEG_KEYS order): swing about the vertical (+ = foot forward), merus lift (+ = knee up), fold (+ = the
   * carpus and dactyl tuck the foot in) */
  swing: number[]
  lift: number[]
  fold: number[]
  /** per cheliped [left, right]: swung outward, lifted, the carpus folded inward, the hand turned (about the vertical)
   * and pitched up, the movable finger opened (rad) */
  clawOut: [number, number]
  clawUp: [number, number]
  clawFold: [number, number]
  /** the carpus raised at the elbow (+ = the wrist and hand up) */
  wristUp: [number, number]
  handTurn: [number, number]
  handPitch: [number, number]
  pinch: [number, number]
  /** per eye stalk: folded back (+) and swivelled (+ = toward the left) */
  eyeFold: [number, number]
  eyeYaw: [number, number]
  /** the mouthplates parted (rad) and fluttering (one ahead of the other, −1…1) */
  mouth: number
  flutter: number
}

const zeros = (n: number) => Array.from({ length: n }, () => 0)

/** A clean standing pose: claws folded in front, the eyes up, the mouth shut. */
export const FROZEN: CangrejoPose = {
  bob: 0,
  sway: 0,
  roll: 0,
  breath: 1,
  swing: zeros(8),
  lift: zeros(8),
  fold: zeros(8),
  clawOut: [0, 0],
  clawUp: [0, 0],
  clawFold: [0, 0],
  wristUp: [0, 0],
  handTurn: [0, 0],
  handPitch: [0, 0],
  pinch: [0, 0],
  eyeFold: [0, 0],
  eyeYaw: [0, 0],
  mouth: 0,
  flutter: 0,
}

/** How much of each motion (1 = as designed, 0 = still) and the clip's rate. */
export interface CangrejoAmount {
  legs: number
  claws: number
  eyes: number
  mouth: number
  bob: number
  rate: number
}
export const CANGREJO_AMOUNT: CangrejoAmount = { legs: 1, claws: 1, eyes: 1, mouth: 1, bob: 1, rate: 1 }

/** one scuttle stride (s): quick, a crab's */
const STRIDE = 0.62
/** strides each way before the scuttle turns back (it travels sideways, to and fro, across its spot) */
const RUN = 3
/** alternating groups: L0, R1, L2, R3 step together, then R0, L1, R2, L3, with a small wave front to back */
const legPhase = (li: number) => {
  const j = li >> 1
  const left = li % 2 === 0
  const group = (j % 2 === 0) === left ? 0 : Math.PI
  return group - j * 0.3
}

/** The gait alone at gait time g (s), on the spot: the legs in alternating groups, the body level. */
function gait(g: number, a: CangrejoAmount): CangrejoPose {
  const ph = (2 * Math.PI * g) / STRIDE
  const swing: number[] = []
  const lift: number[] = []
  const fold: number[] = []
  for (let li = 0; li < 8; li++) {
    const p = ph + legPhase(li)
    const s = legSide(li)
    // on the ground the leading side's feet pull in and the trailing side's push out (the fold), so the body is carried
    // sideways; lifted, they swing a little forward and back (no drift forward: the crab goes straight sideways)
    const up = Math.max(0, Math.cos(p)) ** 1.3
    swing.push(a.legs * 0.07 * up * Math.sin(p))
    lift.push(a.legs * (0.3 * up - 0.03))
    fold.push(a.legs * (s * 0.14 * Math.sin(p) + 0.16 * up))
  }
  return {
    ...FROZEN,
    bob: a.bob * 0.005 * Math.sin(2 * ph),
    sway: 0,
    roll: a.bob * 0.02 * Math.sin(ph),
    swing,
    lift,
    fold,
    clawOut: [a.claws * 0.04 * Math.sin(ph), -a.claws * 0.04 * Math.sin(ph)],
    clawUp: [a.claws * 0.05 * Math.sin(2 * ph), a.claws * 0.05 * Math.sin(2 * ph + 0.5)],
    eyeYaw: [a.eyes * 0.15, a.eyes * 0.15],
  }
}

/**
 * The sideways scuttle: the gait carries the crab sideways across its spot, RUN strides one way, then the gait runs
 * backward and it scuttles back (a crab turns about on the spot without turning round). The body's travel (the root's z)
 * is the gait's measured speed × the gait time, so the planted feet stay put on the ground.
 */
export function walkPose(t: number, reach?: EatReach, a: CangrejoAmount = CANGREJO_AMOUNT): CangrejoPose {
  const span = RUN * STRIDE
  const u = (((t * a.rate) % (2 * span)) + 2 * span) % (2 * span)
  // the gait time: up for one run, back down the next (so the gait, and the travel, reverse)
  const g = u < span ? u : 2 * span - u
  const pose = gait(g, a)
  pose.sway = (reach?.walk ?? 0) * a.legs * (g - span / 2)
  return pose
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

/**
 * Standing about: a slow breath, the eye stalks swivelling each on its own (one now and then folding down and popping
 * back up), the claws flexing (one, then the other, opening and closing), the mouthplates fluttering, a leg shifting
 * its grip now and then.
 */
export function idlePose(t: number, _reach?: EatReach, a: CangrejoAmount = CANGREJO_AMOUNT): CangrejoPose {
  const breath = Math.sin((2 * Math.PI * t) / 3)
  const pulse = (period: number, at: number, w = 0.09) => {
    const x = (t % period) / period
    return Math.exp(-(((x - at) / w) ** 2))
  }
  const lift = zeros(8)
  const fold = zeros(8)
  const step = 0.9
  const order = [0, 5, 2, 7, 1, 4, 3, 6]
  const leg = order[Math.floor(t / step) % 8]!
  const k = (t % step) / step
  lift[leg] = a.legs * 0.14 * Math.sin(Math.PI * k)
  fold[leg] = a.legs * 0.08 * Math.sin(Math.PI * k)
  // the mouthplates flutter in bursts
  const burst = pulse(3.3, 0.5, 0.12)
  return {
    ...FROZEN,
    bob: a.bob * 0.003 * breath,
    breath: 1 + a.bob * 0.012 * breath,
    lift,
    fold,
    clawOut: [a.claws * 0.05 * Math.sin(t * 0.7), a.claws * 0.05 * Math.sin(t * 0.7 + 0.5)],
    clawUp: [a.claws * (0.03 * breath + 0.12 * pulse(4.4, 0.25)), a.claws * (0.03 * breath + 0.12 * pulse(4.4, 0.62))],
    handPitch: [a.claws * 0.15 * pulse(4.4, 0.25), a.claws * 0.15 * pulse(4.4, 0.62)],
    pinch: [a.claws * 0.55 * pulse(4.4, 0.25, 0.07), a.claws * 0.55 * pulse(4.4, 0.62, 0.07)],
    eyeYaw: [a.eyes * 0.45 * Math.sin(t * 0.9), a.eyes * 0.45 * Math.sin(t * 0.7 + 1.3)],
    eyeFold: [a.eyes * 1.0 * pulse(6.2, 0.7, 0.05), a.eyes * 0.15 * Math.sin(t * 1.3) ** 2],
    mouth: a.mouth * 0.12 * burst,
    flutter: a.mouth * burst * Math.sin(t * 28),
  }
}

/** one meal (s): reach a paper scrap with the left claw, bring it to the mouth, nibble, done */
export const EAT = 7.5
/** the eat clip's moments: the claw closes on the scrap, it's held at the mouth, finished */
export const EAT_AT = { grab: 1.2, held: 2.4, done: 6.0 }
/** the scrap's share left at time u (1 whole … 0 gone) */
export const scrapLeft = (u: number) => 1 - 0.6 * smooth(EAT_AT.held, EAT_AT.done, u) - 0.4 * smooth(EAT_AT.done - 0.1, EAT_AT.done + 0.15, u)
/** how far the scrap has been carried from the ground to the claw (0 … 1) */
export const scrapGrab = (u: number) => smooth(EAT_AT.grab - 0.05, EAT_AT.grab + 0.12, u)

/**
 * Eating: the left claw (C's small one) reaches down and forward, opens and closes on a paper scrap (–1.2 s); folds back and holds it
 * to the mouth (–2.4 s) as the mouthplates part wide; nibbles (the plates working, one ahead of the other, the claw
 * pushing it in a little at a time) until it's gone (–6 s); the plates close and the claw settles back. The right claw
 * swings out of the way and the eyes look down at the food.
 */
export function eatPose(t: number, reach?: EatReach, a: CangrejoAmount = CANGREJO_AMOUNT): CangrejoPose {
  const u = (t * a.rate) % EAT
  const down = keyed([[0, 0], [0.9, 1], [EAT_AT.grab + 0.1, 1], [EAT_AT.held - 0.2, 0]], u)
  const hold = keyed([[EAT_AT.grab + 0.05, 0], [EAT_AT.held - 0.1, 1], [EAT_AT.done, 1], [EAT_AT.done + 1.0, 0]], u)
  const open = keyed([[0.2, 0], [0.75, 1], [EAT_AT.grab - 0.06, 1], [EAT_AT.grab + 0.06, 0]], u)
  const gape = keyed([[EAT_AT.held - 0.6, 0], [EAT_AT.held - 0.1, 1], [EAT_AT.done, 1], [EAT_AT.done + 0.4, 0]], u)
  const cp = 2 * Math.PI * 2.2 * (u - EAT_AT.held)
  const nibble = smooth(EAT_AT.held, EAT_AT.held + 0.2, u) * (1 - smooth(EAT_AT.done - 0.2, EAT_AT.done, u))
  const breath = Math.sin((2 * Math.PI * t) / 3)
  const g = reach?.ground ?? zeros(6)
  const m = reach?.mouth ?? zeros(6)
  const rc = (i: number) => a.claws * ((g[i] ?? 0) * down + (m[i] ?? 0) * hold)
  // the claw pushes the scrap in a little with each nibble
  const push = 0.04 * nibble * Math.max(0, Math.sin(cp))
  return {
    ...FROZEN,
    bob: a.bob * (-0.012 * down + 0.002 * breath),
    breath: 1 + a.bob * 0.01 * breath,
    roll: a.bob * 0.03 * down,
    lift: zeros(8).map((_, li) => (li < 2 ? a.legs * -0.05 * down : 0)),
    clawOut: [rc(0), a.claws * 0.22 * Math.max(down, hold)],
    clawUp: [rc(1), a.claws * 0.08 * Math.max(down, hold)],
    clawFold: [rc(2) + a.claws * push, 0],
    wristUp: [rc(3), 0],
    handTurn: [rc(4), 0],
    handPitch: [rc(5), 0],
    pinch: [a.claws * 0.6 * open, 0],
    eyeFold: [a.eyes * -0.15 * Math.max(down, hold), a.eyes * -0.15 * Math.max(down, hold)],
    eyeYaw: [a.eyes * -0.25 * down, a.eyes * -0.35 * down],
    mouth: a.mouth * (0.85 * gape + 0.18 * nibble * Math.sin(cp)),
    flutter: a.mouth * nibble * Math.sin(cp * 0.5),
  }
}

/** one claw display (s) */
export const WAVE = 5.2

/**
 * The claw display: the body rises on straightened legs, both claws swing up and out wide open, wave (alternating, a
 * few beats), then snap shut together with a jolt and come back down.
 */
export function wavePose(t: number, reach?: EatReach, a: CangrejoAmount = CANGREJO_AMOUNT): CangrejoPose {
  const u = (t * a.rate) % WAVE
  const raise = keyed([[0, 0], [0.6, 1], [4.2, 1], [5.0, 0]], u)
  const open = keyed([[0.2, 0], [0.7, 1], [3.55, 1], [3.68, 0]], u)
  const snap = u > 3.6 && u < 4.1 ? Math.sin(((u - 3.6) / 0.5) * Math.PI) * Math.exp(-(u - 3.6) * 4) : 0
  const beat = Math.sin(2 * Math.PI * 1.6 * (u - 0.6)) * smooth(0.6, 1.0, u) * (1 - smooth(3.3, 3.6, u))
  const d = reach?.display[0] ?? zeros(6)
  const e = reach?.display[1] ?? zeros(6)
  return {
    ...FROZEN,
    bob: a.bob * (0.035 * raise + 0.012 * snap),
    lift: zeros(8).map(() => a.legs * -0.1 * raise),
    fold: zeros(8).map(() => a.legs * -0.12 * raise),
    // both claws raised high and out to the sides, the fingers to the sky (solved per claw and shape), waving in turn
    clawOut: [a.claws * (d[0]! * raise + 0.18 * beat), a.claws * (e[0]! * raise - 0.18 * beat)],
    clawUp: [a.claws * (d[1]! * raise + 0.06 * beat - 0.06 * snap), a.claws * (e[1]! * raise - 0.06 * beat - 0.06 * snap)],
    clawFold: [a.claws * d[2]! * raise, a.claws * e[2]! * raise],
    wristUp: [a.claws * (d[3]! * raise + 0.12 * beat - 0.12 * snap), a.claws * (e[3]! * raise - 0.12 * beat - 0.12 * snap)],
    handTurn: [a.claws * d[4]! * raise, a.claws * e[4]! * raise],
    handPitch: [a.claws * d[5]! * raise, a.claws * e[5]! * raise],
    pinch: [a.claws * 0.85 * open, a.claws * 0.85 * open],
    eyeFold: [a.eyes * -0.2 * raise, a.eyes * -0.2 * raise],
    eyeYaw: [a.eyes * 0.2 * beat, a.eyes * 0.2 * beat],
  }
}

const q0 = new THREE.Quaternion()
const q1 = new THREE.Quaternion()
const vAxis = new THREE.Vector3()
const Y = new THREE.Vector3(0, 1, 0)
const Z = new THREE.Vector3(0, 0, 1)
const X = new THREE.Vector3(1, 0, 0)
/** the horizontal axis a limb (heading h) lifts about: + turns h upward */
const liftAxis = (h: V3) => vAxis.set(...norm(cross(h, UP)))

/** Sets the rig's bones (in BONES order) to a pose; the directions are the model's. */
export function applyPose(bones: THREE.Bone[], pose: CangrejoPose, model: { legDir: V3[]; clawDir: V3[]; clawHinge: V3[] }) {
  const root = bones[0]!
  root.position.set(0, pose.bob, pose.sway)
  root.quaternion.setFromAxisAngle(X, pose.roll)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.5)
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? 1 : -1
    // the stalk folds back about its base (and a little out), swivels about the vertical
    bones[EYE_BONE + i]!.quaternion.setFromAxisAngle(Y, pose.eyeYaw[i]!).multiply(q1.setFromAxisAngle(Z, pose.eyeFold[i]!))
    // the plates swing open forward and out about their outer edges, one a little ahead of the other
    bones[MX_BONE + i]!.quaternion.setFromAxisAngle(Y, -s * (pose.mouth + 0.08 * s * pose.flutter))
  }
  for (let li = 0; li < 8; li++) {
    const s = legSide(li)
    const h = model.legDir[li]!
    const b = LEG_BONE + li * 3
    q0.setFromAxisAngle(Y, s * (pose.swing[li] ?? 0))
    bones[b]!.quaternion.copy(q0).multiply(q1.setFromAxisAngle(liftAxis(h), pose.lift[li] ?? 0))
    bones[b + 1]!.quaternion.setFromAxisAngle(liftAxis(h), -(pose.fold[li] ?? 0))
    bones[b + 2]!.quaternion.setFromAxisAngle(liftAxis(h), -0.5 * (pose.fold[li] ?? 0))
  }
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? 1 : -1
    const b = CLAW_BONE + i * 4
    q0.setFromAxisAngle(Y, -s * pose.clawOut[i]!)
    bones[b]!.quaternion.copy(q0).multiply(q1.setFromAxisAngle(liftAxis(model.clawDir[i]!), pose.clawUp[i]!))
    bones[b + 1]!.quaternion.setFromAxisAngle(Y, s * pose.clawFold[i]!).multiply(q1.setFromAxisAngle(liftAxis(model.clawDir[i]!), pose.wristUp[i]!))
    const hinge = vAxis.set(...model.clawHinge[i]!)
    bones[b + 2]!.quaternion.setFromAxisAngle(Y, s * pose.handTurn[i]!).multiply(q1.setFromAxisAngle(hinge, pose.handPitch[i]!))
    bones[b + 3]!.quaternion.setFromAxisAngle(vAxis.set(...model.clawHinge[i]!), pose.pinch[i]!)
  }
}

/**
 * The eat clip's reach, solved once per shape by forward kinematics on the rest pivots: the left claw's [out, up,
 * fold, turn, pitch] that put the point between its finger tips on a scrap on the ground ahead of it, and then just in
 * front of the mouthplates (coordinate descent, a small pull toward rest so it doesn't wring the arm).
 */
function solveReach(lay: Layout): EatReach {
  const bones = BONES.map(() => new THREE.Bone())
  bones.forEach((b, i) => {
    const parent = BONE_PARENT[i]!
    const pv = lay.pivots[i]!
    const pp: V3 = parent < 0 ? [0, 0, 0] : lay.pivots[parent]!
    b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
    if (parent >= 0) bones[parent]!.add(b)
  })
  const w = new THREE.Vector3()
  const wp = new THREE.Vector3()
  /** where claw `i`'s grip is with that claw's angles v ([out, up, fold, wrist up, turn, pitch]); wp its hand's pivot */
  const tipAt = (v: number[], i: number): V3 => {
    const pick = (k: number): [number, number] => (i === 0 ? [v[k]!, 0] : [0, v[k]!])
    const pose: CangrejoPose = { ...FROZEN, clawOut: pick(0), clawUp: pick(1), clawFold: pick(2), wristUp: pick(3), handTurn: pick(4), handPitch: pick(5) }
    applyPose(bones, pose, lay)
    bones[0]!.updateMatrixWorld(true)
    const hand = bones[CLAW_BONE + i * 4 + 2]!
    const hp = lay.pivots[CLAW_BONE + i * 4 + 2]!
    const tip = lay.clawTips[i]!
    w.set(tip[0] - hp[0], tip[1] - hp[1], tip[2] - hp[2]).applyMatrix4(hand.matrixWorld)
    hand.getWorldPosition(wp)
    return [w.x, w.y, w.z]
  }
  /** the angles that bring claw i's grip to `target`; with `upright`, the fingers also point up (the display) */
  const solve = (target: V3, start: number[], i = 0, upright = 0) => {
    const v = [...start]
    const cost = (x: number[]) => {
      const p = tipAt(x, i)
      const d = norm([p[0] - wp.x, p[1] - wp.y, p[2] - wp.z])
      return len(sub(p, target)) ** 2 + 0.0015 * x.reduce((s, a) => s + a * a, 0) + upright * (1 - d[1]) ** 2
    }
    let c = cost(v)
    for (let step = 0.4; step > 0.002; step *= 0.6)
      for (let it = 0; it < 10; it++) {
        let moved = false
        for (let k = 0; k < v.length; k++)
          for (const d of [step, -step]) {
            const x = [...v]
            x[k] = x[k]! + d
            const cx = cost(x)
            if (cx < c) {
              c = cx
              v.splice(0, v.length, ...x)
              moved = true
            }
          }
        if (!moved) break
      }
    return v
  }
  const tip0 = lay.clawTips[0]!
  // the scrap: on the ground ahead of the left claw's tip and a little in toward the middle
  const scrap: V3 = [tip0[0] + 0.04, 0.012, tip0[2] * 0.75]
  const ground = solve([scrap[0], 0.035, scrap[2]], [0, -0.3, 0, 0, 0, -0.3])
  const mouth = solve([lay.mouth[0] + 0.035, lay.mouth[1] + 0.005, 0.014], [0, 0.1, 0.6, 0, 0.4, 0])
  // the display: each grip high and well out to its side (beside the shell, never in front of the face), the fingers to
  // the sky
  const top = lay.pivots[EYE_BONE]![1] + 0.3
  const display = [0, 1].map((i) => {
    const root = lay.pivots[CLAW_BONE + i * 4]!
    const s = i === 0 ? 1 : -1
    return solve([root[0] - 0.02, top, s * (Math.abs(root[2]) + 0.42)], [0.6, 0.4, -0.3, 0.8, 0, 0.4], i, 0.02)
  }) as [number[], number[]]

  // the scuttle's speed: each foot's sideways slide (in the body's frame) while it's planted, averaged over the legs
  // and a stride; the body moves the other way at that speed
  let dz = 0
  let dt = 0
  const N = 120
  const foot = new THREE.Vector3()
  const prev: (number | null)[] = lay.feet.map(() => null)
  for (let k = 0; k <= N; k++) {
    const g = (k / N) * STRIDE
    const pose = gait(g, CANGREJO_AMOUNT)
    applyPose(bones, { ...pose, bob: 0, roll: 0 }, lay)
    bones[0]!.updateMatrixWorld(true)
    const ph = (2 * Math.PI * g) / STRIDE
    lay.feet.forEach((f, li) => {
      const b = LEG_BONE + li * 3 + 2
      const pv = lay.pivots[b]!
      foot.set(f[0] - pv[0], f[1] - pv[1], f[2] - pv[2]).applyMatrix4(bones[b]!.matrixWorld)
      const planted = Math.cos(ph + legPhase(li)) <= 0
      const p = prev[li]
      if (planted && p !== null && p !== undefined) {
        dz += foot.z - p
        dt += STRIDE / N
      }
      prev[li] = planted ? foot.z : null
    })
  }
  const walk = dt > 0 ? -dz / dt : 0
  return { ground, mouth, display, scrap, walk }
}

/** The blinks (a cartoon's, every animal blinks): every 3–4 s at uneven gaps with the odd double blink, over one
 * BLINK_PERIOD (s, repeating); each closes quickly, holds a moment and opens slower. */
const BLINKS = [1.3, 4.6, 7.9, 8.22, 11.5]
const BLINK_PERIOD = 14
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
