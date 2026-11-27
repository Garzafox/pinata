// PROTOTYPE — el alacrán, the piñata scorpion (a striped bark scorpion, Centruroides vittatus, as in Nuevo León), the
// first arthropod: built procedurally once, standing, then posed by bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts) for the prosoma and mesosoma: a soft underbody, a domed
//             carapace (a rounded trapezoid, narrower in front) with a low eye mound, and seven tergite plates laid like
//             shingles, each tilted rear-up so its rim overhangs the next, all cut flat underneath so the shell's lip
//             stands out over the pale underbody. The eye sockets and the mouth (a pocket under the carapace's front,
//             behind the chelicerae) are carved into it.
//   pieces  — everything that moves on its own is a rigid piece meshed on its own and riding one bone (the gallo's
//             wings, the colibrí's): 8 legs of 3 segments (femur, patella-tibia, tarsus), two pedipalps (femur, patella,
//             the chela's hand with its fixed finger, the movable finger), two chelicerae (the mouth's small pincer
//             jaws, which part sideways) and the tail (metasoma): five bead segments and the telson with its stinger.
//             Each joint is a sphere about its pivot shared by both pieces, so a bend never opens a gap.
//             Alacrán space: +x forward (pincers), +y up (the ground is y = 0), +z the alacrán's left.
//   regions — a 3D grid of band regions painted per part, by each part's own coordinates (the stripes by a plate's own
//             width, the rings by a tail bead's own length, the cuffs from each leg joint), so both kept shapes take the
//             one palette on purpose. ../paper/tileMaterial.ts lays paper tiles over it.
//   skin    — rigid: every vertex rides its piece's bone (weight 1); the stage poses the bones.
//   flaps   — short outline flaps on the legs only (fine hairs); crepe streamer cards on CA's telson.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps, seeded } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, hitSurface, smin, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** The two kept variants (the user's picks, a build argument each): AA the real slender build (shape A) in its own
 * straw-amber stripes, CA the emperor-heavy fiesta shape (shape C, its crepe streamers kept) in those same colours. */
export type AlacranVariant = 'AA' | 'CA'
/** the two shapes the kept variants are built on */
type ShapeKey = 'A' | 'C'

/** Paper tile size — the fox's paper (tiles stay the fox's size on every piñata). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell for the body (it is small next to the burro: the shingle rims need finer cells) and for the rigid
 * pieces (thin legs and fingers: at least ~2 cells across their thinnest radius, see pieceH). */
const BODY_H = 0.0075
const PIECE_H = 0.0055
/** The body's simplification (about half a body cell, the normals weighed 3, the mouth's ink 3) and the pieces' (their
 * cells are finer, so is the error). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0035, weights: { normal: 3, ink: 3 } }
const PIECE_SIMPLIFY: SimplifySettings = { error: 0.0022, weights: { normal: 2.5 } }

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
 * One variant's proportions, in design units (multiplied by `size` when the parts are laid out: built at its real
 * size, never shrunk afterwards, so its tiles stay the fox's). Measured from the photos (docs/reference/animals/alacran,
 * see SOURCES.md): carapace : mesosoma : metasoma : telson ≈ 1 : 2.2 : 2.5 : 0.6 for the real one (A); C departs from
 * it on purpose.
 */
interface Shape {
  size: number
  /** the eyes' scale (EyeStyle.scale) */
  eye: number
  /** the carapace: centre, radii (half-length, half-height, half-width), narrowing toward the front, plan roundness
   * (2 = an ellipse, higher = squarer) and how much its height falls off toward the sides */
  cara: { c: V3; r: V3; taper: number; n: number; dome: number }
  /** the shell's flat underside (carapace and plates are cut flat here, overhanging the underbody) */
  cutY: number
  /** the soft underbody: a tube front → rear (z radii; its height is `flat` of that) */
  core: { pts: V3[]; r: number[]; flat: number }
  /** the tergites: the first plate's front (x), each plate's length along x, their half-widths front → rear, the top
   * line's height front → rear, each plate's half-height and rear-up tilt (rad) */
  plates: { front: number; len: number; w: number[]; top: number[]; ry: number; tilt: number }
  /** the eye mound: how far back from the carapace's front (fraction of its length), radii */
  mound: { at: number; r: V3 }
  /** the legs, front pair (0) to back (3): roots (x; y, z shared), headings (deg from +x, outward), reach (× the
   * leg's 2D layout), the layout as [out, height] of knee, ankle and foot, radii [femur, tibia, tarsus, tip] */
  legs: { x: number[]; y: number; z: number; heading: number[]; reach: number[]; knee: [number, number]; ankle: [number, number]; foot: [number, number]; r: [number, number, number, number] }
  /** the pedipalps (left side; the right mirrors it): root → femur end → patella end → the hand's front, the fixed
   * finger's length; radii [femur, patella], the hand [half-length past its ends, half-height, half-width], finger */
  palp: { root: V3; p1: V3; p2: V3; p3: V3; finger: number; r: [number, number]; hand: [number, number, number]; fingerR: number }
  /** the chelicerae: base x → front x, height, radius */
  cheli: { x0: number; x1: number; y: number; r: number }
  /** the tail: its root (on the last plate), each bead's length and radius, the six headings (deg, in the side plane:
   * 180 = straight back, 90 = up, 0 = forward) of the five beads and the telson, the bulb [half-length, radius], the
   * stinger's length and root radius */
  tail: { start: V3; len: number[]; r: number[]; dir: number[]; bulb: [number, number]; sting: number; stingR: number }
  /** crepe streamers hanging off the telson (C) */
  streamers: boolean
}

