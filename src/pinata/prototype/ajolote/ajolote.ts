// PROTOTYPE — el ajolote, the piñata axolotl, built procedurally once, standing, then posed by bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a plump sausage body slung low, a short soft neck, a big
//             wide flat-ish head with a broad rounded shovel front, four short splayed legs with rounded toe nubs, a
//             long tail flattened side to side with a soft fin crest along its top (a low ridge from mid-back growing
//             tall over the tail) and a smaller one underneath, meeting in a rounded tip, and three tapered, curved
//             gill branches on each side of the head, all blended with smooth-min. Eye sockets, the smile (one wide
//             groove round the front of the head from jaw corner to jaw corner, corners curling up, under an upper-lip
//             bead, with a thin ink line along it) and two comma nostrils are carved into it.
//             Ajolote space: +x forward (snout), +y up (the ground is y = 0), +z the ajolote's left. Fox units.
//   regions — a 3D grid of band regions painted per part (rosa mexicano body, cream-pink belly and chin, magenta
//             gills, a turquoise and yellow collar, two rings across the tail, a violet fin edge, rose toes, a few
//             freckles and a blush); ../paper/tileMaterial.ts lays paper tiles over it, one region per tile, so band
//             edges step like cut paper. The gill stalks stay bare.
//   skin    — body vertices are weighted to 21 bones (root, chest, hips, head, three tail bones, one per gill branch,
//             and an upper and a lower bone per leg) by how near they are to each group of parts; the spine's share is
//             split along its length, so the body bends in an S.
//   flaps   — tile-sized paper sheets at the silhouette only (../paper/flaps.ts outline mode, none on the head or legs),
//             plus the gills' filaments: thin tapered paper strips laid like a feather along each branch (short at the
//             root, longest past the middle, curling back toward the tip, magenta → coral → yellow; see Filament).
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps, seeded } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (the ajolote is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size. */
const MESH_H = 0.011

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
/** v rotated about unit axis k by angle a (Rodrigues) */
const rotate = (v: V3, k: V3, a: number): V3 => {
  const c = Math.cos(a)
  const s = Math.sin(a)
  return add(add(mul(v, c), cross(k, v), s), k, dot(k, v) * (1 - c))
}

// ── shape ───────────────────────────────────────────────────────────────────
/** the body: a plump sausage slung low (its belly all but on the ground), chest → hips */
const CHEST: V3 = [0.14, 0.165, 0]
const HIPS: V3 = [-0.26, 0.16, 0]
const BODY_R = [0.14, 0.135]
/** the short neck, from the chest into the back of the head: pinched, so the head stands out as the widest mass */
const NECK_PTS: V3[] = [
  [0.1, 0.17, 0],
  [0.28, 0.205, 0],
]
const NECK_R = [0.13, 0.1]

/** The whole head (every variant, its cheeks, and the gill roots, eyes, mouth, nostrils and blush on it) is drawn this
 * much smaller than its numbers below, about HEAD_ANCHOR (where the neck meets it), so it sits on the neck the same. */
export const HEAD_K = 0.85
const HEAD_ANCHOR: V3 = [0.28, 0.2, 0]
/** a head point (as written below) → where it is drawn */
const hk = (p: V3): V3 => [HEAD_ANCHOR[0] + (p[0] - HEAD_ANCHOR[0]) * HEAD_K, HEAD_ANCHOR[1] + (p[1] - HEAD_ANCHOR[1]) * HEAD_K, HEAD_ANCHOR[2] + (p[2] - HEAD_ANCHOR[2]) * HEAD_K]
const hx = (x: number) => HEAD_ANCHOR[0] + (x - HEAD_ANCHOR[0]) * HEAD_K
const hy = (y: number) => HEAD_ANCHOR[1] + (y - HEAD_ANCHOR[1]) * HEAD_K

/** the tail: out from the hips, tapering strongly to a soft point, flattened side to side (the fins add the height) */
const TAIL_PTS: V3[] = [
  [-0.22, 0.16, 0],
  [-0.42, 0.162, 0],
  [-0.6, 0.168, 0],
  [-0.76, 0.168, 0],
  [-0.9, 0.168, 0],
]
const TAIL_R = [0.12, 0.078, 0.046, 0.024, 0.01]
/** side-to-side thickness of the tail as a fraction of its height */
const TAIL_FLAT = 0.72
const TAIL_AXIS: [number, number][] = [
  [-0.9, 0.168],
  [-0.76, 0.168],
  [-0.6, 0.168],
  [-0.42, 0.162],
  [1, 0.16],
]
const tailAxisY = (x: number) => lerpTable(TAIL_AXIS, x)
/** the tail's radius (its height) at x */
const tailR = (x: number) =>
  lerpTable(
    TAIL_PTS.map((q, i) => [q[0], TAIL_R[i]!] as [number, number]).reverse(),
    Math.min(TAIL_PTS[0]![0], x),
  )

/**
 * The fins: a crest along the top (a low ridge from mid-back, growing tall over the tail) and a smaller one underneath,
 * meeting in one rounded tip. Each is a 2D outline in the body's mid-plane (a chain of round cones at z = 0) extruded
 * to FIN_T each side with a fully rounded edge: a volumetric paddle, never a blade. Tables over u (0 front … 1 tip):
 * how far the edge stands off the body, and the outline's local radius.
 */
const FIN_T = 0.017
const FIN_EDGE = 0.014
/** the crest starts mid-back as a low ridge (a bump on the back line side-on), rises tall over the middle of the tail
 * (a membrane standing well above the back line) and comes down again with it; the low fin swells under the tail's
 * middle; both close round onto the tail's axis in one soft round tip (radius ≈ 0.035), so tail and fins together make
 * a leaf */
const FIN_TOP = {
  x: [0.04, -0.95] as [number, number],
  h: [
    [0, -0.004],
    [0.06, 0.022],
    [0.22, 0.024],
    [0.303, 0.03],
    [0.424, 0.07],
    [0.545, 0.104],
    [0.667, 0.112],
    [0.798, 0.096],
    [0.899, 0.068],
    [0.97, 0.042],
    [1, 0.035],
  ] as [number, number][],
  r: [
    [0, 0.016],
    [0.22, 0.022],
    [0.303, 0.03],
    [0.424, 0.056],
    [0.545, 0.078],
    [0.667, 0.08],
    [0.798, 0.068],
    [0.899, 0.052],
    [1, 0.035],
  ] as [number, number][],
}
const FIN_LOW = {
  x: [-0.3, -0.95] as [number, number],
  h: [
    [0, -0.004],
    [0.154, 0.01],
    [0.308, 0.04],
    [0.492, 0.058],
    [0.692, 0.055],
    [0.846, 0.042],
    [1, 0.035],
  ] as [number, number][],
  r: [
    [0, 0.016],
    [0.308, 0.034],
    [0.492, 0.044],
    [0.692, 0.044],
    [0.846, 0.04],
    [1, 0.035],
  ] as [number, number][],
}
/** the fin's deeper edge: one tile in from the outline, wherever the fin stands up as a membrane */
const FIN_BAND = 0.022
/** the same violet runs on forward as a stripe along the top of the back, from the crest to the collar: its half width
 * either side of the spine (no jitter: an even stripe, two tiles wide) */
const BACK_STRIPE = 0.03
/** where the fin stands at least this far off the body it is painted as a membrane */
const FIN_MEMBRANE = 0.034

/** leg keys (left legs at +z) */
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
/** each leg's shoulder → elbow → wrist: short and thick, splayed out sideways from low on the flank and bent softly
 * down to a round foot pad (a wide, open bend, so the elbow is no knuckle) */
const LEG_PTS: Record<'F' | 'B', V3[]> = {
  F: [
    [0.15, 0.12, 0.1],
    [0.14, 0.098, 0.19],
    [0.155, 0.048, 0.228],
  ],
  B: [
    [-0.21, 0.12, 0.1],
    [-0.2, 0.098, 0.195],
    [-0.215, 0.048, 0.233],
  ],
}
const LEG_R = [0.056, 0.047, 0.041]
const legPts = (k: LegKey): V3[] => LEG_PTS[k[0] as 'F' | 'B'].map(([x, y, z]) => [x, y, z * legSide(k)])
/** the foot: a flat pad under the wrist, and four round toe nubs spread round its front and outer edge like a little
 * starfish (angles from straight ahead toward the outside, rad) */
const PAD: Record<'F' | 'B', { c: V3; r: V3 }> = {
  F: { c: [0.163, 0.02, 0.238], r: [0.042, 0.02, 0.04] },
  B: { c: [-0.222, 0.02, 0.243], r: [0.042, 0.02, 0.04] },
}
const TOES: Record<'F' | 'B', number[]> = { F: [-0.55, 0.12, 0.78, 1.45], B: [-0.35, 0.3, 0.95, 1.6] }
const TOE_R = 0.019
/** how far out from the pad's centre the toes sit (× the pad's radius), and their length (× TOE_R) */
const TOE_OUT = 1.3
const TOE_LONG = 1.3
/** the legs' union with each other (only closes slivers; no web), and their blend onto the body */
const LEG_UNION_K = 0.008
const LEG_K = 0.045

/**
 * The gills: three branches a side, rooted close together on the side of the head just behind the jaw corners and
 * fanning out from there like a crown, spread in heading as well as in height (so the fan shows as three branches
 * from the front, from above and three-quarter): the top one sweeps back and up (the longest), the middle one back
 * and out, the low one out and a little forward (the shortest), its tip curling up. [root, direction, length, how the
 * tip bends (added × u²), thickness]
 */
const GILLS: { root: V3; dir: V3; len: number; bend: V3; k: number }[] = [
  { root: [0.335, 0.315, 0.19], dir: [-0.7, 0.64, 0.34], len: 0.35, bend: [-0.05, -0.02, 0.05], k: 1 },
  { root: [0.332, 0.283, 0.2], dir: [-0.42, 0.34, 0.84], len: 0.29, bend: [-0.05, 0.05, 0], k: 0.95 },
  { root: [0.335, 0.25, 0.2], dir: [0.14, -0.03, 0.99], len: 0.22, bend: [-0.08, 0.07, 0], k: 0.9 },
]
/** the gills flutter about an axis across each branch and in the fan (so each moves in and out of the fan, and no two
 * cross): the fan faces this way (before mirroring) */
const GILL_FAN: V3 = [0.5, 0.45, 0.35]
/** a slim stalk, thick where it grows out of the head and thinning to a fine tip */
const GILL_R = [0.025, 0.018, 0.0155, 0.014, 0.0128, 0.0115, 0.0102, 0.0088, 0.0074]
/** the gills' union with each other on a side (their roots merge into one base), and their soft fillet onto the head */
const GILL_UNION_K = 0.02
/** the gills shrink less than the head: they're its signature */
const GILL_LEN_K = (1 + HEAD_K) / 2
const GILL_K = 0.055

interface Gill {
  name: string
  side: 1 | -1
  i: number
  pts: V3[]
  radii: number[]
  part: Part
  /** the flutter's hinge axis */
  axis: V3
}

function gillBranches(): Gill[] {
  const out: Gill[] = []
  for (const side of [1, -1] as const)
    GILLS.forEach((g, i) => {
      // rooted where the smaller head puts them, a little shorter with it (they stay the head's crown)
      const root: V3 = hk([g.root[0], g.root[1], g.root[2] * side])
      const d = norm([g.dir[0], g.dir[1], g.dir[2] * side])
      const n = GILL_R.length - 1
      const pts: V3[] = []
      for (let s = 0; s <= n; s++) {
        const u = s / n
        pts.push(add(add(root, d, g.len * GILL_LEN_K * u), g.bend, u * u))
      }
      const radii = GILL_R.map((r) => Math.max(0.0075, r * g.k))
      const name = `gill${side === 1 ? 'L' : 'R'}${i}`
      const axis = norm(cross(d, [GILL_FAN[0], GILL_FAN[1], GILL_FAN[2] * side]))
      out.push({ name, side, i, pts, radii, part: tube(name, pts, radii, GILL_K, [-1, 0, 0]), axis })
    })
  return out
}
export const GILL_BRANCHES = gillBranches()

/** A part made of sub-parts blended together; `sub` says which one is nearest (for painting). */
interface Compound extends Part {
  sub(x: number, y: number, z: number): number
}

/** One leg: the tapered limb, the foot pad and the toe nubs, blended into one piece, the sole cut flat. */
function legPart(k: LegKey): Compound {
  const side = legSide(k)
  const fb = k[0] as 'F' | 'B'
  const limb = tube(`leg${k}`, legPts(k), LEG_R, 0)
  const pc: V3 = [PAD[fb].c[0], PAD[fb].c[1], PAD[fb].c[2] * side]
  const pad = ellipsoid('pad', pc, PAD[fb].r, 0)
  const toes = TOES[fb].map((a) => {
    const c: V3 = [pc[0] + Math.cos(a) * PAD[fb].r[0] * TOE_OUT, 0.017, pc[2] + Math.sin(a) * PAD[fb].r[2] * TOE_OUT * side]
    // long along its own direction, so each reads as a finger-tip nub, spread apart from the next
    const along: V3 = [Math.cos(a), 0, Math.sin(a) * side]
    return ellipsoid('toe', c, [TOE_R * TOE_LONG, TOE_R, TOE_R], 0, [along, [0, 1, 0], cross(along, [0, 1, 0])])
  })
  const subs = [limb, pad, ...toes]
  const raw = (x: number, y: number, z: number) => {
    let d = smin(limb.dist(x, y, z), pad.dist(x, y, z), 0.028)
    for (const t of toes) d = smin(d, t.dist(x, y, z), 0.005)
    return -smin(-d, y, 0.008)
  }
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const s of subs)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i]!, s.bc[i]! - s.br)
      hi[i] = Math.max(hi[i]!, s.bc[i]! + s.br)
    }
  const bc: V3 = mul(add(lo, hi), 0.5)
  return {
    name: `leg${k}`,
    k: LEG_K,
    bc,
    br: Math.hypot(...sub(hi, lo)) / 2,
    dist: raw,
    info: (x, y, z, out) => limb.info(x, y, z, out),
    sub: (x, y, z) => {
      let best = 0
      let bd = Infinity
      subs.forEach((s, i) => {
        const d = s.dist(x, y, z)
        if (d < bd) {
          bd = d
          best = i
        }
      })
      return best
    },
  }
}

