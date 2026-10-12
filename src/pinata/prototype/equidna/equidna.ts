// PROTOTYPE — la equidna, the piñata short-beaked echidna (Tachyglossus aculeatus, the platypus's monotreme cousin),
// built procedurally once, standing, then posed by bones. It began as the ornitorrinco's third body (shape C) and was
// split out as its own animal; the photos are in docs/reference/animals/equidna.
//   shape   — a high round dome covered in sculpted spine cones in rows, raked toward the rump; a long thin tube snout
//             angled down from a small furry face, a small O mouth at its tip; short strong legs on digging claws; no tail.
//   colours — `palette`: A real (dark brown, cream and fawn spines with dark tips, a slate snout), B pastel (caramel,
//             cream, peach and periwinkle spines), C alebrije (cobalt, marigold, fuchsia and turquoise spines with cream
//             tips, a coral snout: the default, the one it was designed in). The spines' colours are dealt by their index.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): the torso (a tube squashed top to bottom), belly, head, the
//             snout, the legs and the feet (a palm and claws) and the spines, all blended with smooth-min. Eye sockets
//             carved in; the mouth a short tunnel at the snout's tip (the hormiguero's) whose lower lip the jaw drops.
//             Equidna space: +x forward (the snout), +y up (the ground is y = 0), +z the animal's left.
//   skin    — 16 bones (root, chest, head, jaw, an upper, lower and foot bone per leg): softmax weights over part groups.
//   flaps   — a short bristle of tile-sized paper sheets along the spiny outline (../paper/flaps.ts outline mode).
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (the echidna is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size. */
const MESH_H = 0.0105
/** The body's simplification (the burro's); the snout's O keeps the fine mesh (see lock in buildEquidna). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0055, weights: { normal: 3, ink: 3, shade: 2 } }

export const PALETTE_KEYS = ['A', 'B', 'C'] as const
export type EquidnaPalette = (typeof PALETTE_KEYS)[number]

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
const dist3 = (x: number, y: number, z: number, c: V3) => Math.hypot(x - c[0], y - c[1], z - c[2])
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// ── shape ───────────────────────────────────────────────────────────────────
/** The tube snout: head-local points along it and radii (the last the round tip's), and the O at its tip: the
 * tunnel's half-width, half-height and depth, the jaw's hinge behind the tip. */
interface Snout {
  pts: V3[]
  r: number[]
  mouth: { w: number; h: number; depth: number; hinge: number }
}

/** A leg (the left one; z mirrored): shoulder / hip → elbow / knee (out to the side: a sprawl) → wrist / ankle; radii;
 * the foot's heading (rad from +x, turning out), its palm's radii (along, up, across), its claws (count, length, root
 * radius). */
interface Leg {
  sh: V3
  el: V3
  wr: V3
  r: [number, number, number]
  yaw: number
  palm: V3
  claws: { n: number; len: number; r: number }
}

interface Shape {
  /** the torso's spine (chest → rump) and radii (its half-width), squashed top to bottom to `flatY` */
  spine: V3[]
  spineR: number[]
  flatY: number
  belly: { c: V3; r: V3 }
  /** the head: the cranium's centre and radii, its pitch (+ = up); where the head bone pivots */
  head: { c: V3; r: V3; pitch: number; pivot: V3 }
  snout: Snout
  /** the eye: hit from the head's centre + `from` toward `dir` (the left; z mirrored); its scale */
  eye: { from: V3; dir: V3; scale: number }
  fore: Leg
  hind: Leg
  /** the spines: rows across the back (their angles from the top, rad) and the spacing along x; each cone's length and
   * root radius; x range */
  spines: { rows: number[]; step: number; len: number; r: number; x: [number, number] }
  /** where the chest bone pivots (x) */
  chestX: number
  /** the eat clip: how far the head nods down to the ground, and how wide the jaw opens (rad) */
  reach: { nod: number; jaw: number }
}

/** A high round dome (≈ 0.47 to the top, ≈ 0.95 nose to rump), the thin tube snout ≈ 0.3 long angled down from a small
 * furry face, short strong legs on digging claws, no tail; spine cones in rows over the back raked toward the rump. */
const SHAPE: Shape = {
  spine: [
    [0.13, 0.24, 0],
    [-0.05, 0.26, 0],
    [-0.21, 0.23, 0],
  ],
  spineR: [0.19, 0.235, 0.2],
  flatY: 0.95,
  belly: { c: [-0.03, 0.12, 0], r: [0.29, 0.1, 0.2] },
  head: { c: [0.28, 0.22, 0], r: [0.12, 0.105, 0.105], pitch: -0.27, pivot: [0.18, 0.23, 0] },
  snout: {
    pts: [
      [0.06, -0.012, 0],
      [0.17, -0.026, 0],
      [0.27, -0.04, 0],
      [0.335, -0.05, 0],
    ],
    r: [0.06, 0.041, 0.035, 0.033],
    mouth: { w: 0.0125, h: 0.0095, depth: 0.038, hinge: 0.07 },
  },
  eye: { from: [0.0, 0.03, 0], dir: [0.3, 0.3, 0.9], scale: 0.4 },
  fore: {
    sh: [0.17, 0.17, 0.14],
    el: [0.2, 0.105, 0.24],
    wr: [0.22, 0.04, 0.265],
    r: [0.072, 0.056, 0.045],
    yaw: 0.5,
    palm: [0.05, 0.022, 0.046],
    claws: { n: 5, len: 0.05, r: 0.014 },
  },
  hind: {
    sh: [-0.17, 0.16, 0.13],
    el: [-0.19, 0.1, 0.23],
    wr: [-0.21, 0.04, 0.255],
    r: [0.072, 0.056, 0.045],
    yaw: 2.4,
    palm: [0.05, 0.02, 0.044],
    claws: { n: 3, len: 0.07, r: 0.014 },
  },
  spines: { rows: [-1.7, -1.42, -1.14, -0.86, -0.58, -0.3, 0, 0.3, 0.58, 0.86, 1.14, 1.42, 1.7], step: 0.066, len: 0.09, r: 0.03, x: [-0.4, 0.2] },
  chestX: 0.0,
  reach: { nod: -0.12, jaw: 0.46 },
}

/** The head frame: head-local (x along the snout, y up, z left) ↔ equidna space. */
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

/** The tube snout's tip frame (head-local): the tip, its direction, up across it, its radius, the mouth's centre. */
function snoutTip(sn: Snout) {
  const n = sn.pts.length
  const tip = sn.pts[n - 1]!
  const dTip = norm(sub(tip, sn.pts[n - 2]!))
  const vUp: V3 = [-dTip[1], dTip[0], 0]
  const tipR = sn.r[n - 1]!
  const mouthC = add(tip, vUp, -0.12 * tipR)
  return { tip, dTip, vUp, tipR, mouthC }
}

// ── legs ────────────────────────────────────────────────────────────────────
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
const legOf = (s: Shape, k: LegKey) => (k[0] === 'F' ? s.fore : s.hind)
const mirror = (p: V3, side: number): V3 => [p[0], p[1], p[2] * side]
/** shoulder → elbow → wrist (a sprawl: the elbow out to the side) */
const legPts = (s: Shape, k: LegKey): [V3, V3, V3] => {
  const L = legOf(s, k)
  const side = legSide(k)
  return [mirror(L.sh, side), mirror(L.el, side), mirror(L.wr, side)]
}
/** the foot's heading on the ground (unit, horizontal) */
const footDirOf = (s: Shape, k: LegKey): V3 => {
  const a = legOf(s, k).yaw
  return [Math.cos(a), 0, Math.sin(a) * legSide(k)]
}
/** the palm's centre and its front (where the claws start) */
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

/** One leg: the limb tube, the palm on the ground, the digging claws fanned from its front. */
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
  return out
}

