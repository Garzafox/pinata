// PROTOTYPE — el pavorreal, the piñata peacock (a male Indian peafowl), built procedurally once, standing, then posed by
// bones. One shape — the real bird's proportions: an egg body with the round breast forward, a long slim S neck, a
// small head with a straight horn bill and a fan crest, long legs under the middle of the body, and a long train of ~34
// eye-spotted feathers in three layered rows — in three kept colourings (`palette`, the user's picks: PAVO_PALETTES):
//   real   — the real bird: cobalt, a bronze-green scaled mantle, barred coverts, rufous primaries, a bronze-green train.
//   dulce  — candy: turquoise, a lime mantle, marigold and fuchsia wing bars, a green train with candy eye-spots.
//   fiesta — the alebrije: cobalt with three collar rings down the neck, a turquoise mantle, a multicolour fan.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): torso, breast, rump, belly, the white fluff under the
//             train's root, the neck tube, the head (a small crest mound on the crown, a tapered lore), the bill (a
//             straight tube and a culmen curving down at the tip) and two legs (the drumstick hidden in the body, a bare
//             shank, three long toes forward and one back, soles cut flat on y = 0). Meshed whole, then the bill is cut
//             along its gape (splitBeak) so the lower mandible can swing on the jaw, with a dark mouth inside.
//             Pavo space: +x forward (bill), +y up (the ground is y = 0), +z the bird's left.
//   regions — a 3D grid of band regions painted per part (cobalt neck and breast, a bronze-green scaled mantle, a navy
//             belly, the dark mask through the eye); ../paper/tileMaterial.ts lays paper tiles over it. The bill and
//             legs are bare; the bill's horn and gape are ink, and the white stripes of the face are ink of their own
//             (`faceInk`: smooth marks finer than a tile).
//   wings   — rigid hinged pieces meshed on their own (the gallo's): the arm (the barred coverts, folded on the flank)
//             and the hand (the rufous primaries, tucked under it and showing below and behind), so they can open and
//             beat (the flap clip) and droop (the display).
//   crest   — ~22 bare shafts with a small spoon each, a fan in the head's middle plane (thin head-on), rooted in the
//             crown's mound: plain geometry riding the head.
//   train   — ONE skinned mesh of flat feather cards, two bones each (a root and a mid bone, so the closed train droops
//             to the ground and the open fan stands straight), plus the grey tail quills that prop the fan from behind.
//             Each card carries its own coordinates (across, along), so its outline, its tiles and its eye-spot are
//             drawn per fragment (./trainPaper.ts): the eye-spots are ink in the feather's own frame, never tiles or
//             decals.
//   skin    — body vertices weighted to 13 bones by nearness to part groups (softmax), the neck split along its length
//             in three, the jaw taking the lower mandible exactly under the cut.
//   pose    — pure functions of time (walk with the head-bob, idle, eat, flap, display), the legs by two-bone IK.
import * as THREE from 'three'
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'

/** Paper tile size — the fox's paper (the pavorreal is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size: the bill's tip and the gape stay clean at this size. */
const MESH_H = 0.009
/** The body's simplification: about half a mesher cell, the normals weighed 3 (the cerdo's, the vaca's). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0045, weights: { normal: 3, shade: 4, ink: 3 } }

/** the three kept colourings (see PALETTES) */
export const PAVO_PALETTES = ['real', 'dulce', 'fiesta'] as const
export type PavoPaletteKey = (typeof PAVO_PALETTES)[number]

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
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const dist3 = (x: number, y: number, z: number, c: V3) => Math.hypot(x - c[0], y - c[1], z - c[2])
/** the rotation by `a` (rad) in the xy plane, as ellipsoid axes (x along, y up, z across) */
const tilted = (a: number): [V3, V3, V3] => [
  [Math.cos(a), Math.sin(a), 0],
  [-Math.sin(a), Math.cos(a), 0],
  [0, 0, 1],
]
/** distance from (x, y) to a 2D polyline */
const polyDist = (pts: [number, number][], x: number, y: number) => {
  let d = Infinity
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i]!
    const [bx, by] = pts[i + 1]!
    const ex = bx - ax
    const ey = by - ay
    const k = Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)))
    d = Math.min(d, Math.hypot(x - ax - ex * k, y - ay - ey * k))
  }
  return d
}

// ── shapes ──────────────────────────────────────────────────────────────────
/**
 * One row of train feathers. `n` feathers of length `len`; each a card whose half-width grows from `w0` at the root
 * to `wMax` at `peak` (a share of its length) and rounds off to the tip; its eye-spot of radius `oc` sits just inside
 * the tip. Closed, the row fans ±`spread` (rad) sideways behind the bird; open, ±`fan` (rad from upright). `h`: how
 * far the row lies over the lowest (the longest), along the feathers' face: the short rows on top, so in the open fan
 * they stand in front.
 */
interface Ring {
  n: number
  len: number
  w0: number
  wMax: number
  peak: number
  oc: number
  spread: number
  fan: number
  h: number
}
interface Shape {
  body: { c: V3; r: V3; tilt: number }
  breast: { c: V3; r: V3 }
  rump: { c: V3; r: V3; tilt: number }
  belly: { c: V3; r: V3 }
  /** the neck's points, base (in the breast's top) to the head, and radii */
  neck: V3[]
  neckR: number[]
  /** the head's centre, its radii, and the scale of every head-local feature (bill, eyes' place, crest, marks) */
  head: V3
  headR: V3
  hs: number
  /** the legs: hip (in the body), hock (under the belly), ankle; how far out each sits; the drumstick's radii at hip,
   * hock and its end, the shank's at hock and ankle; the toes' length × */
  hip: [number, number]
  hock: [number, number]
  ankle: [number, number]
  legZ: { hip: number; hock: number; ankle: number }
  thighR: [number, number, number]
  shankR: [number, number]
  toe: number
  /** the wing's size × the gallo's, and where the folded arm's root (the elbow, at the back of the barred patch) sits:
   * x and the patch's top edge y */
  wing: number
  foldAt: [number, number]
  /** where the train's feathers turn (inside the rump, at its top back) */
  trainRoot: V3
  /** the closed train's slope (rad down from level) */
  slope: number
  rings: Ring[]
  quills: { n: number; len: number; w: number; fan: number; spread: number }
  /** the open fan: leaning back (rad) and cupped forward at its sides */
  fan: { tilt: number; cup: number }
  crest: { n: number; h: number; spoon: [number, number]; from: number; to: number }
  /** eye size (the stage's Eye scale) */
  eye: number
}

const SHAPE: Shape = {
  body: { c: [0, 0.64, 0], r: [0.46, 0.245, 0.215], tilt: 0.18 },
  breast: { c: [0.28, 0.71, 0], r: [0.22, 0.22, 0.212] },
  rump: { c: [-0.36, 0.66, 0], r: [0.2, 0.15, 0.17], tilt: -0.25 },
  belly: { c: [0, 0.48, 0], r: [0.2, 0.1, 0.16] },
  neck: [
    [0.24, 0.8, 0],
    [0.33, 0.97, 0],
    [0.34, 1.12, 0],
    [0.37, 1.26, 0],
    [0.43, 1.37, 0],
  ],
  neckR: [0.16, 0.118, 0.1, 0.092, 0.085],
  head: [0.47, 1.42, 0],
  headR: [0.1, 0.077, 0.066],
  hs: 1,
  hip: [0, 0.52],
  hock: [-0.06, 0.3],
  ankle: [0.03, 0.05],
  legZ: { hip: 0.11, hock: 0.085, ankle: 0.08 },
  thighR: [0.075, 0.062, 0.03],
  shankR: [0.028, 0.024],
  toe: 1,
  wing: 1.45,
  foldAt: [-0.26, 0.82],
  trainRoot: [-0.44, 0.7, 0],
  slope: 0.26,
  rings: [
    { n: 15, len: 1.95, w0: 0.045, wMax: 0.24, peak: 0.86, oc: 0.1, spread: 0.13, fan: 1.8, h: 0 },
    { n: 11, len: 1.4, w0: 0.045, wMax: 0.22, peak: 0.84, oc: 0.088, spread: 0.12, fan: 1.62, h: 0.034 },
    { n: 8, len: 0.9, w0: 0.04, wMax: 0.19, peak: 0.8, oc: 0.075, spread: 0.11, fan: 1.4, h: 0.068 },
  ],
  quills: { n: 14, len: 0.9, w: 0.085, fan: 1.35, spread: 0.12 },
  fan: { tilt: 0.2, cup: 0.12 },
  crest: { n: 22, h: 0.19, spoon: [0.018, 0.013], from: -0.7, to: 0.95 },
  eye: 0.42,
}

// ── head-local features (in head units; × hs about the head's centre) ────────────────────────────────────────
/** the bill: a straight tube tapering to a point and a culmen along its top that curves down over the tip */
const BEAK_L: V3[] = [
  [0.066, -0.02, 0],
  [0.11, -0.021, 0],
  [0.155, -0.022, 0],
  [0.19, -0.024, 0],
]
const BEAK_R = [0.025, 0.0165, 0.0102, 0.0038]
const CULMEN_L: V3[] = [
  [0.07, -0.005, 0],
  [0.12, -0.0095, 0],
  [0.165, -0.0145, 0],
  [0.19, -0.02, 0],
  [0.198, -0.0275, 0],
]
const CULMEN_R = [0.016, 0.0105, 0.0068, 0.0045, 0.003]
/** the bill is a little narrower than tall, so head-on it tapers too */
const BEAK_FLAT = 0.78
/** the gape: the level plane through the bill (head-local y), from the corners (x) forward */
const SLIT_L = { y: -0.0225, back: 0.078 }
/** the jaw's hinge, just behind the gape's corners and a little over them */
const JAW_L: V3 = [0.068, -0.014, 0]
/** the crest's mound on the crown */
const MOUND_L: V3 = [-0.004, 0.068, 0]
const MOUND_R: V3 = [0.036, 0.022, 0.024]
/** the lore: the face narrowing forward into the bill */
const LORE_L: V3 = [0.058, -0.012, 0]
const LORE_R: V3 = [0.05, 0.042, 0.043]

interface Built {
  sh: Shape
  /** head-local → pavo space */
  hl: (l: V3) => V3
  slit: { y0: number; back: number; tipX: number }
  jawTipX: number
}
const built = (sh: Shape): Built => {
  const hl = (l: V3): V3 => add(sh.head, mul(l, sh.hs))
  return {
    sh,
    hl,
    slit: { y0: sh.head[1] + SLIT_L.y * sh.hs, back: sh.head[0] + SLIT_L.back * sh.hs, tipX: sh.head[0] + 0.21 * sh.hs },
    jawTipX: sh.head[0] + 0.25 * sh.hs,
  }
}