/** A fin: its outline (a round-cone chain in the mid-plane) extruded to FIN_T each side with a rounded edge. Its info:
 * t along it, r how deep inside the outline (0 at the edge), a 0 on its outer side (the edge), π toward the body. */
function finPart(name: string, pts: V3[], radii: number[], front: V3, k: number): Part {
  const prof = tube(name, pts, radii, 0, front)
  return {
    name,
    k,
    bc: prof.bc,
    br: prof.br + FIN_T,
    dist(x, y, z) {
      const qx = prof.dist(x, y, 0) + FIN_EDGE
      const qy = Math.abs(z) - FIN_T + FIN_EDGE
      return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - FIN_EDGE
    },
    info(x, y, z, out) {
      prof.info(x, y, 0, out)
      out.r = -prof.dist(x, y, 0)
      // round the rounded tip, the end cap is all edge
      if (out.t > 0.985) out.a = 0
    },
  }
}

/** The fins, laid along the finished body's top and bottom lines (found by dropping onto it from above / below). */
function finParts(f: Field): { top: Part; low: Part } {
  const build = (spec: typeof FIN_TOP, dir: 1 | -1, name: string, k: number) => {
    const n = 24
    const pts: V3[] = []
    const radii: number[] = []
    for (let i = 0; i <= n; i++) {
      const u = i / n
      const x = spec.x[0] + (spec.x[1] - spec.x[0]) * u
      // past the core's own tip there is nothing to drop onto: hold the line at its last point there
      const line = hitSurface(f, [Math.max(x, TAIL_PTS[TAIL_PTS.length - 1]![0] + 0.02), dir === 1 ? 1.2 : -0.3, 0], [0, -dir, 0], 1.5).p[1]
      const h = lerpTable(spec.h, u)
      const r = lerpTable(spec.r, u)
      // the outline's centre, so its edge stands h off the body; toward the tip the top and bottom fins both come
      // round onto the tail's axis, so they close in one rounded tip
      const cy = line + dir * (h - r)
      const y = cy + (tailAxisY(x) - cy) * smooth(0.8, 1, u)
      pts.push([x, y, 0])
      radii.push(r)
    }
    return finPart(name, pts, radii, [0, dir, 0], k)
  }
  const top = build(FIN_TOP, 1, 'finTop', 0.018)
  const low = build(FIN_LOW, -1, 'finLow', 0.016)
  return { top, low }
}

// ── head variants (PROTOTYPE: ?variant= on /prototype/ajolote, to choose a head and eyes) ──────────────────────
/** An ellipsoid: centre, radii, blend. */
type Ell = { c: V3; r: V3; k: number }
/**
 * One head design. The cheeks (where the gills root) are the same in every variant, so the gills and the rig don't
 * move; the cranium, the snout, the jowls (mirrored, given for the left) and the jaw change.
 */