const SHAPES: Record<ShapeKey, Shape> = {
  // A · Alacrán rayado: the real striped bark scorpion's slender build — a long thin tail curled high, slim pincers
  // with long fingers, long legs
  A: {
    size: 0.85,
    eye: 0.62,
    cara: { c: [0.25, 0.112, 0], r: [0.15, 0.062, 0.122], taper: 0.36, n: 2.6, dome: 0.4 },
    cutY: 0.074,
    core: { pts: [[0.31, 0.086, 0], [0.15, 0.09, 0], [-0.15, 0.09, 0], [-0.36, 0.1, 0]], r: [0.07, 0.1, 0.098, 0.055], flat: 0.52 },
    plates: { front: 0.13, len: 0.07, w: [0.13, 0.142, 0.15, 0.15, 0.142, 0.122, 0.085], top: [0.165, 0.168, 0.168, 0.166, 0.162, 0.157, 0.15], ry: 0.072, tilt: -0.26 },
    mound: { at: 0.42, r: [0.065, 0.026, 0.075] },
    legs: {
      x: [0.33, 0.27, 0.2, 0.13],
      y: 0.066,
      z: 0.06,
      heading: [48, 74, 104, 132],
      reach: [0.86, 0.95, 1.05, 1.16],
      knee: [0.135, 0.2],
      ankle: [0.285, 0.1],
      foot: [0.365, 0.012],
      r: [0.028, 0.024, 0.019, 0.011],
    },
    palp: { root: [0.34, 0.085, 0.05], p1: [0.44, 0.13, 0.19], p2: [0.6, 0.135, 0.205], p3: [0.71, 0.12, 0.16], finger: 0.15, r: [0.03, 0.033], hand: [0.03, 0.044, 0.05], fingerR: 0.019 },
    cheli: { x0: 0.35, x1: 0.43, y: 0.084, r: 0.024 },
    tail: { start: [-0.34, 0.13, 0], len: [0.105, 0.112, 0.118, 0.128, 0.148], r: [0.043, 0.041, 0.04, 0.039, 0.038], dir: [132, 98, 62, 22, -24, -78], bulb: [0.058, 0.043], sting: 0.085, stingR: 0.019 },
    streamers: false,
  },
  // C · Alacrán de fiesta: an emperor-scorpion-heavy take of A — a broad body, big broad pincers on thick arms, a thick
  // tail ending in a big bulb with crepe streamers, sturdy legs
  C: {
    size: 0.85,
    eye: 0.6,
    cara: { c: [0.25, 0.118, 0], r: [0.155, 0.068, 0.138], taper: 0.3, n: 2.6, dome: 0.38 },
    cutY: 0.078,
    core: { pts: [[0.31, 0.09, 0], [0.15, 0.094, 0], [-0.15, 0.094, 0], [-0.36, 0.104, 0]], r: [0.08, 0.115, 0.112, 0.065], flat: 0.52 },
    plates: { front: 0.13, len: 0.07, w: [0.148, 0.162, 0.172, 0.172, 0.164, 0.142, 0.1], top: [0.175, 0.178, 0.178, 0.176, 0.172, 0.166, 0.158], ry: 0.076, tilt: -0.26 },
    mound: { at: 0.42, r: [0.068, 0.027, 0.078] },
    legs: {
      x: [0.33, 0.27, 0.2, 0.13],
      y: 0.068,
      z: 0.065,
      heading: [48, 74, 104, 132],
      reach: [0.84, 0.92, 1.01, 1.1],
      knee: [0.13, 0.2],
      ankle: [0.27, 0.1],
      foot: [0.345, 0.014],
      r: [0.035, 0.03, 0.024, 0.013],
    },
    palp: { root: [0.34, 0.09, 0.055], p1: [0.43, 0.14, 0.21], p2: [0.57, 0.15, 0.235], p3: [0.72, 0.135, 0.19], finger: 0.12, r: [0.042, 0.048], hand: [0.04, 0.07, 0.092], fingerR: 0.028 },
    cheli: { x0: 0.35, x1: 0.44, y: 0.088, r: 0.027 },
    tail: { start: [-0.34, 0.14, 0], len: [0.1, 0.106, 0.112, 0.12, 0.138], r: [0.053, 0.052, 0.051, 0.05, 0.049], dir: [130, 96, 60, 20, -26, -80], bulb: [0.075, 0.064], sting: 0.085, stingR: 0.026 },
    streamers: true,
  },
}

/** each kept variant's shape */
const VARIANT_SHAPE: Record<AlacranVariant, ShapeKey> = { AA: 'A', CA: 'C' }
/** the eye scale per variant (the stage's EyeStyle takes it; the build places the sockets with it) */
export const EYE_SCALE: Record<AlacranVariant, number> = { AA: SHAPES.A.eye * SHAPES.A.size, CA: SHAPES.C.eye * SHAPES.C.size }

/**
 * A soft rounded slab (the carapace, a tergite): an ellipsoid whose plan is a superellipse of power `n` (squarer as n
 * grows), narrowing toward its front by `taper`, its height falling off toward the sides by `dome`, tilted about z by
 * `tilt` (+ lifts its front), and cut flat underneath at `cutY` (a smooth max), so its rim overhangs what lies under it.
 * Its distance is a lower bound (exact enough at the surface for blends and painting).
 */