// ── parts ───────────────────────────────────────────────────────────────────
function bodyParts(B: Built): Part[] {
  const { sh, hl } = B
  const parts: Part[] = []
  parts.push(ellipsoid('torso', sh.body.c, sh.body.r, 0, tilted(sh.body.tilt)))
  parts.push(ellipsoid('breast', sh.breast.c, sh.breast.r, 0.12))
  parts.push(ellipsoid('rump', sh.rump.c, sh.rump.r, 0.1, tilted(sh.rump.tilt)))
  parts.push(ellipsoid('belly', sh.belly.c, sh.belly.r, 0.1))
  // the white fluff under the train's root (the under-tail coverts, seen from behind when the fan is up)
  const tr = sh.trainRoot
  parts.push(ellipsoid('fluff', [tr[0] - 0.08, tr[1] - 0.1, 0], [0.1, 0.09, 0.13], 0.07, tilted(-0.5)))
  parts.push(tube('neck', sh.neck, sh.neckR, 0.09))
  parts.push(ellipsoid('head', sh.head, sh.headR, 0.08))
  parts.push(ellipsoid('lore', hl(LORE_L), mul(LORE_R, sh.hs), 0.035))
  parts.push(ellipsoid('mound', hl(MOUND_L), mul(MOUND_R, sh.hs), 0.02))
  const beakMid = hl([0.13, -0.02, 0])
  parts.push(
    squashed(
      tube(
        'beak',
        BEAK_L.map((p) => hl(p)),
        BEAK_R.map((r) => r * sh.hs),
        0.022 * sh.hs,
      ),
      beakMid,
      [0, 0, 1],
      BEAK_FLAT,
    ),
  )
  parts.push(
    squashed(
      tube(
        'culmen',
        CULMEN_L.map((p) => hl(p)),
        CULMEN_R.map((r) => r * sh.hs),
        0.01 * sh.hs,
      ),
      beakMid,
      [0, 0, 1],
      BEAK_FLAT,
    ),
  )
  return parts
}

/** leg sub-parts (PartInfo.a of a leg): the feathered drumstick, the bare shank, the toes, the claws */
const LEG_SUB = { thigh: 0, shank: 1, toe: 2, claw: 3 } as const
const LEG_UNION_K = 0.008
const LEG_K = 0.05

/** One leg (side +1 = left): the drumstick from the hip down into the hock, the bare shank to the ankle, a small spur,
 * the toes flat on the ground with a claw each; the sole cut flat on y = 0. */