export interface HeadShape {
  cranium: Ell
  snout: Ell
  jowl: Ell
  jaw: Ell
  /** the blush on each cheek (left side; mirrored) */
  blush: { c: V3; r: number }
}
/** Where the eyes sit: where a ray from `from` along `dir` (mirrored) meets the head, turned from the surface normal
 * by `turn` (toward the front, so head-on the iris sits square in the white). */
export interface EyeSpot {
  from: V3
  dir: V3
  turn: V3
}

export const HEADS = {
  // A — as it was: a wide, flat-topped shovel, eyes on the top sides
  A: {
    cranium: { c: [0.42, 0.29, 0], r: [0.19, 0.122, 0.2], k: 0.05 },
    snout: { c: [0.53, 0.245, 0], r: [0.12, 0.108, 0.2], k: 0.07 },
    jowl: { c: [0.5, 0.22, 0.12], r: [0.12, 0.1, 0.11], k: 0.06 },
    jaw: { c: [0.44, 0.165, 0], r: [0.2, 0.078, 0.21], k: 0.06 },
    blush: { c: [0.545, 0.25, 0.185], r: 0.042 },
  },
  // B — the real thing (and the cartoon reference): a very broad, low, flat head, wider than long, with small beady
  // eyes far out at its front corners, level with the smile's ends
  B: {
    cranium: { c: [0.42, 0.272, 0], r: [0.2, 0.1, 0.245], k: 0.05 },
    snout: { c: [0.535, 0.235, 0], r: [0.12, 0.094, 0.245], k: 0.07 },
    jowl: { c: [0.5, 0.215, 0.15], r: [0.12, 0.095, 0.12], k: 0.06 },
    jaw: { c: [0.44, 0.16, 0], r: [0.2, 0.074, 0.25], k: 0.06 },
    blush: { c: [0.56, 0.22, 0.2], r: 0.04 },
  },
  // C — the Viva Piñata way: a taller, rounder, longer dome of a head, narrower, with big round eyes on its sides
  C: {
    cranium: { c: [0.42, 0.305, 0], r: [0.21, 0.145, 0.17], k: 0.05 },
    snout: { c: [0.56, 0.25, 0], r: [0.13, 0.105, 0.15], k: 0.07 },
    jowl: { c: [0.51, 0.22, 0.1], r: [0.12, 0.1, 0.1], k: 0.06 },
    jaw: { c: [0.45, 0.165, 0], r: [0.21, 0.078, 0.18], k: 0.06 },
    blush: { c: [0.58, 0.225, 0.13], r: 0.035 },
  },
  // D — round and cute: a big ball of a head, a round full face, the eyes on its front, low and wide apart, looking
  // out at you
  D: {
    cranium: { c: [0.43, 0.3, 0], r: [0.21, 0.165, 0.215], k: 0.05 },
    snout: { c: [0.545, 0.255, 0], r: [0.13, 0.12, 0.19], k: 0.07 },
    jowl: { c: [0.51, 0.225, 0.12], r: [0.12, 0.105, 0.11], k: 0.06 },
    jaw: { c: [0.45, 0.165, 0], r: [0.2, 0.08, 0.2], k: 0.06 },
    blush: { c: [0.6, 0.225, 0.15], r: 0.04 },
  },
} satisfies Record<string, HeadShape>
type ShapeKey = keyof typeof HEADS

/** the eye placements: on the top sides (A), at the head's front corners level with the smile's ends (B), on the
 * sides (C), on the front of the face, low and wide apart (D), and low on the sides, further back, just above the
 * smile's ends (for small eyes) */
export const EYE_SPOTS = {
  top: { from: [0.42, 0.29, 0], dir: [0.5, 0.52, 0.7], turn: [0.34, -0.25, 0.2] },
  corners: { from: [0.47, 0.25, 0], dir: [0.62, 0.3, 0.72], turn: [0.2, -0.05, 0] },
  side: { from: [0.45, 0.29, 0], dir: [0.42, 0.32, 0.85], turn: [0.35, -0.08, -0.05] },
  face: { from: [0.5, 0.27, 0], dir: [0.85, 0.2, 0.5], turn: [0.1, -0.05, -0.05] },
  cheek: { from: [0.44, 0.24, 0], dir: [0.3, 0.12, 0.95], turn: [0.3, 0, -0.05] },
} satisfies Record<string, EyeSpot>

/** PROTOTYPE — the variants to compare: a head and an eye placement each (the eyes' look is in the stage) */
export const VARIANTS = {
  A: { head: 'A', eye: 'top' },
  B: { head: 'B', eye: 'corners' },
  C: { head: 'C', eye: 'side' },
  D: { head: 'D', eye: 'face' },
  // B's small beady eyes on C's dome and D's ball, in each placement
  E: { head: 'C', eye: 'corners' },
  F: { head: 'C', eye: 'top' },
  G: { head: 'C', eye: 'cheek' },
  H: { head: 'C', eye: 'face' },
  I: { head: 'D', eye: 'corners' },
  J: { head: 'D', eye: 'top' },
  K: { head: 'D', eye: 'cheek' },
  L: { head: 'D', eye: 'face' },
} satisfies Record<string, { head: ShapeKey; eye: keyof typeof EYE_SPOTS }>
export type HeadKey = keyof typeof VARIANTS

const mirror = (e: Ell): Ell => ({ ...e, c: [e.c[0], e.c[1], -e.c[2]] })

function coreParts(h: HeadShape): Part[] {
  const parts: Part[] = []
  parts.push(tube('torso', [CHEST, HIPS], BODY_R, 0))
  parts.push(ellipsoid('belly', [-0.05, 0.128, 0], [0.3, 0.108, 0.152], 0.07))
  parts.push(tube('neck', NECK_PTS, NECK_R, 0.07))
  const ell = (name: string, e: Ell) => ellipsoid(name, hk(e.c), mul(e.r, HEAD_K), e.k * HEAD_K)
  parts.push(ell('cranium', h.cranium))
  // full cheeks at the back of the head, where the gills root: the head's widest point
  const cheek: Ell = { c: [0.36, 0.235, 0.13], r: [0.13, 0.118, 0.12], k: 0.06 }
  parts.push(ell('cheekL', cheek))
  parts.push(ell('cheekR', mirror(cheek)))
  // the front of the head
  parts.push(ell('snout', h.snout))
  parts.push(ell('jowlL', h.jowl))
  parts.push(ell('jowlR', mirror(h.jowl)))
  // a flat jaw under it: the head's underside
  parts.push(ell('jaw', h.jaw))
  parts.push(squashed(tube('tail', TAIL_PTS, TAIL_R, 0.06), [0, 0.16, 0], [0, 0, 1], TAIL_FLAT))
  return parts
}

/** The whole body field: the core with its fins, the gills (each side's union) blended onto the head, and the legs
 * (their union) blended onto the body. */