// ── body ────────────────────────────────────────────────────────────────────
function bodyParts(s: Shape): Part[] {
  const H = headFrame(s)
  const parts: Part[] = []
  parts.push(squashed(tube('torso', s.spine, s.spineR, 0), s.spine[1]!, [0, 1, 0], s.flatY))
  parts.push(ellipsoid('belly', s.belly.c, s.belly.r, 0.1))
  parts.push(ellipsoid('cranium', s.head.c, s.head.r, 0.13, H.axes))
  parts.push(tube('snout', s.snout.pts.map(H.hat), s.snout.r, 0.07, H.hdir([0, 1, 0])))
  for (const k of LEGS) parts.push(...legParts(s, k))
  return parts
}

/** The spines: cones rooted on the back in rows (each row at an angle from the top), raked toward the rump, the rows
 * staggered; found by casting onto the body without them. Named spine<i> (the index deals their colours). */
function spineParts(s: Shape, f: Field): { parts: Part[]; rowOf: number[] } {
  const S = s.spines
  const parts: Part[] = []
  const rowOf: number[] = []
  const cy = s.spine[1]![1]
  const hips = LEGS.map((k) => legPts(s, k)[0])
  S.rows.forEach((th, r) => {
    const off = r % 2 === 0 ? 0 : S.step * 0.5
    // (fewer down the flanks, toward the legs)
    const x1 = S.x[1] - Math.abs(th) * 0.04
    for (let x = S.x[0] + off + Math.abs(th) * 0.04; x <= x1; x += S.step) {
      const { p, n } = hitSurface(f, [x, cy, 0], [0, Math.cos(th), Math.sin(th)], 1)
      // (down the flanks to a little under the middle; clear of the legs' roots, which swing)
      if (n[1] < -0.25 || hips.some((h) => dist3(...p, h) < 0.1)) continue
      const d = norm(add(n, [-0.75, 0.1, 0]))
      const len = S.len * (0.85 + 0.3 * Math.cos(th))
      const base = add(p, n, -0.014)
      parts.push(tube(`spine${parts.length}`, [base, add(p, d, len * 0.42), add(p, d, len)], [S.r, S.r * 0.6, 0.0105], 0.012, n))
      rowOf.push(r)
    }
  })
  return { parts, rowOf }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['body', 'belly', 'snout', 'foot', 'claw', 'acc1', 'acc2', 'acc3', 'tip'] as const
export type Region = (typeof REGIONS)[number]
/** regions without paper (plain colour): the snout and the claws */
export const BARE_REGIONS: Region[] = ['snout', 'claw']

const PALETTES: Record<EquidnaPalette, Record<Region, Rgb>> = {
  // the real echidna: dark brown fur, a fawn belly, a slate snout, cream and fawn spines with dark tips
  A: {
    body: [0x4e, 0x36, 0x27],
    belly: [0xb8, 0xa2, 0x86],
    snout: [0x3a, 0x3e, 0x48],
    foot: [0x3c, 0x30, 0x2c],
    claw: [0x2a, 0x24, 0x22],
    acc1: [0xcc, 0xb4, 0x8c],
    acc2: [0xe8, 0xd8, 0xb6],
    acc3: [0xa2, 0x86, 0x62],
    tip: [0x2c, 0x24, 0x20],
  },
  // pastel: caramel with a cream belly, a periwinkle snout, peach feet; cream, peach and periwinkle spines
  B: {
    body: [0xd6, 0x9e, 0x64],
    belly: [0xf8, 0xea, 0xca],
    snout: [0x9c, 0xa6, 0xea],
    foot: [0xf6, 0xb4, 0x96],
    claw: [0xe8, 0x86, 0x74],
    acc1: [0xf8, 0xea, 0xca],
    acc2: [0xf6, 0xb4, 0x96],
    acc3: [0xae, 0xb6, 0xf0],
    tip: [0xff, 0xf6, 0xe8],
  },
  // alebrije: a cobalt body, marigold, fuchsia and turquoise spines with cream tips, a coral snout, turquoise feet
  C: {
    body: [0x2a, 0x4a, 0xba],
    belly: [0x4c, 0x76, 0xde],
    snout: [0xff, 0x78, 0x5a],
    foot: [0x1c, 0xb8, 0xb8],
    claw: [0xff, 0xf0, 0xd2],
    acc1: [0xf4, 0xb6, 0x30],
    acc2: [0xee, 0x2a, 0x8a],
    acc3: [0x1c, 0xbd, 0xbd],
    tip: [0xff, 0xf0, 0xd2],
  },
}

export const equidnaPaper = (palette: EquidnaPalette): Paper => ({
  colors: REGIONS.map((r) => PALETTES[palette][r]),
  tileW: TILE_W,
  tileH: TILE_H,
  vox: VOX,
})
export const paletteColor = (palette: EquidnaPalette, r: Region) => PALETTES[palette][r]

/** The ink: the O's lip ring and its dark tunnel (the hormiguero's); the last band is drawn flat by the stage. */
export const INK: Ink = [
  { below: 0.0028, color: [0xc4, 0x66, 0x86] },
  { below: -0.0045, color: [0x2c, 0x10, 0x1a] },
  { below: -0.02, color: [0x0c, 0x04, 0x07] },
]

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

const BODY_PARTS = new Set(['torso', 'belly'])
const HEAD_PARTS = new Set(['cranium', 'snout'])
const ACC: Region[] = ['acc1', 'acc2', 'acc3']

interface PaintCtx {
  s: Shape
  rowOf: number[]
  H: ReturnType<typeof headFrame>
}

/** Band layout. `jit` is ±half a tile per region cell, so edges step. */
function regionOf(name: string, info: PartInfo, jit: number, p: V3, ctx: PaintCtx): Region {
  const { s } = ctx
  const y = p[1]
  if (name.startsWith('claw')) return 'claw'
  if (name.startsWith('palm')) return 'foot'
  if (name.startsWith('spine')) {
    const i = Number(name.slice(5))
    if (info.t > 0.62 + jit * 2) return 'tip'
    return ACC[(i + (ctx.rowOf[i] ?? 0)) % 3]!
  }
  if (name.startsWith('leg')) {
    // furred to the wrist; the wrist and below bare skin (tiled)
    const L = name[3] === 'F' ? s.fore : s.hind
    return y < L.wr[1] + L.r[2] * 0.6 + jit * 0.3 ? 'foot' : 'body'
  }
  if (HEAD_PARTS.has(name)) {
    // (the snout's root, where it blends into the face, stays fur)
    if (name === 'snout') return info.t < 0.3 ? 'body' : 'snout'
    // a pale chin and throat
    if (ctx.H.hlocal(p)[1] + jit * 0.5 < -s.head.r[1] * 0.45) return 'belly'
    return 'body'
  }
  if (BODY_PARTS.has(name)) {
    const cy = s.spine[1]![1]
    const half = s.spineR[1]! * s.flatY
    return y + jit < cy - half * 0.42 ? 'belly' : 'body'
  }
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

function regionAt(tiles: Tiles, p: V3): Region {
  const [ni, nj, nk] = tiles.dims
  const i = Math.min(ni - 1, Math.max(0, Math.floor((p[0] - tiles.min[0]) / VOX)))
  const j = Math.min(nj - 1, Math.max(0, Math.floor((p[1] - tiles.min[1]) / VOX)))
  const k = Math.min(nk - 1, Math.max(0, Math.floor((p[2] - tiles.min[2]) / VOX)))
  return REGIONS[tiles.data[i + ni * (j + nj * k)]!]!
}

// ── bones ───────────────────────────────────────────────────────────────────
/** root · chest · head · jaw · upper legs · lower legs · feet */
export const BONES = [
  'root',
  'chest',
  'head',
  'jaw',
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
] as const
export const CHEST_BONE = 1
export const HEAD_BONE = 2
export const JAW_BONE = 3
export const UP_BONE = 4
export const LOW_BONE = 8
export const FOOT_BONE = 12
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 1, 1, 0, 0, 4, 5, 6, 7, 8, 9, 10, 11]

/** Rest pivots and what a pose needs (plain data: it is baked). */
export interface EquidnaRig {
  pivots: V3[]
  /** each foot's heading (FL, FR, BL, BR): the toes lift about the axis square to it */
  footDir: V3[]
  /** the body's length (for the stage's shadow) and its middle */
  len: number
  cx: number
  /** where the snout's tip meets the ground at the dig's deepest (x, z): the dirt mound's centre */
  digAt: [number, number]
}

function rigOf(s: Shape, jawPivot: V3): EquidnaRig {
  const H = headFrame(s)
  const pivots: V3[] = [
    [0, 0, 0],
    [s.chestX, s.spine[1]![1], 0],
    s.head.pivot,
    jawPivot,
    ...LEGS.map((k) => legPts(s, k)[0]),
    ...LEGS.map((k) => legPts(s, k)[1]),
    ...LEGS.map((k) => legPts(s, k)[2]),
  ]
  const tip = H.hat(snoutTip(s.snout).tip)
  const tailEnd = s.spine[s.spine.length - 1]![0] - s.spineR[s.spineR.length - 1]!
  // the tip turned down about the head's pivot by the dig's nod, then about the root by its pitch
  const turn = (p: V3, o: V3, a: number): V3 => {
    const q = sub(p, o)
    return [o[0] + q[0] * Math.cos(a) - q[1] * Math.sin(a), o[1] + q[0] * Math.sin(a) + q[1] * Math.cos(a), p[2]]
  }
  const dug = turn(turn(tip, s.head.pivot, DIG.nod), [0, 0, 0], DIG.pitch)
  return { pivots, footDir: LEGS.map((k) => footDirOf(s, k)), len: tip[0] - tailEnd, cx: (tip[0] + tailEnd) / 2, digAt: [dug[0], dug[2]] }
}

/** skinning groups: body (and spines), head, each leg's tube, each foot (palm + claws) */
const GROUPS = 10
const groupOf = (name: string): number | undefined => {
  if (BODY_PARTS.has(name) || name.startsWith('spine')) return 0
  if (HEAD_PARTS.has(name)) return 1
  const k = name.slice(-2) as LegKey
  const li = LEGS.indexOf(k)
  if (li < 0) return undefined
  if (name.startsWith('leg')) return 2 + li
  if (name.startsWith('palm') || name.startsWith('claw')) return 6 + li
  return undefined
}
const SKIN_TAU = 0.03

/** distance from p to the segment a–b */
const segDist = (p: V3, a: V3, b: V3) => {
  const ab = sub(b, a)
  const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
  return Math.hypot(...sub(p, add(a, ab, k)))
}

/**
 * Bone weights for a rest-pose point: per group, the distance to its nearest part, softmaxed (τ = SKIN_TAU); only the
 * nearest leg counts; the body splits between root and chest across the chest's pivot, each leg tube between its upper
 * and lower bone by which segment it is nearer; the jaw takes the head's weight under the O (`jawShare`).
 */
function skinner(s: Shape, parts: Part[], jawShare: (p: V3) => number) {
  const named = parts.map((q) => ({ q, g: groupOf(q.name) }))
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const legD = (i: number) => Math.min(d[2 + i]!, d[6 + i]!)
  const pts = LEGS.map((k) => legPts(s, k))
  return (p: V3): Float64Array => {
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
        d[2 + i] = Infinity
        d[6 + i] = Infinity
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
    const j = head > 1e-4 ? jawShare(p) : 0
    w[HEAD_BONE] = head * (1 - j)
    w[JAW_BONE] = head * j
    for (let i = 0; i < 4; i++) {
      const lw = e[2 + i]! / sum
      if (lw > 1e-6) {
        const [a, b, c] = pts[i]!
        const low = smooth(-0.015, 0.015, segDist(p, a, b) - segDist(p, b, c))
        w[UP_BONE + i] = lw * (1 - low)
        w[LOW_BONE + i] = lw * low
      }
      w[FOOT_BONE + i] = e[6 + i]! / sum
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

interface Face {
  eyes: EyeSpec[]
  carve: (f: Field) => Field
  jawShare: (p: V3) => number
  inkAt: (p: V3) => number
  /** where the silhouette flaps keep off (the mouth) */
  inMouth: (p: V3) => boolean
  /** pinned when simplifying */
  keep: (p: V3) => boolean
}

function eyesOn(s: Shape, f: Field): EyeSpec[] {
  const H = headFrame(s)
  const S = s.eye.scale
  return [1, -1].map((side) => {
    const { p, n } = hitSurface(f, add(s.head.c, s.eye.from), [s.eye.dir[0], s.eye.dir[1], s.eye.dir[2] * side])
    return { p: add(p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: H.hdir([1, 0, 0]) }
  })
}

/** The face: small eyes in sockets, the O tunnel at the snout's tip with its jaw share and ink (the hormiguero's). */
function snoutFace(s: Shape, plain: Field): Face {
  const sn = s.snout
  const H = headFrame(s)
  const eyes = eyesOn(s, plain)
  const S = s.eye.scale
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * S), r: 0.078 * S }))
  const T = snoutTip(sn)
  const M = sn.mouth
  const front = T.tipR + 0.06
  const mouthFrame = (l: V3) => {
    const q = sub(l, T.mouthC)
    return { u: dot(q, T.dTip), v: dot(q, T.vUp), w: q[2] }
  }
  const tunnel = (l: V3) => {
    const { u, v, w } = mouthFrame(l)
    const e = (Math.hypot(v / M.h, w / M.w) - 1) * Math.min(M.h, M.w)
    return Math.max(e, -M.depth - u, u - front)
  }
  const tipW = H.hat(T.tip)
  const tipNear = (p: V3) => Math.hypot(...sub(p, tipW)) < T.tipR + M.depth + 0.08
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      const p: V3 = [x, y, z]
      let d = base(x, y, z)
      for (const sk of sockets) d = -smin(-d, dist3(x, y, z, sk.c) - sk.r, 0.02)
      if (tipNear(p)) d = -smin(-d, tunnel(H.hlocal(p)), 0.005)
      return d
    }
  const jawShare = (p: V3) => {
    if (!tipNear(p)) return 0
    const { u, v, w } = mouthFrame(H.hlocal(p))
    const soft = Math.max(smooth(M.w * 0.75, M.w * 1.5, Math.abs(w)), smooth(-M.depth + 0.01, -M.depth - 0.03, u))
    const ramp = 0.003 + 0.04 * soft
    return smooth(-ramp, ramp, -v) * smooth(-M.hinge, -M.hinge + 0.05, u)
  }
  const inkAt = (p: V3) => {
    if (!tipNear(p)) return 1
    const l = H.hlocal(p)
    const depth = Math.max(0, -plain(...p))
    const t = tunnel(l)
    let ink = t < 0.008 ? 0.004 - 3 * depth : 1
    ink = Math.min(ink, t + 0.0028 - 0.009)
    return ink
  }
  return {
    eyes,
    carve,
    jawShare,
    inkAt,
    inMouth: (p) => tipNear(p) && tunnel(H.hlocal(p)) < 0.012,
    keep: (p) => tipNear(p) && tunnel(H.hlocal(p)) < 0.012,
  }
}