function slab(name: string, c: V3, r: V3, k: number, o: { n?: number; taper?: number; dome?: number; tilt?: number; cutY?: number }): Part {
  const n = o.n ?? 2
  const taper = o.taper ?? 0
  const dome = o.dome ?? 0
  const ct = Math.cos(o.tilt ?? 0)
  const st = Math.sin(o.tilt ?? 0)
  const local = (x: number, y: number, z: number) => {
    const dx = x - c[0]
    const dy = y - c[1]
    return { lx: dx * ct + dy * st, ly: -dx * st + dy * ct, lz: z - c[2] }
  }
  const raw = (x: number, y: number, z: number) => {
    const { lx, ly, lz } = local(x, y, z)
    const g = Math.min(1.6, Math.max(0.45, 1 - (taper * lx) / r[0]))
    const zz = Math.abs(lz / (r[2] * g))
    const ry = r[1] * (1 - dome * Math.min(1, zz * zz))
    const q = Math.hypot(lx / r[0], ly / ry)
    const F = (q ** n + zz ** n) ** (1 / n)
    return (F - 1) * Math.min(r[0], ry, r[2] * g)
  }
  return {
    name,
    k,
    bc: c,
    br: Math.max(...r) * 1.6,
    dist: (x, y, z) => {
      const d = raw(x, y, z)
      return o.cutY === undefined ? d : -smin(-d, y - o.cutY, 0.006)
    },
    info(x, y, z, out) {
      const { lx, ly, lz } = local(x, y, z)
      out.t = (lx / r[0] + 1) / 2
      out.a = Math.atan2(lz, ly)
      out.r = Math.hypot(ly, lz)
    },
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['body', 'stripe', 'pale', 'belly', 'tip', 'band1', 'band2', 'band3', 'cheli', 'sting'] as const
export type Region = (typeof REGIONS)[number]
/** The colours (A's, both kept variants'): straw-amber, two dark slate stripes down the back and a dark eye triangle,
 * paler legs and belly, a dark red telson and fingers; turquoise, hot-pink and marigold cuffs, rings and pincer tips. */
export const PALETTE: Record<Region, Rgb> = {
  body: [0xe2, 0xb0, 0x5c],
  stripe: [0x5a, 0x4c, 0x56],
  pale: [0xf2, 0xd6, 0x92],
  belly: [0xf6, 0xe4, 0xb6],
  tip: [0x8e, 0x3e, 0x24],
  band1: [0x1c, 0xb5, 0xb0],
  band2: [0xee, 0x2a, 0x8a],
  band3: [0xfb, 0xc0, 0x1e],
  cheli: [0xf8, 0xe6, 0xbc],
  sting: [0x3a, 0x16, 0x10],
}
/** regions without paper (plain colour): the stinger */
export const BARE_REGIONS: Region[] = ['sting']
export const alacranPaper = (): Paper => ({
  colors: REGIONS.map((r) => PALETTE[r]),
  tileW: TILE_W,
  tileH: TILE_H,
  vox: VOX,
})
const RINGS: Region[] = ['band1', 'band2', 'band3']

/** what each part is, for painting and skinning */
type Kind = 'core' | 'cara' | 'mound' | 'plate' | 'femur' | 'tibia' | 'tarsus' | 'pfemur' | 'patella' | 'hand' | 'fixed' | 'finger' | 'cheli' | 'fang' | 'bead' | 'bulb' | 'sting'
interface Tag {
  kind: Kind
  /** a plate's or a bead's index (front → rear, base → tip) */
  i: number
  /** a part's length along its axis (absolute units) */
  len: number
  /** a plate's half-width (absolute) */
  w: number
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
/** root · chelicerae · each leg's femur, tibia, tarsus · each palp's femur, patella, hand, movable finger · the five
 * tail beads and the telson */
export const BONES = [
  'root',
  'chelL',
  'chelR',
  ...LEG_KEYS.flatMap((k) => [`fem${k}`, `tib${k}`, `tar${k}`]),
  ...['L', 'R'].flatMap((s) => [`pfem${s}`, `ppat${s}`, `hand${s}`, `finger${s}`]),
  'tail1',
  'tail2',
  'tail3',
  'tail4',
  'tail5',
  'telson',
] as const
export const CHEL_BONE = 1
export const LEG_BONE = 3
export const PALP_BONE = 27
export const TAIL_BONE = 35
export const TELSON_BONE = 40
export const BONE_PARENT: number[] = BONES.map((_, i) => {
  if (i === 0) return -1
  if (i < LEG_BONE) return 0
  if (i < PALP_BONE) return (i - LEG_BONE) % 3 === 0 ? 0 : i - 1
  if (i < TAIL_BONE) return (i - PALP_BONE) % 4 === 0 ? 0 : i - 1
  return i === TAIL_BONE ? 0 : i - 1
})

// ── layout ──────────────────────────────────────────────────────────────────
interface Piece {
  bone: number
  parts: Part[]
  h: number
}

interface Layout {
  body: Part[]
  pieces: Piece[]
  tags: Map<string, Tag>
  pivots: V3[]
  /** each leg's heading (horizontal, outward), each palp femur's */
  legDir: V3[]
  palpDir: V3[]
  /** the fixed fingers' tips (rest), left and right */
  clawTips: V3[]
  /** the telson's bulb (centre, radius) for the streamers */
  bulb: { c: V3; r: number; dir: V3 }
  /** the chelicerae's front (the mouth) */
  mouth: V3
}

function layout(sh: Shape): Layout {
  const S = sh.size
  const P = (v: V3): V3 => mul(v, S)
  const tags = new Map<string, Tag>()
  const tag = (name: string, kind: Kind, i = 0, l = 0, w = 0) => tags.set(name, { kind, i, len: l, w })
  const pivots: V3[] = BONES.map(() => [0, 0, 0])

  // the body: the soft underbody first, then the carapace and the plates over it (crisp blends, so the plates' rims
  // read as grooves), the eye mound blended broadly into the carapace's top
  const body: Part[] = []
  const coreR = sh.core.r.map((r) => r * S)
  const coreTube = tube('core', sh.core.pts.map(P), coreR, 0)
  const flat = sh.core.flat
  const coreC = P(sh.core.pts[1]!)
  body.push({
    ...coreTube,
    dist: (x, y, z) => coreTube.dist(x, coreC[1] + (y - coreC[1]) / flat, z) * flat,
    info: (x, y, z, out) => coreTube.info(x, coreC[1] + (y - coreC[1]) / flat, z, out),
  })
  tag('core', 'core')
  const cut = sh.cutY * S
  body.push(slab('cara', P(sh.cara.c), P(sh.cara.r), 0.008, { n: sh.cara.n, taper: sh.cara.taper, dome: sh.cara.dome, cutY: cut }))
  tag('cara', 'cara')
  const pl = sh.plates
  for (let i = 0; i < 7; i++) {
    const x = (pl.front - pl.len * (i + 0.5)) * S
    const ry = pl.ry * S
    const w = pl.w[i]! * S
    // each plate a little longer than the spacing, so the shingles overlap; centred so its top is the top line
    body.push(slab(`plate${i}`, [x, pl.top[i]! * S - ry, 0], [pl.len * 0.62 * S, ry, w], 0.005, { n: 3.2, dome: 0.32, tilt: pl.tilt, cutY: cut }))
    tag(`plate${i}`, 'plate', i, pl.len * S, w)
  }
  const plain0 = fieldOf(body)
  const cr = sh.cara.r
  const moundX = (sh.cara.c[0] + cr[0] * (1 - 2 * sh.mound.at)) * S
  const top = hitSurface(plain0, [moundX, 0.5, 0], [0, -1, 0], 0.6).p
  // low and broad, blended wide (a taller, narrower one stood up between the sockets as a little horn)
  body.push(ellipsoid('mound', add(top, [0, -sh.mound.r[1] * 0.85 * S, 0]), P(sh.mound.r), 0.05))
  tag('mound', 'mound')

  const pieces: Piece[] = []
  const pieceH = (rMin: number) => Math.min(PIECE_H, rMin / 2.3)

  // legs: femur up and out to the knee (the highest point), the patella-tibia down and out, the tarsus to the ground
  const L = sh.legs
  const legDir: V3[] = []
  LEG_KEYS.forEach((key, li) => {
    const j = li >> 1
    const s = legSide(li)
    const th = deg(L.heading[j]!)
    const h: V3 = [Math.cos(th), 0, Math.sin(th) * s]
    legDir.push(h)
    const root: V3 = P([L.x[j]!, L.y, L.z * s])
    const at = ([u, y]: [number, number]): V3 => [root[0] + h[0] * u * S * L.reach[j]!, y * S, root[2] + h[2] * u * S * L.reach[j]!]
    const knee = at(L.knee)
    const ankle = at(L.ankle)
    const foot = at(L.foot)
    const [rf, rt, rs, rp] = L.r.map((r) => r * S) as [number, number, number, number]
    foot[1] = rp
    const b = LEG_BONE + li * 3
    pivots[b] = root
    pivots[b + 1] = knee
    pivots[b + 2] = ankle
    // each joint a knuckle a little fuller than the segment before it ends (the shared sphere seals the bend)
    // tapering all the way down (a knee fuller than the femur read as a knob): the tibia's root a hair over the femur's
    // end, so the joint shows as a soft step
    pieces.push({ bone: b, parts: [tube(`femur${key}`, [root, knee], [rf, rf * 0.86], 0)], h: pieceH(rf * 0.86) })
    pieces.push({ bone: b + 1, parts: [tube(`tibia${key}`, [knee, lerp3(knee, ankle, 0.3), ankle], [rf * 0.9, rt, rt * 0.9], 0)], h: pieceH(rt * 0.9) })
    pieces.push({ bone: b + 2, parts: [tube(`tarsus${key}`, [ankle, lerp3(ankle, foot, 0.6), foot], [rt, rs, rp], 0)], h: pieceH(rp) })
    tag(`femur${key}`, 'femur', j, len(sub(knee, root)))
    tag(`tibia${key}`, 'tibia', j, len(sub(ankle, knee)))
    tag(`tarsus${key}`, 'tarsus', j, len(sub(foot, ankle)))
  })

  // pedipalps: femur out to the side, patella forward, the chela (a swollen hand into the fixed finger on its inner
  // side, the movable finger hinged on its outer side, the two lying together closed)
  const pp = sh.palp
  const palpDir: V3[] = []
  const clawTips: V3[] = []
  for (const s of [1, -1] as const) {
    const m = (v: V3): V3 => P([v[0], v[1], v[2] * s])
    const root = m(pp.root)
    const p1 = m(pp.p1)
    const p2 = m(pp.p2)
    const p3 = m(pp.p3)
    const [rF, rP] = [pp.r[0] * S, pp.r[1] * S]
    const f = norm(sub(p3, p2))
    const out = norm(mul(cross(UP, f), -s))
    const fl = pp.finger * S
    const fr = pp.fingerR * S
    const [hx, hy, hz] = [pp.hand[0] * S, pp.hand[1] * S, pp.hand[2] * S]
    const hlen = len(sub(p3, p2))
    const side = s === 1 ? 'L' : 'R'
    const b = PALP_BONE + (s === 1 ? 0 : 4)
    palpDir.push(norm([p1[0] - root[0], 0, p1[2] - root[2]]))
    pivots[b] = root
    pivots[b + 1] = p1
    pivots[b + 2] = p2
    pieces.push({ bone: b, parts: [tube(`pfemur${side}`, [root, p1], [rF * 0.9, rF], 0)], h: pieceH(rF * 0.9) })
    pieces.push({ bone: b + 1, parts: [tube(`patella${side}`, [p1, lerp3(p1, p2, 0.5), p2], [rF * 1.04, rP * 1.08, rP], 0)], h: pieceH(rF) })
    tag(`pfemur${side}`, 'pfemur', 0, len(sub(p1, root)))
    tag(`patella${side}`, 'patella', 0, len(sub(p2, p1)))
    // the hand: an ellipsoid from just behind p2 to just past p3, flattened a little top to bottom, and the fixed
    // finger growing out of its inner front, bowed a touch outward, its tip turned in
    const hc = lerp3(p2, p3, 0.5)
    const side2 = norm(cross(f, out))
    const hand = ellipsoid(`hand${side}`, add(hc, f, hx * 0.3), [hlen / 2 + hx, hy, hz], 0, [f, side2, out])
    const fixed0 = add(add(p3, out, -hz * 0.42), f, -hx * 0.2)
    const fixedTip = add(add(fixed0, f, fl), out, -fr * 0.5)
    const fixedMid = add(add(fixed0, f, fl * 0.55), out, fr * 0.2)
    const fixed = tube(`fixed${side}`, [fixed0, fixedMid, fixedTip], [fr * 1.25, fr * 0.95, Math.max(fr * 0.42, 0.0085)], 0)
    const knuckle = ellipsoid(`hand${side}k`, p2, [rP * 1.1, rP * 1.1, rP * 1.1], 0)
    pieces.push({ bone: b + 2, parts: [knuckle, { ...hand, k: 0.03 }, { ...fixed, k: 0.02 }], h: pieceH(Math.max(fr * 0.42, 0.0085)) })
    tag(`hand${side}k`, 'hand', 0, hlen)
    tag(`hand${side}`, 'hand', 0, hlen)
    tag(`fixed${side}`, 'fixed', 0, fl)
    // the movable finger: hinged on the hand's outer front, lying along the fixed finger's outer side
    const piv = add(add(p3, out, hz * 0.32), f, -hx * 0.3)
    const movTip = add(add(fixedTip, out, fr * 1.55), f, -fr * 0.4)
    const movMid = add(lerp3(piv, movTip, 0.55), out, fr * 0.35)
    pivots[b + 3] = piv
    pieces.push({ bone: b + 3, parts: [tube(`finger${side}`, [piv, movMid, movTip], [fr * 1.15, fr * 0.92, Math.max(fr * 0.4, 0.0085)], 0)], h: pieceH(Math.max(fr * 0.4, 0.0085)) })
    tag(`finger${side}`, 'finger', 0, len(sub(movTip, piv)))
    clawTips.push(lerp3(fixedTip, movTip, 0.5))
  }

  // chelicerae: two stubby pale jaws side by side under the carapace's front, each with a dark hooked fang turned in;
  // hinged at their rear outer corner so they part sideways
  const ch = sh.cheli
  for (const s of [1, -1] as const) {
    const r = ch.r * S
    const z = r * 0.98 * s
    const a: V3 = [ch.x0 * S, ch.y * S, z]
    const bb: V3 = [ch.x1 * S, ch.y * S - r * 0.15, z]
    const fang: V3[] = [add(bb, [r * 0.2, -r * 0.05, 0]), add(bb, [r * 1.0, -r * 0.35, -s * r * 0.35]), add(bb, [r * 1.35, -r * 0.75, -s * r * 0.75])]
    const side = s === 1 ? 'L' : 'R'
    const bone = s === 1 ? CHEL_BONE : CHEL_BONE + 1
    pivots[bone] = [a[0], a[1], z + s * r * 0.9]
    pieces.push({
      bone,
      parts: [tube(`cheli${side}`, [a, bb], [r, r * 0.9], 0), { ...tube(`fang${side}`, fang, [r * 0.62, r * 0.45, Math.max(r * 0.22, 0.0085)], 0), k: 0.012 }],
      h: pieceH(Math.max(r * 0.22, 0.0085)),
    })
    tag(`cheli${side}`, 'cheli', 0, len(sub(bb, a)))
    tag(`fang${side}`, 'fang')
  }
  const mouth: V3 = [ch.x1 * S + ch.r * S * 1.2, ch.y * S, 0]

  // the tail: five beads, each a capsule-ish ellipsoid a little longer than its segment (so they overlap at the
  // joint) with a ball knuckle at its root, curled up and forward over the back; the telson's bulb and its stinger
  // curving forward (the ventral side of a tail curled over the back faces out)
  const T = sh.tail
  const joints: V3[] = [P(T.start)]
  for (let i = 0; i < 5; i++) {
    const a = deg(T.dir[i]!)
    joints.push(add(joints[i]!, [Math.cos(a), Math.sin(a), 0], T.len[i]! * S))
  }
  for (let i = 0; i < 5; i++) {
    const a0 = joints[i]!
    const a1 = joints[i + 1]!
    const d = norm(sub(a1, a0))
    const pn: V3 = [-d[1], d[0], 0]
    const r = T.r[i]! * S
    const l = T.len[i]! * S
    pivots[TAIL_BONE + i] = a0
    const prevR = (T.r[i - 1] ?? T.r[i]!) * S
    pieces.push({
      bone: TAIL_BONE + i,
      parts: [ellipsoid(`knob${i}`, a0, [prevR * 0.66, prevR * 0.66, prevR * 0.66], 0), { ...ellipsoid(`bead${i}`, lerp3(a0, a1, 0.5), [l / 2 + r * 0.22, r, r], 0, [d, pn, [0, 0, 1]]), k: 0.025 }],
      h: pieceH(r * 0.66),
    })
    tag(`knob${i}`, 'bead', i, l)
    tag(`bead${i}`, 'bead', i, l)
  }
  const j5 = joints[5]!
  const ta = deg(T.dir[5]!)
  const td: V3 = [Math.cos(ta), Math.sin(ta), 0]
  const tn: V3 = [-td[1], td[0], 0]
  const [bl, br] = [T.bulb[0] * S, T.bulb[1] * S]
  const bc = add(j5, td, bl * 0.85)
  const sl = T.sting * S
  const sr = T.stingR * S
  const s0 = add(add(bc, td, bl * 0.72), tn, br * 0.12)
  const s1 = add(s0, norm(add(mul(td, 0.75), tn, 0.45)), sl * 0.45)
  const s2 = add(s1, norm(add(mul(td, 0.2), tn, 0.98)), sl * 0.35)
  const s3 = add(s2, norm(add(mul(td, -0.25), tn, 0.97)), sl * 0.2)
  pivots[TELSON_BONE] = j5
  const lastR = T.r[4]! * S
  pieces.push({
    bone: TELSON_BONE,
    parts: [
      ellipsoid('knob5', j5, [lastR * 0.66, lastR * 0.66, lastR * 0.66], 0),
      { ...ellipsoid('bulb', bc, [bl, br, br * 0.95], 0, [td, tn, [0, 0, 1]]), k: 0.03 },
      { ...tube('sting', [s0, s1, s2, s3], [sr, sr * 0.62, sr * 0.36, 0.0085], 0), k: 0.012 },
    ],
    h: pieceH(0.0085),
  })
  tag('knob5', 'bulb')
  tag('bulb', 'bulb')
  tag('sting', 'sting')

  return { body, pieces, tags, pivots, legDir, palpDir, clawTips, bulb: { c: bc, r: br, dir: td }, mouth }
}

// ── paint ───────────────────────────────────────────────────────────────────
/**
 * Band layout. `jit` is ±half a tile (model units) per region cell. Every marking is placed by its part's own
 * coordinates (a plate's width, a bead's length, a leg segment's distance from its joint), never by absolute
 * position, so it lands the same on every shape.
 */
function regionOf(t: Tag, name: string, info: PartInfo, p: V3, jit: number, sh: Shape): Region {
  const S = sh.size
  switch (t.kind) {
    case 'core':
      return 'belly'
    case 'cara':
    case 'mound': {
      // the dark eye triangle: wide round the mound, narrowing to the carapace's front edge
      const cr = sh.cara.r
      const mx = (sh.cara.c[0] + cr[0] * (1 - 2 * sh.mound.at)) * S
      const front = (sh.cara.c[0] + cr[0]) * S
      const v = (p[0] - (mx - sh.mound.r[0] * 1.1 * S)) / (front - mx + sh.mound.r[0] * 1.1 * S)
      const hw = sh.mound.r[2] * S * (1.35 - 0.95 * Math.max(0, v))
      if (p[1] < sh.cutY * S + 0.008) return 'belly'
      if (v > 0 && v < 1 && Math.abs(p[2]) + jit * 0.5 < hw) return 'stripe'
      return 'body'
    }
    case 'plate': {
      if (p[1] < sh.cutY * S + 0.008) return 'belly'
      // two stripes down the back, each about a third of the plate's half-width out from a body-coloured midline
      const q = (Math.abs(p[2]) + jit * 0.35) / t.w
      if (q > 0.2 && q < 0.64) return 'stripe'
      return 'body'
    }
    case 'femur':
      return 'pale'
    case 'tibia':
      // a cuff at the knee, two tile rows long along the segment
      return info.t * t.len < 0.046 ? 'band1' : 'pale'
    case 'tarsus':
      if (info.t * t.len < 0.036) return 'band2'
      return (1 - info.t) * t.len < 0.022 ? 'tip' : 'pale'
    case 'pfemur':
      return 'body'
    case 'patella':
      return info.t * t.len < 0.042 ? 'band1' : 'body'
    case 'hand':
      // a cuff where the hand meets the patella (the knuckle), then the hand in the body colour
      return name.endsWith('k') ? 'band2' : 'body'
    case 'fixed':
    case 'finger':
      // dark fingers with bright tips (the last third)
      return info.t > 0.64 ? 'band3' : 'tip'
    case 'cheli':
      return 'cheli'
    case 'fang':
      return 'tip'
    case 'bead': {
      // each bead with a ring round its root (the joint side), cycling the band colours; the fifth bead dark
      if (name.startsWith('knob') || info.t * t.len < Math.max(0.046, t.len * 0.36)) return RINGS[t.i % 3]!
      return t.i === 4 ? 'tip' : 'body'
    }
    case 'bulb':
      return 'tip'
    case 'sting':
      return 'sting'
  }
}

function paint(all: Part[], tags: Map<string, Tag>, min: V3, dims: V3, sh: Shape): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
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
        part.info(...p, info)
        const jit = (hash(i, j, k, 1) - 0.5) * TILE_H
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(tags.get(part.name)!, part.name, info, p, jit, sh))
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

// ── face ────────────────────────────────────────────────────────────────────
/** how deep the eye sits in its socket, and how far out the socket's sphere sits (× eye scale), as the burro's */
const EYE_SINK = 0.045
const SOCKET_OUT = 0.035
/** the eyes look out sideways and forward, a little up (the median eyes face up and out; turned forward enough that
 * both show head-on) */
const EYE_DIR: V3 = [0.6, 0.34, 0.72]
const EYE_ROLL = 0.45
/**
 * The mouth: a pocket carved into the front of the underbody, under the carapace's edge and behind the chelicerae
 * (centre ahead of the chelicerae's base, radii along x, y, z). Shut, the jaws cover it; parted, it shows dark between
 * them, and the camera sees past them into it.
 */
const POCKET = { x: 0.038, r: [0.05, 0.032, 0.048] as V3 }
/** the pocket's walls inked by depth under the plain surface: a dark plum rim, then near black (drawn flat, after the
 * lights, by the stage: see flatMouth) */
export const MOUTH_INK: Ink = [
  { below: 0.0, color: [0x5a, 0x22, 0x30] },
  { below: -0.006, color: [0x1c, 0x08, 0x10] },
  { below: -0.014, color: [0x0a, 0x03, 0x06] },
]
const POCKET_INK = 2.6

function face(f: Field, sh: Shape) {
  const S = sh.size
  const E = sh.eye * S
  const mx = (sh.cara.c[0] + sh.cara.r[0] * (1 - 2 * sh.mound.at)) * S
  const top = hitSurface(f, [mx, 0.5, 0], [0, -1, 0], 0.6).p
  const centre = add(top, [0, -sh.mound.r[1] * S, 0])
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    // from inside the mound, each side of its middle, so the pair sit apart on its shoulders
    const from = add(centre, [0, 0, side * sh.mound.r[2] * 0.45 * S])
    const { p, n } = hitSurface(f, from, norm([EYE_DIR[0], EYE_DIR[1], EYE_DIR[2] * side]), 0.4)
    // the eye's up rolled a little toward the middle, so seen head-on the lid's edge runs level instead of sloping down
    // to the outer corner (which read as worried)
    return { p: add(p, n, -EYE_SINK * E), n, up: norm([0, 1, -EYE_ROLL * side]), fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * E), r: 0.078 * E }))
  const ch = sh.cheli
  const pc: V3 = [(ch.x0 + POCKET.x) * S, ch.y * S, 0]
  const pr = mul(POCKET.r, S)
  const pocket = ellipsoid('pocket', pc, pr, 0)
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      let d = base(x, y, z)
      for (const s of sockets) d = -smin(-d, Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) - s.r, 0.02)
      if (Math.hypot(x - pc[0], y - pc[1], z - pc[2]) < pr[0] * 1.5) d = -smin(-d, pocket.dist(x, y, z), 0.008)
      return d
    }
  /** the pocket's walls: dark by depth under the plain surface */
  const inkAt = (p: V3) => {
    if (pocket.dist(...p) > 0.006) return 1
    return 0.003 - POCKET_INK * Math.max(0, -f(...p))
  }
  return { eyes, carve, inkAt, pocketAt: pc }
}