function assemble(parts: Part[]): Field {
  const gills = parts.filter((p) => p.name.startsWith('gill'))
  const legs = parts.filter((p) => p.name.startsWith('leg'))
  const body = fieldOf(parts.filter((p) => !gills.includes(p) && !legs.includes(p)))
  const union = (list: Part[], k: number, x: number, y: number, z: number, bound: number) => {
    let d = Infinity
    for (const p of list) {
      if (Math.hypot(x - p.bc[0], y - p.bc[1], z - p.bc[2]) - p.br > Math.min(d, bound)) continue
      d = smin(d, p.dist(x, y, z), k)
    }
    return d
  }
  const gL = gills.filter((g) => g.name.startsWith('gillL'))
  const gR = gills.filter((g) => g.name.startsWith('gillR'))
  return (x, y, z) => {
    let d = body(x, y, z)
    const g = Math.min(union(gL, GILL_UNION_K, x, y, z, d + GILL_K), union(gR, GILL_UNION_K, x, y, z, d + GILL_K))
    d = smin(d, g, GILL_K)
    const l = union(legs, LEG_UNION_K, x, y, z, d + LEG_K)
    return smin(d, l, LEG_K)
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['pink', 'cream', 'blush', 'freckle', 'magenta', 'coral', 'yellow', 'turquoise', 'violet', 'rose', 'fin'] as const
export type Region = (typeof REGIONS)[number]
export const PALETTE: Record<Region, Rgb> = {
  // rosa mexicano, pastel: the classic leucistic axolotl
  pink: [0xf5, 0xa0, 0xbe],
  // lighter and cooler than the body, so in the underside's shade it still reads cream-pink, not beige
  cream: [0xff, 0xe0, 0xe6],
  blush: [0xf2, 0x7c, 0xa6],
  freckle: [0xdf, 0x7c, 0xa4],
  magenta: [0xe4, 0x1c, 0x8a],
  coral: [0xff, 0x6e, 0x5e],
  yellow: [0xfb, 0xcc, 0x1e],
  turquoise: [0x1c, 0xbd, 0xbd],
  violet: [0x9c, 0x2c, 0x9a],
  rose: [0xc4, 0x52, 0x80],
  // the fin's membrane: paler than the body, like the real thing's see-through fin
  fin: [0xfc, 0xd0, 0xe4],
}
/** regions without paper (plain colour): the gill stalks */
export const BARE_REGIONS: Region[] = ['magenta']
/** the toes are rose only below this (their bumps, not the top of the foot) */
const TOE_ROSE_Y = 0.034
export const AJOLOTE_PAPER = (tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTE[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})
/** the gill filaments' colours, root to tip */
const GILL_STEPS: Region[] = ['magenta', 'coral', 'yellow']

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** the collar on the neck just behind the head and the gills' roots: [from, to] along x for the yellow and the
 * turquoise, two region cells each (the region grid is VOX, so a band of 2 VOX is always exactly two cells wide) */
const COLLAR: [number, number, number] = [0.135, 0.175, 0.215]
/** the tail's two thin rings, a turquoise one then a yellow one: [from, to] along x, three region cells each (the
 * tail's side tiles' columns run across them, so nearly every row takes two tiles of it, now and then one) */
const TAIL_RINGS: { x: [number, number]; color: Region }[] = [
  { x: [-0.44, -0.44 - 3 * VOX], color: 'turquoise' },
  { x: [-0.62, -0.62 - 3 * VOX], color: 'yellow' },
]
/** the cream-pink underside: below this height on the body, and on the head below the smile */
const BELLY_Y = 0.095
const CHIN_Y = 0.13
/** a gill's blend onto the head (within this of the head without the gills) is painted as the head under it, so the
 * roots don't smear a band down the cheek and the collar runs on unbroken behind them */
const GILL_ROOT = 0.03

const HEAD_PARTS = new Set(['cranium', 'cheekL', 'cheekR', 'snout', 'jowlL', 'jowlR', 'jaw'])
const SPINE_PARTS = new Set(['torso', 'belly', 'neck', 'tail', 'finTop', 'finLow'])

/**
 * Band layout. `jit` is ±half a tile (model units) per region cell, so every boundary steps.
 * Body, neck and head are painted as one piece by position; gills, fins and legs by their own coordinates.
 */
function regionOf(part: Part, info: PartInfo, jit: number, p: V3, h: HeadShape): Region {
  const [x, y, z] = p
  const name = part.name
  if (name.startsWith('leg')) {
    const s = (part as Compound).sub(x, y, z)
    // the toe nubs' low bumps a darker rose (tiled like the rest); the pad, the top of the foot and the limb pink
    return s >= 2 && y < TOE_ROSE_Y ? 'rose' : 'pink'
  }
  // the stalk plain hot magenta (bare: tile rows can't follow a thin curved stalk, they spiral round it like a rope)
  if (name.startsWith('gill')) return 'magenta'
  const ring = (): Region | null => {
    for (const r of TAIL_RINGS) if (x < r.x[0] && x >= r.x[1]) return r.color
    return null
  }
  // the rings run whole across the tail, from the crest's edge to the low fin's (no jitter: straight columns)
  if (name === 'tail' || name === 'finTop' || name === 'finLow') {
    const r = ring()
    if (r) return r
  }
  if (name === 'finTop' || name === 'finLow') {
    // where it stands up off the tail it is a paler membrane, its outer edge a deeper violet one tile wide; the low
    // ridge along the back is painted like the back
    const h = lerpTable((name === 'finTop' ? FIN_TOP : FIN_LOW).h, info.t)
    if (h > FIN_MEMBRANE) {
      if (info.r + jit * 0.25 < FIN_BAND && Math.cos(info.a) > 0) return 'violet'
      return Math.abs(y - tailAxisY(x)) < tailR(x) + jit * 0.2 ? 'pink' : 'fin'
    }
  }
  if (HEAD_PARTS.has(name)) {
    if (y + jit * 0.3 < hy(CHIN_Y)) return 'cream'
    const bc = hk(h.blush.c)
    const b = Math.hypot(x - bc[0], y - bc[1], Math.abs(z) - bc[2])
    if (b < h.blush.r * HEAD_K) return 'blush'
  }
  // the collar ring just behind the head, round the neck down to the belly (no jitter: a clean ring)
  if (x < COLLAR[2] && x >= COLLAR[0] && y + jit * 0.4 >= BELLY_Y) return x >= COLLAR[1] ? 'turquoise' : 'yellow'
  if (SPINE_PARTS.has(name)) {
    if (y + jit * 0.4 < BELLY_Y) return 'cream'
    // the fin's violet edge carried on up the middle of the back (and along the low ridge) to the collar
    if (x < COLLAR[0] && y > tailAxisY(x) + 0.03 && Math.abs(z) < BACK_STRIPE) return 'violet'
    // a few darker freckles over the back, whole tiles or two (coarse cells)
    if (y > 0.2 && x < 0.08 && x > -0.6 && Math.abs(z) < 0.12) {
      const c = 0.045
      if (hash(Math.floor(x / c), Math.floor(y / c), Math.floor(z / c), 3) < 0.13) return 'freckle'
    }
  }
  return 'pink'
}

/** `head` is the body's field without the gills: a gill's blend onto it is painted as the head (see GILL_ROOT). */
function paint(parts: Part[], min: V3, dims: V3, head: Field, h: HeadShape): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        let best = VOX * 3
        let part: Part | null = null
        let root: boolean | null = null
        for (const q of parts) {
          if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > best) continue
          if (q.name.startsWith('gill') && (root ??= head(...p) < GILL_ROOT)) continue
          const d = q.dist(...p)
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part) continue
        part.info(...p, info)
        const jit = (hash(i, j, k, 1) - 0.5) * TILE_H
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(part, info, jit, p, h))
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
/** root · chest · hips · head · three tail bones · one per gill branch · upper legs (shoulders/hips) · lower legs (elbows/knees) */
export const BONES = [
  'root',
  'chest',
  'hips',
  'head',
  'tail1',
  'tail2',
  'tail3',
  'gillL0',
  'gillL1',
  'gillL2',
  'gillR0',
  'gillR1',
  'gillR2',
  'upFL',
  'upFR',
  'upBL',
  'upBR',
  'lowFL',
  'lowFR',
  'lowBL',
  'lowBR',
] as const
export const BONE_PARENT: number[] = [-1, 0, 0, 1, 2, 4, 5, 3, 3, 3, 3, 3, 3, 1, 1, 2, 2, 13, 14, 15, 16]
/** the chest and hips both turn about the body's middle; the head about the neck */
const MID: V3 = [0, 0.16, 0]
export const HEAD_PIVOT: V3 = [0.26, 0.2, 0]
/** each bone's pivot, in rest-pose ajolote space */
export const BONE_PIVOT: V3[] = [
  [0, 0, 0],
  MID,
  MID,
  HEAD_PIVOT,
  [-0.3, 0.16, 0],
  [-0.48, 0.163, 0],
  [-0.66, 0.17, 0],
  ...GILL_BRANCHES.map((g) => g.pts[0]!),
  ...LEGS.map((k) => legPts(k)[0]!),
  ...LEGS.map((k) => legPts(k)[1]!),
]
export const HEAD_BONE = 3
export const GILL_BONE0 = 7
const TAIL_BONES = [4, 5, 6]

/** the spine's share split along x between chest, hips and the tail bones: [bone, x] knots, weights in between eased */
const SPINE_KNOTS: [number, number][] = [
  [1, 0.1],
  [2, -0.12],
  [4, -0.36],
  [5, -0.54],
  [6, -0.72],
]

/** skinning groups: 0 spine (split along x), 1 head, 2–7 gill branches, 8–11 legs */
const GROUP_OF: Record<string, number> = {
  torso: 0,
  belly: 0,
  neck: 0,
  tail: 0,
  finTop: 0,
  finLow: 0,
  cranium: 1,
  cheekL: 1,
  cheekR: 1,
  snout: 1,
  jowlL: 1,
  jowlR: 1,
  jaw: 1,
  ...Object.fromEntries(GILL_BRANCHES.map((g, i) => [g.name, 2 + i] as const)),
  ...Object.fromEntries(LEGS.map((k, i) => [`leg${k}`, 8 + i] as const)),
}
const GROUPS = 12
/** how quickly a vertex's weight falls off with its distance to a group, past the nearest one */
const SKIN_TAU = 0.03