/** the jaw's hinge: under the snout, `hinge` behind the O */
function jawPivotOf(s: Shape): V3 {
  const T = snoutTip(s.snout)
  return headFrame(s).hat(add(add(T.mouthC, T.dTip, -s.snout.mouth.hinge), T.vUp, -0.6 * T.tipR))
}

// ── flaps ───────────────────────────────────────────────────────────────────
const NO_FLAPS = new Set<Region>(['snout', 'claw', 'foot', 'belly', 'tip'])
/** the share of sampled flaps kept per bone: a short bristle along the spiny outline, a few on the upper legs, none on
 * the head, jaw, lower legs and feet */
const FLAP_KEEP = BONES.map((b) => (b === 'root' || b === 'chest' ? 0.2 : b.startsWith('up') ? 0.03 : 0))

function bodyFlaps(
  body: THREE.BufferGeometry,
  palette: EquidnaPalette,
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
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? PALETTES[palette][r] : null
    },
    () => norm([-1, -0.3, 0]),
    29,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    if (f.n[1] < -0.4) continue
    f.scale *= 0.7
    f.lift *= 0.6
    out[dominant(weights(f.p))]!.push(f)
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Equidna {
  palette: EquidnaPalette
  /** the whole body, skinned to BONES; `ink`, `inkLine` and `shade` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  eyeScale: number
  flaps: Flap[][]
  rig: EquidnaRig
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

/** `palette`: its colours (A, B, C). `simplify`: null keeps the mesher's full grid. */
export function buildEquidna(palette: EquidnaPalette, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Equidna {
  const s = SHAPE
  const pal = PALETTES[palette] ? palette : 'C'
  const base = bodyParts(s)
  const { parts: spines, rowOf } = spineParts(s, fieldOf(base))
  const parts = [...base, ...spines]
  const plain = fieldOf(parts)
  const H = headFrame(s)
  const fc = snoutFace(s, plain)
  const f = fc.carve(plain)
  const b = bounds(parts, 0.03)
  const geo = surfaceNets(f, b.min, b.max, MESH_H)
  const rig = rigOf(s, jawPivotOf(s))
  const weights = skinner(s, parts, fc.jawShare)
  const pos = geo.attributes.position as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count).fill(1)
  const jawW = new Float32Array(pos.count)
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    ink[i] = fc.inkAt(p)
    const w = weights(p)
    jawW[i] = w[JAW_BONE]! / Math.max(1e-6, w[HEAD_BONE]! + w[JAW_BONE]!)
    lock[i] = fc.keep(p) ? 1 : 0
    inkLine.set([0.1, 0, 0, 0], i * 4)
  }
  geo.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  geo.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  geo.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  geo.setAttribute('jaw', new THREE.BufferAttribute(jawW, 1))
  addSkin(geo, weights)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(parts, b.min, dims, { s, rowOf, H })
  const avoid = fc.eyes.map((e) => ({ p: e.p, r: 0.1 * s.eye.scale + 0.03 }))
  const flaps = bodyFlaps(geo, pal, tiles, flapSettings, weights, avoid, fc.inMouth)
  const simple = simplify ? simplifyMesh(geo, { ...simplify, weights: { ...simplify.weights, jaw: 1 } }, lock) : geo
  simple.deleteAttribute('jaw')
  return { palette: pal, body: simple, tiles, eyes: fc.eyes, eyeScale: s.eye.scale, flaps, rig, reach: s.reach }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface EquidnaPose {
  /** whole-body bob and rise (model units), breath (a tiny swell); the root's yaw, roll and pitch (rad, − = nose down) */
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
  /** the jaw (rad, + = the O's lower lip drops) */
  jaw: number
  /** per leg FL, FR, BL, BR: swing (+ = foot forward, about the vertical: a sprawler's stride), lift (+ = foot up and
   * out, about the leg's length), elbow (+ = foot tucked down and in), toes (+ = up) */
  swing: [number, number, number, number]
  lift: [number, number, number, number]
  elbow: [number, number, number, number]
  toes: [number, number, number, number]
}

/** A clean standing pose: square on its legs. */
export const FROZEN: EquidnaPose = {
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
  swing: [0, 0, 0, 0],
  lift: [0, 0, 0, 0],
  elbow: [0, 0, 0, 0],
  toes: [0, 0, 0, 0],
}

/** How much of each motion (1 = as designed) and the clip's rate. */
export interface EquidnaAmount {
  legs: number
  head: number
  body: number
  rate: number
}
export const AMOUNT: EquidnaAmount = { legs: 1, head: 1, body: 1, rate: 1 }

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
 * The waddle on the spot: each foot swings forward round the shoulder (a sprawler's stride, the elbows out), lifting as
 * it comes forward; the body bends and rolls side to side with the diagonal pairs, the head countering.
 */
export function walkPose(t: number, headYaw = 0, a: EquidnaAmount = AMOUNT): EquidnaPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const swing = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.42 : 0.36) * Math.sin(ph + o)) as EquidnaPose['swing']
  const lift = LEG_PHASE.map((o) => a.legs * 0.32 * Math.max(0, Math.cos(ph + o)) ** 1.4) as EquidnaPose['lift']
  const toes = LEG_PHASE.map((o) => a.legs * 0.25 * Math.max(0, Math.cos(ph + o)) ** 2) as EquidnaPose['toes']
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
    swing,
    lift,
    toes,
  }
}