function legPart(sh: Shape, side: 1 | -1): Part {
  const z = sh.legZ.ankle * side
  const hip: V3 = [sh.hip[0], sh.hip[1], sh.legZ.hip * side]
  const hock: V3 = [sh.hock[0], sh.hock[1], sh.legZ.hock * side]
  const ankle: V3 = [sh.ankle[0], sh.ankle[1], z]
  const pieces: { part: Part; sub: number; k: number }[] = [
    { part: tube('thigh', [hip, add(hip, sub(hock, hip), 0.45), add(hock, sub(hock, hip), 0.06)], sh.thighR, 0), sub: LEG_SUB.thigh, k: 0 },
    { part: tube('shank', [add(hock, [0.004, 0.02, 0]), ankle], sh.shankR, 0), sub: LEG_SUB.shank, k: 0.026 },
  ]
  const spurAt = add(hock, sub(ankle, hock), 0.72)
  pieces.push({ part: tube('spur', [add(spurAt, [-0.012, 0, 0]), add(spurAt, [-0.04, -0.012, 0])], [0.01, 0.004], 0), sub: LEG_SUB.claw, k: 0.008 })
  const foot: V3 = [sh.ankle[0], 0.03, z]
  const toes: [number, number][] = [
    [0, 0.17],
    [0.48, 0.14],
    [-0.48, 0.14],
    [Math.PI, 0.1],
  ]
  for (const [a, len0] of toes) {
    const len = len0 * sh.toe
    const d: V3 = [Math.cos(a), 0, Math.sin(a) * side]
    const back = a > 3
    const from: V3 = back ? [foot[0] - 0.012, 0.02, z] : foot
    const tip: V3 = [foot[0] + d[0] * len, back ? 0.013 : 0.015, z + d[2] * len]
    pieces.push({ part: tube('toe', [from, tip], back ? [0.016, 0.012] : [0.019, 0.014], 0), sub: LEG_SUB.toe, k: 0.014 })
    pieces.push({ part: tube('claw', [add(tip, d, 0.006), add(add(tip, d, 0.03), [0, -0.006, 0])], [0.011, 0.005], 0), sub: LEG_SUB.claw, k: 0.006 })
  }
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const { part: q } of pieces)
    for (let j = 0; j < 3; j++) {
      lo[j] = Math.min(lo[j]!, q.bc[j]! - q.br)
      hi[j] = Math.max(hi[j]!, q.bc[j]! + q.br)
    }
  const bc: V3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]
  const br = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2
  return {
    name: side === 1 ? 'legL' : 'legR',
    k: 0,
    bc,
    br,
    dist(x, y, zz) {
      let d = 1e9
      for (const { part: q, k } of pieces) {
        if (dist3(x, y, zz, q.bc) - q.br > d + k) continue
        d = smin(d, q.dist(x, y, zz), k)
      }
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

/** The whole field: the body's parts blended in order, the legs unioned with each other, then onto the body. */
function pavoField(parts: Part[], legs: Part[]): Field {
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

// ── palettes ────────────────────────────────────────────────────────────────
export const REGIONS = [
  'blue',
  'mantle',
  'scale',
  'belly',
  'mask',
  'bill',
  'leg',
  'claw',
  'fluff',
  'cream',
  'black',
  'rufous',
  'ring1',
  'ring2',
  'ring3',
] as const
export type Region = (typeof REGIONS)[number]

/** A colouring: the body's regions, and what isn't a region — the face's white marks, the bill's ink, the crest, the
 * train (feather colours, the bronze at their roots, the eye-spot's rings from the outside in, the quills), the eye.
 * `collars` puts rings down the neck (fiesta's). */
export interface PavoPalette {
  regions: Record<Region, Rgb>
  white: Rgb
  mouth: Rgb
  crest: { shaft: Rgb; spoon: Rgb[]; heart: Rgb }
  /** feather colours, dealt round the fan (one = all alike) */
  feather: Rgb[]
  root: Rgb
  /** the eye-spot's colours from the outside in (a feather's `ocOff` turns the list) */
  oc: Rgb[]
  quill: Rgb
  /** the feathers' backs */
  back: Rgb
  iris: string
  rim: [string, string]
  collars: boolean
  /** how many of `oc` a feather's rings step through per feather (0: every feather alike) */
  ocStep: number
}

export const PALETTES: Record<PavoPaletteKey, PavoPalette> = {
  // the real bird: cobalt, a bronze-green scaled mantle, barred cream and black coverts, rufous primaries, a
  // bronze-green train with copper, green, turquoise and navy eye-spots
  real: {
    regions: {
      blue: [0x1e, 0x4c, 0xc2],
      mantle: [0x3f, 0x8c, 0x3c],
      scale: [0x2c, 0x6a, 0x36],
      belly: [0x1c, 0x1f, 0x3c],
      mask: [0x12, 0x18, 0x36],
      bill: [0xd8, 0xcc, 0xb8],
      leg: [0xb4, 0xa8, 0x9c],
      claw: [0x6e, 0x64, 0x5a],
      fluff: [0xe6, 0xe4, 0xdc],
      cream: [0xf1, 0xe9, 0xd4],
      black: [0x24, 0x24, 0x2a],
      rufous: [0xc8, 0x6a, 0x32],
      ring1: [0x1e, 0x4c, 0xc2],
      ring2: [0x1e, 0x4c, 0xc2],
      ring3: [0x1e, 0x4c, 0xc2],
    },
    white: [0xf7, 0xf4, 0xea],
    mouth: [0x3a, 0x16, 0x20],
    crest: { shaft: [0xd9, 0xd6, 0xca], spoon: [[0x1f, 0xa8, 0xb8]], heart: [0x14, 0x3a, 0x5a] },
    feather: [[0x3a, 0x8e, 0x3e]],
    root: [0x8a, 0x76, 0x2a],
    oc: [
      [0xc2, 0x74, 0x2c],
      [0x3c, 0xa8, 0x4a],
      [0x22, 0xb0, 0xb4],
      [0x16, 0x24, 0x66],
    ],
    quill: [0x8c, 0x7a, 0x66],
    back: [0x6e, 0x66, 0x4a],
    iris: '#3b2414',
    rim: ['#10183a', '#3b4a86'],
    collars: false,
    ocStep: 0,
  },
  // candy: a turquoise body, a lime mantle, marigold and fuchsia wing bars, a green train with marigold, fuchsia,
  // turquoise and navy eye-spots
  dulce: {
    regions: {
      blue: [0x1f, 0xb4, 0xc4],
      mantle: [0x7a, 0xc8, 0x3e],
      scale: [0x4e, 0xa8, 0x3a],
      belly: [0x1e, 0x3a, 0x78],
      mask: [0x1a, 0x2a, 0x66],
      bill: [0xf4, 0xd2, 0x8c],
      leg: [0xf0, 0xb8, 0x7a],
      claw: [0xb8, 0x7a, 0x4a],
      fluff: [0xfa, 0xf3, 0xe4],
      cream: [0xf6, 0xb0, 0x1e],
      black: [0xe0, 0x2f, 0x86],
      rufous: [0xf2, 0x7a, 0x3a],
      ring1: [0x1f, 0xb4, 0xc4],
      ring2: [0x1f, 0xb4, 0xc4],
      ring3: [0x1f, 0xb4, 0xc4],
    },
    white: [0xfd, 0xf8, 0xee],
    mouth: [0x4a, 0x14, 0x2a],
    crest: { shaft: [0xfa, 0xf0, 0xdc], spoon: [[0xe0, 0x2f, 0x86]], heart: [0xf6, 0xb0, 0x1e] },
    feather: [[0x2a, 0xb4, 0x7c]],
    root: [0x9a, 0xd0, 0x4a],
    oc: [
      [0xf6, 0xb0, 0x1e],
      [0xe0, 0x2f, 0x86],
      [0x2c, 0xc8, 0xd8],
      [0x24, 0x2e, 0x7c],
    ],
    quill: [0xd8, 0x9a, 0x6a],
    back: [0x5a, 0x9a, 0x7a],
    iris: '#2a1a3a',
    rim: ['#1a2a66', '#4a5aa6'],
    collars: false,
    ocStep: 0,
  },
  // the alebrije: cobalt with marigold, fuchsia and turquoise collar rings stepped down the neck, a turquoise mantle,
  // fuchsia and marigold wing bars, a fan of feathers in turn fuchsia, marigold, turquoise, lime and cobalt, each
  // eye-spot's rings stepping through the list
  fiesta: {
    regions: {
      blue: [0x23, 0x48, 0xc8],
      mantle: [0x1f, 0xb0, 0xa6],
      scale: [0x17, 0x86, 0x88],
      belly: [0x1a, 0x1e, 0x5a],
      mask: [0x10, 0x14, 0x40],
      bill: [0xf6, 0xc8, 0x4c],
      leg: [0xf6, 0xa8, 0x2c],
      claw: [0xb0, 0x5a, 0x1c],
      fluff: [0xfa, 0xf2, 0xe4],
      cream: [0xe0, 0x2f, 0x86],
      black: [0xf6, 0xb0, 0x1e],
      rufous: [0xf2, 0x6a, 0x2a],
      ring1: [0xf6, 0xb0, 0x1e],
      ring2: [0xe0, 0x2f, 0x86],
      ring3: [0x22, 0xc0, 0xc0],
    },
    white: [0xfd, 0xf8, 0xee],
    mouth: [0x4a, 0x10, 0x30],
    crest: {
      shaft: [0xfa, 0xf0, 0xdc],
      spoon: [
        [0xf6, 0xb0, 0x1e],
        [0xe0, 0x2f, 0x86],
        [0x22, 0xc0, 0xc0],
      ],
      heart: [0x23, 0x48, 0xc8],
    },
    feather: [
      [0xe0, 0x2f, 0x86],
      [0xf6, 0xb0, 0x1e],
      [0x22, 0xb8, 0xb8],
      [0x8c, 0xc8, 0x3a],
      [0x2c, 0x58, 0xd0],
    ],
    root: [0x23, 0x48, 0xc8],
    oc: [
      [0xfa, 0xf2, 0xe4],
      [0xe0, 0x2f, 0x86],
      [0xf6, 0xb0, 0x1e],
      [0x22, 0xc0, 0xc0],
      [0x23, 0x2c, 0x8c],
      [0x8c, 0xc8, 0x3a],
    ],
    quill: [0xf6, 0xb0, 0x1e],
    back: [0x6a, 0x5a, 0x8a],
    iris: '#2a1a3a',
    rim: ['#10144a', '#4a5ab0'],
    collars: true,
    ocStep: 1,
  },
}

export const pavoPaper = (p: PavoPaletteKey): Paper => ({ colors: REGIONS.map((r) => PALETTES[p].regions[r]), tileW: TILE_W, tileH: TILE_H, vox: VOX })
/** no paper on the bill, legs and claws */
export const BARE_REGIONS: Region[] = ['bill', 'leg', 'claw']
/** The ink, in order: the bill's horn over the whole bill from its root line, then the mouth's dark (its inside and
 * the gape's line). */
export const pavoInk = (p: PavoPaletteKey): Ink => [
  { below: 0.012, color: PALETTES[p].regions.bill },
  { below: 0.0028, color: PALETTES[p].mouth },
]

// ── paint ───────────────────────────────────────────────────────────────────
const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

interface PaintCtx {
  B: Built
  pal: PavoPalette
  /** the eyes' centres, head-local (A units) */
  eyeL: V3[]
  /** the neck's height at its collar rings (fiesta): each ring's bottom, on a tile row */
  collars: number[]
  neck: Part
}

/** the body's centre line (y at x) */
const axisY = (sh: Shape, x: number) => sh.body.c[1] + Math.tan(sh.body.tilt) * (x - sh.body.c[0])

/** where the bill's bare horn starts (x): a curve round the bill's root, further back at the top */
const beakX = (B: Built, p: V3) => {
  const { sh } = B
  const s = sh.hs
  return sh.head[0] + 0.084 * s + 0.15 * (sh.head[1] - 0.02 * s - p[1]) + 0.7 * Math.max(0, p[1] - sh.head[1] + 0.004 * s) + (0.6 * p[2] * p[2]) / s
}

/**
 * Band layout. Bare parts by part; the head by head-local position (the dark mask through the eye); the neck cobalt
 * (fiesta: three collar rings of two tile rows each, on the neck's own points); the body by the body's frame: the mantle over
 * the back behind the neck's base (a checker of two-row scales), the breast cobalt in front, the belly and vent dark.
 */
function regionOf(name: string, info: PartInfo, jit: number, p: V3, ctx: PaintCtx): Region {
  const { B, pal } = ctx
  const { sh } = B
  if (name === 'legL' || name === 'legR') {
    if (info.a === LEG_SUB.claw) return 'claw'
    if (info.a === LEG_SUB.toe) return 'leg'
    return p[1] > sh.hock[1] - 0.005 ? 'belly' : 'leg'
  }
  if (name === 'beak' || name === 'culmen') return p[0] > beakX(B, p) + 0.02 * sh.hs ? 'bill' : 'mask'
  // (only its top, under the train's root: in profile it stays dark)
  if (name === 'fluff') return p[1] > sh.trainRoot[1] - 0.09 && p[0] < sh.trainRoot[0] - 0.04 ? 'fluff' : 'belly'
  const l = mul(sub(p, sh.head), 1 / sh.hs)
  if (name === 'head' || name === 'lore' || name === 'mound') {
    // the dark mask: an oval through the eye from the bill's root to behind the eye, on the head's sides
    for (const e of ctx.eyeL) {
      const dx = (l[0] - e[0] - 0.012) / 0.078
      const dy = (l[1] - e[1] + 0.003) / 0.03
      if (Math.hypot(dx, dy) < 1 && Math.abs(l[2]) > 0.018 && l[2] * e[2] > 0) return 'mask'
    }
    return 'blue'
  }
  if (name === 'neck') {
    if (pal.collars) for (let i = 0; i < ctx.collars.length; i++) if (p[1] >= ctx.collars[i]! && p[1] < ctx.collars[i]! + 2 * TILE_H) return (['ring1', 'ring2', 'ring3'] as const)[i]!
    return 'blue'
  }
  // the body
  const nb = sh.neck[0]!
  const up = p[1] - axisY(sh, p[0])
  // the mantle: the back behind the neck's base, down to a little over the wing's top edge, back over the rump to the
  // train's root
  const mantleX = nb[0] - 0.1 - 0.5 * Math.max(0, up - 0.14)
  if (up + jit * 0.6 > 0.14 && p[0] < mantleX) {
    // scales: a checker of cells two tile rows tall and two tiles wide, each row slid half a cell
    const row = Math.floor(p[1] / (2 * TILE_H))
    const col = Math.floor(p[0] / (2 * TILE_W) + (row % 2) * 0.5)
    return (row + col) % 2 === 0 ? 'scale' : 'mantle'
  }
  // the breast: cobalt in front, down to the belly between the legs
  const bx = p[0] - (sh.hip[0] + 0.12)
  if (bx + 0.35 * (p[1] - sh.hip[1]) + jit * 0.8 > 0) return 'blue'
  return 'belly'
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

export function regionAt(tiles: Tiles, p: V3): Region {
  const [ni, nj, nk] = tiles.dims
  const i = Math.min(ni - 1, Math.max(0, Math.floor((p[0] - tiles.min[0]) / VOX)))
  const j = Math.min(nj - 1, Math.max(0, Math.floor((p[1] - tiles.min[1]) / VOX)))
  const k = Math.min(nk - 1, Math.max(0, Math.floor((p[2] - tiles.min[2]) / VOX)))
  return REGIONS[tiles.data[i + ni * (j + nj * k)]!]!
}

// ── bones ───────────────────────────────────────────────────────────────────
/** root · body (turning at the hips) · three neck bones · head · jaw · thigh, shank and foot per leg */
export const BONES = ['root', 'body', 'neck1', 'neck2', 'neck3', 'head', 'jaw', 'thighL', 'thighR', 'shankL', 'shankR', 'footL', 'footR'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 3, 4, 5, 1, 1, 7, 8, 9, 10]
export const BODY_BONE = 1
export const HEAD_BONE = 5
export const JAW_BONE = 6

/** a point along the neck's polyline at t (0 base … 1 head) */
function neckAt(sh: Shape, t: number): V3 {
  const pts = sh.neck
  const lens = pts.slice(1).map((b, i) => Math.hypot(...sub(b, pts[i]!)))
  let s = t * lens.reduce((a, b) => a + b, 0)
  for (let i = 0; i < lens.length; i++) {
    if (s <= lens[i]! || i === lens.length - 1) return add(pts[i]!, sub(pts[i + 1]!, pts[i]!), Math.min(1, s / lens[i]!))
    s -= lens[i]!
  }
  return pts[pts.length - 1]!
}

/** where the neck's bones hand over (t along it) */
const NECK_SPLIT: [number, number] = [0.34, 0.68]

function pivots(B: Built): V3[] {
  const { sh, hl } = B
  return [
    [0, 0, 0],
    [sh.hip[0], sh.hip[1], 0],
    neckAt(sh, 0.12),
    neckAt(sh, NECK_SPLIT[0]),
    neckAt(sh, NECK_SPLIT[1]),
    hl([-0.062, -0.058, 0]),
    hl(JAW_L),
    [sh.hip[0], sh.hip[1], sh.legZ.hip],
    [sh.hip[0], sh.hip[1], -sh.legZ.hip],
    [sh.hock[0], sh.hock[1], sh.legZ.hock],
    [sh.hock[0], sh.hock[1], -sh.legZ.hock],
    [sh.ankle[0], sh.ankle[1], sh.legZ.ankle],
    [sh.ankle[0], sh.ankle[1], -sh.legZ.ankle],
  ]
}

const GROUP_OF: Record<string, number> = {
  torso: 0,
  breast: 0,
  rump: 0,
  belly: 0,
  fluff: 0,
  neck: 1,
  head: 2,
  lore: 2,
  mound: 2,
  beak: 2,
  culmen: 2,
  legL: 3,
  legR: 4,
}
const GROUPS = 5
const SKIN_TAU = 0.03

/** Bone weights (all 13) for a rest-pose point; `jaw` (not NaN) overrides the jaw's share there. */
function skinner(parts: Part[], neck: Part, jawShare: (p: V3) => number, B: Built) {
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  const { sh } = B
  return (p: V3, jaw: number): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (dist3(...p, q.bc) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    if (d[3]! < d[4]!) d[4] = Infinity
    else d[3] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    w[1] = e[0]! / sum
    // the neck split along its length between its three bones
    const nw = e[1]! / sum
    if (nw > 1e-6) {
      neck.info(...p, info)
      const a = smooth(NECK_SPLIT[0] - 0.08, NECK_SPLIT[0] + 0.08, info.t)
      const b = smooth(NECK_SPLIT[1] - 0.08, NECK_SPLIT[1] + 0.08, info.t)
      w[2] = nw * (1 - a)
      w[3] = nw * (a - b)
      w[4] = nw * b
    }
    const head = e[2]! / sum
    const j = head > 1e-4 ? (Number.isNaN(jaw) ? jawShare(p) : jaw) : 0
    w[5] = head * (1 - j)
    w[6] = head * j
    for (let s = 0; s < 2; s++) {
      const lw = e[3 + s]! / sum
      if (lw < 1e-6) continue
      const shank = smooth(sh.hock[1] + 0.03, sh.hock[1] - 0.02, p[1])
      const foot = smooth(sh.ankle[1] + 0.02, sh.ankle[1] - 0.012, p[1])
      w[7 + s] = lw * (1 - shank)
      w[9 + s] = lw * (shank - foot)
      w[11 + s] = lw * foot
    }
    return w
  }
}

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
const EYE_SINK = 0.03
const SOCKET_OUT = 0.035
/** the mouth's inside: one dark colour (the ink's last band) */
const MOUTH_DARK = -0.004
/** the closed bill's line: a hairline along the gape (see tileMaterial's `line`) */
const BEAK_LINE_W = 0.0028 - 0.0016
const BEAK_INK_SLOPE = 3

/** The white marks round the eye (head-local, A units, from the eye's centre): a stripe over the eye from the bill's
 * root back past it, and a broad crescent under it and behind; each a polyline and its half-width. */
const MARKS: { pts: [number, number][]; w: number }[] = [
  {
    pts: [
      [0.052, 0.016],
      [0.028, 0.03],
      [-0.004, 0.034],
      [-0.034, 0.03],
      [-0.056, 0.018],
    ],
    w: 0.0072,
  },
  {
    pts: [
      [0.02, -0.03],
      [-0.006, -0.036],
      [-0.034, -0.032],
      [-0.056, -0.016],
    ],
    w: 0.0105,
  },
]

/** The bill's outline in the gape's plane (on the plain field): per x from the corners forward, the half-width there,
 * and the x where the bill ends. */
function beakOutline(f: Field, B: Built): { side: [number, number][]; tipX: number } {
  const { slit } = B
  const edgeZ = (x: number) => {
    let z = 0.06 * B.sh.hs
    while (z > 0 && f(x, slit.y0, z) > 0) z -= 0.0005
    return z
  }
  const side: [number, number][] = []
  for (let x = slit.back; x < B.jawTipX; x += 0.004) {
    const z = edgeZ(x)
    if (z > 0) side.push([x, z])
  }
  let tipX = side[side.length - 1]![0]
  while (f(tipX, slit.y0, 0) < 0) tipX += 0.0005
  return { side, tipX }
}

/** Eyes, the sockets, the bill's ink and gape line, the face's white marks and the jaw's share, on the plain field. */
function face(f: Field, B: Built, eyeScale: number, beak: Part[]) {
  const { sh, hl, slit } = B
  const S = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    // on the sides of the narrow head, turned forward enough that both show from the front
    const { p, n } = hitSurface(f, hl([0.02, 0.012, 0]), [0.44, 0.16, 0.88 * side])
    return { p: add(p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * S), r: 0.078 * S }))
  const eyeL = eyes.map((e) => mul(sub(e.p, sh.head), 1 / sh.hs))
  const jawShare = (p: V3) => {
    const l = mul(sub(p, sh.head), 1 / sh.hs)
    if (Math.abs(l[2]) > 0.07 || l[1] > 0.04 || l[1] < -0.09) return 0
    const below = p[0] >= slit.back ? (p[1] < slit.y0 ? 1 : 0) : smooth(-0.004, 0.004, slit.y0 - p[1])
    // the chin under the bill's root rides along a little, fading back
    return below * smooth(slit.back - 0.045 * sh.hs, slit.back, p[0]) * smooth(B.jawTipX + 0.004, B.jawTipX - 0.002, p[0])
  }
  const near = (g: Part, p: V3, m: number) => dist3(...p, g.bc) - g.br < m
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      let d = base(x, y, z)
      for (const s of sockets) d = -smin(-d, dist3(x, y, z, s.c) - s.r, 0.02)
      return d
    }
  const beakInk = (p: V3) => {
    let d = 1
    for (const b of beak) if (near(b, p, 0.04)) d = Math.min(d, b.dist(...p))
    if (d > 0.03) return 1
    const out = Math.max(beakX(B, p) - p[0], d - 0.012)
    return 0.012 + Math.min(0.05, Math.max(-0.0075, BEAK_INK_SLOPE * out))
  }
  /** the white marks: the distance to the nearest mark's middle line less its half-width (− inside), on the head's
   * sides only, behind the bill's root */
  const faceInk = (p: V3) => {
    const l = mul(sub(p, sh.head), 1 / sh.hs)
    if (Math.abs(l[2]) < 0.012 || p[0] > beakX(B, p) - 0.004 || Math.hypot(l[0], l[1] * 1.2) > 0.16) return 0.05
    let d = 0.05
    for (const e of eyeL) {
      if (l[2] * e[2] <= 0) continue
      for (const m of MARKS) d = Math.min(d, polyDist(m.pts, l[0] - e[0], l[1] - e[1]) - m.w)
    }
    return d * sh.hs
  }
  const { side, tipX } = beakOutline(f, B)
  const line: V3[] = [...side.map(([x, z]): V3 => [x, slit.y0, z]), [tipX, slit.y0, 0], ...[...side].reverse().map(([x, z]): V3 => [x, slit.y0, -z])]
  const lineC: V3 = [(slit.back + tipX) / 2, slit.y0, 0]
  const lineR = (tipX - slit.back) / 2 + 0.05
  const lineAt = (p: V3): [number, number, number, number] => {
    if (dist3(...p, lineC) > lineR) return [0.1, 0, 0, 0]
    let best: [number, number, number, number] = [0.1, 0, 0, 0]
    let bd = Infinity
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i]!
      const ab = sub(line[i + 1]!, a)
      const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
      const off = sub(add(a, ab, k), p)
      const d = dot(off, off)
      if (d >= bd) continue
      bd = d
      const fade = smooth(slit.back + 0.012, slit.back, a[0] + ab[0] * k)
      best = [off[0], off[1], off[2], BEAK_LINE_W + 0.006 * fade]
    }
    return best
  }
  return { eyes, eyeL, carve, inkAt: beakInk, faceInk, lineAt, jawShare, side, tipX }
}