/** Bone weights (all 21) for a rest-pose point on the body. */
function skinner(parts: Part[]) {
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
    // only the nearest leg counts (no webs between them)
    let leg = 8
    for (let g = 9; g < 12; g++) if (d[g]! < d[leg]!) leg = g
    for (let g = 8; g < 12; g++) if (g !== leg) d[g] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    // the spine, eased from knot to knot along x
    const sw = e[0]! / sum
    const x = p[0]
    if (x >= SPINE_KNOTS[0]![1]) w[SPINE_KNOTS[0]![0]] = sw
    else if (x <= SPINE_KNOTS[SPINE_KNOTS.length - 1]![1]) w[SPINE_KNOTS[SPINE_KNOTS.length - 1]![0]] = sw
    else
      for (let i = 0; i < SPINE_KNOTS.length - 1; i++) {
        const [b0, x0] = SPINE_KNOTS[i]!
        const [b1, x1] = SPINE_KNOTS[i + 1]!
        if (x > x0 || x < x1) continue
        const k = smooth(x0, x1, x)
        w[b0] = sw * (1 - k)
        w[b1] = sw * k
        break
      }
    w[HEAD_BONE] = e[1]! / sum
    for (let i = 0; i < 6; i++) w[GILL_BONE0 + i] = e[2 + i]! / sum
    // each leg splits between its upper and lower bone out at the elbow / knee (the legs splay sideways)
    for (let i = 0; i < 4; i++) {
      const lw = e[8 + i]! / sum
      if (lw === 0) continue
      const ez = Math.abs(legPts(LEGS[i]!)[1]![2])
      const low = smooth(ez - 0.03, ez + 0.03, Math.abs(p[2]))
      w[13 + i] = lw * (1 - low)
      w[17 + i] = lw * low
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
/** how deep the eye sits in its socket (the rim stays proud of the surface) */
const EYE_SINK = 0.03
/** the crater's sphere centre sits this far out from the surface (× eye scale) */
const SOCKET_OUT = 0.035
/** the crater's radius (× eye scale): a little wider than the rim, so the rim, turned toward the front, sits in it
 * all round rather than half buried at the back */
const SOCKET_R = 0.084
/**
 * The smile: rays from a point inside the lower head, round the front from one jaw corner to the other. [how far round
 * (rad, each way), the rays' drop (dy) at the front, how much the corners curl up]
 */
const MOUTH = { c: [0.4, 0.215, 0] as V3, th: 1.42, drop: -0.1, curl: 0.5, steps: 40 }
/** samples along the finished line (resampled, smoothed and dropped back onto the surface) */
const MOUTH_STEPS = 80
/** the groove's radius: round the front and down the sides (two mesh cells across), finer at the corners */
const GROOVE_R = { mid: 0.0125, corner: 0.0075 }
/** the ink line's width term (see tileMaterial's `line`: more negative = wider) */
const MOUTH_LINE = -0.0065
/** the upper lip's bead: its radius, how far its centre sits under the surface (so it only just swells out of it,
 * a soft rounded bead, never a slat standing off the cheek), and its blend onto the head */
const LIP = { r: 0.0055, sink: 0.0042, k: 0.007 }
/** The mouth's and nostrils' ink: a dark crease along the groove and the nostrils' insides, with a deeper shade where
 * they are sunk furthest. */
export const MOUTH_INK: Ink = [
  { below: 0.0028, color: [0x7a, 0x22, 0x4a] },
  { below: -0.0045, color: [0x2e, 0x0c, 0x1c] },
]
/** the nostrils: tiny commas at the top front of the snout, each a shallow dent (a round head, a tail sweeping back
 * and out, curling at its end) filled with ink: [direction from the head, the three blobs' radii (along, across, in)] */
const NOSTRIL_AT: V3 = [1, 0.5, 0.26]
const NOSTRIL_BLOBS: { at: [number, number]; r: V3; sink: number }[] = [
  { at: [0, 0], r: [0.0105, 0.0095, 0.008], sink: 0.0025 },
  { at: [0.011, 0.002], r: [0.009, 0.006, 0.006], sink: 0.002 },
  { at: [0.0155, 0.0085], r: [0.0065, 0.0045, 0.005], sink: 0.0015 },
]
const NOSTRIL_SHADE = { dark: 0.35, depth: 0.006 }
/** each nostril's ink: a comma stroke along the dent, drawn like the smile's line (per fragment, so its edge is round,
 * not faceted on the mesh): [along, across] points from its round head to its tail, and the width term at each
 * (more negative = wider; above MOUTH_INK's dark step, so the comma is one berry colour) */
const NOSTRIL_STROKE: { at: [number, number]; w: number }[] = [
  { at: [0, 0], w: -0.0044 },
  { at: [0.005, 0.0003], w: -0.0038 },
  { at: [0.0105, 0.0018], w: -0.0026 },
  { at: [0.0145, 0.0048], w: -0.0015 },
  { at: [0.016, 0.0088], w: -0.0007 },
  { at: [0.0145, 0.0118], w: -0.0002 },
]
/** past this (offset + width term) from both nostrils' strokes, the line attribute takes a constant far value */
const NOSTRIL_FAR = 0.02

/** Eyes, nostrils and the smile, placed on the plain body field `f`; `carve` cuts them in, `inkAt` and `shadeAt` colour them. */
function face(f: Field, eyeScale: number, spot: EyeSpot) {
  const S = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    // where the head's ray meets it, turned a little from the surface normal toward the front (so head-on the iris and
    // glint sit square in the white rather than slid out by the eye's own tilt)
    const { from, dir, turn } = spot
    const hit = hitSurface(f, hk(from), norm([dir[0], dir[1], dir[2] * side]))
    const n = norm(add(hit.n, [turn[0], turn[1], turn[2] * side]))
    return { p: add(hit.p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * S), r: SOCKET_R * S }))

  // nostrils: shallow comma dents, the head toward the middle, the tail sweeping back and out and curling at its end
  const nostrils: Part[] = []
  const strokes: { p: V3; n: V3; w: number }[][] = []
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, hk([0.45, 0.25, 0]), norm([NOSTRIL_AT[0], NOSTRIL_AT[1], NOSTRIL_AT[2] * side]))
    const along = norm(tangent([-0.35, 0, side], n))
    const across = mul(cross(n, along), side)
    for (const b of NOSTRIL_BLOBS) {
      const c = add(add(add(p, along, b.at[0]), across, b.at[1]), n, b.r[2] - b.sink)
      nostrils.push(ellipsoid('nostril', c, b.r, 0, [along, across, n]))
    }
    strokes.push(
      NOSTRIL_STROKE.map((k) => {
        const q = add(add(p, along, k.at[0]), across, k.at[1])
        return { p: q, n: norm(gradient(f, ...q)), w: k.w }
      }),
    )
  }

  // the smile: one wide groove round the front of the head, low, from jaw corner to jaw corner, the corners curling up
  const rough: { p: V3; r: number }[] = []
  for (let i = 0; i <= MOUTH.steps; i++) {
    const s = (2 * i) / MOUTH.steps - 1
    const th = s * MOUTH.th
    // low and nearly level round the front and along the jaw (side-on it follows the jaw line), then curling up into
    // the corners (head-on: a wide U, its corners turned up)
    const dy = MOUTH.drop + MOUTH.curl * (0.32 * s * s + 0.68 * smooth(0.45, 1, Math.abs(s)) ** 1.4)
    const { p } = hitSurface(f, hk(MOUTH.c), norm([Math.cos(th), dy, Math.sin(th)]), 0.6)
    rough.push({ p, r: GROOVE_R.corner + (GROOVE_R.mid - GROOVE_R.corner) * (1 - smooth(0.7, 1, Math.abs(s))) })
  }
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
  const up: V3 = [0, 1, 0]
  const pts: V3[] = []
  const upper: V3[] = []
  const normals = line.map((p) => gradient(f, ...p))
  line.forEach((p, i) => {
    const n = normals[i]!
    const r = radii[i]!
    const u = norm(tangent(up, n))
    // shallower round the very front, so side-on the groove doesn't notch the snout's outline
    const front = 1 - smooth(0.12, 0.35, Math.abs((2 * i) / (line.length - 1) - 1))
    const P = add(p, n, -r * (0.3 - 0.45 * front))
    pts.push(P)
    // the bead sinks away round the very front too, where the groove is shallow (no ridge across the snout's tip)
    upper.push(add(add(p, u, r * 0.95), n, -LIP.sink - 0.0035 * front))
    line[i] = add(p, u, -r * 0.35)
  })
  const grooves: Part[] = [tube('groove', pts, radii, 0)]
  const lips: Part[] = [tube('lip', upper, radii.map((r) => LIP.r * (0.6 + 0.4 * smooth(GROOVE_R.corner, GROOVE_R.mid, r))), 0)]
  /** the ink line's width along it (0 one corner … 1 the other), fading out at the corners */
  const lineTaper = (t: number) => MOUTH_LINE + 0.0045 * smooth(0.9, 1, Math.abs(t - 0.5) * 2)
  const mouthC: V3 = mul(line.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / line.length)
  const mouthR = Math.max(...line.map((q) => Math.hypot(...sub(q, mouthC)))) + 0.06
  /** The mouth's ink line at p: the offset along the surface to the nearest point of the line, and the taper there. */
  const lineAt = (p: V3): [number, number, number, number] => {
    // near a nostril: the nearer one's comma stroke. Further than NOSTRIL_FAR from both, a constant far value with a
    // wide positive width term, so a triangle between a nostril's side and the far field (or between the two
    // nostrils, whose offsets point apart) never interpolates its way to a stray ink mark
    let nos: [number, number, number, number] | null = null
    let bv = Infinity
    for (const st of strokes) {
      if (Math.hypot(...sub(p, st[0]!.p)) > 0.06) continue
      for (let i = 0; i < st.length - 1; i++) {
        const a = st[i]!
        const b = st[i + 1]!
        const ab = sub(b.p, a.p)
        const k = Math.min(1, Math.max(0, dot(sub(p, a.p), ab) / (dot(ab, ab) || 1)))
        const off = sub(add(a.p, ab, k), p)
        const w = a.w + (b.w - a.w) * k
        const v = Math.hypot(...off) + w
        if (v >= bv) continue
        bv = v
        const t = tangent(off, norm(add(mul(a.n, 1 - k), b.n, k)))
        nos = [t[0], t[1], t[2], w]
      }
    }
    if (nos) return bv < NOSTRIL_FAR ? nos : [0, 0.1, 0, 0.1]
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
      for (const l of lips) if (near(l, p, 0.05)) d = smin(d, l.dist(x, y, z), LIP.k)
      for (const g of grooves) if (near(g, p, 0.05)) d = -smin(-d, g.dist(x, y, z), 0.007)
      for (const o of nostrils) if (near(o, p, 0.03)) d = -smin(-d, o.dist(x, y, z), 0.004)
      return d
    }
  /** no per-vertex ink: the nostrils' commas are strokes (see lineAt), so their edges are round, not faceted */
  const inkAt = (_p: V3) => 1
  const shadeAt = (p: V3) => {
    if (nearest(nostrils, p, 0.03) > 0.006) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / NOSTRIL_SHADE.depth))
    return 1 - NOSTRIL_SHADE.dark * k * k * (3 - 2 * k)
  }
  /** near the smile or a nostril: there the tiles keep to the plane of the uncarved surface, so none flip across a
   * groove as shards */
  const nearFeature = (p: V3) => {
    if (nearest(nostrils, p, 0.03) < 0.02) return true
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return false
    return line.some((q) => Math.hypot(...sub(p, q)) < 0.03)
  }
  const nose = hitSurface(f, hk([0.45, 0.25, 0]), [1, 0.3, 0]).p
  return { eyes, nose, mouth: line, carve, inkAt, lineAt, shadeAt, nearFeature }
}