/** one round of the idle (s) */
const IDLE = 9

/** Standing about: the snout noses round the ground (turns and dips), then a scratch with the left hind foot's long
 * grooming claw raking the flank (the body leaning off it), then a look round. */
export function idlePose(t: number, headYaw = 0, a: EquidnaAmount = AMOUNT): EquidnaPose {
  const u = (t * a.rate) % IDLE
  const nose = 1 - smooth(3.2, 3.6, u) + smooth(7.0, 7.6, u)
  const sniff = Math.sin(2 * Math.PI * 0.45 * t)
  const dip = Math.max(0, Math.sin(2 * Math.PI * 0.3 * t)) ** 2
  const sc = smooth(3.6, 4.0, u) * (1 - smooth(6.4, 6.8, u))
  const rake = Math.sin(2 * Math.PI * 5 * (u - 4))
  const breath = Math.sin((2 * Math.PI * t) / 3.4)
  return {
    ...FROZEN,
    bob: a.body * -0.003 * (1 - breath),
    breath: 1 + a.body * 0.01 * breath,
    roll: -a.body * 0.07 * sc,
    headYaw: headYaw + a.head * (0.35 * sniff * nose + 0.25 * sc),
    nod: a.head * (-0.1 * dip * nose + 0.06 * sc),
    headRoll: a.head * 0.06 * sc,
    swing: [0, 0, a.legs * 0.75 * sc, 0],
    lift: [0, 0, a.legs * sc * (0.28 + 0.08 * rake), 0],
    elbow: [0, 0, a.legs * sc * (0.3 + 0.12 * rake), 0],
    toes: [0, 0, a.legs * sc * 0.4 * rake, 0],
  }
}