// ── flaps ───────────────────────────────────────────────────────────────────
const tint = (rgb: Rgb, k: number): Rgb => [rgb[0] * k, rgb[1] * k, rgb[2] * k]
/** the share of sampled flaps kept on the legs (fine hairs; none anywhere else) */
const LEG_FLAPS = 0.32

/** Short outline flaps on the legs' femurs and tibiae only (the body, palps and tail keep a clean mosaic edge), small
 * and hanging down, each riding its leg bone. */
function legFlaps(geo: THREE.BufferGeometry, boneOf: Uint16Array, tiles: Tiles, s: OutlineFlapSettings): Flap[][] {
  // the flaps sample the merged geometry: which bone a sample rides is its nearest vertex's
  const pos = geo.attributes.position as THREE.BufferAttribute
  const grid = new Map<string, number[]>()
  const cell = 0.03
  const key = (x: number, y: number, z: number) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`
  for (let v = 0; v < pos.count; v++) {
    const k = key(pos.getX(v), pos.getY(v), pos.getZ(v))
    const list = grid.get(k) ?? []
    list.push(v)
    grid.set(k, list)
  }
  const boneAt = (p: V3) => {
    let best = -1
    let bd = Infinity
    const [ci, cj, ck] = [Math.floor(p[0] / cell), Math.floor(p[1] / cell), Math.floor(p[2] / cell)]
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (let c = -1; c <= 1; c++)
          for (const v of grid.get(`${ci + a},${cj + b},${ck + c}`) ?? []) {
            const d = (pos.getX(v) - p[0]) ** 2 + (pos.getY(v) - p[1]) ** 2 + (pos.getZ(v) - p[2]) ** 2
            if (d < bd) {
              bd = d
              best = v
            }
          }
    return best < 0 ? 0 : boneOf[best]!
  }
  const isLeg = (b: number) => b >= LEG_BONE && b < PALP_BONE && (b - LEG_BONE) % 3 < 2
  const flaps = outlineFlaps(
    geo,
    s,
    (p) => {
      const b = boneAt(p)
      if (!isLeg(b)) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < LEG_FLAPS ? PALETTE[regionAt(tiles, p)] : null
    },
    () => [0, -1, 0],
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    f.scale *= 0.6
    f.lift *= 0.6
    out[boneAt(f.p)]!.push(f)
  }
  return out
}

/** CA's crepe streamers (shape C's): rings of long thin cards hanging off the telson's bulb, in the band colours. */
function streamerCards(bulb: { c: V3; r: number; dir: V3 }): Flap[][] {
  const out: Flap[][] = BONES.map(() => [])
  const rand = seeded(31)
  const d = bulb.dir
  const pn: V3 = [-d[1], d[0], 0]
  const rings = 3
  for (let r = 0; r < rings; r++) {
    // round the bulb's upper (dorsal, inside the curl) half and its sides, behind its widest part
    const along = -0.15 - r * 0.22
    const around = 8 + r * 2
    for (let i = 0; i < around; i++) {
      const th = ((i + (r % 2) * 0.5) / around) * Math.PI * 2
      const radial = norm(add(mul(pn, Math.cos(th)), [0, 0, 1], Math.sin(th)))
      const p = add(add(bulb.c, d, along * bulb.r), radial, bulb.r * 0.92)
      out[TELSON_BONE]!.push({
        p,
        n: radial,
        dir: norm(add([0, -1, 0], d, -0.3)),
        lift: 0.35 + rand() * 0.35,
        color: tint(PALETTE[RINGS[(i + r) % 3]!], 0.92 + rand() * 0.14),
        scale: 1 + rand() * 0.35,
      })
    }
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Alacran {
  /** everything in one geometry, each vertex riding one bone (skinIndex / skinWeight); `ink` colours the mouth */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  /** short leg flaps per bone, and C's streamer cards per bone */
  flaps: Flap[][]
  cards: Flap[][]
  /** rest pivots (BONES order), each leg's and palp femur's outward heading */
  pivots: V3[]
  legDir: V3[]
  palpDir: V3[]
  /** the claws' tips (between the two fingers), left and right, rest */
  clawTips: V3[]
  /** the mouth (in front of the chelicerae), rest */
  mouth: V3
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
  const f = fieldOf(pc.parts)
  const b = bounds(pc.parts, pc.h * 2)
  const g = surfaceNets(f, b.min, b.max, pc.h)
  const ink = new Float32Array((g.attributes.position as THREE.BufferAttribute).count).fill(1)
  g.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  return simplify ? simplifyMesh(g, PIECE_SIMPLIFY) : g
}

/** All pieces into one indexed geometry with skinIndex / skinWeight (one bone each); returns each vertex's bone too. */
function merge(geos: { g: THREE.BufferGeometry; bone: number }[]): { geo: THREE.BufferGeometry; boneOf: Uint16Array } {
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
  const boneOf = new Uint16Array(nv)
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
      boneOf[v0 + v] = bone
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
  return { geo, boneOf }
}

/**
 * The alacrán: `variant` is one of the two kept variants (AA rayado, CA de fiesta in A's colours). `simplify`: null
 * keeps the mesher's full grid.
 */
export function buildAlacran(variant: AlacranVariant, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Alacran {
  const sh = SHAPES[VARIANT_SHAPE[variant]]
  const lay = layout(sh)
  const plain = fieldOf(lay.body)
  const { eyes, carve, inkAt } = face(plain, sh)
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
  const geos = [{ g: simplify ? simplifyMesh(body, simplify, lock) : body, bone: 0 }]
  for (const pc of lay.pieces) geos.push({ g: meshPiece(pc, simplify), bone: pc.bone })
  const { geo, boneOf } = merge(geos)

  const all = [...lay.body, ...lay.pieces.flatMap((p) => p.parts)]
  const b = bounds(all, 0.04)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(all, lay.tags, b.min, dims, sh)
  const flaps = legFlaps(geo, boneOf, tiles, flapSettings)
  const cards = sh.streamers ? streamerCards(lay.bulb) : BONES.map(() => [])
  return { body: geo, tiles, eyes, flaps, cards, pivots: lay.pivots, legDir: lay.legDir, palpDir: lay.palpDir, clawTips: lay.clawTips, mouth: lay.mouth }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface AlacranPose {
  /** whole-body bob (model units) and breath (a tiny swell of the body) */
  bob: number
  breath: number
  /** per leg (LEG_KEYS order): swing about the vertical at the root (+ = foot forward), femur lift (+ = knee up),
   * fold (+ = the tibia and tarsus tuck the foot in) */
  swing: number[]
  lift: number[]
  fold: number[]
  /** per palp [left, right]: the femur swung outward and lifted, the patella folded inward (− reaches forward), the
   * hand turned inward, the movable finger opened (rad) */
  palpOut: [number, number]
  palpUp: [number, number]
  palpFold: [number, number]
  handTurn: [number, number]
  claw: [number, number]
  /** the chelicerae: parted sideways (rad) and pumping (one up while the other's down, −1…1) */
  chel: number
  chelPump: number
  /** the tail: a sway about the vertical at its root, and each bone's extra curl (+ = further over the back) */
  tailYaw: number
  curl: number[]
}

const zeros = (n: number) => Array.from({ length: n }, () => 0)

/** A clean standing pose: pincers forward, the tail curled at rest, the chelicerae shut. */
export const FROZEN: AlacranPose = {
  bob: 0,
  breath: 1,
  swing: zeros(8),
  lift: zeros(8),
  fold: zeros(8),
  palpOut: [0, 0],
  palpUp: [0, 0],
  palpFold: [0, 0],
  handTurn: [0, 0],
  claw: [0, 0],
  chel: 0,
  chelPump: 0,
  tailYaw: 0,
  curl: zeros(6),
}

/** How much of each motion (1 = as designed, 0 = still) and the clip's rate. */
export interface AlacranAmount {
  legs: number
  palps: number
  tail: number
  mouth: number
  bob: number
  rate: number
}
export const ALACRAN_AMOUNT: AlacranAmount = { legs: 1, palps: 1, tail: 1, mouth: 1, bob: 1, rate: 1 }

/** one stride (s) */
const STRIDE = 0.9
/** the alternating tetrapod: L0, R1, L2, R3 step together, then R0, L1, R2, L3; a small wave front to back */
const legPhase = (li: number) => {
  const j = li >> 1
  const left = li % 2 === 0
  const group = (j % 2 === 0) === left ? 0 : Math.PI
  return group - j * 0.35
}

/** The walk on the spot: the 8 legs in an alternating tetrapod gait, the body level, the tail swaying, the pincers
 * held forward and bobbing a little. */
export function walkPose(t: number, a: AlacranAmount = ALACRAN_AMOUNT): AlacranPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const swing: number[] = []
  const lift: number[] = []
  const fold: number[] = []
  for (let li = 0; li < 8; li++) {
    const p = ph + legPhase(li)
    swing.push(a.legs * 0.26 * Math.sin(p))
    // the leg lifts while it swings forward (the swing rising), the foot tucked in a little
    const up = Math.max(0, Math.cos(p)) ** 1.4
    lift.push(a.legs * 0.32 * up)
    fold.push(a.legs * 0.22 * up)
  }
  const sway = Math.sin(ph * 0.5)
  return {
    ...FROZEN,
    bob: a.bob * 0.004 * Math.sin(2 * ph),
    breath: 1,
    swing,
    lift,
    fold,
    palpOut: [a.palps * 0.04 * Math.sin(ph), -a.palps * 0.04 * Math.sin(ph)],
    palpUp: [a.palps * 0.05 * Math.sin(2 * ph), a.palps * 0.05 * Math.sin(2 * ph + 0.6)],
    claw: [a.palps * 0.06 * (1 + Math.sin(ph * 0.5)), a.palps * 0.06 * (1 + Math.sin(ph * 0.5 + 1.4))],
    tailYaw: a.tail * 0.1 * sway,
    curl: [0.04, 0.03, 0.03, 0.03, 0.02, 0.04].map((k, i) => a.tail * k * Math.sin(ph - i * 0.5)),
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

/**
 * Standing about: a slow breath, the pincers opening and closing (one, then the other), the tail swaying and its tip
 * flexing, the legs shifting their grip one at a time, the chelicerae twitching now and then.
 */
export function idlePose(t: number, a: AlacranAmount = ALACRAN_AMOUNT): AlacranPose {
  const breath = Math.sin((2 * Math.PI * t) / 3)
  const clawAt = (period: number, at: number) => {
    const x = (t % period) / period
    return Math.exp(-(((x - at) / 0.09) ** 2))
  }
  // one leg at a time lifts a little and sets down again
  const lift = zeros(8)
  const fold = zeros(8)
  const step = 0.7
  const li = Math.floor(t / step) % 8
  const k = (t % step) / step
  const order = [0, 5, 2, 7, 1, 4, 3, 6]
  const leg = order[li]!
  lift[leg] = a.legs * 0.16 * Math.sin(Math.PI * k)
  fold[leg] = a.legs * 0.1 * Math.sin(Math.PI * k)
  const twitch = clawAt(4.1, 0.6)
  return {
    ...FROZEN,
    bob: a.bob * 0.003 * breath,
    breath: 1 + a.bob * 0.012 * breath,
    lift,
    fold,
    palpOut: [a.palps * 0.06 * Math.sin(t * 0.7), -a.palps * 0.06 * Math.sin(t * 0.7 + 0.5)],
    palpUp: [a.palps * 0.04 * breath, a.palps * 0.04 * breath],
    claw: [a.palps * 0.5 * clawAt(2.6, 0.3), a.palps * 0.5 * clawAt(2.6, 0.62)],
    chel: a.mouth * 0.18 * twitch,
    chelPump: a.mouth * twitch * Math.sin(t * 30),
    tailYaw: a.tail * 0.14 * Math.sin(t * 0.8),
    curl: [0.05 * Math.sin(t * 0.6), 0.03 * Math.sin(t * 0.6 - 0.4), 0.03, 0.04 * Math.sin(t * 0.6 - 1), 0.06 * Math.sin(t * 1.1), 0.1 * Math.sin(t * 1.3)].map((v) => a.tail * v),
  }
}

/** one meal (s): reach and grab a paper cricket, bring it to the mouth, shred it with the chelicerae, done */
export const EAT = 8
/** the eat clip's moments: the claws close on the cricket, start bringing it in, it's held at the mouth, finished */
export const EAT_AT = { grab: 1.1, held: 2.0, done: 7.0 }
/** the cricket's share of its meal left at time u (1 whole … 0 gone) */
export const cricketLeft = (u: number) => 1 - 0.55 * smooth(EAT_AT.held, EAT_AT.done, u) - 0.45 * smooth(EAT_AT.done, EAT_AT.done + 0.2, u)
/** how far the cricket has been pushed from the claws into the jaws (0 … 1) */
export const cricketHeld = (u: number) => smooth(EAT_AT.grab + 0.3, EAT_AT.held, u)
/** how far the cricket has been carried from its spot on the ground to the claws (0 … 1) */
export const cricketGrab = (u: number) => smooth(EAT_AT.grab - 0.05, EAT_AT.grab + 0.15, u)

/**
 * Eating: the pincers reach forward and down, open, and snap shut on a paper cricket (–1.2 s); they fold back and hold
 * it to the mouth (–2 s); the chelicerae part wide and work at it, one jaw then the other, tearing it down (–7 s);
 * the pincers settle back.
 */
export function eatPose(t: number, a: AlacranAmount = ALACRAN_AMOUNT): AlacranPose {
  const u = (t * a.rate) % EAT
  const reach = keyed([[0, 0], [0.8, 1], [EAT_AT.grab + 0.1, 1], [EAT_AT.held, 0]], u)
  const hold = keyed([[EAT_AT.grab, 0], [EAT_AT.held, 1], [EAT_AT.done, 1], [EAT_AT.done + 0.7, 0]], u)
  const open = keyed([[0.2, 0], [0.75, 1], [EAT_AT.grab - 0.08, 1], [EAT_AT.grab + 0.05, 0]], u)
  // chewing: the jaws part wide and close, about twice a second, one ahead of the other
  const chewOn = smooth(EAT_AT.held - 0.2, EAT_AT.held + 0.1, u) * (1 - smooth(EAT_AT.done - 0.2, EAT_AT.done, u))
  const cp = 2 * Math.PI * 2 * (u - EAT_AT.held)
  const chew = chewOn * (0.55 + 0.45 * Math.sin(cp))
  const breath = Math.sin((2 * Math.PI * t) / 3)
  const pk = a.palps
  return {
    ...FROZEN,
    bob: a.bob * (-0.01 * reach + 0.002 * breath),
    breath: 1 + a.bob * 0.01 * breath,
    // the front legs brace as the pincers reach
    lift: [0, 0, 0, 0, 0, 0, 0, 0].map((_, li) => (li < 2 ? a.legs * -0.06 * reach : 0)),
    // (fitted by forward kinematics on the shapes: reaching, the claws close round (0.7, 0.03, ±0.07) ahead on
    // the ground; holding, the tips meet at about (0.56, 0.09, ±0.04) in front of the mouth with the wrists well out
    // to the sides (z ≈ ±0.2), so the open chelicerae stay in view)
    palpOut: [pk * (-0.1 * reach + 0.25 * hold), pk * (-0.1 * reach + 0.25 * hold)],
    palpUp: [pk * (-0.22 * reach - 0.05 * hold), pk * (-0.22 * reach - 0.05 * hold)],
    palpFold: [pk * (-0.1 * reach + 0.1 * hold), pk * (-0.1 * reach + 0.1 * hold)],
    handTurn: [pk * 0.75 * hold, pk * 0.75 * hold],
    claw: [pk * 0.55 * open, pk * 0.55 * open],
    chel: a.mouth * 0.7 * chew,
    chelPump: a.mouth * chewOn * Math.sin(cp * 0.5),
    tailYaw: a.tail * 0.08 * Math.sin(t * 0.7),
    curl: [0.04 * breath, 0, 0, 0, 0.04 * Math.sin(t), 0.06 * Math.sin(t * 1.2)].map((v) => a.tail * v),
  }
}

/** one sting display (s) */
export const STING = 5.2
/** the tail's curl (per bone, base → telson) in the threat, cocked back before a stab, and at the strike's end */
const STING_THREAT = [-0.3, -0.05, 0, 0, 0, 0.15]
const STING_COCK = [-0.3, 0.05, 0.1, 0.1, 0.1, 0.15]
const STING_STRIKE = [1.0, -0.35, -0.45, -0.3, -0.1, 0.45]

/**
 * The sting strike: a threat display — the pincers flung wide and open, the body raised on its legs, the tail cocked
 * back high — then two fast stabs forward over the head (the tail's base tips forward, the telson snaps the stinger
 * down and out), and back to rest.
 */
export function stingPose(t: number, a: AlacranAmount = ALACRAN_AMOUNT): AlacranPose {
  const u = (t * a.rate) % STING
  const threat = keyed([[0, 0], [0.6, 1], [4.2, 1], [5, 0]], u)
  // each stab: cocked back (−0.35 → 0 s), the strike (0 → 0.12 s), a moment held, the recovery (to 0.8 s)
  let cock = 0
  let strike = 0
  for (const at of [1.5, 2.8]) {
    const x = u - at
    if (x < -0.35 || x > 0.8) continue
    cock = Math.max(cock, x < 0 ? smooth(-0.35, -0.05, x) : 1 - smooth(0, 0.08, x))
    strike = Math.max(strike, x < 0 ? 0 : smooth(0, 0.12, x) * (1 - smooth(0.25, 0.8, x)))
  }
  const tremble = 0.02 * Math.sin(u * 40) * threat
  return {
    ...FROZEN,
    bob: a.bob * 0.02 * threat,
    breath: 1,
    lift: zeros(8).map(() => a.legs * -0.08 * threat),
    fold: zeros(8).map(() => a.legs * -0.12 * threat),
    palpOut: [a.palps * (0.42 * threat + tremble), a.palps * (0.42 * threat - tremble)],
    palpUp: [a.palps * 0.22 * threat, a.palps * 0.22 * threat],
    palpFold: [a.palps * -0.25 * threat, a.palps * -0.25 * threat],
    claw: [a.palps * 0.6 * threat, a.palps * 0.6 * threat],
    tailYaw: a.tail * 0.03 * Math.sin(u * 3) * threat,
    // threat: the tail leans back and rises; cocked, further back; the strike tips it forward from the base and opens
    // its curl, so the telson flies up and forward high over the back with the stinger stabbing forward (the telson's
    // root at about x −0.05, y 0.49 on A by forward kinematics; a strike laid further forward brought a short tail
    // down onto its own carapace)
    curl: STING_THREAT.map((v, i) => a.tail * (v * threat + STING_COCK[i]! * cock + STING_STRIKE[i]! * strike)),
  }
}

const q0 = new THREE.Quaternion()
const q1 = new THREE.Quaternion()
const vAxis = new THREE.Vector3()
const Y = new THREE.Vector3(0, 1, 0)
const Z = new THREE.Vector3(0, 0, 1)
/** the horizontal axis a leg (heading h) lifts about: + turns h upward */
const liftAxis = (h: V3) => vAxis.set(...norm(cross(h, UP)))

/** Sets the rig's bones (in BONES order) to a pose; `legDir` and `palpDir` are the model's headings. */
export function applyPose(bones: THREE.Bone[], pose: AlacranPose, legDir: V3[], palpDir: V3[]) {
  const root = bones[0]!
  root.position.y = pose.bob
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.5)
  // parting, the jaws also tip up a little, baring the mouth between them
  bones[CHEL_BONE]!.quaternion.setFromAxisAngle(Y, -pose.chel).multiply(q1.setFromAxisAngle(Z, 0.22 * pose.chel + 0.12 * pose.chelPump))
  bones[CHEL_BONE + 1]!.quaternion.setFromAxisAngle(Y, pose.chel).multiply(q1.setFromAxisAngle(Z, 0.22 * pose.chel - 0.12 * pose.chelPump))
  for (let li = 0; li < 8; li++) {
    const s = legSide(li)
    const h = legDir[li]!
    const b = LEG_BONE + li * 3
    q0.setFromAxisAngle(Y, s * (pose.swing[li] ?? 0))
    bones[b]!.quaternion.copy(q0).multiply(q1.setFromAxisAngle(liftAxis(h), pose.lift[li] ?? 0))
    bones[b + 1]!.quaternion.setFromAxisAngle(liftAxis(h), -(pose.fold[li] ?? 0))
    bones[b + 2]!.quaternion.setFromAxisAngle(liftAxis(h), -0.5 * (pose.fold[li] ?? 0))
  }
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? 1 : -1
    const b = PALP_BONE + i * 4
    q0.setFromAxisAngle(Y, -s * pose.palpOut[i]!)
    bones[b]!.quaternion.copy(q0).multiply(q1.setFromAxisAngle(liftAxis(palpDir[i]!), pose.palpUp[i]!))
    bones[b + 1]!.quaternion.setFromAxisAngle(Y, s * pose.palpFold[i]!)
    bones[b + 2]!.quaternion.setFromAxisAngle(Y, s * pose.handTurn[i]!)
    bones[b + 3]!.quaternion.setFromAxisAngle(Y, -s * pose.claw[i]!)
  }
  bones[TAIL_BONE]!.quaternion.setFromAxisAngle(Y, pose.tailYaw).multiply(q1.setFromAxisAngle(Z, -(pose.curl[0] ?? 0)))
  for (let i = 1; i < 6; i++) bones[TAIL_BONE + i]!.quaternion.setFromAxisAngle(Z, -(pose.curl[i] ?? 0))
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