// ── flaps ───────────────────────────────────────────────────────────────────
const tint = (rgb: Rgb, k: number): Rgb => [rgb[0] * k, rgb[1] * k, rgb[2] * k]
/** the share of sampled flaps kept, per bone (BONES order): a sparse fringe along the back and tail, none on the head
 * (the face stays clean), none on the gills (their filaments are cards) */
const FLAP_KEEP = [0.05, 0.07, 0.07, 0, 0.08, 0.08, 0.07, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]

/**
 * Silhouette flaps over the body, grouped by the bone they ride on, thinned per bone. None on the face, mouth, eyes,
 * the cream underside, the bands, the fin's violet edge (its frill is cards), the gills or the toes. They lie back.
 */
function bodyFlaps(body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[]): Flap[][] {
  const toward = norm([-1, -0.3, 0])
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      // nothing on the head, whichever bone its back carries it with
      if (p[0] > HEAD_PIVOT[0] || avoid.some((a) => Math.hypot(p[0] - a.p[0], p[1] - a.p[1], p[2] - a.p[2]) < a.r)) return null
      const r = regionAt(tiles, p)
      if (r !== 'pink' && r !== 'freckle') return null
      const w = weights(p)
      // nothing on or near the legs (they read as stray cards off the leg fronts)
      for (let i = 13; i < 21; i++) if (w[i]! > 0.05) return null
      const b = dominant(w)
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? PALETTE[r] : null
    },
    (p) => (dominant(weights(p)) >= 13 ? [0, -1, 0] : toward),
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    // the underside: no fringe
    if (f.n[1] < -0.4) continue
    if (f.n[1] > 0.6) {
      // the top of the back: small and nearly flat, so the outline stays smooth
      f.scale *= 0.65
      f.lift *= 0.5
    }
    out[b]!.push(f)
  }
  return out
}

/**
 * One gill filament: a thin tapered paper strip (see AjoloteStage's filament mesh: a unit strip along +y, x across it,
 * bent by y² along z). Its root, and the three columns of its frame, already scaled: x across (its width), y along
 * (its length), z the bend at its tip.
 */
export interface Filament {
  p: V3
  x: V3
  y: V3
  z: V3
  color: Rgb
}

/** each branch's frond faces this way (before mirroring: out to the side, a little forward and up); its filaments grow
 * from both edges, each row tipped a little out of the frond to its own side, so the feather is a shallow V and never
 * shows only as a line edge-on */
const FROND_FACE: V3 = [0.6, 0.3, 1]
/** filaments per edge along each branch (the top one, the longest, has the most) */
const FRINGE_COUNT = [17, 15, 12]
/** where the fringe starts and ends along the stalk */
const FRINGE_FROM = 0.06
const FRINGE_TO = 0.95
/** the filaments' longest (just past mid-branch) and width at the root (model units) */
const FIL_LEN = 0.095
const FIL_W = 0.0105
/** the rake toward the tip (rad from square to the stalk): swept back more toward the tip */
const FIL_RAKE: [number, number] = [0.5, 0.95]
/** each row's tip out of the frond (rad) */
const FIL_LEAN = 0.7

/**
 * The gills' filaments (fixed paper strips, per bone), laid like a feather along each branch: two staggered rows, one
 * on each edge, short at the root, longest just past the middle, short again toward the tip (a feather's outline),
 * swept back toward the tip and curling back along it, each a little different in angle and length; stepping
 * magenta → coral → yellow toward the tip, with three small strips fanned round the end.
 */