/** one meal (s): two pokes, then chewing */
export const EAT = 8

/**
 * Eating: the snout dips to the ground and its O opens wide, pushes forward as it shuts, twice (licking up ants), then
 * the head comes up and the jaw chews in small openings, and back to rest.
 */
export function eatPose(t: number, headYaw = 0, a: EquidnaAmount = AMOUNT, reach: Shape['reach'] = SHAPE.reach): EquidnaPose {
  const u = (t * a.rate) % EAT
  // per poke (2.2 s): down, up a little and open wide, down again shutting with a push forward
  const poke = (at: number) => {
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
  const s1 = poke(0)
  const s2 = poke(2.2)
  const down = Math.max(s1.down, s2.down)
  const open = Math.max(s1.open, s2.open)
  const push = Math.max(s1.push, s2.push)
  // chewing, head up: small openings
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
    jaw: reach.jaw * open + 0.16 * chew * g,
    swing: [a.legs * 0.08 * push, a.legs * 0.08 * push, 0, 0],
  }
}

/** the dig's deepest: the head's nod and the body's pitch (rad, nose down): the snout's tip half sunk at the ground */
const DIG = { nod: -0.13, pitch: -0.04 }
/** one dig (s) */
export const DIG_T = 8

/**
 * The special: it digs in nose-first. The snout goes down into the soil and the body tips forward, the front claws
 * rake the earth back in quick alternate strokes while the body rocks side to side and the snout shoves in, then it
 * comes up and shakes the dirt off. `mound` (0 … 1): how big the heap of dug earth round the snout has grown.
 */