/** Cuts the mesh along the gape (y = y0 from the corners forward): each crossing triangle is split and the cut's new
 * vertices doubled, one copy per side. Returns the geometry and each vertex's side (+1 upper, −1 lower, 0 elsewhere). */
function splitBeak(geo: THREE.BufferGeometry, B: Built): { geo: THREE.BufferGeometry; cut: Int8Array } {
  const { slit } = B
  const pos = Array.from(geo.attributes.position!.array as Float32Array)
  const nrm = Array.from(geo.attributes.normal!.array as Float32Array)
  const index = Array.from(geo.index!.array)
  const cut: number[] = new Array(pos.length / 3).fill(0)
  const y = (v: number) => pos[v * 3 + 1]!
  const up = (v: number) => y(v) >= slit.y0
  const inBeak = (a: number, b: number, c: number) => {
    const cx = (pos[a * 3]! + pos[b * 3]! + pos[c * 3]!) / 3
    const cz = (pos[a * 3 + 2]! + pos[b * 3 + 2]! + pos[c * 3 + 2]!) / 3
    return cx >= slit.back && cx < B.jawTipX && Math.abs(cz) < 0.05 * B.sh.hs && Math.abs(y(a) - slit.y0) < 0.03
  }
  const made = new Map<string, [number, number]>()
  const crossing = (a: number, b: number): [number, number] => {
    const key = a < b ? `${a},${b}` : `${b},${a}`
    const had = made.get(key)
    if (had) return had
    const t = (slit.y0 - y(a)) / (y(b) - y(a))
    const p = [0, 1, 2].map((j) => pos[a * 3 + j]! + (pos[b * 3 + j]! - pos[a * 3 + j]!) * t)
    const n = norm([0, 1, 2].map((j) => nrm[a * 3 + j]! + (nrm[b * 3 + j]! - nrm[a * 3 + j]!) * t) as V3)
    const pair: [number, number] = [pos.length / 3, pos.length / 3 + 1]
    for (const side of [1, -1]) {
      pos.push(p[0]!, slit.y0, p[2]!)
      nrm.push(...n)
      cut.push(side)
    }
    made.set(key, pair)
    return pair
  }
  const out: number[] = []
  for (let i = 0; i < index.length; i += 3) {
    const tri = [index[i]!, index[i + 1]!, index[i + 2]!]
    const ups = tri.filter(up).length
    if (ups === 0 || ups === 3 || !inBeak(tri[0]!, tri[1]!, tri[2]!)) {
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
  }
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
}

/** The mouth's inside, shut inside the bill: the roof (on the head) and floor (on the jaw) on the cut's outline, a dark
 * sheet in the bill's middle plane fanning from head to jaw (notched toward the tip, so the open bill is a V with the
 * dark only in its throat), and a back wall across the corners. */
function mouthParts(side: [number, number][], tipX: number, B: Built): MouthPiece {
  const { slit } = B
  const m: MouthPiece = { pos: [], nrm: [], idx: [], jaw: [] }
  const vert = (p: V3, n: V3, jaw: number) => {
    m.pos.push(...p)
    m.nrm.push(...n)
    m.jaw.push(jaw)
    return m.jaw.length - 1
  }
  const tri = (a: number, b: number, c: number, n: V3) => {
    const P = (i: number): V3 => [m.pos[i * 3]!, m.pos[i * 3 + 1]!, m.pos[i * 3 + 2]!]
    const f = cross(sub(P(b), P(a)), sub(P(c), P(a)))
    if (dot(f, n) >= 0) m.idx.push(a, b, c)
    else m.idx.push(a, c, b)
  }
  const grid = (rows: number, cols: number, at: (r: number, c: number) => V3, n: V3, jaw: (r: number) => number) => {
    const base = m.jaw.length
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) vert(at(r, c), n, jaw(r))
    for (let r = 0; r < rows - 1; r++)
      for (let c = 0; c < cols - 1; c++) {
        const a = base + r * cols + c
        tri(a, a + cols, a + 1, n)
        tri(a + 1, a + cols, a + cols + 1, n)
      }
  }
  const outline: [number, number][] = [...side, [tipX - 0.002, 0]]
  for (const [n, jaw] of [
    [[0, -1, 0], 0],
    [[0, 1, 0], 1],
  ] as [V3, number][])
    grid(3, outline.length, (r, c) => [outline[c]![0], slit.y0, outline[c]![1] * 0.94 * (1 - r)], n, () => jaw)
  const rows = 11
  const cols = 16
  const half = 0.0035 * B.sh.hs
  const x0 = slit.back - 0.008 * B.sh.hs
  const x1 = tipX - 0.004
  const xMid = x0 + 0.45 * (x1 - x0)
  for (const s of [1, -1])
    grid(
      rows,
      cols,
      (r, c) => {
        const v = Math.abs(1 - (2 * r) / (rows - 1))
        const xEnd = xMid + (x1 - xMid) * v ** 1.6
        const x = x0 + ((xEnd - x0) * c) / (cols - 1)
        const h = half * Math.min(1, (x1 + 0.002 - x) / 0.02)
        return [x, slit.y0 + h * (1 - (2 * r) / (rows - 1)), s * 0.0006]
      },
      [0, 0, s],
      (r) => r / (rows - 1),
    )
  const zb = side[0]![1] * 0.94
  grid(rows, 9, (r, c) => [slit.back + 0.002, slit.y0 + half * (1 - (2 * r) / (rows - 1)), zb * (c / 4 - 1)], [1, 0, 0], (r) => r / (rows - 1))
  return m
}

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
/** the share of sampled flaps kept per bone: a sparse fringe on the body's outline and the neck's base, nowhere else */
const FLAP_KEEP = [0, 0.22, 0.2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]

/** Silhouette flaps on the breast's and back's outline and the neck's base (only where one bone holds ≥ 95%, and never
 * over the folded wing, the face, the legs or the train's root). */
function bodyFlaps(body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, B: Built, pal: PavoPalette): Flap[][] {
  const { sh } = B
  const wingTop = sh.foldAt[1] + 0.03
  const wristX = sh.foldAt[0] + 0.3 * sh.wing + 0.04
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      const w = weights(p)
      const b = dominant(w)
      if (w[b]! < 0.95) return null
      const r = regionAt(tiles, p)
      if (!['blue', 'mantle', 'scale', 'belly', 'ring1', 'ring2', 'ring3'].includes(r)) return null
      // over the wing's top edge, in front of its wrist, or on the breast; not under the train's root or low on the belly
      if (!(p[1] > wingTop || p[0] > wristX)) return null
      if (p[0] < sh.trainRoot[0] + 0.1 || p[1] < sh.hip[1] - 0.02) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? pal.regions[r] : null
    },
    () => norm([-0.6, -1, 0]),
    29,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    if (f.n[1] > 0.6) {
      f.scale *= 0.7
      f.lift *= 0.5
    }
    out[dominant(weights(f.p))]!.push(f)
  }
  return out
}

// ── wings (the gallo's hinged pieces, sized by the shape's `wing`) ────────────
const WING_TH = 0.011
const WING_RIM = 0.008
const WING_H = 0.006
const WING_SIMPLIFY: SimplifySettings = { error: 0.003, weights: { normal: 2 } }
/** the folded wing's slope along the flank (rad: its front higher) */
const WING_TILT = 0.14
export const WING_FOLD_Q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), WING_TILT).multiply(new THREE.Quaternion(0.5, 0.5, 0.5, 0.5))
const X_AXIS = new THREE.Vector3(1, 0, 0)
const Y_AXIS = new THREE.Vector3(0, 1, 0)
const Z_AXIS = new THREE.Vector3(0, 0, 1)
const WING_SWEEP = -0.22
const WING_TWIST = 0.55
const WING_SINK = 0.004

/** The wing's sizes for a shape: the arm's span, the hand's, how far the hand tucks under the arm, where the folded
 * hand sits in the arm's frame, the open wing's root at the shoulder. */