function gillFilaments(): Filament[][] {
  const out: Filament[][] = BONES.map(() => [])
  const rand = seeded(31)
  const jit = (a: number) => (rand() * 2 - 1) * a
  GILL_BRANCHES.forEach((g, gi) => {
    const bone = GILL_BONE0 + gi
    const n = g.pts.length - 1
    const at = (u: number) => {
      const s = Math.min(n - 1, Math.floor(u * n))
      const k = u * n - s
      return { c: add(mul(g.pts[s]!, 1 - k), g.pts[s + 1]!, k), r: g.radii[s]! * (1 - k) + g.radii[s + 1]! * k, T: norm(sub(g.pts[s + 1]!, g.pts[s]!)) }
    }
    const face: V3 = [FROND_FACE[0], FROND_FACE[1], FROND_FACE[2] * g.side]
    const size = [1, 0.9, 0.76][g.i]!
    /** a strip rooted at u on edge `edge` (±1), raked by beta toward the tip, len × FIL_LEN long */
    const strand = (u: number, edge: number, beta: number, lean: number, len: number, color: Rgb) => {
      const { c, r, T } = at(u)
      const N0 = norm(tangent(face, T))
      const O = rotate(mul(norm(cross(N0, T)), edge), T, lean * edge)
      const N = rotate(N0, T, lean * edge)
      const L = norm(add(mul(O, Math.cos(beta)), T, Math.sin(beta)))
      const W = norm(cross(N, L))
      const l = FIL_LEN * len
      // the bend: back along the stalk (in the strip's own plane) and a little out of the frond
      const bend = add(mul(norm(tangent(T, L)), 0.42), N, 0.1 * edge)
      out[bone]!.push({ p: add(c, O, r * 0.55), x: mul(W, FIL_W * (0.8 + 0.4 * Math.min(1, len))), y: mul(L, l), z: mul(bend, l), color: tint(color, 0.96 + rand() * 0.08) })
    }
    for (const edge of [1, -1]) {
      const count = FRINGE_COUNT[g.i]!
      for (let j = 0; j < count; j++) {
        // evenly along the stalk, the second edge half a step on, each nudged a little
        const v = Math.min(1, Math.max(0, (j + (edge === 1 ? 0 : 0.5) + jit(0.15)) / (count - 0.5)))
        const u = FRINGE_FROM + (FRINGE_TO - FRINGE_FROM) * v
        // a feather's outline: short at the root, longest just past the middle, short toward the tip
        const len = size * (0.42 + 0.58 * Math.sin(Math.PI * v ** 1.36)) * (1 + jit(0.12))
        // magenta at the root, coral, then yellow toward the tip, stepped strip by strip
        const color = PALETTE[GILL_STEPS[u < 0.38 ? 0 : u < 0.68 ? 1 : 2]!]
        strand(u, edge, FIL_RAKE[0] + (FIL_RAKE[1] - FIL_RAKE[0]) * v + jit(0.12), FIL_LEAN + jit(0.12), len, color)
      }
    }
    // the tip: three small strips fanned round the end
    for (const [edge, beta] of [
      [1, 1.15],
      [-1, 1.15],
      [1, 1.5],
    ] as const)
      strand(0.985, edge, beta, 0.2, 0.34 * size, PALETTE.yellow)
  })
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Ajolote {
  /** the whole body, skinned to BONES; it carries `ink` (the nostrils), `inkLine` (the smile), `shade` (the nostrils'
   * baked shadow) and `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  /** silhouette flaps per bone */
  flaps: Flap[][]
  /** gill filaments, per bone */
  cards: Filament[][]
}

function bounds(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  // nothing reaches below the ground
  min[1] = Math.max(min[1]!, -0.03)
  return { min, max }
}

/** the head's front and underside keep their tiles on the forward plane (x) a little longer, so rows run straight
 * across the shovel head-on */
const FRONT_BIAS = 0.3
/** the body's and tail's upper flanks keep their tiles on the side plane (z) up toward the spine, so the seam with the
 * top's tiles runs along the fin's ridge instead of along the flank, where it shows side-on */
const FLANK_BIAS = 0.3
/** the belly's sides keep their tiles on the side plane down to the ground line, so no seam of cut tiles runs along
 * the low flank */
const BELLY_BIAS = 0.6
/** the tail (flattened side to side) keeps its tiles on the side plane all round its core, so the rings run as clean
 * columns over it instead of catching the top's and bottom's tiles at their ends */
const TAIL_BIAS = 0.6
/** round the smile and the nostrils the tiles keep to the plane the uncarved surface faces most */
const FEATURE_BIAS = 0.5
/** on the fillets where the legs and the gills grow out of the body, the tiles keep to the plane the body without them
 * faces (so the seam between planes doesn't wander over the concave fillet as crumpled shards): the bias, and how far
 * out from that body it fades */
const ROOT_BIAS = 0.45
const ROOT_FADE: [number, number] = [0.02, 0.045]
/** below this height on a leg (the foot and its toes) the tiles lean to the top plane */
const FOOT_Y = 0.05
const FOOT_BIAS = 0.35
const SPINE_BONES = [1, 2, 4, 5, 6]

export function buildAjolote(eyeScale: number, flapSettings: OutlineFlapSettings, head: HeadKey = 'A'): Ajolote {
  const h: HeadShape = HEADS[VARIANTS[head].head]
  const spot: EyeSpot = EYE_SPOTS[VARIANTS[head].eye]
  const core = coreParts(h)
  const coreField = fieldOf(core)
  const fins = finParts(coreField)
  const legs = LEGS.map(legPart)
  const parts = [...core, fins.top, fins.low, ...GILL_BRANCHES.map((g) => g.part), ...legs]
  const plain = assemble(parts)
  const noGills = assemble(parts.filter((q) => !q.name.startsWith('gill')))
  const noLegs = assemble(parts.filter((q) => !q.name.startsWith('leg')))
  const { eyes, nose, mouth, carve, inkAt, lineAt, shadeAt, nearFeature } = face(plain, eyeScale, spot)
  const f = carve(plain)
  const b = bounds(parts, 0.03)
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  const weights = skinner(parts)
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const bias = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    ink[i] = inkAt(p)
    inkLine.set(lineAt(p), i * 4)
    shade[i] = shadeAt(p)
    const w = weights(p)
    // only where the surface faces forward: on the snout's sides the forward plane would smear its tiles
    bias[i * 3] = FRONT_BIAS * w[HEAD_BONE]! * smooth(hx(0.5), hx(0.58), p[0]) * smooth(0.35, 0.6, Math.abs(nrm.getX(i)))
    let spine = 0
    for (const bn of SPINE_BONES) spine += w[bn]!
    bias[i * 3 + 2] =
      FLANK_BIAS * spine * smooth(0.2, 0.26, p[1]) + BELLY_BIAS * spine * (1 - smooth(0.05, 0.1, p[1])) + TAIL_BIAS * spine * smooth(-0.3, -0.38, p[0])
    let legW = 0
    let gillW = 0
    for (let j = 13; j < 21; j++) legW += w[j]!
    for (let j = 0; j < 6; j++) gillW += w[GILL_BONE0 + j]!
    for (const [share, without] of [
      [legW, noLegs],
      [gillW, noGills],
    ] as const) {
      if (share < 0.01) continue
      const d = without(...p)
      if (d > ROOT_FADE[1]) continue
      const n = gradient(without, ...p).map(Math.abs)
      bias[i * 3 + n.indexOf(Math.max(...n))]! += ROOT_BIAS * (1 - smooth(ROOT_FADE[0], ROOT_FADE[1], d))
    }
    if (nearFeature(p)) {
      // only where the uncarved surface clearly faces one plane: on the snout's rounded corners, holding one plane
      // would smear its tiles
      const n = gradient(plain, ...p).map(Math.abs)
      const m = Math.max(...n)
      bias[i * 3 + n.indexOf(m)]! += FEATURE_BIAS * smooth(0.62, 0.8, m)
    }
    // the feet's tops and toe bumps keep to the ground plane's tiles (small bumps would otherwise break into shards)
    if (legW > 0.5 && p[1] < FOOT_Y) bias[i * 3 + 1]! += FOOT_BIAS
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  addSkin(body, weights)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(parts, b.min, dims, noGills, h)
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), { p: nose, r: 0.12 }, ...mouth.map((p) => ({ p, r: 0.04 }))]
  return { body, tiles, eyes, flaps: bodyFlaps(body, tiles, flapSettings, weights, avoid), cards: gillFilaments() }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface AjolotePose {
  /** whole-body bob (model units) and breath (a tiny swell, about the ground) */
  bob: number
  breath: number
  /** the spine's turns about y (rad, + = the front toward the ajolote's right): chest, hips, then each tail bone */
  chest: number
  hips: number
  tail: [number, number, number]
  /** the tail bones' pitch (rad, + = the tip up), so the wave shows in profile too */
  tailPitch: [number, number, number]
  /** head turn (+ = toward its left) and nod (+ = up) */
  headYaw: number
  nod: number
  /** each gill branch's flutter (rad), L0..L2, R0..R2 */
  gill: [number, number, number, number, number, number]
  /** per leg FL, FR, BL, BR: swing (+ = forward), lift (+ = the elbow up) and elbow fold (+ = the foot tucked in) */
  swing: [number, number, number, number]
  lift: [number, number, number, number]
  fold: [number, number, number, number]
}

/** A pleasant rest pose for screenshots: a slight S through the body and tail, the legs a little staggered. */
export const FROZEN: AjolotePose = {
  bob: 0,
  breath: 1,
  chest: 0.06,
  hips: -0.06,
  tail: [-0.1, 0.13, 0.18],
  tailPitch: [0, 0.02, 0.04],
  headYaw: 0,
  nod: 0,
  gill: [0, 0, 0, 0, 0, 0],
  swing: [0.22, -0.18, -0.18, 0.22],
  lift: [0, 0, 0, 0],
  fold: [0, 0, 0, 0],
}