export function digPose(t: number, headYaw = 0, a: EquidnaAmount = AMOUNT): EquidnaPose & { mound: number } {
  const u = (t * a.rate) % DIG_T
  const down = smooth(0.1, 0.8, u) * (1 - smooth(5.6, 6.3, u))
  const dig = smooth(0.6, 1.0, u) * (1 - smooth(5.2, 5.6, u))
  const ph = 2 * Math.PI * 2.2 * u
  // front feet: forward lifted, then raked back along the ground
  const rake = [Math.sin(ph), Math.sin(ph + Math.PI)]
  const up = [Math.max(0, Math.cos(ph)), Math.max(0, Math.cos(ph + Math.PI))]
  const shake = smooth(6.0, 6.2, u) * (1 - smooth(6.9, 7.2, u))
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  return {
    ...FROZEN,
    bob: a.body * (-0.003 * (1 - breath) - 0.012 * down),
    breath: 1 + a.body * 0.01 * breath,
    pitch: a.body * DIG.pitch * down,
    roll: a.body * 0.07 * Math.sin(ph / 2) * dig,
    yaw: a.body * (0.03 * Math.sin(ph / 2) * dig + 0.08 * Math.sin(2 * Math.PI * 4.5 * u) * shake),
    headYaw: headYaw * (1 - down) + a.head * 0.18 * Math.sin(2 * Math.PI * 4.5 * u) * shake,
    nod: a.head * (DIG.nod * down + 0.03 * Math.sin(ph / 2) * dig),
    headRoll: a.head * 0.05 * Math.sin(ph / 2) * dig,
    swing: [a.legs * dig * (0.08 + 0.3 * rake[0]!), a.legs * dig * (0.08 + 0.3 * rake[1]!), -a.legs * 0.1 * down, -a.legs * 0.1 * down],
    lift: [a.legs * dig * 0.3 * up[0]! ** 1.5, a.legs * dig * 0.3 * up[1]! ** 1.5, 0, 0],
    elbow: [a.legs * dig * 0.15 * up[0]!, a.legs * dig * 0.15 * up[1]!, 0, 0],
    toes: [a.legs * dig * 0.3 * up[0]!, a.legs * dig * 0.3 * up[1]!, 0, 0],
    mound: smooth(0.5, 2.6, u) * (1 - smooth(7.0, 7.9, u)),
  }
}