export interface WingDims {
  arm: number
  hand: number
  tuck: number
  handFold: V3
  handOpenY: number
  handFoldIn: number
  handTilt: number
  root: V3
}
const wingDims = (sh: Shape): WingDims => {
  const s = sh.wing
  return {
    arm: 0.3 * s,
    hand: 0.3 * s,
    tuck: 0.07 * s,
    // folded, the hand lies under the arm, lowered so its rufous shows below the barred patch, and back behind it
    handFold: [-0.2 * s, 0.035, -0.1 * s],
    // and turned about the arm's span so its lower edge stands out over the flank's bulge and its top tucks in
    handTilt: -0.32,
    handOpenY: -0.013,
    handFoldIn: -0.14,
    root: [sh.foldAt[0] + 0.32 * s, sh.foldAt[1] - 0.02, 0.11],
  }
}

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

const feathered = (base: (z: number) => number, z0: number, pitch: number, depth: number) => (z: number) => {
  const q = (((((z - z0) / pitch) % 1) + 1) % 1) * 2 - 1
  return base(z) + depth * (1 - Math.sqrt(Math.max(0, 1 - q * q)))
}

/** the arm's outline (× s): a straight leading edge, a round front end, the secondaries' tips scalloped */
function armOutline(s: number): [number, number][] {
  const A = 0.3 * s
  const R = 0.095 * s
  const zc = A - R
  const le = (z: number) => 0.022 * s + (0.02 * s * z) / zc
  const xc = le(zc) - R
  const te = feathered((z) => -0.18 * s + (xc - R + 0.18 * s) * (z / zc), zc, 0.036 * s, 0.013 * s)
  const pts: [number, number][] = []
  for (let z = 0.012 * s; z < zc; z += 0.01) pts.push([le(z), z])
  for (let i = 0; i <= 16; i++) pts.push([xc + R * Math.cos((Math.PI * i) / 16), zc + R * Math.sin((Math.PI * i) / 16)])
  for (let z = zc; z > 0.03 * s; z -= 0.003) pts.push([te(z), z])
  pts.push([-0.165 * s, 0.012 * s], [-0.09 * s, 0], [0, 0], [0.016 * s, 0.004 * s])
  return pts
}

/** the hand's outline: broad and rounded (a peafowl's short round wing), the primaries' tips scalloped */
function handOutline(s: number): [number, number][] {
  const z0 = 0.3 * s - 0.07 * s
  const zt = 0.6 * s
  const u = (z: number) => (z - z0) / (zt - z0)
  const le = (z: number) => 0.03 * s - 0.04 * s * u(z) ** 2
  const te = feathered((z) => -0.17 * s + 0.08 * s * u(z) ** 1.6, zt - 0.03 * s, 0.042 * s, 0.014 * s)
  const pts: [number, number][] = []
  for (let z = z0; z < zt - 0.05 * s; z += 0.01) pts.push([le(z), z])
  // a round tip
  const cx = (le(zt - 0.05 * s) + te(zt - 0.05 * s)) / 2
  const rx = (le(zt - 0.05 * s) - te(zt - 0.05 * s)) / 2
  for (let i = 0; i <= 10; i++) {
    const a = (Math.PI * i) / 10
    pts.push([cx + rx * Math.cos(a), zt - 0.05 * s + 0.05 * s * Math.sin(a)])
  }
  for (let z = zt - 0.05 * s; z > z0; z -= 0.003) pts.push([te(z), z])
  pts.push([te(z0), z0])
  return pts
}

function wingField(outline: [number, number][], mid: (x: number, z: number) => number): Field {
  const d2 = outlineSdf(outline)
  return (x, y, z) => {
    const a = d2(x, z) + WING_RIM
    const b = Math.abs(y - mid(x, z)) - WING_TH + WING_RIM
    return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - WING_RIM
  }
}

function flankOf(body: Field, min: [number, number], max: [number, number], cell: number) {
  const nx = Math.ceil((max[0] - min[0]) / cell) + 1
  const ny = Math.ceil((max[1] - min[1]) / cell) + 1
  const z = new Float64Array(nx * ny)
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = min[0] + i * cell
      const y = min[1] + j * cell
      let lo = 0
      let hi = 0.4
      if (body(x, y, 0) >= 0) hi = 0
      else {
        let s = 0
        while (body(x, y, s) < 0 && s < 0.4) s += 0.01
        lo = Math.max(0, s - 0.01)
        hi = s
        for (let k = 0; k < 12; k++) {
          const m = (lo + hi) / 2
          if (body(x, y, m) < 0) lo = m
          else hi = m
        }
      }
      z[i + nx * j] = hi
    }
  return (x: number, y: number) => {
    const fx = Math.min(nx - 1.001, Math.max(0, (x - min[0]) / cell))
    const fy = Math.min(ny - 1.001, Math.max(0, (y - min[1]) / cell))
    const i = Math.floor(fx)
    const j = Math.floor(fy)
    const u = fx - i
    const v = fy - j
    const at = (a: number, b: number) => z[a + nx * b]!
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v
  }
}

/** the arm folded onto the flank, following its curve; returns it and its root (the undo of the fold) */
function foldedArm(geo: THREE.BufferGeometry, body: Field, sh: Shape, mid: (x: number, z: number) => number): { geo: THREE.BufferGeometry; fold: V3 } {
  const [fx, fy] = sh.foldAt
  const flank = flankOf(body, [fx - 0.25, fy - 0.5], [fx + 0.75, fy + 0.2], 0.005)
  const pos = geo.attributes.position as THREE.BufferAttribute
  const v = new THREE.Vector3()
  const mids: number[] = []
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const h = v.y - mid(v.x, v.z)
    v.y = 0
    v.applyQuaternion(WING_FOLD_Q)
    const x = v.x + fx
    const y = v.y + fy
    const m = flank(x, y) + WING_TH - WING_SINK
    mids.push(m)
    pos.setXYZ(i, x, y, m + h)
  }
  geo.computeVertexNormals()
  mids.sort((a, b) => a - b)
  return { geo, fold: [fx, fy, mids[mids.length >> 1]!] }
}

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

/** The wings' paper: the arm (folded on the flank at rest, well above y = 0.3) barred in two colours, each bar two tile
 * rows tall on the rows' own edges, every other column of bars slid a row (a zig-zag barring); the hand (open, near
 * y = 0) rufous. */
function paintWings(min: V3, dims: V3): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const x = min[0] + (i + 0.5) * VOX
        const y = min[1] + (j + 0.5) * VOX
        let r: Region = 'rufous'
        if (y > 0.3) {
          // gently waving bars: each column of tiles slid 0 or 1 row along a slow wave
          const shift = Math.round(0.5 + 0.5 * Math.sin(x * 16))
          const bar = Math.floor((Math.floor(y / TILE_H) + shift) / 2)
          r = bar % 2 === 0 ? 'cream' : 'black'
        }
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(r)
      }
  return { data, min, dims }
}

export interface Wings {
  /** [arm left, hand left, arm right, hand right]: each arm folded on the flank (its rest pose), each hand open in the
   * wing's own frame (see wingRig) */
  pieces: THREE.BufferGeometry[]
  fold: V3
  tiles: Tiles
  dims: WingDims
}

function wingPieces(body: Field, sh: Shape, simplify: boolean): Wings {
  const s = sh.wing
  const dims = wingDims(sh)
  const armMid = (x: number, z: number) => -0.024 * s * ((z - dims.arm / 2) / (dims.arm / 2)) ** 2 - 0.01 * s * ((x + 0.07 * s) / (0.11 * s)) ** 2
  const handMid = (_x: number, z: number) => -0.014 * s * Math.max(0, (z - dims.arm) / dims.hand) ** 2
  const arm = wingField(armOutline(s), armMid)
  const hand = wingField(handOutline(s), handMid)
  const { geo: armFine, fold } = foldedArm(surfaceNets(arm, [-0.21 * s, -0.07, -0.02], [0.07 * s, 0.03, dims.arm + 0.02], WING_H), body, sh, armMid)
  const handFine = surfaceNets(hand, [-0.2 * s, -0.06, dims.arm - dims.tuck - 0.02], [0.06 * s, 0.03, dims.arm + dims.hand + 0.02], WING_H)
  const [armGeo, handGeo] = [armFine, handFine].map((g) => (simplify ? simplifyMesh(g, WING_SIMPLIFY) : g)) as [THREE.BufferGeometry, THREE.BufferGeometry]
  const pieces = [armGeo, handGeo, mirrored(armGeo), mirrored(handGeo)]
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const g of pieces) {
    g.computeBoundingBox()
    const b = g.boundingBox!
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, b.min.getComponent(i) - 0.03)
      max[i] = Math.max(max[i]!, b.max.getComponent(i) + 0.03)
    }
  }
  const tdims: V3 = [0, 1, 2].map((i) => Math.ceil((max[i]! - min[i]!) / VOX) + 1) as V3
  return { pieces, fold, tiles: paintWings(min, tdims), dims }
}

export interface WingRig {
  armPos: THREE.Vector3
  armQ: THREE.Quaternion
  handPos: THREE.Vector3
  handQ: THREE.Quaternion
}
const _open = new THREE.Quaternion()
const _turn = new THREE.Quaternion()
/** The wing `side` (0 left, 1 right) for a pose: folded (spread 0), lifted off the flank about its top edge (`wing`),
 * or open to the side (spread 1) and beating (`flap`, + = up), the hand unfolding from under the arm. */
export function wingRig(pose: PavoPose, side: 0 | 1, wings: Wings, out: WingRig) {
  const { fold, dims } = wings
  const s = pose.spread[side]
  const k = 1 - s
  const R = dims.root
  out.armPos.set(fold[0] + (R[0] - fold[0]) * s, fold[1] + (R[1] - fold[1]) * s, fold[2] + (R[2] - fold[2]) * s)
  _open.setFromAxisAngle(Z_AXIS, WING_TWIST)
  _turn.setFromAxisAngle(Y_AXIS, WING_SWEEP)
  _open.premultiply(_turn)
  _turn.setFromAxisAngle(X_AXIS, -pose.flap[side])
  _open.premultiply(_turn)
  out.armQ.copy(WING_FOLD_Q).slerp(_open, s)
  _turn.setFromAxisAngle(X_AXIS, pose.wing[side])
  out.armQ.premultiply(_turn)
  out.handPos.set(dims.handFold[0] * k, dims.handFold[1] * k + dims.handOpenY * s, dims.arm + dims.handFold[2] * k)
  out.handQ.setFromAxisAngle(Y_AXIS, -Math.PI * k)
  _turn.setFromAxisAngle(X_AXIS, dims.handFoldIn * k)
  out.handQ.premultiply(_turn)
  _turn.setFromAxisAngle(Z_AXIS, dims.handTilt * k)
  out.handQ.premultiply(_turn)
  if (side === 1) {
    for (const v of [out.armPos, out.handPos]) v.z = -v.z
    for (const q of [out.armQ, out.handQ]) q.set(-q.x, -q.y, q.z, q.w)
  }
}

// ── crest ───────────────────────────────────────────────────────────────────
/**
 * The crest: bare shafts fanned in the head's middle plane (forward to back, tallest in the middle), each ending in a
 * small spoon that faces sideways, so from the side it's a fan of spoons and head-on a thin tuft. Plain geometry with
 * vertex colours (the shafts pale, the spoons a colour with a darker heart); rest-pose coordinates, riding the head.
 */