/** one stride (s) */
const STRIDE = 1.3
/** leg phases: diagonal pairs (FL with BR, FR with BL) move together */
const LEG_PHASE = [0, Math.PI, Math.PI, 0]

/** How much of each motion (1 = as designed, 0 = still) and the stride rate (× the walk's). The animation panel's
 * sliders. */
export interface AjoloteAmount {
  legs: number
  /** the trunk's side-to-side bend */
  body: number
  tail: number
  head: number
  gills: number
  bob: number
  rate: number
}

export const AJOLOTE_AMOUNT: AjoloteAmount = { legs: 1, body: 1, tail: 1, head: 1, gills: 1, bob: 1, rate: 1 }

/** the gills' slow wave up each fan, the branches a little apart in phase (they move in and out of the fan, so never
 * cross); `period` (s) and `amp` (rad) */
const gillWave = (t: number, period: number, amp: number): AjolotePose['gill'] => {
  const gw = (2 * Math.PI * t) / period
  return [0, 1, 2, 0, 1, 2].map((i, k) => amp * Math.sin(gw - i * 0.55 + (k < 3 ? 0 : 0.5))) as AjolotePose['gill']
}

/** The salamander walk on the spot: diagonal legs, a C-bend of the trunk each step, a wave down the tail, the head
 * steadied against the trunk, the gills fluttering, a slow breath under it. */
export function walkPose(t: number, headYaw = 0, a: AjoloteAmount = AJOLOTE_AMOUNT): AjolotePose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const swing = LEG_PHASE.map((o) => a.legs * 0.58 * Math.sin(ph + o)) as AjolotePose['swing']
  // the foot lifts and tucks while the leg swings forward
  const lift = LEG_PHASE.map((o) => a.legs * 0.38 * Math.max(0, Math.cos(ph + o)) ** 1.5) as AjolotePose['lift']
  const fold = LEG_PHASE.map((o) => a.legs * 0.3 * Math.max(0, Math.cos(ph + o)) ** 1.5) as AjolotePose['fold']
  // the trunk bends toward the side whose front leg is back (the shoulder of the forward leg leads)
  const bend = a.body * 0.16 * Math.sin(ph)
  return {
    bob: -a.bob * 0.006 * (1 - Math.cos(2 * ph)),
    breath: 1 + 0.012 * Math.sin((2 * Math.PI * t) / 3.2),
    chest: bend,
    hips: -bend,
    // the wave runs on down the tail, a little later and wider at each bone
    tail: [-0.17 * Math.sin(ph - 0.7), -0.25 * Math.sin(ph - 1.4), -0.34 * Math.sin(ph - 2.1)].map((v) => a.tail * v) as AjolotePose['tail'],
    // and a smaller lift and dip at twice the stride, widest at the tip
    tailPitch: [0.02 * Math.sin(2 * ph - 0.8), 0.04 * Math.sin(2 * ph - 1.5), 0.07 * Math.sin(2 * ph - 2.2)].map((v) => a.tail * v) as AjolotePose['tailPitch'],
    // turned back against the chest, so it stays nearly steady
    headYaw: headYaw - 0.75 * bend,
    nod: a.head * 0.03 * Math.sin(2 * ph + 0.4),
    gill: gillWave(t, 1.8, a.gills * 0.16),
    swing,
    lift,
    fold,
  }
}

/**
 * Swimming: lifted off the ground, the legs laid back along the body, the whole trunk and tail in one travelling wave
 * (widest at the tail's tip), the head held steady against it, the gills streaming back and rippling quicker.
 */
export function swimPose(t: number, headYaw = 0, a: AjoloteAmount = AJOLOTE_AMOUNT): AjolotePose {
  const ph = (2 * Math.PI * t * a.rate) / 0.95
  const bend = a.body * 0.1 * Math.sin(ph)
  const paddle = LEG_PHASE.map((o) => 0.08 * Math.sin(ph * 0.5 + o))
  return {
    bob: a.bob * (0.07 + 0.012 * Math.sin(ph + 1.2)),
    breath: 1 + 0.01 * Math.sin((2 * Math.PI * t) / 2.6),
    chest: bend,
    hips: -a.body * 0.12 * Math.sin(ph - 0.6),
    tail: [-0.26 * Math.sin(ph - 1.2), -0.38 * Math.sin(ph - 2.0), -0.5 * Math.sin(ph - 2.8)].map((v) => a.tail * v) as AjolotePose['tail'],
    tailPitch: [0, 0.01, 0.02].map((v) => a.tail * v) as AjolotePose['tailPitch'],
    headYaw: headYaw - 0.8 * bend,
    nod: a.head * (0.04 + 0.02 * Math.sin(ph + 0.5)),
    gill: gillWave(t, 0.9, a.gills * 0.1).map((g) => g - a.gills * 0.12) as AjolotePose['gill'],
    // laid back along the flanks, the elbows up a little, paddling just a touch
    swing: paddle.map((p, i) => a.legs * ((i < 2 ? -0.95 : -0.8) + p)) as AjolotePose['swing'],
    lift: [0.25, 0.25, 0.2, 0.2].map((v) => a.legs * v) as AjolotePose['lift'],
    fold: [0.15, 0.15, 0.1, 0.1].map((v) => a.legs * v) as AjolotePose['fold'],
  }
}

/**
 * Resting on the ground: the slight S of the rest pose, a slow breath, the head looking about (held turns), the gills
 * pulsing slowly, the tail tip curling now and then, and a front foot shuffling every few seconds.
 */
export function idlePose(t: number, headYaw = 0, a: AjoloteAmount = AJOLOTE_AMOUNT): AjolotePose {
  const looks: [number, number][] = [
    [0, 0],
    [0.3, 0.06],
    [0.3, -0.03],
    [-0.25, 0.04],
    [0, 0.1],
  ]
  const hold = 1.9
  const i = Math.floor(t / hold)
  const k = Math.min(1, (t - i * hold) / 0.4)
  const ease = k * k * (3 - 2 * k)
  const from = looks[(i + looks.length - 1) % looks.length]!
  const to = looks[i % looks.length]!
  const look = [from[0] + (to[0] - from[0]) * ease, from[1] + (to[1] - from[1]) * ease]
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  // the tail tip curls over and back every 3.7 s; a front foot shuffles every 4.6 s
  const cu = (t % 3.7) / 3.7
  const curl = Math.exp(-(((cu - 0.5) / 0.16) ** 2))
  const st = (t % 4.6) / 4.6
  const shuffle = Math.exp(-(((st - 0.5) / 0.05) ** 2))
  return {
    ...FROZEN,
    bob: -a.bob * 0.004 * (1 - breath),
    breath: 1 + a.bob * 0.014 * breath,
    chest: FROZEN.chest + a.body * 0.03 * breath,
    tail: FROZEN.tail.map((v, j) => v + a.tail * (0.05 * Math.sin(t * 0.7 + j) + [0.05, 0.12, 0.22][j]! * curl)) as AjolotePose['tail'],
    headYaw: headYaw + a.head * look[0]!,
    nod: a.head * look[1]!,
    gill: gillWave(t, 2.6, a.gills * 0.1),
    swing: [FROZEN.swing[0] + a.legs * 0.2 * shuffle, ...FROZEN.swing.slice(1)] as AjolotePose['swing'],
    lift: [a.legs * 0.3 * shuffle, 0, 0, 0],
  }
}

const GILL_AXES = GILL_BRANCHES.map((g) => new THREE.Vector3(...g.axis))

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: AjolotePose) {
  const [root, chest, hips, head] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  root.position.y = pose.bob
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  chest.rotation.set(0, pose.chest, 0)
  hips.rotation.set(0, pose.hips, 0)
  head.rotation.set(0, -pose.headYaw, pose.nod, 'YZX')
  TAIL_BONES.forEach((b, i) => bones[b]!.rotation.set(0, pose.tail[i]!, pose.tailPitch[i]!, 'YZX'))
  // each gill branch flutters about its root, in and out of the fan (see GILL_FAN)
  for (let i = 0; i < 6; i++) bones[GILL_BONE0 + i]!.quaternion.setFromAxisAngle(GILL_AXES[i]!, pose.gill[i]!)
  for (let i = 0; i < 4; i++) {
    const side = legSide(LEGS[i]!)
    // swing about the vertical (forward for both sides), lift about the leg's own forward axis
    bones[13 + i]!.rotation.set(-side * pose.lift[i]!, side * pose.swing[i]!, 0, 'YXZ')
    bones[17 + i]!.rotation.set(side * pose.fold[i]!, 0, 0)
  }
}