const _axis = new THREE.Vector3()

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: EquidnaPose, rig: EquidnaRig) {
  const root = bones[0]!
  root.position.set(0, pose.bob, 0)
  root.rotation.set(pose.roll, pose.yaw, pose.pitch, 'YXZ')
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  bones[CHEST_BONE]!.rotation.set(0, pose.chestYaw, 0)
  bones[HEAD_BONE]!.rotation.set(pose.headRoll, pose.headYaw, pose.nod, 'YZX')
  bones[JAW_BONE]!.rotation.set(0, 0, -pose.jaw)
  for (let i = 0; i < 4; i++) {
    const side = i % 2 === 0 ? 1 : -1
    // the stride swings round the vertical, the lift turns the leg about its length (up and out)
    bones[UP_BONE + i]!.rotation.set(-pose.lift[i]! * side, pose.swing[i]! * side, 0, 'YXZ')
    bones[LOW_BONE + i]!.rotation.set(pose.elbow[i]! * side, 0, 0)
    // the toes lift about the horizontal axis square to the foot's heading
    const d = rig.footDir[i]!
    _axis.set(-d[2], 0, d[0]).normalize()
    bones[FOOT_BONE + i]!.quaternion.setFromAxisAngle(_axis, pose.toes[i]!)
  }
}