function crestGeometry(B: Built, pal: PavoPalette): { geo: THREE.BufferGeometry; pivot: V3 } {
  const { sh, hl } = B
  const c = sh.crest
  const s = sh.hs
  const pos: number[] = []
  const nrm: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const rgb = (r: Rgb): V3 => [r[0] / 255, r[1] / 255, r[2] / 255]
  const vert = (p: V3, n: V3, k: V3) => {
    pos.push(...p)
    nrm.push(...n)
    col.push(...k)
    return pos.length / 3 - 1
  }
  const root = hl([MOUND_L[0], MOUND_L[1] + 0.006, 0])
  for (let i = 0; i < c.n; i++) {
    const u = c.n > 1 ? i / (c.n - 1) : 0.5
    const a = c.from + (c.to - c.from) * u + (hash(i, 3, 5, 9) - 0.5) * 0.06
    const len = c.h * s * (0.78 + 0.22 * Math.sin(Math.PI * u)) * (0.94 + 0.12 * hash(i, 1, 2, 3))
    const z = (hash(i, 7, 1, 4) - 0.5) * 0.014 * s
    const from = add(root, [(u - 0.5) * 0.05 * s, -0.012 * s, z])
    // each shaft bows back a little as it rises
    const dir0: V3 = [-Math.sin(a), Math.cos(a), 0]
    const pts: V3[] = []
    const SEG = 4
    for (let k = 0; k <= SEG; k++) {
      const t = k / SEG
      const bow = 0.06 * len * t * t
      pts.push(add(add(from, dir0, len * t), [-bow * Math.cos(a), -bow * Math.sin(a) * 0.3, 0]))
    }
    const shaft = rgb(pal.crest.shaft)
    // the shaft: a thin four-sided stick tapering up
    const ring = (p: V3, d: V3, r: number) => {
      const side1: V3 = [0, 0, 1]
      const side2 = norm(cross(d, side1))
      return [0, 1, 2, 3].map((q) => {
        const ang = (q * Math.PI) / 2
        const n = add(mul(side1, Math.cos(ang)), side2, Math.sin(ang))
        return vert(add(p, n, r), n, shaft)
      })
    }
    let prev: number[] | null = null
    for (let k = 0; k <= SEG; k++) {
      const p = pts[k]!
      const d = norm(sub(pts[Math.min(SEG, k + 1)]!, pts[Math.max(0, k - 1)]!))
      const r = (0.0034 - 0.0014 * (k / SEG)) * s
      const cur = ring(p, d, r)
      if (prev)
        for (let q = 0; q < 4; q++) {
          const a0 = prev[q]!
          const a1 = prev[(q + 1) % 4]!
          const b0 = cur[q]!
          const b1 = cur[(q + 1) % 4]!
          idx.push(a0, b0, a1, a1, b0, b1)
        }
      prev = cur
    }
    // the spoon: an oval disc at the tip, facing sideways, its heart darker
    const tip = pts[SEG]!
    const d = norm(sub(pts[SEG]!, pts[SEG - 1]!))
    const across = norm(cross([0, 0, 1], d))
    const spoon = pal.crest.spoon[i % pal.crest.spoon.length]!
    const centre = add(tip, d, c.spoon[0] * s * 0.85)
    const N = 12
    for (const face of [1, -1]) {
      const n: V3 = [0, 0, face]
      const cIdx = vert(add(centre, n, 0.0012 * face), n, rgb(pal.crest.heart))
      const rim: number[] = []
      for (let q = 0; q < N; q++) {
        const ang = (q / N) * Math.PI * 2
        const p = add(add(centre, d, Math.cos(ang) * c.spoon[0] * s), across, Math.sin(ang) * c.spoon[1] * s)
        rim.push(vert(add(p, n, 0.0012 * face), n, rgb(spoon)))
      }
      for (let q = 0; q < N; q++) {
        const a0 = rim[q]!
        const a1 = rim[(q + 1) % N]!
        if (face > 0) idx.push(cIdx, a0, a1)
        else idx.push(cIdx, a1, a0)
      }
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nrm), 3))
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3))
  geo.setIndex(idx)
  return { geo, pivot: root }
}

// ── train ───────────────────────────────────────────────────────────────────
/**
 * One train feather's rig: its root bone at `pivot` turned `rest` (a quaternion [x, y, z, w] whose local x runs along
 * the feather, y across it, z out of its face), the card lying `h` over the pivot along its face; its mid bone `mid`
 * along it. `open`: the root's turn in the displayed fan; `sag` the mid bone's turn there (about the face, down);
 * `droop` the closed train's bend (the root turned down, the mid back up by `droop`·`lift`). kind 0 a train feather,
 * 1 a quill.
 */
export interface FeatherRig {
  pivot: V3
  rest: [number, number, number, number]
  open: [number, number, number, number]
  h: number
  mid: number
  sag: number
  droop: number
  lift: number
  kind: number
  /** a phase for the rattle */
  phase: number
}
export interface Train {
  /** the cards, skinned to [the train's root, then per feather its root and mid bone] */
  geo: THREE.BufferGeometry
  root: V3
  feathers: FeatherRig[]
  /** the closed train's feathers are narrowed across to this (their full width shows only in the fan) */
  closedWidth: number
}

const quatOfBasis = (x: V3, y: V3, z: V3): [number, number, number, number] => {
  const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z))
  const q = new THREE.Quaternion().setFromRotationMatrix(m)
  return [q.x, q.y, q.z, q.w]
}
const rotY = (v: V3, a: number): V3 => [v[0] * Math.cos(a) + v[2] * Math.sin(a), v[1], -v[0] * Math.sin(a) + v[2] * Math.cos(a)]
/** v turned by a about unit axis k (Rodrigues) */
const rotAbout = (v: V3, k: V3, a: number): V3 => add(add(mul(v, Math.cos(a)), cross(k, v), Math.sin(a)), k, dot(k, v) * (1 - Math.cos(a)))

/** how far the closed train's outermost feathers roll to face out (rad) */
const TRAIN_ROLL = 1.05

/** a feather card's half-width at v (along it, from its root) */
export function featherHalfWidth(v: number, len: number, w0: number, wMax: number, peak: number) {
  const vp = peak * len
  if (v <= vp) return w0 + ((wMax - w0) * Math.max(0, v)) / vp
  const k = (v - vp) / (len - vp)
  return wMax * Math.sqrt(Math.max(0, 1 - k * k))
}

/**
 * The train: rows of feather cards (Shape.rings) and the quills, laid in their closed place behind the bird (rest pose:
 * straight, sloping down from the root at `slope`, fanned `spread` sideways, the side ones rolled out and down a
 * little so the train is a draped mound; the short rows on top), each with its open place in the fan (upright, leaning
 * back `fan.tilt`, spread over ±`fan`, cupped forward at the sides, the lowest sagging).
 */
function trainOf(B: Built, pal: PavoPalette): Train {
  const { sh } = B
  const R = sh.trainRoot
  const pos: number[] = []
  const nrm: number[] = []
  const fuv: number[] = []
  const fshape: number[] = []
  const fsty: number[] = []
  const ftan: number[] = []
  const si: number[] = []
  const sw: number[] = []
  const idx: number[] = []
  const feathers: FeatherRig[] = []
  const b = sh.fan.tilt
  const U: V3 = [-Math.sin(b), Math.cos(b), 0]
  const F: V3 = [Math.cos(b), Math.sin(b), 0]
  const S: V3 = [0, 0, 1]
  const addFeather = (o: {
    len: number
    w0: number
    wMax: number
    peak: number
    oc: number
    h: number
    phi: number
    roll: number
    lat: V3
    theta: number
    slope: number
    tilt: number
    kind: number
    color: number
    ocOff: number
    segs: number
  }) => {
    const f = feathers.length
    // closed (rest): back and down, fanned sideways by phi, rolled out by it
    const d0: V3 = [-Math.cos(o.slope), -Math.sin(o.slope), 0]
    const n0: V3 = [-Math.sin(o.slope), Math.cos(o.slope), 0]
    const d = rotY(d0, o.phi)
    const n = rotAbout(rotY(n0, o.phi), d, o.roll)
    const s = cross(n, d)
    const P = add(R, o.lat)
    // open: upright in the fan at theta (from upright, + toward the left), leaning back, cupped forward at the sides
    const Ut: V3 = [-Math.sin(o.tilt), Math.cos(o.tilt), 0]
    const Ft: V3 = [Math.cos(o.tilt), Math.sin(o.tilt), 0]
    const dir = norm(add(add(mul(Ut, Math.cos(o.theta)), S, Math.sin(o.theta)), Ft, sh.fan.cup * (1 - Math.cos(o.theta))))
    const Fo = norm(tangent(Ft, dir))
    const So = cross(Fo, dir)
    const sagSign = cross(Fo, dir)[1] > 0 ? -1 : 1
    const sag = sagSign * 0.3 * smooth(1.25, 1.95, Math.abs(o.theta))
    const mid = o.len * 0.42
    feathers.push({
      pivot: P,
      rest: quatOfBasis(d, s, n),
      open: quatOfBasis(dir, So, Fo),
      h: o.h,
      mid,
      sag,
      droop: o.kind === 1 ? 0.04 : 0.12,
      lift: o.len / (o.len - mid),
      kind: o.kind,
      phase: hash(f, 11, 3, 1) * Math.PI * 2,
    })
    // the card: stations along it, 4 columns across, a little arched across so no two lie flat on each other
    const v0 = -0.06
    const cols = 4
    const base = pos.length / 3
    const margin = 0.012
    for (let i = 0; i <= o.segs; i++) {
      const v = v0 + ((o.len + 0.01 - v0) * i) / o.segs
      // the widest the card gets from here to the next station, so the outline (drawn per fragment) always fits
      let W = 0
      for (let q = 0; q <= 4; q++) W = Math.max(W, featherHalfWidth(v + ((o.len - v0) / o.segs) * (q / 4 - 0.5), o.len, o.w0, o.wMax, o.peak))
      W = W + margin
      const boneW = smooth(mid - 0.12 * o.len, mid + 0.12 * o.len, v)
      for (let c = 0; c <= cols; c++) {
        const u = W * ((2 * c) / cols - 1)
        const arch = 0.1 * W * (1 - (u / W) ** 2)
        const p = add(add(add(P, n, o.h + arch), d, v), s, u)
        pos.push(...p)
        nrm.push(...n)
        fuv.push(u, v, o.len, f)
        fshape.push(o.w0, o.wMax, o.peak * o.len, o.oc)
        fsty.push(o.len - o.oc * 1.3, o.color, o.ocOff, o.kind)
        ftan.push(...d)
        si.push(0, 1 + 2 * f, 2 + 2 * f, 0)
        sw.push(0, 1 - boneW, boneW, 0)
      }
    }
    for (let i = 0; i < o.segs; i++)
      for (let c = 0; c < cols; c++) {
        const a = base + i * (cols + 1) + c
        const b2 = a + cols + 1
        // wound so the front face is the feather's top (its face out of the fan)
        idx.push(a, b2, a + 1, a + 1, b2, b2 + 1)
      }
  }
  // the quills first (under everything): short stiff grey feathers
  const q = sh.quills
  for (let j = 0; j < q.n; j++) {
    const u = q.n > 1 ? (2 * j) / (q.n - 1) - 1 : 0
    addFeather({
      len: q.len,
      w0: q.w * 0.6,
      wMax: q.w,
      peak: 0.7,
      oc: 0,
      h: -0.03,
      phi: q.spread * u,
      roll: -0.5 * u,
      lat: [0, -0.02, 0.05 * u],
      theta: q.fan * u,
      slope: sh.slope - 0.06,
      tilt: b + 0.35,
      kind: 1,
      color: 0,
      ocOff: 0,
      segs: 4,
    })
  }
  // then the rows, longest (lowest) first; within a row the middle feathers lie on top
  let dealt = 0
  sh.rings.forEach((ring, k) => {
    for (let j = 0; j < ring.n; j++) {
      const u = ring.n > 1 ? (2 * j) / (ring.n - 1) - 1 : 0
      const mid = (ring.n - 1) / 2
      // every other feather a little shorter, so the eye-spots lie at twice as many places along the closed train and
      // on twice as many rings in the fan
      const len = ring.len * (j % 2 ? 0.9 : 1)
      addFeather({
        len,
        w0: ring.w0,
        wMax: ring.wMax,
        peak: ring.peak,
        oc: ring.oc,
        h: ring.h - 0.006 * Math.abs(j - mid),
        phi: ring.spread * u,
        // the closed train is a draped mound: the side feathers rolled to face out and rooted lower and further out
        // across the rump, so from the side their faces (and eye-spots) show
        roll: -Math.sign(u) * TRAIN_ROLL * Math.abs(u) ** 1.2,
        lat: [0, -0.05 * u * u, 0.1 * u],
        theta: ring.fan * u,
        slope: sh.slope + 0.03 * Math.abs(u),
        tilt: b,
        kind: 0,
        color: dealt % pal.feather.length,
        ocOff: pal.ocStep ? (dealt * pal.ocStep + k) % pal.oc.length : 0,
        segs: len > 1.2 ? 10 : 7,
      })
      dealt++
    }
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nrm), 3))
  geo.setAttribute('fuv', new THREE.BufferAttribute(new Float32Array(fuv), 4))
  geo.setAttribute('fshape', new THREE.BufferAttribute(new Float32Array(fshape), 4))
  geo.setAttribute('fsty', new THREE.BufferAttribute(new Float32Array(fsty), 4))
  geo.setAttribute('ftan', new THREE.BufferAttribute(new Float32Array(ftan), 3))
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4))
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4))
  geo.setIndex(idx)
  return { geo, root: [...R], feathers, closedWidth: 0.45 }
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface PavoRig {
  pivots: V3[]
  hip: [number, number]
  hock: [number, number]
  ankle: [number, number]
  legZ: { hip: number; hock: number; ankle: number }
  /** from the first neck bone up to the head (a turn there moves the head by about this × the angle) */
  neckArm: number
  /** the bill's tip (rest pose), for the eat clip's grass */
  billTip: V3
  /** the crest's pivot (rest pose) */
  crest: V3
}

export interface Pavorreal {
  /** the whole body, skinned to BONES; it carries `ink` (bill, gape, mouth), `inkLine`, `faceInk` and `shade` */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  flaps: Flap[][]
  wings: Wings
  crest: THREE.BufferGeometry
  train: Train
  rig: PavoRig
  /** the stage's Eye scale for this shape */
  eyeScale: number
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
  min[2] = Math.max(min[2]!, -0.32)
  max[2] = Math.min(max[2]!, 0.32)
  return { min, max }
}

const AO_STEPS: [number, number][] = [
  [0.012, 0.5],
  [0.024, 0.3],
  [0.04, 0.2],
]
const AO_K = 0.9
const AO_MIN = 0.5

/** `palette` the colours; `simplify` null keeps the mesher's full grid. */
export function buildPavorreal(palette: PavoPaletteKey, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Pavorreal {
  const sh = SHAPE
  const pal = PALETTES[palette]
  const B = built(sh)
  const parts = bodyParts(B)
  const legs = [legPart(sh, 1), legPart(sh, -1)]
  const plain = pavoField(parts, legs)
  const beakParts = parts.filter((q) => q.name === 'beak' || q.name === 'culmen')
  const fc = face(plain, B, sh.eye, beakParts)
  const f = fc.carve(plain)
  const all = [...parts, ...legs]
  const neck = parts.find((q) => q.name === 'neck')!
  const b = bounds(all, 0.03)
  const { geo: whole, cut } = splitBeak(surfaceNets(f, b.min, b.max, MESH_H), B)
  const mouth = mouthParts(fc.side, fc.tipX, B)
  const body = withMouth(whole, mouth)
  const jawOf = new Float32Array(body.attributes.position!.count).fill(NaN)
  cut.forEach((c, i) => c && (jawOf[i] = c > 0 ? 0 : 1))
  mouth.jaw.forEach((j, i) => (jawOf[cut.length + i] = j))
  const skin = skinner(all, neck, fc.jawShare, B)
  const weights = (p: V3) => skin(p, NaN)
  const weightsOf = (i: number, p: V3) => skin(p, jawOf[i]!)
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const faceInk = new Float32Array(pos.count)
  const shade = new Float32Array(pos.count)
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const mouthIn = i >= cut.length
    ink[i] = mouthIn ? MOUTH_DARK : fc.inkAt(p)
    const la = mouthIn ? ([0.1, 0, 0, 0] as [number, number, number, number]) : fc.lineAt(p)
    inkLine.set(la, i * 4)
    faceInk[i] = mouthIn ? 0.05 : fc.faceInk(p)
    // pinned: the gape's cut and the mouth's sheets, the lips' rim along the line, the white marks' edges
    lock[i] = mouthIn || cut[i] || Math.hypot(la[0], la[1], la[2]) < 0.012 || Math.abs(faceInk[i]!) < 0.006 * sh.hs ? 1 : 0
    const w = weightsOf(i, p)
    shade[i] = 1
    const onHead = w[HEAD_BONE]! + w[JAW_BONE]!
    if (onHead < 0.9) {
      const n: V3 = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]
      let occ = 0
      for (const [h, k] of AO_STEPS) occ += (k * Math.max(0, h - f(...add(p, n, h)))) / h
      shade[i] = 1 - (1 - onHead) * Math.min(1 - AO_MIN, AO_K * occ)
    }
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('faceInk', new THREE.BufferAttribute(faceInk, 1))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  addSkin(body, weightsOf)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  // fiesta's collar rings: three, stepped down the neck at fixed shares of its length, each two tile rows on the rows' edges
  const collars = [0.3, 0.52, 0.74].map((t) => Math.round(neckAt(sh, t)[1] / TILE_H) * TILE_H)
  const tiles = paint(all, b.min, dims, { B, pal, eyeL: fc.eyeL, collars, neck })
  const flaps = bodyFlaps(body, tiles, flapSettings, weights, B, pal)
  const piv = pivots(B)
  const crest = crestGeometry(B, pal)
  return {
    body: simplify ? simplifyMesh(body, simplify, lock) : body,
    tiles,
    eyes: fc.eyes,
    flaps,
    wings: wingPieces(plain, sh, simplify !== null),
    crest: crest.geo,
    train: trainOf(B, pal),
    rig: {
      pivots: piv,
      hip: sh.hip,
      hock: sh.hock,
      ankle: sh.ankle,
      legZ: sh.legZ,
      neckArm: Math.hypot(piv[HEAD_BONE]![0] - piv[2]![0], piv[HEAD_BONE]![1] - piv[2]![1]),
      billTip: [fc.tipX, B.slit.y0, 0],
      crest: crest.pivot,
    },
    eyeScale: sh.eye,
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface Foot {
  dx: number
  dy: number
  curl: number
}

export interface PavoPose {
  /** the body's lift, roll and pitch (+ = breast up); the whole bird's turn about y (the display's side to side) */
  bob: number
  roll: number
  pitch: number
  yaw: number
  /** the neck's three bends (rad, + = back), the head's nod (+ = bill up) and turn */
  neck: [number, number, number]
  nod: number
  headYaw: number
  /** the bill open (rad) */
  jaw: number
  /** the crest's quiver (rad) */
  crest: number
  /** each wing: lifted off the flank (rad), opened (0 … 1), its stroke (rad, + = up) */
  wing: [number, number]
  spread: [number, number]
  flap: [number, number]
  /** the train: open (0 closed … 1 the full fan), lifted (rad, + = up), swung (rad), its rattle (amplitude, rad) and
   * the time the rattle runs on */
  open: number
  lift: number
  sway: number
  rattle: number
  t: number
  feet: [Foot, Foot]
}

const PLANTED: Foot = { dx: 0, dy: 0, curl: 0 }

/** Standing: square on its feet, head level, the train closed. */
export const FROZEN: PavoPose = {
  bob: 0,
  roll: 0,
  pitch: 0,
  yaw: 0,
  neck: [0, 0, 0],
  nod: 0,
  headYaw: 0,
  jaw: 0,
  crest: 0,
  wing: [0, 0],
  spread: [0, 0],
  flap: [0, 0],
  open: 0,
  lift: 0,
  sway: 0,
  rattle: 0,
  t: 0,
  feet: [
    { dx: 0.04, dy: 0, curl: 0 },
    { dx: -0.035, dy: 0, curl: 0 },
  ],
}

export interface PavoAmount {
  legs: number
  head: number
  wings: number
  train: number
  bob: number
  rate: number
}
export const PAVO_AMOUNT: PavoAmount = { legs: 1, head: 1, wings: 1, train: 1, bob: 1, rate: 1 }

/** a keyed value: [time, value] pairs, eased between */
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

/** a stately stride: one full cycle (s), its length, the lift, the toes' curl, the share planted */
const STRIDE = { t: 1.25, len: 0.3, lift: 0.13, curl: 0.7, stance: 0.62 }
const HEAD_BOB = { reach: 0.075, hold: 0.62 }

function strideFoot(u: number, a: number): Foot {
  if (u < STRIDE.stance) return { dx: a * STRIDE.len * (0.5 - u / STRIDE.stance), dy: 0, curl: 0 }
  const v = (u - STRIDE.stance) / (1 - STRIDE.stance)
  const s = Math.sin(Math.PI * v)
  return { dx: a * STRIDE.len * (-0.5 + v * v * (3 - 2 * v)), dy: a * STRIDE.lift * s ** 0.8, curl: -a * STRIDE.curl * s ** 1.5 }
}

/**
 * The walk, on the spot: long stately strides (the planted foot sliding back while the other lifts and swings), the
 * body swaying toward the planted foot; the head holding still in space then thrusting forward once a step; the train
 * carried level just off the ground, swaying; the wings stirring.
 */
export function walkPose(t: number, headYaw: number, a: PavoAmount, rig: PavoRig): PavoPose {
  const u = ((((t * a.rate) / STRIDE.t) % 1) + 1) % 1
  const w = (u * 2) % 1
  const hold = w < HEAD_BOB.hold ? 1 - (2 * w) / HEAD_BOB.hold : -1 + 2 * smooth(HEAD_BOB.hold, 1, w)
  const hx = a.head * HEAD_BOB.reach * hold
  const n1 = -hx / rig.neckArm
  return {
    ...FROZEN,
    bob: -0.01 - a.bob * 0.014 * (0.5 + 0.5 * Math.cos(4 * Math.PI * (u - 0.05))),
    roll: a.bob * 0.03 * Math.sin(2 * Math.PI * u),
    pitch: 0.02,
    neck: [n1, 0, 0],
    nod: -n1 - 0.02,
    headYaw,
    crest: a.head * 0.05 * Math.sin(4 * Math.PI * u - 0.8),
    wing: [-a.wings * 0.04 * (1 + Math.sin(4 * Math.PI * u)), -a.wings * 0.04 * (1 + Math.sin(4 * Math.PI * u + 1))],
    lift: a.train * (0.03 + 0.015 * Math.sin(4 * Math.PI * u - 1.4)),
    sway: a.train * 0.05 * Math.sin(2 * Math.PI * u - 1),
    t,
    feet: [strideFoot(u, a.legs), strideFoot((u + 0.5) % 1, a.legs)],
  }
}

const LOOKS: [number, number][] = [
  [0, 0],
  [0.5, 0.05],
  [0.5, -0.1],
  [-0.1, 0.04],
  [-0.55, 0.06],
  [-0.25, -0.06],
  [0.2, 0.1],
]
const LOOK_HOLD = 1.1

/** Standing about: a slow breath, the head turning to look about and holding, the crest quivering, the train shifting. */
export function idlePose(t: number, headYaw: number, a: PavoAmount, _rig: PavoRig): PavoPose {
  const look = LOOKS[Math.floor(t / LOOK_HOLD) % LOOKS.length]!
  const breath = Math.sin((2 * Math.PI * t) / 2.8)
  const shift = Math.sin((2 * Math.PI * t) / 5.3)
  return {
    ...FROZEN,
    bob: a.bob * 0.004 * breath,
    pitch: 0.01 + a.bob * 0.01 * breath,
    neck: [-0.02 * a.head * breath, 0.01 * a.head * breath, 0],
    nod: a.head * look[1],
    headYaw: headYaw + a.head * look[0],
    crest: a.head * (0.04 * Math.sin(2 * Math.PI * 1.7 * t) + 0.02 * Math.sin(2 * Math.PI * 4.3 * t)),
    lift: a.train * (0.02 + 0.015 * shift),
    sway: a.train * 0.04 * shift,
    t,
  }
}

/** one peck cycle (s) */
export const EAT = 4.6
/** the pecking reach: the body tips over its feet, the neck folds down, the head noses to the ground */
const PECK = { pitch: -0.58, neck: [-0.8, -0.72, -0.05] as [number, number, number], nod: 0.95 }
const JAW_OPEN = { peck: 0.45, gulp: 0.18 }

/**
 * Pecking grain: the body tips forward and the neck folds down to the ground (–0.8 s), the train rising behind; three
 * pecks, each a jab with the bill opening in a V then snapping shut (–2.3 s); up (–2.9 s), the head tipped back to
 * gulp twice; then a moment standing.
 */
export function eatPose(t: number, headYaw: number, a: PavoAmount, _rig: PavoRig): PavoPose {
  const u = (((t * a.rate) % EAT) + EAT) % EAT
  const down = keyed(
    [
      [0, 0],
      [0.8, 1],
      [2.3, 1],
      [2.9, 0],
    ],
    u,
  )
  let open = 0
  let jab = 0
  for (const at of [0.72, 1.22, 1.72]) {
    const x = u - at
    if (x < 0 || x > 0.44) continue
    open = Math.max(open, x < 0.17 ? smooth(0, 0.17, x) : 1 - smooth(0.22, 0.3, x))
    jab = Math.max(jab, smooth(0.04, 0.2, x) * (1 - smooth(0.26, 0.44, x)))
  }
  const gulpOn = smooth(2.95, 3.1, u) * (1 - smooth(3.6, 3.8, u))
  const gulp = gulpOn * (0.5 - 0.5 * Math.cos(2 * Math.PI * 3 * (u - 2.95)))
  const breath = Math.sin((2 * Math.PI * t) / 2.8)
  return {
    ...FROZEN,
    bob: a.bob * 0.003 * breath,
    pitch: a.bob * PECK.pitch * down,
    neck: [a.head * (PECK.neck[0] * down - 0.05 * jab), a.head * (PECK.neck[1] * down - 0.08 * jab), a.head * (PECK.neck[2] * down + 0.08 * gulpOn)],
    nod: a.head * (PECK.nod * down - 0.06 * jab + 0.35 * gulpOn),
    headYaw: headYaw * (1 - down),
    jaw: a.head * (JAW_OPEN.peck * open + JAW_OPEN.gulp * gulp),
    crest: a.head * 0.06 * jab,
    wing: [-a.wings * 0.06 * down, -a.wings * 0.06 * down],
    // the train keeps near the ground as the body tips (its root rises with the rump)
    lift: a.train * (0.02 - 0.3 * down),
    t,
    feet: [PLANTED, PLANTED],
  }
}

/** one flap (s) */
export const FLAP = 3.8
/**
 * Flapping: up on its toes, breast up, both wings lift off the flanks and open (–0.6 s), beat four times a second with
 * the body bobbing to them (–2.5 s), fold back (–3 s) and settle; the train lifts a little.
 */
export function flapPose(t: number, headYaw: number, a: PavoAmount, _rig: PavoRig): PavoPose {
  const u = (((t * a.rate) % FLAP) + FLAP) % FLAP
  const open = keyed(
    [
      [0.2, 0],
      [0.6, 1],
      [2.5, 1],
      [3.0, 0],
    ],
    u,
  )
  const rise = keyed(
    [
      [0, 0],
      [0.5, 1],
      [2.55, 1],
      [3.1, 0],
    ],
    u,
  )
  const beating = smooth(0.45, 0.65, u) * (1 - smooth(2.3, 2.55, u))
  const ph = 2 * Math.PI * 3.5 * (u - 0.5)
  const up = 0.5 + 0.5 * Math.cos(ph)
  const stroke = 0.45 + beating * 0.75 * Math.cos(ph)
  const w = a.wings
  return {
    ...FROZEN,
    bob: a.bob * (0.03 * rise + 0.016 * beating * (1 - up)),
    pitch: a.bob * 0.14 * rise,
    neck: [a.head * 0.06 * rise, a.head * -0.05 * rise, a.head * -0.06 * rise],
    nod: a.head * (0.08 * rise - 0.04 * beating * up),
    headYaw: headYaw * (1 - rise),
    crest: a.head * 0.05 * beating * Math.cos(ph),
    spread: [w * open, w * open],
    flap: [w * stroke * open, w * stroke * open],
    lift: a.train * (0.03 + 0.2 * rise + 0.03 * beating * Math.cos(ph - 1)),
    t,
    feet: [
      { dx: 0.04, dy: 0, curl: 0 },
      { dx: -0.035, dy: 0, curl: 0 },
    ],
  }
}

/** one display (s), and when the fan is full and holding (for ?view=display) */
export const DISPLAY = 7.5
export const DISPLAY_HOLD = 2.4
/**
 * The display: the train rises and fans open over ~1.2 s, the wings half lowered and drooped at the sides showing
 * rufous, the head up; it holds, rattling the train (a fast small shiver) while the bird turns a little side to side;
 * then the fan folds and lowers back.
 */
export function displayPose(t: number, headYaw: number, a: PavoAmount, _rig: PavoRig): PavoPose {
  const u = (((t * a.rate) % DISPLAY) + DISPLAY) % DISPLAY
  const open = keyed(
    [
      [0.3, 0],
      [1.5, 1],
      [5.9, 1],
      [7.1, 0],
    ],
    u,
  )
  const rattleOn = smooth(2.0, 2.2, u) * (1 - smooth(3.8, 4.0, u)) + smooth(4.6, 4.8, u) * (1 - smooth(5.5, 5.7, u))
  const turn = smooth(1.8, 2.2, u) * (1 - smooth(5.6, 6.0, u)) * Math.sin((2 * Math.PI * (u - 2.0)) / 3.6)
  const w = a.wings * open
  return {
    ...FROZEN,
    yaw: a.bob * 0.28 * turn,
    bob: a.bob * 0.01 * open,
    pitch: a.bob * 0.06 * open,
    neck: [a.head * 0.1 * open, a.head * -0.04 * open, a.head * -0.08 * open],
    nod: a.head * 0.06 * open,
    headYaw: headYaw * (1 - open) - a.head * 0.25 * turn,
    crest: a.head * 0.03 * rattleOn * Math.sin(2 * Math.PI * 9 * u),
    // wings lowered: lifted off the flanks and hanging, half open and turned down
    // (a − lift swings the folded wing's lower edge out about its top edge)
    wing: [w * -0.5, w * -0.5],
    spread: [w * 0.16, w * 0.16],
    open: a.train * open,
    lift: a.train * 0.04 * open,
    rattle: a.train * rattleOn,
    t,
  }
}

/** Two-bone IK in the side plane: the thigh's and shank's angles putting the ankle at (x, y) from the hip at (hx, hy),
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

/** Sets the body's bones (BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: PavoPose, rig: PavoRig) {
  const [root, body, neck1, neck2, neck3, head, jaw] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  root.position.set(0, 0, 0)
  root.rotation.set(0, pose.yaw, 0)
  body.position.set(rig.hip[0], rig.hip[1] + pose.bob, 0)
  body.rotation.set(pose.roll, 0, pose.pitch)
  neck1.rotation.set(0, 0, pose.neck[0])
  neck2.rotation.set(0, 0, pose.neck[1])
  neck3.rotation.set(0, 0, pose.neck[2])
  head.rotation.set(0, -pose.headYaw, pose.nod, 'YZX')
  jaw.rotation.set(0, 0, -pose.jaw)
  const { hip, hock, ankle } = rig
  const thighA = Math.atan2(hock[1] - hip[1], hock[0] - hip[0])
  const shankA = Math.atan2(ankle[1] - hock[1], ankle[0] - hock[0])
  const L1 = Math.hypot(hock[0] - hip[0], hock[1] - hip[1])
  const L2 = Math.hypot(ankle[0] - hock[0], ankle[1] - hock[1])
  for (let s = 0; s < 2; s++) {
    const foot = pose.feet[s]!
    const [a1, a2] = legIK(L1, L2, hip[0], hip[1] + pose.bob, ankle[0] + foot.dx, ankle[1] + foot.dy)
    bones[7 + s]!.rotation.set(0, 0, a1 - thighA - pose.pitch)
    bones[9 + s]!.rotation.set(0, 0, a2 - shankA - (a1 - thighA))
    bones[11 + s]!.rotation.set(0, 0, foot.curl - (a2 - shankA))
  }
}

const _qa = new THREE.Quaternion()
const _qb = new THREE.Quaternion()
const _qc = new THREE.Quaternion()
const _ax = new THREE.Vector3()
/**
 * Sets the train's bones ([its root, then per feather its root and mid bone]) to a pose: each feather slerped from its
 * closed place (the root turned down by `droop`, the mid bone back up, so the train drapes to the ground) to its place
 * in the fan (straight, the lowest sagging), narrowed across while closed; the rattle a fast shiver of each feather in
 * the fan's plane.
 */
export function poseTrain(bones: THREE.Bone[], pose: PavoPose, train: Train) {
  const root = bones[0]!
  const o = pose.open
  // in the display the train's root rises on the tail a little
  root.position.set(train.root[0] - 0.03 * o, train.root[1] + 0.07 * o, train.root[2])
  // (− about z lifts the train's far end)
  root.rotation.set(0, pose.sway, -pose.lift)
  const width = train.closedWidth + (1 - train.closedWidth) * o
  train.feathers.forEach((f, i) => {
    const rb = bones[1 + 2 * i]!
    const mb = bones[2 + 2 * i]!
    // closed: the rest turn, tipped down about its own across axis
    _qa.set(...f.rest)
    _qc.setFromAxisAngle(_ax.set(0, 1, 0), f.droop)
    _qa.multiply(_qc)
    _qb.set(...f.open)
    if (pose.rattle > 0) {
      _qc.setFromAxisAngle(_ax.set(0, 0, 1), 0.012 * pose.rattle * Math.sin(2 * Math.PI * 13 * pose.t + f.phase))
      _qb.multiply(_qc)
    }
    rb.quaternion.slerpQuaternions(_qa, _qb, o)
    rb.scale.set(1, width, 1)
    // the mid bone: back up while closed (the far part lies level), the fan's lowest feathers sag
    _qa.setFromAxisAngle(_ax.set(0, 1, 0), -f.droop * f.lift * (1 - o))
    _qc.setFromAxisAngle(_ax.set(0, 0, 1), f.sag * o)
    mb.quaternion.multiplyQuaternions(_qc, _qa)
  })
}

/** The blinks: every 3–4 s at uneven gaps with the odd double blink, over one period (s, repeating). */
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
