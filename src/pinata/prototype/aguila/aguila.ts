// PROTOTYPE — el águila, the golden eagle (Aquila chrysaetos, Mexico's águila real, the bird on the flag), as a piñata
// garden bird, built procedurally once, standing, then posed by bones. Started from a copy of ../zopilote/zopilote.ts
// (its split bill, hinged wing pieces, legs, tail fan and paint) and reshaped into an eagle.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): an upright raptor, a deep chest, a strong short neck into a
//             flat-topped head with a heavy brow shelf over each small eye, a deep hooked bill (a yellow cere with the
//             nostril pitted in it, the horn darkening to the hook), a long broad tail hanging down behind, and two legs
//             under the breast feathered down to the toes ('booted'; C's shanks bare and thick), bare toes with long
//             dark talons, soles cut flat on y = 0. The head's parts are drawn in head-local units (origin at the
//             skull's centre) and moved and scaled into place (headPart).
//             Águila space: +x forward (bill), +y up (the ground is y = 0), +z the bird's left.
//   variant — the two kept pairings of a body (SHAPES) and its colours (PALETTES), the `variant` build argument, so
//             each bakes on its own: AA the real golden eagle (upright, long wings crossing to the tail, booted legs) in
//             its own browns, CC the harpy eagle (a heavier upright bird, a big head with a double crest fanned up,
//             enormous bare legs and talons, short broad wings, a long tail) in alebrije colours. Every marking sits on
//             a part's own frame (the breast's band, the tail's bands along each feather, the wing's rows counted from
//             the folded wing's top, dots on the wing's own grid). The pose functions read the current shape: the stage
//             calls setShape(shape) before posing.
//   skin    — 15 bones (root, body, two neck bones, head, jaw, two (unused) wing bones, tail, a thigh, shank and foot
//             per leg) weighted by nearness to each group of parts; the jaw takes the lower mandible, split from the head
//             exactly along the bill's cut (level along the gape, then down the hook's back: splitBeak).
//   wings   — rigid hinged pieces meshed on their own (the gallo's arm + hand: wingPieces / wingRig), folded onto the
//             flank at rest along the upright body, the hand tucked under with its tips toward the tail, opened and
//             beaten by the flap clip and spread forward over the ground by the mantle.
//   flaps   — tile-sized paper sheets at the silhouette only, sparse: the nape hackles, the leg trousers, the tail's
//             tip and the wings' trailing edge.
import * as THREE from 'three'
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'

/** Paper tile size — the fox's paper (the águila is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size (the gallo's): the bill's cut stays a hairline and the nostril pit two cells high. */
const MESH_H = 0.008
/** The body's simplification, the gallina's two passes: the tail and the shanks and feet on their own, light, first;
 * then the rest at half a cell with the normals weighed 3, the bill's cut pinned. */
export interface AguilaSimplify {
  body: SimplifySettings
  light: SimplifySettings
}
export const MESH_SIMPLIFY: AguilaSimplify = {
  body: { error: 0.004, weights: { normal: 3, planeBias: 4, shade: 4, ink: 3 } },
  light: { error: 0.006, weights: { normal: 0.5, shade: 1 } },
}
/** Vertices this close to ink (the bill and its gape) keep the fine mesh's spacing. */
const INK_KEEP = 0.0135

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
const lerpTable = (tab: [number, number][], t: number) => {
  for (let i = 1; i < tab.length; i++) {
    const [t1, v1] = tab[i]!
    const [t0, v0] = tab[i - 1]!
    if (t <= t1) return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0)
  }
  return tab[tab.length - 1]![1]
}
const dist3 = (x: number, y: number, z: number, c: V3) => Math.hypot(x - c[0], y - c[1], z - c[2])
const tilted = (a: number): [V3, V3, V3] => [
  [Math.cos(a), Math.sin(a), 0],
  [-Math.sin(a), Math.cos(a), 0],
  [0, 0, 1],
]

// ── shape ───────────────────────────────────────────────────────────────────
/** A tail feather: [a0 its angle (deg up from straight back; − = drooping), turn (deg it bends down over its last
 * part), len, off (its root from the tail's root, x y), z (out from the middle), spread (how much further out its tip
 * leans), w (its widest half-width)] */
interface Feather {
  a0: number
  turn: number
  len: number
  off: [number, number]
  z: number
  spread: number
  w: number
}

/** The eagle's shape. The head's parts are in head-local units (see headPart): moved to headC and scaled by hs. */
interface Shape {
  bodyC: V3
  bodyR: V3
  bodyTilt: number
  breastC: V3
  breastR: V3
  rumpC: V3
  rumpR: V3
  rumpTilt: number
  bellyC: V3
  bellyR: V3
  /** the back between the shoulders, where the folded wings lie */
  capeC: V3
  capeR: V3
  capeTilt: number
  neck: V3[]
  neckR: number[]
  headC: V3
  /** the head's scale */
  hs: number
  /** the bill's length from its root (× the golden eagle's), and how flat it is from side to side (1 = round) */
  beakLen: number
  beakFlat: number
  /** the harpy's double crest fanned up from the back of the crown */
  crest: boolean
  tailRoot: V3
  tailBaseC: V3
  tailBaseR: V3
  tailBaseTilt: number
  feathers: Feather[]
  /** where along a feather the tip band starts, and the bars across it (from, to; along each feather) */
  tipAt: number
  tailBars: [number, number][]
  hip: [number, number]
  hock: [number, number]
  ankle: [number, number]
  legZ: { hip: number; hock: number; ankle: number }
  thighR: [number, number, number]
  shankR: [number, number]
  toes: [number, number][]
  toeR: [number, number]
  /** the talons' length */
  claw: number
  /** where the leg's feathering ends (y): a tile row's edge; below it bare skin */
  cuffY: number
  /** the folded wing: its rear root (x, y), its slope (rad, the wrist up toward the shoulder) and the open wing's root at
   * the shoulder */
  wingAt: [number, number]
  wingTilt: number
  wingRoot: V3
  /** the wing's arm and hand spans and the chord's scale (× A's) */
  arm: number
  hand: number
  chord: number
  /** the breast's band (from, to: the breast's own height, −1 … 1) */
  band: [number, number]
  /** the eye's size (× the golden eagle's) */
  eye: number
  /** the tear's reach (solved by forward kinematics on the pivots so the bill comes down to the scrap ahead of the
   * holding foot, pointing down and a little forward): the crouch, the body's pitch, the neck's bends and the head's
   * nod (see eatPose) */
  peck: { bob: number; pitch: number; neck: [number, number]; nod: number }
}

/** a raptor's foot: three front toes spread and a strong hind toe (the hallux), each with a long hooked talon */
const EAGLE_TOES: [number, number][] = [
  [0, 0.105],
  [0.55, 0.085],
  [-0.55, 0.085],
  [Math.PI, 0.075],
]

/** a feather fan, `n` a side: the middle pair longest, each out a little further and shorter (a long, closed tail),
 * each also `rise` degrees flatter than the one inside it, so from the side the tail opens into a wedge toward its
 * tip (a single plane seen edge-on read as a thin stick, on the harpy as a third leg) */
const fan = (n: number, a0: number, len: number, w: number, z0: number, dz: number, spread: number, rise: number): Feather[] =>
  Array.from({ length: n }, (_, i) => ({
    a0: a0 + i * rise,
    turn: 3,
    len: len * (1 - 0.035 * i),
    off: [0.006 * i, -0.004 * i] as [number, number],
    z: z0 + dz * i,
    spread: spread * (1 + 0.6 * i),
    w,
  }))

// A — Águila real: the golden eagle's true build (perched-rock.jpg, seedskadee.jpg, standing-closeup.jpg): an upright
// body ≈ 50° from level, a deep chest, a short strong neck, a moderate head (the head with the bill ≈ 0.3 of the body),
// a long tail hanging down to just above the ground, very long wings whose folded tips reach the tail, legs booted to
// the toes standing under the breast
const SHAPE_A: Shape = {
  bodyC: [-0.03, 0.6, 0],
  bodyR: [0.3, 0.165, 0.19],
  bodyTilt: 0.95,
  breastC: [0.07, 0.7, 0],
  breastR: [0.16, 0.19, 0.17],
  rumpC: [-0.15, 0.43, 0],
  rumpR: [0.13, 0.11, 0.13],
  rumpTilt: 1.0,
  bellyC: [0.01, 0.48, 0],
  bellyR: [0.14, 0.12, 0.145],
  capeC: [-0.07, 0.78, 0],
  capeR: [0.15, 0.1, 0.19],
  capeTilt: 0.9,
  neck: [
    [0.04, 0.82, 0],
    [0.09, 0.92, 0],
    [0.13, 0.99, 0],
    [0.155, 1.02, 0],
  ],
  neckR: [0.12, 0.09, 0.072, 0.066],
  headC: [0.17, 1.04, 0],
  hs: 1.25,
  beakLen: 1,
  beakFlat: 0.72,
  crest: false,
  tailRoot: [-0.17, 0.41, 0],
  tailBaseC: [-0.17, 0.41, 0],
  tailBaseR: [0.1, 0.09, 0.1],
  tailBaseTilt: 1.0,
  feathers: fan(4, -60, 0.37, 0.046, 0.016, 0.022, 0.006, 4),
  tipAt: 0.86,
  tailBars: [
    [0.34, 0.41],
    [0.56, 0.63],
  ],
  hip: [0.02, 0.4],
  hock: [-0.01, 0.2],
  ankle: [0.04, 0.035],
  legZ: { hip: 0.1, hock: 0.095, ankle: 0.09 },
  thighR: [0.085, 0.075, 0.055],
  shankR: [0.05, 0.042],
  toes: EAGLE_TOES,
  toeR: [0.021, 0.015],
  claw: 0.05,
  cuffY: 0.05,
  wingAt: [-0.3, 0.48],
  wingTilt: 0.95,
  wingRoot: [0.0, 0.84, 0.15],
  arm: 0.5,
  hand: 0.62,
  chord: 0.85,
  band: [0.25, 0.6],
  eye: 1,
  peck: { bob: -0.24, pitch: -1.0, neck: [-0.6, -0.55], nod: 0.5 },
}

// C — Arpía: the harpy eagle (harpy-belize.jpg, harpy.jpg): heavier and more upright than A, a big head with a double
// crest fanned up, enormous bare legs with huge talons standing the body higher, short broad round wings (the folded
// tips well short of the tail) and a long tail hanging nearly straight down
const SHAPE_C: Shape = {
  bodyC: [-0.03, 0.68, 0],
  bodyR: [0.3, 0.2, 0.21],
  bodyTilt: 1.15,
  breastC: [0.07, 0.77, 0],
  breastR: [0.18, 0.21, 0.2],
  rumpC: [-0.12, 0.5, 0],
  rumpR: [0.14, 0.13, 0.15],
  rumpTilt: 1.2,
  bellyC: [0.02, 0.57, 0],
  bellyR: [0.16, 0.13, 0.17],
  capeC: [-0.08, 0.88, 0],
  capeR: [0.16, 0.11, 0.19],
  capeTilt: 1.1,
  neck: [
    [0.02, 0.9, 0],
    [0.06, 0.99, 0],
    [0.09, 1.04, 0],
    [0.11, 1.07, 0],
  ],
  neckR: [0.15, 0.115, 0.095, 0.088],
  headC: [0.13, 1.09, 0],
  hs: 1.6,
  beakLen: 0.95,
  beakFlat: 0.72,
  crest: true,
  tailRoot: [-0.19, 0.55, 0],
  tailBaseC: [-0.19, 0.55, 0],
  tailBaseR: [0.1, 0.095, 0.11],
  tailBaseTilt: 1.0,
  feathers: fan(4, -55, 0.5, 0.06, 0.024, 0.034, 0.02, 3),
  tipAt: 0.9,
  tailBars: [
    [0.22, 0.3],
    [0.45, 0.53],
    [0.68, 0.76],
  ],
  hip: [0.03, 0.5],
  hock: [0.0, 0.27],
  ankle: [0.045, 0.04],
  legZ: { hip: 0.11, hock: 0.1, ankle: 0.1 },
  thighR: [0.1, 0.085, 0.062],
  shankR: [0.05, 0.046],
  toes: [
    [0, 0.125],
    [0.55, 0.105],
    [-0.55, 0.105],
    [Math.PI, 0.09],
  ],
  toeR: [0.03, 0.021],
  claw: 0.072,
  cuffY: 0.3,
  wingAt: [-0.24, 0.63],
  wingTilt: 1.15,
  wingRoot: [0.02, 0.9, 0.16],
  arm: 0.4,
  hand: 0.36,
  chord: 1.1,
  band: [0.35, 0.75],
  eye: 1.1,
  peck: { bob: -0.26, pitch: -1.1, neck: [-0.6, -0.3], nod: 0.5 },
}

/** The shapes (and the palettes: the same letters). */
export type AguilaShape = 'A' | 'C'
const SHAPES: Record<AguilaShape, Shape> = { A: SHAPE_A, C: SHAPE_C }
/** The kept variants (the user's picks), a shape then the colours it wears: AA the golden eagle in its own browns, CC
 * the harpy in its alebrije colours. */
export const VARIANTS = ['AA', 'CC'] as const
export type AguilaVariant = (typeof VARIANTS)[number]
export const shapeOf = (v: AguilaVariant) => v[0] as AguilaShape
export const paletteOf = (v: AguilaVariant) => v[1] as AguilaShape

/** The current shape: the builder sets it per bake, the stage per page (the pose functions read it). */
let S: Shape = SHAPE_A
export function setShape(v: AguilaShape) {
  S = SHAPES[v]
}
/** the eye's size for a shape (× the stage's base scale) */
export const eyeSize = (v: AguilaShape) => SHAPES[v].eye

// ── the head frame ──────────────────────────────────────────────────────────
/** águila space → head-local units (origin at the skull's centre), and back */
const toG = (p: V3): V3 => [(p[0] - S.headC[0]) / S.hs, (p[1] - S.headC[1]) / S.hs, (p[2] - S.headC[2]) / S.hs]
const fromG = (g: V3): V3 => [S.headC[0] + g[0] * S.hs, S.headC[1] + g[1] * S.hs, S.headC[2] + g[2] * S.hs]

/** A part drawn in head-local units, moved and scaled into the head. */
function headPart(q: Part): Part {
  const hs = S.hs
  return {
    name: q.name,
    k: q.k * hs,
    bc: fromG(q.bc),
    br: q.br * hs,
    dist: (x, y, z) => q.dist(...toG([x, y, z])) * hs,
    info(x, y, z, out) {
      q.info(...toG([x, y, z]), out)
      out.r *= hs
    },
  }
}

/** the skull: a flat crown, a little nose-down (head-local) */
const SKULL_R: V3 = [0.074, 0.05, 0.058]
/** the bill's root (head-local x): beakLen stretches the bill from here */
const BILL_ROOT = 0.045
/** the lower mandible: a deep short tube ending under the hook (head-local, A's length) */
const LOWER_G: V3[] = [
  [0.04, -0.02, 0],
  [0.064, -0.021, 0],
  [0.083, -0.0205, 0],
  [0.094, -0.0195, 0],
]
const LOWER_R = [0.024, 0.017, 0.012, 0.0075]
/** the upper bill (the culmen): deep at the cere, then curving down hard into the hook over the lower's tip (head.jpg:
 * the bill ≈ 0.45 of the head's length, as deep at the cere as half its length) */
const CULMEN_G: V3[] = [
  [0.038, 0.016, 0],
  [0.062, 0.017, 0],
  [0.084, 0.013, 0],
  [0.101, 0.004, 0],
  [0.113, -0.008, 0],
  [0.118, -0.022, 0],
  [0.114, -0.034, 0],
]
const CULMEN_R = [0.028, 0.023, 0.018, 0.0145, 0.011, 0.0075, 0.0045]
const billX = (x: number) => BILL_ROOT + (x - BILL_ROOT) * S.beakLen
const billPts = (pts: V3[]): V3[] => pts.map((p) => [billX(p[0]), p[1], p[2]])
/** where the horn of the bill starts (head-local x, A's length): the cere's front edge */
const HORN_X = 0.072
/** where the hook's dark tip starts (head-local x, A's length) */
const TIP_X = 0.103
/** the nostril: a small oval pitted into the cere's side (head-local, A's length) */
const NOSTRIL = { x: 0.058, y: 0.011, rx: 0.0085, ry: 0.0062 }

function bodyParts(): Part[] {
  const parts: Part[] = []
  parts.push(ellipsoid('torso', S.bodyC, S.bodyR, 0, tilted(S.bodyTilt)))
  parts.push(ellipsoid('breast', S.breastC, S.breastR, 0.1))
  parts.push(ellipsoid('rump', S.rumpC, S.rumpR, 0.09, tilted(S.rumpTilt)))
  parts.push(ellipsoid('belly', S.bellyC, S.bellyR, 0.08))
  // the back between the shoulders: where the folded wings lie and the neck rises
  parts.push(ellipsoid('cape', S.capeC, S.capeR, 0.1, tilted(S.capeTilt)))
  parts.push(ellipsoid('tailBase', S.tailBaseC, S.tailBaseR, 0.07, tilted(S.tailBaseTilt)))
  parts.push(tube('neck', S.neck, S.neckR, 0.08))
  // the head: the skull (flat on top), the cheeks carrying it into the bill, a heavy brow shelf over each eye (the
  // signature: it shades the eye), the throat
  parts.push(headPart(squashed(ellipsoid('head', [0, 0, 0], SKULL_R, 0.06, tilted(-0.06)), [0, 0.02, 0], [0, 1, 0], 0.92)))
  parts.push(headPart(ellipsoid('head', [0.032, -0.014, 0], [0.044, 0.032, 0.044], 0.03)))
  for (const side of [1, -1]) parts.push(headPart(ellipsoid('brow', [0.036, 0.031, 0.04 * side], [0.05, 0.015, 0.024], 0.02, tilted(-0.18))))
  parts.push(headPart(ellipsoid('throat', [-0.02, -0.036, 0], [0.054, 0.034, 0.044], 0.04)))
  const billMid: V3 = [0.08, -0.004, 0]
  parts.push(headPart(squashed(tube('beak', billPts(LOWER_G), LOWER_R, 0.02), billMid, [0, 0, 1], S.beakFlat)))
  parts.push(headPart(squashed(tube('culmen', billPts(CULMEN_G), CULMEN_R, 0.012), billMid, [0, 0, 1], S.beakFlat)))
  if (S.crest) parts.push(...crestParts())
  return parts
}

/** The harpy's double crest (C): a fan of three broad feathers a side rising from the back of the crown, up and back,
 * the two fans leaning apart. info.t runs along a feather, root (0) to tip (1). */
function crestParts(): Part[] {
  const parts: Part[] = []
  const FEATHERS: [number, number][] = [
    // [angle from straight back (deg, + = up), length] (head-local)
    [38, 0.1],
    [64, 0.125],
    [90, 0.11],
  ]
  for (const side of [1, -1])
    for (const [deg, len] of FEATHERS) {
      const a = (deg * Math.PI) / 180
      const root: V3 = [-0.035, 0.035, 0.018 * side]
      const pts: V3[] = []
      const w: number[] = []
      const nrm: V3[] = []
      const n = 6
      for (let i = 0; i <= n; i++) {
        const u = i / n
        // curving back a little toward the tip
        const b = a - 0.25 * u * u
        pts.push([root[0] - Math.cos(b) * len * u, root[1] + Math.sin(b) * len * u, root[2] + side * 0.03 * u * u])
        w.push(0.016 * lerpTable([[0, 0.7], [0.4, 1], [0.85, 0.85], [1, 0.35]], u))
        nrm.push(norm([0, 0.12 * side, side]))
      }
      parts.push(headPart({ ...ribbon('crest', pts, w, nrm, 0.0055, 0.004), k: 0.012 }))
    }
  return parts
}

/** the neck's axis: from its base to the head's centre */
const neckAxis = () => {
  const n0 = S.neck[0]!
  const d = sub(S.headC, n0)
  const len = Math.hypot(...d)
  return { n0, dir: mul(d, 1 / len), len }
}
/** a point's place along the neck: 0 at its base … 1 at the head's centre */
const alongNeck = (p: V3) => {
  const { n0, dir, len } = neckAxis()
  return dot(sub(p, n0), dir) / len
}

/**
 * A ribbon: a flat feather along a polyline (the gallo's), its flat faces toward ±`normal` (one per point, so it can
 * turn). Per sample a half-width `w`; half-thickness `th`; in section a rounded rectangle. info: `t` along it (0 … 1).
 */
function ribbon(name: string, pts: V3[], w: number[], normal: V3[], th: number, edge = th): Part {
  const segs = pts.slice(0, -1).map((a, i) => {
    const b = pts[i + 1]!
    const ab = sub(b, a)
    const len = Math.hypot(...ab)
    const n = norm(tangent(add(normal[i]!, normal[i + 1]!), norm(ab)))
    return { a, ab, len, l2: len * len || 1, w0: w[i]!, w1: w[i + 1]!, n, mid: add(a, ab, 0.5), rad: len / 2 + Math.max(w[i]!, w[i + 1]!) + th }
  })
  const cum: number[] = [0]
  for (const s of segs) cum.push(cum[cum.length - 1]! + s.len)
  const total = cum[cum.length - 1]! || 1
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  pts.forEach((p, i) => {
    for (let j = 0; j < 3; j++) {
      lo[j] = Math.min(lo[j]!, p[j]! - w[i]! - th)
      hi[j] = Math.max(hi[j]!, p[j]! + w[i]! + th)
    }
  })
  const bc: V3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]
  const br = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2
  let raw = 0
  const seg = (i: number, x: number, y: number, z: number) => {
    const g = segs[i]!
    const px = x - g.a[0]
    const py = y - g.a[1]
    const pz = z - g.a[2]
    raw = (px * g.ab[0] + py * g.ab[1] + pz * g.ab[2]) / g.l2
    const u = raw < 0 ? 0 : raw > 1 ? 1 : raw
    const wa = g.w0 + (g.w1 - g.w0) * u
    const dx = px - g.ab[0] * u
    const dy = py - g.ab[1] * u
    const dz = pz - g.ab[2] * u
    const dn = dx * g.n[0] + dy * g.n[1] + dz * g.n[2]
    const q = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - dn * dn))
    const qx = q - Math.max(wa, edge + 0.002) + edge
    const qy = Math.abs(dn) - th + edge
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - edge
  }
  const near = (i: number, x: number, y: number, z: number, m: number) => {
    const g = segs[i]!
    const r = m + g.rad
    return r > 0 && dist3(x, y, z, g.mid) < r
  }
  return {
    name,
    k: 0,
    bc,
    br,
    dist(x, y, z) {
      let m = Infinity
      for (let i = 0; i < segs.length; i++) if (m === Infinity || near(i, x, y, z, m)) m = Math.min(m, seg(i, x, y, z))
      return m
    },
    info(x, y, z, out) {
      let m = Infinity
      for (let i = 0; i < segs.length; i++) {
        if (m !== Infinity && !near(i, x, y, z, m)) continue
        const d = seg(i, x, y, z)
        if (d < m) {
          m = d
          out.t = Math.min(1, Math.max(0, (cum[i]! + raw * segs[i]!.len) / total))
        }
      }
      out.a = 0
      out.r = m
    },
  }
}

/** points along a feather in the side plane (x, y), root to tip, and its heading there (rad, 0 = straight back, + = up) */
function featherPath(s: Feather, n: number): { pts: [number, number][]; heading: number[] } {
  let x = S.tailRoot[0] + s.off[0]
  let y = S.tailRoot[1] + s.off[1]
  const pts: [number, number][] = [[x, y]]
  const heading: number[] = [(s.a0 * Math.PI) / 180]
  for (let i = 1; i <= n; i++) {
    const a = ((s.a0 - s.turn * smooth(0.4, 1, (i - 0.5) / n)) * Math.PI) / 180
    x -= (Math.cos(a) * s.len) / n
    y += (Math.sin(a) * s.len) / n
    pts.push([x, y])
    heading.push(a)
  }
  return { pts, heading }
}
/** a feather's half-width along it (× its widest): broad all along, a SQUARE tip (a vulture's tail is short and square) */
const FEATHER_W: [number, number][] = [
  [0, 0.6],
  [0.15, 0.92],
  [0.6, 1],
  [0.92, 1],
  [1, 0.85],
]
const FEATHER_TH = 0.012
const FEATHER_EDGE = 0.006
/** how far each feather's flat faces turn from facing sideways to facing up (rad): a roof-shaped tent, steep enough
 * that a feather's width shows from the side (nearly flat, the tail read as a thin stick there) */
const FEATHER_LEAN: [number, number] = [1.0, 1.12]
const PLUME_K = 0.006
const SEAM = { dark: 0.4, reach: 0.024 }

/** The tail: every feather, both sides, blended a little into one fan, blended onto the rump. info: `t` along the
 * nearest feather, `a` its index. */
function plumePart(): Part & { seam: (p: V3) => number } {
  const locks: { part: Part; i: number; side: number }[] = []
  S.feathers.forEach((s, i) => {
    const { pts: flat, heading } = featherPath(s, 12)
    const n = flat.length - 1
    const w = flat.map((_, j) => s.w * lerpTable(FEATHER_W, j / n))
    for (const side of [1, -1]) {
      const pts = flat.map(([x, y], j) => [x, y - 0.004 * i, side * (s.z + s.spread * (j / n) ** 1.5)] as V3)
      const normals = heading.map((a, j): V3 => {
        const l = FEATHER_LEAN[0] + (FEATHER_LEAN[1] - FEATHER_LEAN[0]) * smooth(0.25, 1, j / n)
        return [Math.sin(a) * Math.sin(l), Math.cos(a) * Math.sin(l), side * Math.cos(l)]
      })
      locks.push({ part: ribbon(`feather${i}`, pts, w, normals, FEATHER_TH, FEATHER_EDGE), i, side })
    }
  })
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const { part: q } of locks)
    for (let j = 0; j < 3; j++) {
      lo[j] = Math.min(lo[j]!, q.bc[j]! - q.br)
      hi[j] = Math.max(hi[j]!, q.bc[j]! + q.br)
    }
  const bc: V3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]
  const br = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2
  return {
    name: 'tail',
    k: 0.035,
    bc,
    br,
    dist(x, y, z) {
      let d = 1e9
      for (const { part: q } of locks) {
        if (dist3(x, y, z, q.bc) - q.br > d + PLUME_K) continue
        d = smin(d, q.dist(x, y, z), PLUME_K)
      }
      return d
    },
    info(x, y, z, out) {
      let bd = Infinity
      let best = locks[0]!
      for (const l of locks) {
        if (dist3(x, y, z, l.part.bc) - l.part.br > bd) continue
        const d = l.part.dist(x, y, z)
        if (d < bd) {
          bd = d
          best = l
        }
      }
      best.part.info(x, y, z, out)
      out.a = best.i
    },
    /** darker along the edge of every feather lying over the one a point is on: a soft seam between the feathers */
    seam(p) {
      let bd = Infinity
      let best = locks[0]!
      for (const l of locks) {
        const d = l.part.dist(...p)
        if (d < bd) {
          bd = d
          best = l
        }
      }
      let lit = 1
      for (const l of locks) {
        if (l.side !== best.side || l.i >= best.i) continue
        if (dist3(...p, l.part.bc) - l.part.br > SEAM.reach) continue
        lit = Math.min(lit, smooth(0.002, SEAM.reach, l.part.dist(...p)))
      }
      return 1 - SEAM.dark * (1 - lit)
    },
  }
}

/** leg sub-parts (PartInfo.a of a leg) */
const LEG_SUB = { thigh: 0, shank: 1, toe: 2, horn: 3, knob: 4 } as const

/** One leg (side +1 = left): the feathered trousers down and back to the hock, the shank down to the ankle (booted
 * with feathers on A, bare and thick on C, with a knob at the hock), four strong toes flat on the ground, each
 * with a long talon hooked down to the ground. Soles cut flat on y = 0. */
function legPart(side: 1 | -1): Part {
  const z = S.legZ.ankle * side
  const hip: V3 = [S.hip[0], S.hip[1], S.legZ.hip * side]
  const hock: V3 = [S.hock[0], S.hock[1], S.legZ.hock * side]
  const ankle: V3 = [S.ankle[0], S.ankle[1], z]
  const pieces: { part: Part; sub: number; k: number }[] = [
    { part: tube('thigh', [hip, add(hip, sub(hock, hip), 0.45), add(hock, sub(hock, hip), 0.1)], S.thighR, 0), sub: LEG_SUB.thigh, k: 0 },
    { part: tube('shank', [add(hock, [0.004, 0.01, 0]), add(ankle, [0, 0.008, 0])], S.shankR, 0), sub: LEG_SUB.shank, k: 0.024 },
    { part: ellipsoid('knob', add(hock, [0.006, -0.01, 0]), [S.shankR[0] * 1.1, S.shankR[0] * 1.15, S.shankR[0] * 1.05], 0), sub: LEG_SUB.knob, k: 0.014 },
  ]
  const fy = S.toeR[0] * 1.05
  const ty = S.toeR[1] * 0.95
  const foot: V3 = [S.ankle[0], fy, z]
  for (const [a, len] of S.toes) {
    const d: V3 = [Math.cos(a), 0, Math.sin(a) * side]
    const back = a > 3
    const from: V3 = back ? [foot[0] - 0.01, fy * 0.8, z] : foot
    const tip: V3 = [foot[0] + d[0] * len, ty, z + d[2] * len]
    pieces.push({ part: tube('toe', [from, add(from, sub(tip, from), 0.5), tip], back ? [S.toeR[0] * 0.9, S.toeR[0] * 0.8, S.toeR[1] * 0.9] : [S.toeR[0], S.toeR[0] * 0.85, S.toeR[1]], 0), sub: LEG_SUB.toe, k: 0.014 })
    // the talon: out of the toe's tip, arching forward and hooking down to the ground
    const c = S.claw * (back ? 1.1 : 1)
    const claw: V3[] = [add(tip, d, 0.004), add(add(tip, d, c * 0.5), [0, ty * 0.25, 0]), add(add(tip, d, c * 0.85), [0, -ty * 0.45, 0]), add(add(tip, d, c * 0.95), [0, -ty * 0.85, 0])]
    pieces.push({ part: tube('claw', claw, [S.toeR[1] * 0.72, S.toeR[1] * 0.55, S.toeR[1] * 0.35, 0.0025], 0), sub: LEG_SUB.horn, k: 0.006 })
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

const LEG_UNION_K = 0.008
const LEG_K = 0.045

/** The whole field: the body's parts blended in order, the legs unioned with each other, then onto the body. */
function aguilaField(parts: Part[], legs: Part[]): Field {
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
export const REGIONS = [
  'body',
  'breast',
  'band',
  'nape',
  'crown',
  'face',
  'cere',
  'bill',
  'wing',
  'covert',
  'flight',
  'dot',
  'dot2',
  'tail',
  'tailBar',
  'tailTip',
  'trouser',
  'foot',
  'horn',
] as const
export type Region = (typeof REGIONS)[number]

/** A palette's colours. */
export interface AguilaColours {
  colors: Record<Region, Rgb>
  /** the bill's horn and its hook's tip (ink) */
  horn: Rgb
  tip: Rgb
  /** the page's background */
  bg: string
  /** the eye's iris, and the eyeball round it */
  iris: string
  ball: string
}

/** A — the golden eagle's own colours (head.jpg, flying.jpg): dark brown, a golden crown and nape, a paler tawny bar
 * across the wing's coverts, darker flight feathers, a dark tail with faint grey bars, lighter tawny trousers, a yellow
 * cere and feet, a grey horn bill darkening to the hook, black talons. */
const REAL: AguilaColours = {
  colors: {
    body: [0x4a, 0x31, 0x22],
    breast: [0x52, 0x37, 0x26],
    band: [0x52, 0x37, 0x26],
    nape: [0xd0, 0x98, 0x3a],
    crown: [0xbf, 0x86, 0x34],
    face: [0x5a, 0x3d, 0x29],
    cere: [0xf2, 0xc6, 0x3c],
    bill: [0x8f, 0x92, 0x98],
    wing: [0x50, 0x36, 0x25],
    covert: [0xa8, 0x7a, 0x4a],
    flight: [0x33, 0x24, 0x1a],
    dot: [0x50, 0x36, 0x25],
    dot2: [0x50, 0x36, 0x25],
    tail: [0x3c, 0x2a, 0x20],
    tailBar: [0x7a, 0x70, 0x68],
    tailTip: [0x2c, 0x1f, 0x18],
    trouser: [0x9c, 0x72, 0x46],
    foot: [0xf2, 0xc6, 0x3c],
    horn: [0x1e, 0x1a, 0x1a],
  },
  horn: [0xd9, 0xc4, 0x84],
  tip: [0x2a, 0x26, 0x28],
  bg: '#f4ece0',
  iris: '#a2601e',
  ball: '#2a1c12',
}

/** C — an alebrije harpy: a slate-blue back, a pale belly crossed by a fuchsia chest band, a marigold crest, turquoise
 * and coral dots on the wings, turquoise tail bars, a dark bill and talons. */
const ALEBRIJE: AguilaColours = {
  colors: {
    body: [0x44, 0x58, 0x7e],
    breast: [0xe9, 0xe5, 0xf1],
    band: [0xe0, 0x2f, 0x7c],
    nape: [0x6c, 0x81, 0xaa],
    crown: [0xf5, 0xa6, 0x23],
    face: [0xbd, 0xc6, 0xdc],
    cere: [0xf5, 0xc2, 0x42],
    bill: [0x3a, 0x3f, 0x52],
    wing: [0x4a, 0x5e, 0x88],
    covert: [0x5a, 0x70, 0x9c],
    flight: [0x2f, 0x3d, 0x5e],
    dot: [0x2e, 0xc4, 0xb6],
    dot2: [0xff, 0x7a, 0x5c],
    tail: [0x3a, 0x4a, 0x6c],
    tailBar: [0x2e, 0xc4, 0xb6],
    tailTip: [0xf5, 0xa6, 0x23],
    trouser: [0xe9, 0xe5, 0xf1],
    foot: [0xf5, 0xc2, 0x42],
    horn: [0x1c, 0x1c, 0x26],
  },
  horn: [0x3a, 0x3f, 0x52],
  tip: [0x1c, 0x1c, 0x26],
  bg: '#eef3fb',
  iris: '#7a4a1c',
  ball: '#1e1a22',
}

export const PALETTES: Record<AguilaShape, AguilaColours> = { A: REAL, C: ALEBRIJE }
/** no paper on the bill's horn and the talons (the cere, the bare shanks and the toes are papered: the avestruz's
 * lesson) */
export const BARE_REGIONS: Region[] = ['bill', 'horn']
export const aguilaPaper = (palette: AguilaShape): Paper => ({ colors: REGIONS.map((r) => PALETTES[palette].colors[r]), tileW: TILE_W, tileH: TILE_H, vox: VOX })

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

interface PaintCtx {
  eyes: V3[]
  /** the bill's parts: the skin round its root is the cere's yellow (head.jpg: it runs back to the gape's corner) */
  bill: Part[]
}

/** where the bill's horn starts (head-local): a line round the bill at the cere's front, further back below */
const beakX = (g: V3) => billX(HORN_X) - 0.25 * Math.min(0, g[1] - NOSTRIL.y) * S.beakLen
/** the face (head-local): in front of a line slanting down and forward behind the eye */
const isFace = (l: V3) => l[0] > -0.03 + 0.5 * l[1]

/** the lighter breast's line under the body (y, on a tile row's edge) */
const bellyLine = () => Math.round((S.bellyC[1] + 0.02) / TILE_H) * TILE_H

/**
 * Band layout. `jit` is ±half a tile per region cell, so band edges step. The legs by sub-part and the trousers' cuff
 * (a tile row's edge); the bill by its cere line; the tail along each feather's own length (bars and the tip); the
 * crown over the brow and the golden nape down the back of the head and neck; the breast and its band in the breast's
 * own frame.
 */
function regionOf(name: string, info: PartInfo, jit: number, p: V3, ctx: PaintCtx): Region {
  if (name === 'legL' || name === 'legR') {
    if (info.a === LEG_SUB.horn) return 'horn'
    if (info.a === LEG_SUB.toe) return 'foot'
    return p[1] <= S.cuffY ? 'foot' : 'trouser'
  }
  if (name === 'beak' || name === 'culmen') {
    const g = toG(p)
    if (g[0] > beakX(g) + 0.03) return 'bill'
    // the culmen's root blended into the forehead takes the crown's colour, not the cere's
    return g[1] > 0.024 ? 'crown' : 'cere'
  }
  if (name === 'crest') return 'crown'
  if (name === 'tail') {
    if (info.t >= S.tipAt) return 'tailTip'
    return S.tailBars.some(([a, b]) => info.t >= a && info.t < b) ? 'tailBar' : 'tail'
  }
  const g = toG(p)
  const along = alongNeck(p)
  if (name === 'head' || name === 'brow' || name === 'throat') {
    const nearEye = ctx.eyes.some((c) => Math.hypot(...sub(p, c)) < 0.026 * S.hs)
    if (nearEye) return 'face'
    if (g[0] > 0.028 && g[1] < 0.014 && ctx.bill.some((q) => q.dist(...p) < 0.009 * S.hs)) return 'cere'
    // the crown: over the brow and the top of the skull, in front of the nape
    if (g[1] + jit * 0.3 > 0.026 - 0.25 * g[0] && g[0] > -0.04) return 'crown'
    if (isFace(g)) return 'face'
    return g[1] < -0.03 ? 'body' : 'nape'
  }
  if (name === 'neck') {
    // the golden hackles: the back half of the neck's upper part, down to the shoulders
    const { dir } = neckAxis()
    const back = -dot(sub(p, add(S.neck[0]!, dir, along * neckAxis().len)), [dir[1], -dir[0], 0])
    if (along + (jit * 0.6) / neckAxis().len > 0.35 && back > -0.02) return 'nape'
    if (isFace(g) && along > 0.7) return 'face'
    // the front of the neck's base: the breast's (and its band's) where the breast reaches up to it
    if (back < -0.03 && along < 0.55) {
      const br = sub(p, S.breastC)
      const h = (br[1] + jit * 0.5) / S.breastR[1]
      return h > S.band[0] && h < S.band[1] ? 'band' : 'breast'
    }
    return 'body'
  }
  if (name === 'tailBase') return p[1] > S.tailRoot[1] ? 'tail' : 'body'
  // the breast: an oval low on the front in the breast's own frame, run smoothly into a strip under the belly; its band
  // a stripe across the oval at the breast's own height
  const br = sub(p, S.breastC)
  const R = S.breastR
  const oval = Math.hypot(br[0] / R[0] - 0.45, (br[1] / R[1] + 0.1) * 0.7, br[2] / R[2] / 1.35) - 0.95
  const shell = name === 'torso' || name === 'breast' || name === 'rump' || name === 'belly'
  const under = (p[1] - bellyLine()) / R[1]
  const inBreast = (shell ? smin(oval, under, 0.45) : oval) < 0
  if (!inBreast) return 'body'
  const h = (br[1] + jit * 0.5) / R[1]
  return h > S.band[0] && h < S.band[1] && br[0] > -0.02 ? 'band' : 'breast'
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
/** root · body (pivoting at the hips) · two neck bones · head · jaw · two wing bones (unused: the wings are hinged
 * pieces) · tail · thigh, shank and foot per leg */
export const BONES = ['root', 'body', 'neck1', 'neck2', 'head', 'jaw', 'wingL', 'wingR', 'tail', 'thighL', 'thighR', 'shankL', 'shankR', 'footL', 'footR'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 3, 4, 1, 1, 1, 1, 1, 9, 10, 11, 12]
export const BODY_BONE = 1
export const NECK1_BONE = 2
export const NECK2_BONE = 3
export const HEAD_BONE = 4
export const JAW_BONE = 5
export const TAIL_BONE = 8

/** the jaw's hinge (head-local): just behind and below the gape's corners, so the lower mandible swings down as a V */
const JAW_HINGE: V3 = [0.012, -0.022, 0]

/** the rig's pivots (rest-pose aguila space) for the current shape */
function rigOf() {
  const s = S
  const n = s.neck
  const neck1: V3 = [n[0]![0] + 0.03, n[0]![1] + 0.05, 0]
  const neck2: V3 = [(n[1]![0] + n[2]![0]) / 2, (n[1]![1] + n[2]![1]) / 2, 0]
  const head = fromG([-0.05, -0.02, 0])
  const jaw = fromG(JAW_HINGE)
  const shoulder: V3 = [s.wingRoot[0], s.wingRoot[1] - 0.01, s.wingRoot[2] + 0.03]
  const tail: V3 = [s.tailRoot[0] + 0.04, s.tailRoot[1], 0]
  const pivots: V3[] = [
    [0, 0, 0],
    [s.hip[0], s.hip[1], 0],
    neck1,
    neck2,
    head,
    jaw,
    shoulder,
    [shoulder[0], shoulder[1], -shoulder[2]],
    tail,
    [s.hip[0], s.hip[1], s.legZ.hip],
    [s.hip[0], s.hip[1], -s.legZ.hip],
    [s.hock[0], s.hock[1], s.legZ.hock],
    [s.hock[0], s.hock[1], -s.legZ.hock],
    [s.ankle[0], s.ankle[1], s.legZ.ankle],
    [s.ankle[0], s.ankle[1], -s.legZ.ankle],
  ]
  return { pivots, neck1, neck2, head }
}
/** each bone's pivot (BONES order) for a shape */
export const bonePivots = (v: AguilaShape): V3[] => {
  const keep = S
  S = SHAPES[v]
  const p = rigOf().pivots
  S = keep
  return p
}

/** skinning groups: parts that move together */
const GROUP_OF: Record<string, number> = {
  torso: 0,
  breast: 0,
  rump: 0,
  belly: 0,
  cape: 0,
  tailBase: 0,
  neck: 1,
  crest: 2,
  head: 2,
  brow: 2,
  throat: 2,
  beak: 2,
  culmen: 2,
  tail: 5,
  legL: 6,
  legR: 7,
}
const GROUPS = 8
const SKIN_TAU = 0.03

/** Bone weights (all 15) for a rest-pose point; `jawShare` is how much of the head's weight the jaw takes there,
 * unless the vertex's own share `jaw` is given (not NaN). */
function skinner(parts: Part[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const { neck2 } = rigOf()
  const neckDir = norm(sub(S.neck[2]!, S.neck[1]!))
  return (p: V3, jaw: number): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (dist3(...p, q.bc) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    if (d[6]! < d[7]!) d[7] = Infinity
    else d[6] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    w[1] = e[0]! / sum
    // the neck's two bones blended softly over its middle, so a deep bend never kinks
    const n2 = smooth(-0.07, 0.07, dot(sub(p, neck2), neckDir))
    w[2] = (e[1]! / sum) * (1 - n2)
    w[3] = (e[1]! / sum) * n2
    const head = e[2]! / sum
    const j = head > 1e-4 ? (Number.isNaN(jaw) ? jawShare(p) : jaw) : 0
    w[4] = head * (1 - j)
    w[5] = head * j
    w[8] = e[5]! / sum
    for (let s = 0; s < 2; s++) {
      const lw = e[6 + s]! / sum
      if (lw < 1e-6) continue
      const shank = smooth(S.hock[1] + 0.03, S.hock[1] - 0.02, p[1])
      const foot = smooth(S.ankle[1] + 0.02, S.ankle[1] - 0.012, p[1])
      w[9 + s] = lw * (1 - shank)
      w[11 + s] = lw * (shank - foot)
      w[13 + s] = lw * foot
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
/** The bill's parting (head-local): the level plane y = y0 from the gape's corners (`back`) forward to `hook`, then
 * straight down the back of the hook (x = hook): the lower mandible is what lies below y0 and behind the hook, so the
 * hook stays whole on the upper bill (see splitBeak). Lengths along the bill at A's; billX stretches them. */
const SLIT_G = { y0: -0.014, back: 0.03, hook: 0.105 }
/** the parting in aguila space (for the current shape) */
const slit = () => ({ y0: fromG([0, SLIT_G.y0, 0])[1], back: fromG([SLIT_G.back, 0, 0])[0], hook: fromG([billX(SLIT_G.hook), 0, 0])[0] })
/** + = on the lower mandible's side of the parting (below y0 and behind the hook) */
const lowerSide = (sl: ReturnType<typeof slit>, x: number, y: number) => Math.min(sl.y0 - y, sl.hook - x)
const MOUTH_DARK = -0.004
/** The face's ink: the bill's horn from the cere's line (and the gape's lips along its line, in the horn's colour),
 * the hook's dark tip, then the mouth's dark (its inside and the gape's line). The tip's band sits just above the
 * mouth's, so round the gape's line it shows only as a hairline ring in the black. */
const TIP_INK = 0.0034
/** the hook's dark tip's ink: inside the tip's band */
const TIP_AT = 0.0031
/** the horn's ink never goes below this (clear of the tip's band) */
const HORN_MIN = 0.0076
/** the ink on the caps of the hook's cut: the hook's dark tip */
const CAP_INK = TIP_AT
export const aguilaInk = (palette: AguilaShape): Ink => [
  { below: 0.012, color: PALETTES[palette].horn },
  { below: TIP_INK, color: PALETTES[palette].tip },
  { below: 0.0028, color: [0x2a, 0x12, 0x18] },
]
const BEAK_LINE_W = 0.0028 - 0.0016
const BEAK_INK_SLOPE = 3

/** The bill's outline in its parting plane (on the plain field `f`): per x from the gape's corners to the hook, the
 * half-width there; down the hook's back (x = hook), per y the half-width there, and the lowest y. */
function beakOutline(f: Field): { side: [number, number][]; hookSide: [number, number][]; tipX: number } {
  const sl = slit()
  const edgeZ = (x: number, y: number) => {
    let z = 0.06 * S.hs
    while (z > 0 && f(x, y, z) > 0) z -= 0.0005
    return z
  }
  const side: [number, number][] = []
  for (let x = sl.back; x < sl.hook; x += 0.004 * S.hs) {
    const z = edgeZ(x, sl.y0)
    if (z > 0) side.push([x, z])
  }
  const hookSide: [number, number][] = []
  for (let y = sl.y0; y > sl.y0 - 0.03 * S.hs; y -= 0.002 * S.hs) {
    const z = edgeZ(sl.hook - 0.0005, y)
    if (z <= 0) break
    hookSide.push([y, z])
  }
  return { side, hookSide, tipX: sl.hook }
}

/** Eyes on the plain field `f`; `carve` cuts the sockets and the nostril slot, `inkAt` / `lineAt` colour the bill's
 * horn and its gape's line, `nostrilShade` darkens the slot's walls. */
function face(f: Field, eyeScale: number, beak: Part[]) {
  const E = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, fromG([0.03, 0.004, 0]), [0.42, 0.04, 0.9 * side])
    return { p: add(p, n, -EYE_SINK * E), n, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * E), r: 0.078 * E }))
  const sl = slit()
  /** the jaw's share of the head's weight: all of it below the parting from the gape's corners to the hook, a ramp
   * behind the corners */
  const jawShare = (p: V3) => {
    const g = toG(p)
    if (Math.abs(g[2]) > 0.06 || g[1] > 0.02 || g[1] < -0.07) return 0
    const below = p[0] >= sl.back ? (lowerSide(sl, p[0], p[1]) > 0 ? 1 : 0) : smooth(-0.004, 0.004, SLIT_G.y0 - g[1])
    return below * smooth(SLIT_G.back - 0.04, SLIT_G.back, g[0])
  }
  const ns = { c: fromG([billX(NOSTRIL.x), NOSTRIL.y, 0]), rx: NOSTRIL.rx * S.hs * Math.max(0.8, S.beakLen), ry: NOSTRIL.ry * S.hs, zMax: 0.05 * S.hs, zIn: 0.011 * S.hs }
  /** the nostril slot's distance (an ellipse in x, y, run through the bill along z) */
  const slotD = (x: number, y: number) => (Math.hypot((x - ns.c[0]) / ns.rx, (y - ns.c[1]) / ns.ry) - 1) * Math.min(ns.rx, ns.ry)
  const near = (q: Part, p: V3, m: number) => dist3(...p, q.bc) - q.br < m
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      let d = base(x, y, z)
      for (const s of sockets) d = -smin(-d, dist3(x, y, z, s.c) - s.r, 0.02)
      // a pit in each side of the cere, not a hole right through (an eagle's nostrils are not perforate)
      if (Math.abs(z) > ns.zIn && Math.abs(z) < ns.zMax && Math.abs(x - ns.c[0]) < ns.rx * 2 && Math.abs(y - ns.c[1]) < ns.ry * 3) d = -smin(-d, Math.max(slotD(x, y), ns.zIn - Math.abs(z)), 0.003)
      return d
    }
  const beakInk = (p: V3) => {
    let d = 1
    for (const b of beak) if (near(b, p, 0.04)) d = Math.min(d, b.dist(...p))
    if (d > 0.03) return 1
    const g = toG(p)
    const out = Math.max((beakX(g) - g[0]) * S.hs, d - 0.012)
    const horn = 0.012 + Math.min(0.05, Math.max(-0.0075, BEAK_INK_SLOPE * out))
    // the hook's tip: below TIP_INK in front of a line slanting back down the hook
    const tip = TIP_AT + Math.min(0.006, Math.max(0, BEAK_INK_SLOPE * (billX(TIP_X) - 0.3 * (g[1] - 0.004) - g[0]) * S.hs))
    return out < 0 ? Math.min(Math.max(HORN_MIN, horn), tip) : horn
  }
  const { side, hookSide } = beakOutline(f)
  const line: V3[] = [
    ...side.map(([x, z]): V3 => [x, sl.y0, z]),
    ...hookSide.map(([y, z]): V3 => [sl.hook, y, z]),
    ...[...hookSide].reverse().map(([y, z]): V3 => [sl.hook, y, -z]),
    ...[...side].reverse().map(([x, z]): V3 => [x, sl.y0, -z]),
  ]
  const lineC: V3 = [(sl.back + sl.hook) / 2, sl.y0, 0]
  const lineR = (sl.hook - sl.back) / 2 + 0.06 * S.hs
  const lineAt = (p: V3): [number, number, number, number] => {
    if (dist3(...p, lineC) > lineR) return [0.1, 0, 0, 0]
    let best: [number, number, number, number] = [0.1, 0, 0, 0]
    let bd = Infinity
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i]!
      const ab = sub(line[i + 1]!, a)
      const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
      const off = sub(add(a, ab, k), p)
      const dd = dot(off, off)
      if (dd >= bd) continue
      bd = dd
      const fade = smooth(sl.back + 0.012 * S.hs, sl.back, a[0] + ab[0] * k)
      best = [off[0], off[1], off[2], BEAK_LINE_W + 0.006 * fade]
    }
    return best
  }
  /** the slot's walls in shadow (a hole right through: dark inside, its rim lit) */
  const nostrilShade = (p: V3) => (Math.abs(p[2]) > ns.zMax || Math.abs(p[2]) < ns.zIn - 0.002 ? 1 : 0.3 + 0.7 * smooth(0.0005, 0.0045, slotD(p[0], p[1])))
  return { eyes, carve, inkAt: beakInk, lineAt, jawShare, nostrilShade, slotD }
}

/** Cuts the mesh along the bill's parting (level along the gape, then down the hook's back): every bill triangle
 * crossing it is split there, each cut edge's new vertex doubled (+1 the upper copy, −1 the lower, 0 elsewhere). */
function splitBeak(geo: THREE.BufferGeometry): { geo: THREE.BufferGeometry; cut: Int8Array } {
  const sl = slit()
  const pos = Array.from(geo.attributes.position!.array as Float32Array)
  const nrm = Array.from(geo.attributes.normal!.array as Float32Array)
  const index = Array.from(geo.index!.array)
  const cut: number[] = new Array(pos.length / 3).fill(0)
  const sideOf = (v: number) => lowerSide(sl, pos[v * 3]!, pos[v * 3 + 1]!)
  const up = (v: number) => sideOf(v) <= 0
  const zMax = 0.06 * S.hs
  const inBeak = (a: number, b: number, c: number) => {
    const cx = (pos[a * 3]! + pos[b * 3]! + pos[c * 3]!) / 3
    const cy = (pos[a * 3 + 1]! + pos[b * 3 + 1]! + pos[c * 3 + 1]!) / 3
    const cz = (pos[a * 3 + 2]! + pos[b * 3 + 2]! + pos[c * 3 + 2]!) / 3
    return cx >= sl.back && cx < sl.hook + 0.015 * S.hs && Math.abs(cz) < zMax && cy > sl.y0 - 0.05 * S.hs && cy < sl.y0 + 0.02 * S.hs
  }
  const made = new Map<string, [number, number]>()
  const crossing = (a: number, b: number): [number, number] => {
    const key = a < b ? `${a},${b}` : `${b},${a}`
    const had = made.get(key)
    if (had) return had
    // the parting's crossing on the edge, by bisection (the side function is piecewise linear along it)
    const P = (t: number, j: number) => pos[a * 3 + j]! + (pos[b * 3 + j]! - pos[a * 3 + j]!) * t
    const sa = sideOf(a) > 0
    let lo = 0
    let hi = 1
    for (let k = 0; k < 24; k++) {
      const m = (lo + hi) / 2
      if (lowerSide(sl, P(m, 0), P(m, 1)) > 0 === sa) lo = m
      else hi = m
    }
    const t = (lo + hi) / 2
    const p = [0, 1, 2].map((j) => P(t, j))
    const n = norm([0, 1, 2].map((j) => nrm[a * 3 + j]! + (nrm[b * 3 + j]! - nrm[a * 3 + j]!) * t) as V3)
    const pair: [number, number] = [pos.length / 3, pos.length / 3 + 1]
    for (const side of [1, -1]) {
      pos.push(p[0]!, p[1]!, p[2]!)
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
  ink: number[]
}

/**
 * The mouth's inside (the gallo's), hidden in the closed bill: the roof (on the head) and the floor (on the jaw) on the
 * level cut, a dark sheet in the bill's middle plane whose rows fan from the head to the jaw, a wall across the back of
 * the mouth; and the two caps of the cut down the hook's back (the hook's on the head, the lower tip's on the jaw), in
 * the bill's colour.
 */
const MOUTH_SHEET = { x0: 0.03, half: 0.004, cols: 18, rows: 11, gap: 0.0006, notch: 0.45 }
function mouthParts(side: [number, number][], hookSide: [number, number][], tipX: number): MouthPiece {
  const sl = slit()
  const m: MouthPiece = { pos: [], nrm: [], idx: [], jaw: [], ink: [] }
  let inkNow = MOUTH_DARK
  const vert = (p: V3, n: V3, jaw: number) => {
    m.pos.push(...p)
    m.nrm.push(...n)
    m.jaw.push(jaw)
    m.ink.push(inkNow)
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
  const outline: [number, number][] = [...side, [tipX - 0.0015, side[side.length - 1]![1] * 0.8]]
  for (const [n, jaw] of [
    [[0, -1, 0], 0],
    [[0, 1, 0], 1],
  ] as [V3, number][])
    grid(3, outline.length, (r, c) => [outline[c]![0], sl.y0, outline[c]![1] * 0.94 * (1 - r)], n, () => jaw)
  const { cols, rows, notch } = MOUTH_SHEET
  const x0 = fromG([MOUTH_SHEET.x0, 0, 0])[0]
  const half0 = MOUTH_SHEET.half * S.hs
  const x1 = tipX - 0.004
  const xMid = x0 + notch * (x1 - x0)
  for (const s of [1, -1])
    grid(
      rows,
      cols,
      (r, c) => {
        const v = Math.abs(1 - (2 * r) / (rows - 1))
        const xEnd = xMid + (x1 - xMid) * v ** 1.6
        const x = x0 + ((xEnd - x0) * c) / (cols - 1)
        const half = half0 * Math.min(1, (x1 + 0.002 - x) / 0.02)
        return [x, sl.y0 + half * (1 - (2 * r) / (rows - 1)), s * MOUTH_SHEET.gap]
      },
      [0, 0, s],
      (r) => r / (rows - 1),
    )
  const zb = side[0]![1] * 0.94
  grid(rows, 9, (r, c) => [sl.back + 0.002, sl.y0 + half0 * (1 - (2 * r) / (rows - 1)), zb * (c / 4 - 1)], [1, 0, 0], (r) => r / (rows - 1))
  // the hook's cut: a cap facing back on the hook (head), one facing forward on the lower tip (jaw)
  if (hookSide.length > 1) {
    inkNow = CAP_INK
    for (const [n, jaw, dx] of [
      [[-1, 0, 0], 0, 0.0004],
      [[1, 0, 0], 1, -0.0004],
    ] as [V3, number, number][])
      grid(hookSide.length, 5, (r, c) => [tipX + dx, hookSide[r]![0], hookSide[r]![1] * 0.94 * (c / 2 - 1)], n, () => jaw)
  }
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
/** the share of sampled flaps kept, per bone (BONES order): a sparse fringe on the nape hackles, the trousers and the
 * tail */
const FLAP_KEEP = [0, 0, 0.3, 0.3, 0.25, 0, 0, 0, 0.3, 0.3, 0.3, 0.25, 0.25, 0, 0]

/** Silhouette flaps: only on the golden nape's hackles, the leg trousers and the tail; never on the face, the crown,
 * the bill, the body, the bare skin or the toes. */
function bodyFlaps(body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[], colours: AguilaColours): Flap[][] {
  const { dir } = neckAxis()
  const down = mul(dir, -1)
  const a = ((S.feathers[0]!.a0 - 4) * Math.PI) / 180
  const tailDown: V3 = [-Math.cos(a), Math.sin(a), 0]
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => dist3(...p, a.p) < a.r)) return null
      const r = regionAt(tiles, p)
      const b = dominant(weights(p))
      const ok = r === 'nape' || r === 'trouser' || (b === TAIL_BONE && (r === 'tail' || r === 'tailBar' || r === 'tailTip'))
      if (!ok) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? colours.colors[r] : null
    },
    (p) => {
      const b = dominant(weights(p))
      return b === TAIL_BONE ? tailDown : b >= 9 ? [0, -1, 0] : down
    },
    29,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    // only where one bone holds the skin (riding it rigidly, a flap on shared skin floats off as the neck bends)
    const w = weights(f.p)
    const b = dominant(w)
    if (w[b]! < 0.95) continue
    if (f.n[1] > 0.6) {
      f.scale *= 0.7
      f.lift *= 0.5
    }
    out[b]!.push(f)
  }
  return out
}

// ── wings ───────────────────────────────────────────────────────────────────
/**
 * Each wing is two rigid pieces meshed on their own and hinged (the gallo's): the arm (the coverts and secondaries,
 * long on the flank) and the hand (the primaries, fingered at the tip). Both drawn in the wing's own frame, open: span
 * along +z from the arm's root, the leading edge toward +x, the upper face toward +y.
 */
/** the current shape's arm and hand spans (see setShape), and a shape's arm span for the stage */
const armSpan = () => S.arm
const handSpan = () => S.hand
export const wingArm = (v: AguilaShape) => SHAPES[v].arm
const HAND_TUCK = 0.08
const WING_TH = 0.011
const WING_RIM = 0.008
const WING_H = 0.006
const WING_SIMPLIFY: SimplifySettings = { error: 0.003, weights: { normal: 2 } }
const X_AXIS = new THREE.Vector3(1, 0, 0)
const Y_AXIS = new THREE.Vector3(0, 1, 0)
const Z_AXIS = new THREE.Vector3(0, 0, 1)
/** the folded wing's turn for a shape: its span along the back, sloping up from the root to the wrist at the shoulder
 * (wingTilt), its leading edge along the back line */
export const wingFoldQ = (v: AguilaShape) => new THREE.Quaternion().setFromAxisAngle(Z_AXIS, SHAPES[v].wingTilt).multiply(new THREE.Quaternion(0.5, 0.5, 0.5, 0.5))
const foldQ = () => new THREE.Quaternion().setFromAxisAngle(Z_AXIS, S.wingTilt).multiply(new THREE.Quaternion(0.5, 0.5, 0.5, 0.5))
const WING_SWEEP = -0.12
const WING_TWIST = 0.4
/** the hand folded under the arm (arm frame): down its chord, in under it, and back from the wrist so its dark tips
 * cross behind the arm's root toward the tail */
const HAND_FOLD: V3 = [-0.12, -0.085, -0.2]
const HAND_OPEN_Y = -0.013
/** the folded hand tipped out toward its tips (rad), so it lies sunk under the arm at the wrist (where the breast is
 * widest) and clear of the rump and tail beyond the arm's root */
const HAND_FOLD_IN = 0.07
/** the hand's paint along its span (0 its root … 1 its tip): the coverts' colour at the root, then the dark primaries
 * (the flight feathers) */
const HAND_BANDS: [number, Region][] = [
  [0.22, 'covert'],
  [Infinity, 'flight'],
]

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

/** the arm's trailing edge (x at span z): the secondaries scalloped, a broad chord (a vulture's wing is broad) */
const ARM_R = 0.1
const armTe = (z: number) => feathered((u) => -0.25 + 0.04 * (u / armSpan()), armSpan() - ARM_R, 0.04, 0.014)(z)
/** The arm's outline: a straight leading edge, a round front at the wrist, the secondaries scalloped along the
 * trailing edge. */
function armOutline(): [number, number][] {
  const R = ARM_R
  const zc = armSpan() - R
  const le = (z: number) => 0.022 + (0.016 * z) / zc
  const xc = le(zc) - R
  const pts: [number, number][] = []
  // the root end (the folded wing's rear, over the back) rounded off top and bottom, never a square corner
  const rootTop = (z: number) => 0.1 * Math.max(0, 1 - z / 0.14) ** 2
  const rootLow = (z: number) => 0.06 * Math.max(0, 1 - z / 0.11) ** 2
  for (let z = 0.012; z < zc; z += 0.01) pts.push([le(z) - rootTop(z), z])
  for (let i = 0; i <= 16; i++) {
    const a = (Math.PI * i) / 16
    const x = xc + R * Math.cos(a)
    pts.push([Math.max(x, armTe(zc + R * Math.sin(a))), zc + R * Math.sin(a)])
  }
  for (let z = zc; z > 0.012; z -= 0.003) pts.push([armTe(z) + rootLow(z), z])
  pts.push([-0.17, 0.004], [-0.11, 0], [-0.06, 0.004])
  return pts.map(([x, z]) => [x * S.chord, z])
}

/** the hand's trailing edge (x at span z) */
const handU = (z: number) => (z - (armSpan() - HAND_TUCK)) / (handSpan() + HAND_TUCK)
const handTe = (z: number) => feathered((u) => -0.21 + 0.07 * handU(u) ** 1.4, armSpan() + handSpan() - 0.02, 0.05, 0.018)(z)
/** how deep the slots between the primaries' fingers are cut */
const FINGER = 0.075
/** The hand's outline: broad out to a square tip whose outer primaries part into fingers, the trailing edge
 * scalloped; × the shape's chord. */
function handOutline(): [number, number][] {
  const z0 = armSpan() - HAND_TUCK
  const zt = armSpan() + handSpan()
  const le = (z: number) => 0.03 - 0.035 * handU(z) ** 2
  const pts: [number, number][] = []
  for (let z = z0; z < zt - FINGER; z += 0.01) pts.push([le(z), z])
  // the tip: five fingers across the chord (flying.jpg), the slots between them cut in along the span
  const xa = le(zt - FINGER)
  const xb = handTe(zt - FINGER)
  const F = 5
  for (let i = 0; i <= F * 8; i++) {
    const u = i / (F * 8)
    const x = xa + (xb - xa) * u
    const q = ((u * F) % 1) * 2 - 1
    const finger = Math.sqrt(Math.max(0, 1 - q * q))
    pts.push([x, zt - FINGER + FINGER * finger * (1 - 0.35 * u)])
  }
  for (let z = zt - FINGER - 0.005; z > z0; z -= 0.003) pts.push([handTe(z), z])
  pts.push([handTe(z0), z0])
  return pts.map(([x, z]) => [x * S.chord, z])
}

function wingField(outline: [number, number][], mid: (x: number, z: number) => number): Field {
  const d2 = outlineSdf(outline)
  return (x, y, z) => {
    const a = d2(x, z) + WING_RIM
    const b = Math.abs(y - mid(x, z)) - WING_TH + WING_RIM
    return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - WING_RIM
  }
}
const armMid = (x: number, z: number) => -0.03 * ((z - armSpan() / 2) / (armSpan() / 2)) ** 2 - 0.012 * ((x / S.chord + 0.08) / 0.12) ** 2
const handMid = (_x: number, z: number) => -0.016 * Math.max(0, (z - armSpan()) / handSpan()) ** 2

/** The flank's surface (z, the left side) over a grid of (x, y): `at(x, y)` the body's side there. */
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

const WING_SINK = 0.004

/** The arm folded onto the flank (the gallo's foldedArm): turned into its folded place, each point pushed so the arm's
 * midsurface lies on the body's side there, its thickness kept. */
function foldedArm(geo: THREE.BufferGeometry, body: Field): { geo: THREE.BufferGeometry; fold: V3 } {
  const flank = flankOf(body, [S.wingAt[0] - 0.45, S.wingAt[1] - 0.4], [S.wingAt[0] + S.arm + 0.25, S.wingAt[1] + S.arm * Math.sin(S.wingTilt) + 0.25], 0.006)
  const fq = foldQ()
  const pos = geo.attributes.position as THREE.BufferAttribute
  const v = new THREE.Vector3()
  const mids: number[] = []
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const h = v.y - armMid(v.x, v.z)
    v.y = 0
    v.applyQuaternion(fq)
    const x = v.x + S.wingAt[0]
    const y = v.y + S.wingAt[1]
    const mid = flank(x, y) + WING_TH - WING_SINK
    mids.push(mid)
    pos.setXYZ(i, x, y, mid + h)
  }
  geo.computeVertexNormals()
  mids.sort((a, b) => a - b)
  return { geo, fold: [S.wingAt[0], S.wingAt[1], mids[mids.length >> 1]!] }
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

const mirrorFlap = (f: Flap): Flap => ({ ...f, p: [f.p[0], f.p[1], -f.p[2]], n: [f.n[0], f.n[1], -f.n[2]], dir: [f.dir[0], f.dir[1], -f.dir[2]], spin: -(f.spin ?? 0), tilt: -(f.tilt ?? 0) })

/** the wing's bands, top to bottom across the folded arm, in whole tile rows counted down from its top row: the lesser
 * coverts in the wing's colour, the coverts' edge (band1), the wing's colour, a second band (band2: the wing's own
 * colour in A), then the secondaries */
const WING_ROWS: [number, Region][] = [
  [2, 'wing'],
  [5, 'covert'],
  [8, 'wing'],
  [Infinity, 'flight'],
]

/** The wings' paper: the folded arm banded across in tile rows counted back from its leading edge along its own chord
 * (it rests folded on the flank: the rows run along the wing whatever its slope), with dots on a lattice of the wing's
 * own grid over its plain rows (the alebrije's turquoise and coral; the wing's colour in the others), the hand (resting
 * open in the wing's frame, far below) banded along its span (HAND_BANDS). */
function paintWings(min: V3, dims: V3): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const c: [number, number] = [-Math.sin(S.wingTilt), Math.cos(S.wingTilt)]
  const lead = 0.03 * S.chord
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const x = min[0] + (i + 0.5) * VOX
        const y = min[1] + (j + 0.5) * VOX
        const z = Math.abs(min[2] + (k + 0.5) * VOX)
        let r: Region = 'wing'
        if (y > 0.12) {
          const chord = (x - S.wingAt[0]) * c[0] + (y - S.wingAt[1]) * c[1]
          const row = Math.floor((lead - chord) / TILE_H)
          for (const [below, reg] of WING_ROWS)
            if (row < below) {
              r = reg
              break
            }
          if (r === 'wing') {
            const u = i % 4
            const v = j % 4
            if (u === 0 && v === 0) r = 'dot'
            else if (u === 2 && v === 2) r = 'dot2'
          }
        } else {
          const u = (z - (armSpan() - HAND_TUCK)) / (handSpan() + HAND_TUCK)
          for (const [below, reg] of HAND_BANDS)
            if (u < below) {
              r = reg
              break
            }
        }
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(r)
      }
  return { data, min, dims }
}

export interface Wings {
  /** [arm left, hand left, arm right, hand right] */
  pieces: THREE.BufferGeometry[]
  /** the trailing edge's flaps on each piece, in its own rest coordinates (same order) */
  flaps: Flap[][]
  /** the left arm's folded root (the right mirrors it) */
  fold: V3
  /** the open wing's root at the shoulder (the left's) */
  root: V3
  tiles: Tiles
}

/** a sparse fringe along each wing piece's trailing edge: the folded arm's lower edge, the hand's trailing edge */
const WING_FLAP_KEEP = 0.4
function wingFlaps(arm: THREE.BufferGeometry, hand: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, colours: AguilaColours): [Flap[], Flap[]] {
  // the folded arm's trailing edge: its chord coordinate (back from the leading edge along the wing's own chord)
  const c: [number, number] = [-Math.sin(S.wingTilt), Math.cos(S.wingTilt)]
  const chordOf = (p: V3) => (p[0] - S.wingAt[0]) * c[0] + (p[1] - S.wingAt[1]) * c[1]
  const keep = (p: V3, seed: number) => hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), seed) < WING_FLAP_KEEP
  const armFlaps = outlineFlaps(
    arm,
    s,
    (p) => (chordOf(p) < armTe(armSpan() / 2) * S.chord + 0.035 && keep(p, 3) ? colours.colors[regionAt(tiles, p)] : null),
    () => [-c[0], -c[1], 0],
    31,
  )
  const handFlaps = outlineFlaps(
    hand,
    s,
    (p) => (p[0] < handTe(p[2]) * S.chord + 0.035 && p[2] < armSpan() + handSpan() - 0.07 && keep(p, 5) ? colours.colors[regionAt(tiles, p)] : null),
    () => [-1, 0, 0],
    37,
  )
  return [armFlaps, handFlaps]
}

function wingPieces(body: Field, simplify: boolean, s: OutlineFlapSettings, colours: AguilaColours): Wings {
  const arm = wingField(armOutline(), armMid)
  const hand = wingField(handOutline(), handMid)
  const { geo: armFine, fold } = foldedArm(surfaceNets(arm, [-0.3 * S.chord - 0.02, -0.07, -0.02], [0.07, 0.03, armSpan() + 0.02], WING_H), body)
  const handFine = surfaceNets(hand, [-0.26 * S.chord - 0.02, -0.06, armSpan() - HAND_TUCK - 0.02], [0.06, 0.03, armSpan() + handSpan() + 0.02], WING_H)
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
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((max[i]! - min[i]!) / VOX) + 1) as V3
  const tiles = paintWings(min, dims)
  const [armF, handF] = wingFlaps(armGeo, handGeo, tiles, s, colours)
  return { pieces, flaps: [armF, handF, armF.map(mirrorFlap), handF.map(mirrorFlap)], fold, root: S.wingRoot, tiles }
}

export interface WingRig {
  armPos: THREE.Vector3
  armQ: THREE.Quaternion
  handPos: THREE.Vector3
  handQ: THREE.Quaternion
}
const _open = new THREE.Quaternion()
const _turn = new THREE.Quaternion()
/**
 * The wing `side` (0 left, 1 right) for a pose (the gallo's wingRig): folded against the flank (spread 0), lifted off
 * it (`wing`), or open out to the side (spread 1) and beating (`flap`, + = up), the hand unfolding from under the arm.
 */
export function wingRig(pose: AguilaPose, side: 0 | 1, wings: { fold: V3; root: V3 }, out: WingRig) {
  const { fold, root } = wings
  const s = pose.spread[side]
  const k = 1 - s
  out.armPos.set(fold[0] + (root[0] - fold[0]) * s, fold[1] + (root[1] - fold[1]) * s, fold[2] + (root[2] - fold[2]) * s)
  _open.setFromAxisAngle(Z_AXIS, WING_TWIST + pose.twist[side])
  _turn.setFromAxisAngle(Y_AXIS, WING_SWEEP + pose.sweep[side])
  _open.premultiply(_turn)
  _turn.setFromAxisAngle(X_AXIS, -pose.flap[side])
  _open.premultiply(_turn)
  out.armQ.copy(foldQ()).slerp(_open, s)
  _turn.setFromAxisAngle(X_AXIS, pose.wing[side])
  out.armQ.premultiply(_turn)
  out.handPos.set(HAND_FOLD[0] * S.chord * k, HAND_FOLD[1] * k + HAND_OPEN_Y * s, armSpan() + HAND_FOLD[2] * k)
  out.handQ.setFromAxisAngle(Y_AXIS, -Math.PI * k)
  _turn.setFromAxisAngle(X_AXIS, HAND_FOLD_IN * k)
  out.handQ.premultiply(_turn)
  if (side === 1) {
    for (const v of [out.armPos, out.handPos]) v.z = -v.z
    for (const q of [out.armQ, out.handQ]) q.set(-q.x, -q.y, q.z, q.w)
  }
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Aguila {
  /** the whole body, skinned to BONES; it carries `ink`, `inkLine`, `planeBias` and `shade` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  flaps: Flap[][]
  wings: Wings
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
  min[2] = Math.max(min[2]!, -0.34)
  max[2] = Math.min(max[2]!, 0.34)
  return { min, max }
}

const TAIL_BIAS = 0.45
const AO_STEPS: [number, number][] = [
  [0.012, 0.5],
  [0.024, 0.3],
  [0.04, 0.2],
]
const AO_K = 0.9
const AO_MIN = 0.45

/** `variant`: the body (SHAPES) then the colours (PALETTES; the flaps carry them); `simplify`: null keeps the mesher's
 * full grid. */
export function buildAguila(variant: AguilaVariant, eyeScale: number, flapSettings: OutlineFlapSettings, simplify: AguilaSimplify | null): Aguila {
  setShape(shapeOf(variant))
  const pal = PALETTES[paletteOf(variant)]
  const core = bodyParts()
  const plume = plumePart()
  const parts = [...core, plume]
  const legs = [legPart(1), legPart(-1)]
  const plain = aguilaField(parts, legs)
  const E = eyeScale * S.eye
  const { eyes, carve, inkAt, lineAt, jawShare, nostrilShade } = face(
    plain,
    E,
    parts.filter((q) => q.name === 'beak' || q.name === 'culmen'),
  )
  const f = carve(plain)
  const all = [...parts, ...legs]
  const b = bounds(all, 0.03)
  const { geo: whole, cut } = splitBeak(surfaceNets(f, b.min, b.max, MESH_H))
  const { side, hookSide, tipX } = beakOutline(plain)
  const mouth = mouthParts(side, hookSide, tipX)
  const body = withMouth(whole, mouth)
  const jawOf = new Float32Array(body.attributes.position!.count).fill(NaN)
  cut.forEach((c, i) => c && (jawOf[i] = c > 0 ? 0 : 1))
  mouth.jaw.forEach((j, i) => (jawOf[cut.length + i] = j))
  const skin = skinner(all, jawShare)
  const weights = (p: V3) => skin(p, NaN)
  const weightsOf = (i: number, p: V3) => skin(p, jawOf[i]!)
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const bias = new Float32Array(pos.count * 3)
  const shade = new Float32Array(pos.count)
  const lock = new Uint8Array(pos.count)
  const sl = slit()
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const mouthIn = i >= cut.length
    ink[i] = mouthIn ? mouth.ink[i - cut.length]! : inkAt(p)
    inkLine.set(mouthIn ? [0.1, 0, 0, 0] : lineAt(p), i * 4)
    const w = weightsOf(i, p)
    bias[i * 3 + 2] = TAIL_BIAS * w[TAIL_BONE]!
    // pin only the gape's cut rim, the mouth's inside and the nostril's slot
    const nearCut = lowerSide(sl, p[0], p[1]) > -0.012 && p[0] > sl.back - 0.01 && p[0] < sl.hook + 0.012 && ink[i]! < INK_KEEP
    lock[i] = mouthIn || cut[i] || nearCut || nostrilShade(p) < 0.99 ? 1 : 0
    shade[i] = mouthIn ? 1 : nostrilShade(p)
    const onHead = w[HEAD_BONE]! + w[JAW_BONE]!
    if (onHead < 0.9) {
      const n: V3 = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]
      let occ = 0
      for (const [h, k] of AO_STEPS) occ += (k * Math.max(0, h - f(...add(p, n, h)))) / h
      shade[i] = 1 - (1 - onHead) * Math.min(1 - AO_MIN, AO_K * occ)
      if (w[TAIL_BONE]! > 0.2) shade[i] = Math.min(shade[i]!, plume.seam(p))
    }
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  addSkin(body, weightsOf)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(all, b.min, dims, { eyes: eyes.map((e) => e.p), bill: parts.filter((q) => q.name === 'beak' || q.name === 'culmen') })
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * E }))]
  const flaps = bodyFlaps(body, tiles, flapSettings, weights, avoid, pal)
  return { body: simplify ? simplifyAguila(body, simplify, lock) : body, tiles, eyes, flaps, wings: wingPieces(plain, simplify !== null, flapSettings, pal) }
}

const LIGHT_BONES = new Set(['tail', 'shankL', 'shankR', 'footL', 'footR'].map((b) => BONES.indexOf(b as (typeof BONES)[number])))

function lightShare(geo: THREE.BufferGeometry) {
  const si = geo.attributes.skinIndex!.array
  const sw = geo.attributes.skinWeight!.array
  const out = new Float32Array(si.length / 4)
  for (let v = 0; v < out.length; v++) for (let j = 0; j < 4; j++) if (LIGHT_BONES.has(si[v * 4 + j]!)) out[v] = out[v]! + sw[v * 4 + j]!
  return out
}

/** The light bones thinned on their own first with the rest pinned, then the rest with them pinned; `lock` in both. */
function simplifyAguila(body: THREE.BufferGeometry, s: AguilaSimplify, lock: Uint8Array) {
  const light0 = lightShare(body)
  body.setAttribute('lock', new THREE.BufferAttribute(Float32Array.from(lock), 1))
  const first = simplifyMesh(body, s.light, lock.map((l, v) => (l || light0[v]! < 0.5 ? 1 : 0)))
  const light1 = lightShare(first)
  const locked = first.attributes.lock!.array
  const second = simplifyMesh(first, s.body, Uint8Array.from(light1, (t, v) => (t >= 0.5 || locked[v]! > 0.5 ? 1 : 0)))
  second.deleteAttribute('lock')
  return second
}

// ── pose ────────────────────────────────────────────────────────────────────
/** A foot's target: the ankle moved (dx, dy) from its rest place, and the toes curled (rad, − = toes down). */
export interface Foot {
  dx: number
  dy: number
  curl: number
}

export interface AguilaPose {
  /** the body's lift (model units), roll (rad, + = leans onto its right) and pitch (rad, + = breast up) */
  bob: number
  roll: number
  pitch: number
  /** the plumage puffed out (1 = at rest) */
  puff: number
  /** the neck's two bends (rad, + = back), the head's nod (+ = bill up), turn (+ = toward its left) and tilt */
  neck: [number, number]
  nod: number
  headYaw: number
  tilt: number
  /** the bill open (rad, + = the lower mandible drops) */
  jaw: number
  /** each wing [left, right]: lifted off the flank (rad), opened out (0 folded … 1 open) and its stroke (rad, + = up) */
  wing: [number, number]
  spread: [number, number]
  flap: [number, number]
  /** each open wing turned about its span (rad, + = the leading edge up, the upper face turned back): the sunning
   * pose shows its face to the sun behind */
  twist: [number, number]
  /** each open wing swept forward (rad, + = its tip toward the bill): the mantle spreads them forward over the ground */
  sweep: [number, number]
  /** the whole bird moved: up off the ground and forward (model units), and turned about y (rad) */
  hop: number
  lunge: number
  turn: number
  /** the tail lifted (rad, + = up) and swung to the side (rad) */
  tail: number
  tailSwing: number
  feet: [Foot, Foot]
}

const PLANTED: Foot = { dx: 0, dy: 0, curl: 0 }

/** Standing: square on its feet, a little hunched, head level. */
export const FROZEN: AguilaPose = {
  bob: 0,
  roll: 0,
  pitch: 0,
  puff: 1,
  neck: [0, 0],
  nod: 0,
  headYaw: 0,
  tilt: 0,
  jaw: 0,
  wing: [0, 0],
  spread: [0, 0],
  flap: [0, 0],
  twist: [0, 0],
  sweep: [0, 0],
  hop: 0,
  lunge: 0,
  turn: 0,
  tail: 0,
  tailSwing: 0,
  feet: [
    { dx: 0.03, dy: 0, curl: 0 },
    { dx: -0.025, dy: 0, curl: 0 },
  ],
}

/** How much of each motion (1 = as designed, 0 = still) and the rate (× the clip's). */
export interface AguilaAmount {
  legs: number
  head: number
  wings: number
  tail: number
  bob: number
  rate: number
}
export const AGUILA_AMOUNT: AguilaAmount = { legs: 1, head: 1, wings: 1, tail: 1, bob: 1, rate: 1 }

/** a keyed value: [time, value] pairs, eased between them, held before the first and after the last */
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

/** one full stride (s), its length, how high a foot lifts, how far its toes curl, the share of it a foot is planted: a
 * heavy hopping waddle */
const STRIDE = { t: 1.1, len: 0.17, lift: 0.07, curl: 0.6, stance: 0.55 }

function strideFoot(u: number, a: number): Foot {
  if (u < STRIDE.stance) return { dx: a * STRIDE.len * (0.5 - u / STRIDE.stance), dy: 0, curl: 0 }
  const v = (u - STRIDE.stance) / (1 - STRIDE.stance)
  const s = Math.sin(Math.PI * v)
  return { dx: a * STRIDE.len * (-0.5 + v * v * (3 - 2 * v)), dy: a * STRIDE.lift * s ** 0.8, curl: -a * STRIDE.curl * s ** 1.5 }
}

/**
 * The walk, on the spot: a heavy waddle — the body rolls well over onto the planted foot and hops up a little as each
 * foot swings through, the head and neck pumping forward with each step, the wings half-lifted off the flanks for
 * balance and rocking with the roll, the tail bouncing a beat behind.
 */
export function walkPose(t: number, headYaw = 0, a: AguilaAmount = AGUILA_AMOUNT): AguilaPose {
  const u = ((((t * a.rate) / STRIDE.t) % 1) + 1) % 1
  const w = (u * 2) % 1
  const hopUp = Math.max(0, Math.sin(2 * Math.PI * w - 0.6))
  const roll = a.bob * 0.1 * Math.sin(2 * Math.PI * u)
  const lift = a.wings * 0.1
  const spread = a.wings * 0.03
  const rock = a.wings * 0.05 * Math.sin(2 * Math.PI * u)
  return {
    ...FROZEN,
    bob: a.bob * (0.022 * hopUp - 0.008),
    roll,
    pitch: -0.08 + a.bob * 0.03 * Math.sin(4 * Math.PI * u),
    neck: [a.head * (-0.14 - 0.08 * Math.sin(4 * Math.PI * u)), a.head * 0.04],
    nod: a.head * (0.1 + 0.08 * Math.sin(4 * Math.PI * u)),
    headYaw,
    wing: [lift - rock, lift + rock],
    spread: [spread, spread],
    flap: [0.05 * a.wings * Math.sin(4 * Math.PI * u), 0.05 * a.wings * Math.sin(4 * Math.PI * u)],
    tail: a.tail * 0.06 * Math.sin(4 * Math.PI * u - 1.3),
    tailSwing: a.tail * 0.08 * Math.sin(2 * Math.PI * u - 1),
    feet: [strideFoot(u, a.legs), strideFoot((u + 0.5) % 1, a.legs)],
  }
}

/** one idle loop (s) */
export const IDLE = 7.6
/** the head's sharp turns (a raptor's: snapped round, then held): [when (s), to (rad, + = its left)] */
const LOOKS: [number, number][] = [
  [0.6, 0.55],
  [1.5, 0.15],
  [2.2, -0.6],
  [3.1, -0.25],
  [3.7, 0],
  [6.6, 0.3],
  [7.2, 0],
]
/**
 * Standing about, upright and still: a slow breath; the head snaps round in sharp steps (each turn in 0.12 s, then
 * held), looking one way, back, the other way, and front; then a rouse: the plumage lifts, the whole bird shakes from
 * the head down and the feathers settle (the wings lift a hair off the flanks with it); then a last glance. (The
 * blinks are the stage's, blinkAt.)
 */
export function idlePose(t: number, headYaw = 0, a: AguilaAmount = AGUILA_AMOUNT): AguilaPose {
  const u = (((t * a.rate) % IDLE) + IDLE) % IDLE
  let look = 0
  for (const [at, to] of LOOKS) if (u >= at) look += (to - look) * smooth(at, at + 0.12, u)
  const rouse = smooth(4.2, 4.5, u) * (1 - smooth(5.6, 6.0, u))
  const shakeOn = smooth(4.6, 4.7, u) * (1 - smooth(5.3, 5.5, u))
  const shake = shakeOn * Math.sin(2 * Math.PI * 9 * (u - 4.6))
  const breath = Math.sin((2 * Math.PI * t) / 3.4)
  const stir = a.wings * (0.015 + 0.01 * breath + 0.12 * rouse)
  return {
    ...FROZEN,
    bob: a.bob * (0.004 * breath + 0.01 * rouse),
    puff: 1 + a.bob * (0.008 * breath + 0.07 * rouse),
    pitch: a.bob * (0.006 * breath + 0.02 * shake),
    roll: a.bob * 0.04 * shake,
    neck: [a.head * (0.04 - 0.015 * breath + 0.12 * shake), a.head * (-0.04 + 0.08 * shake)],
    nod: a.head * (0.03 - 0.08 * rouse),
    headYaw: headYaw * (1 - Math.min(1, Math.abs(look) * 1.6)) + a.head * look,
    tilt: a.head * (0.1 * look + 0.3 * shake),
    wing: [stir, stir],
    spread: [a.wings * 0.04 * rouse, a.wings * 0.04 * rouse],
    tail: a.tail * (0.015 * breath + 0.08 * shake),
    tailSwing: a.tail * 0.12 * shake,
  }
}

/** one eat loop (s) */
export const EAT = 5.2
/** the tugs: when each starts (s) and which way it tears (+ = toward the bird's left) */
const TUGS: [number, number][] = [
  [1.15, 0.5],
  [2.15, -0.45],
]
/** how wide the bill opens (rad): to grip, and to gulp */
const JAW_OPEN = { grip: 0.48, gulp: 0.22 }

/** how far the holding foot steps forward onto the scrap, and how high it stands on it */
export const HOLD = { dx: 0.18, dy: 0.02 }
/**
 * Tearing at a paper scrap held under one foot: it steps onto the scrap with its left foot, the talons curling over it
 * (–0.35 s), bends far down to it and opens the bill wide as a V (–0.6 s) and bites (–1.1 s); it grips and pulls, the
 * head yanking back and to the side, the body leaning back on its legs, the wings half-lifted for balance (twice:
 * –2.9 s; a torn bit stays in the bill); the head comes up (–3.4 s) and tips back to gulp it, the bill opening twice
 * (–4.4 s); then the foot steps off.
 */
export function eatPose(t: number, headYaw = 0, a: AguilaAmount = AGUILA_AMOUNT): AguilaPose {
  const P = S.peck
  const u = (((t * a.rate) % EAT) + EAT) % EAT
  const down = keyed(
    [
      [0, 0],
      [0.6, 1],
      [2.9, 1],
      [3.4, 0],
    ],
    u,
  )
  // the bites: open on the way down, shut on the scrap, and again before the second tug
  const open = keyed(
    [
      [0.35, 0],
      [0.7, 1],
      [1.0, 1],
      [1.12, 0.05],
      [1.9, 0.05],
      [2.0, 0.8],
      [2.1, 0.05],
    ],
    u,
  )
  let pull = 0
  let side = 0
  for (const [at, s] of TUGS) {
    const x = u - at
    if (x < 0 || x > 0.75) continue
    const k = x < 0.3 ? smooth(0, 0.3, x) : 1 - smooth(0.4, 0.75, x)
    pull = Math.max(pull, k)
    side += s * k
  }
  const hold = keyed(
    [
      [0, 0],
      [0.3, 1],
      [4.6, 1],
      [5.0, 0],
    ],
    u,
  )
  const gulpOn = smooth(3.5, 3.65, u) * (1 - smooth(4.3, 4.5, u))
  const gulp = gulpOn * (0.5 - 0.5 * Math.cos(2 * Math.PI * 2 * (u - 3.5)))
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  const lift = a.wings * (0.08 * down + 0.3 * pull)
  return {
    ...FROZEN,
    bob: a.legs * P.bob * down + a.bob * (0.003 * breath - 0.015 * pull),
    puff: 1 + a.bob * 0.008 * breath,
    pitch: a.bob * (P.pitch * down + 0.22 * pull),
    neck: [a.head * (P.neck[0] * down + 0.35 * pull), a.head * (P.neck[1] * down + 0.12 * pull + 0.1 * gulpOn)],
    nod: a.head * (P.nod * down - 0.1 * pull + 0.45 * gulpOn),
    headYaw: headYaw * (1 - down) + a.head * 0.5 * side,
    tilt: a.head * 0.25 * side,
    jaw: a.head * (JAW_OPEN.grip * open * down + JAW_OPEN.gulp * gulp),
    wing: [lift, lift],
    spread: [a.wings * 0.12 * pull, a.wings * 0.12 * pull],
    tail: a.tail * (0.12 * down - 0.08 * pull),
    lunge: -a.legs * 0.02 * pull,
    feet: [{ dx: a.legs * HOLD.dx * hold, dy: a.legs * HOLD.dy * hold, curl: -0.25 * a.legs * hold }, PLANTED],
  }
}
/** the eat clip's moments (s): the torn bit shows in the bill from the first tug to the gulp */
export const TORN_SHOWS: [number, number] = [1.3, 4.3]

/** one wing-flapping display (s) */
export const FLAP = 3.8
/**
 * Flapping: it rises onto its toes, breast up, lifts the wings off its flanks and opens them out (–0.6 s), shows the
 * white wingtips and beats them three slow strokes, the body bobbing to each downstroke (–2.6 s), folds them away
 * (–3.2 s) and shakes its feathers.
 */
export function flapPose(t: number, headYaw = 0, a: AguilaAmount = AGUILA_AMOUNT): AguilaPose {
  const u = (((t * a.rate) % FLAP) + FLAP) % FLAP
  const open = keyed(
    [
      [0.2, 0],
      [0.6, 1],
      [2.6, 1],
      [3.1, 0],
    ],
    u,
  )
  const rise = keyed(
    [
      [0, 0],
      [0.5, 1],
      [2.65, 1],
      [3.2, 0],
    ],
    u,
  )
  const beating = smooth(0.55, 0.75, u) * (1 - smooth(2.3, 2.6, u))
  const ph = 2 * Math.PI * 1.6 * (u - 0.6)
  const up = 0.5 + 0.5 * Math.cos(ph)
  const stroke = 0.35 + beating * 0.7 * Math.cos(ph)
  const shake = smooth(3.1, 3.2, u) * (1 - smooth(3.5, 3.7, u)) * Math.sin(2 * Math.PI * 12 * u)
  const w = a.wings
  return {
    ...FROZEN,
    bob: a.bob * (0.02 * rise + 0.02 * beating * (1 - up)),
    pitch: a.bob * 0.14 * rise,
    puff: 1 + a.bob * 0.03 * rise,
    neck: [a.head * 0.06 * rise, a.head * -0.1 * rise],
    nod: a.head * (0.06 * rise - 0.05 * beating * up),
    headYaw: headYaw * (1 - rise),
    spread: [w * open, w * open],
    flap: [w * stroke * open, w * stroke * open],
    wing: [w * 0.06 * shake, w * 0.06 * shake],
    twist: [w * open * (0.35 - 0.25 * Math.sin(ph)), w * open * (0.35 - 0.25 * Math.sin(ph))],
    tail: a.tail * (0.1 * rise + 0.06 * beating * Math.cos(ph - 1)),
    tailSwing: a.tail * 0.07 * shake,
  }
}

/** one mantle-and-cry loop (s) */
export const MANTLE = 6.4
/**
 * The mantle and the cry (the flag's eagle): it crouches forward over the ground and spreads the wings half open and
 * forward, drooped, like a cloak over its prey (–1 s), raises the head with the bill open and cries twice, the bill
 * fluttering on each call, the tail pressed down; then it folds the wings away and stands up (–6 s).
 */
export function mantlePose(t: number, headYaw = 0, a: AguilaAmount = AGUILA_AMOUNT): AguilaPose {
  const u = (((t * a.rate) % MANTLE) + MANTLE) % MANTLE
  const open = keyed(
    [
      [0.2, 0],
      [1.0, 1],
      [5.0, 1],
      [5.9, 0],
    ],
    u,
  )
  const cry = keyed(
    [
      [1.3, 0],
      [1.55, 1],
      [2.5, 1],
      [2.8, 0.15],
      [3.2, 0.15],
      [3.45, 1],
      [4.4, 1],
      [4.7, 0],
    ],
    u,
  )
  const breath = Math.sin((2 * Math.PI * t) / 3.4)
  const w = a.wings
  const call = cry * (0.85 + 0.15 * Math.sin(2 * Math.PI * 7 * u))
  return {
    ...FROZEN,
    bob: a.bob * (-0.03 * open + 0.003 * breath),
    pitch: a.bob * -0.32 * open,
    puff: 1 + a.bob * 0.05 * open,
    neck: [a.head * (0.3 * open + 0.06 * cry), a.head * (0.15 * open + 0.05 * cry)],
    nod: a.head * (0.2 * open + 0.2 * cry),
    headYaw: headYaw * (1 - open),
    jaw: a.head * 0.42 * call,
    spread: [w * 0.75 * open, w * 0.75 * open],
    flap: [w * (-0.4 * open + 0.02 * breath), w * (-0.4 * open + 0.02 * breath)],
    twist: [w * -0.15 * open, w * -0.15 * open],
    sweep: [w * 0.5 * open, w * 0.5 * open],
    tail: a.tail * -0.1 * open,
    feet: [
      { dx: 0.02 * a.legs * open, dy: 0, curl: -0.1 * a.legs * open },
      { dx: -0.02 * a.legs * open, dy: 0, curl: -0.1 * a.legs * open },
    ],
  }
}

/** Two-bone IK in the side plane: the drumstick's and shank's angles that put the ankle at (x, y) from the hip, the hock
 * bending back (a bird's). */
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

/** Sets the rig's bones (BONES order) to a pose (for the current shape: see setShape). */
export function applyPose(bones: THREE.Bone[], pose: AguilaPose) {
  const s = S
  const [root, body, neck1, neck2, head, jaw, wingL, wingR, tail] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  root.position.set(pose.lunge, pose.hop, 0)
  root.rotation.set(0, pose.turn, 0)
  body.position.set(s.hip[0], s.hip[1] + pose.bob, 0)
  body.rotation.set(pose.roll, 0, pose.pitch)
  body.scale.setScalar(pose.puff)
  const back = 1 / pose.puff
  for (const b of [wingL, wingR, tail, bones[9]!, bones[10]!]) b.scale.setScalar(back)
  neck1.rotation.set(0, 0, pose.neck[0])
  neck1.scale.setScalar(back)
  neck2.rotation.set(0, 0, pose.neck[1])
  head.rotation.set(pose.tilt, -pose.headYaw, pose.nod, 'YZX')
  jaw.rotation.set(0, 0, -pose.jaw)
  wingL.rotation.set(-pose.wing[0], 0, 0)
  wingR.rotation.set(pose.wing[1], 0, 0)
  tail.rotation.set(pose.tailSwing, 0, -pose.tail)
  const thighA = Math.atan2(s.hock[1] - s.hip[1], s.hock[0] - s.hip[0])
  const shankA = Math.atan2(s.ankle[1] - s.hock[1], s.ankle[0] - s.hock[0])
  const L1 = Math.hypot(s.hock[0] - s.hip[0], s.hock[1] - s.hip[1])
  const L2 = Math.hypot(s.ankle[0] - s.hock[0], s.ankle[1] - s.hock[1])
  for (let i = 0; i < 2; i++) {
    const foot = pose.feet[i]!
    const [a1, a2] = legIK(L1, L2, s.hip[0], s.hip[1] + pose.bob, s.ankle[0] + foot.dx, s.ankle[1] + foot.dy)
    bones[9 + i]!.rotation.set(0, 0, a1 - thighA - pose.pitch)
    bones[11 + i]!.rotation.set(0, 0, a2 - shankA - (a1 - thighA))
    bones[13 + i]!.rotation.set(0, 0, foot.curl - (a2 - shankA))
  }
}

/** the bill's hook tip at rest (aguila space, the current shape), for placing the scrap under the bite */
export const beakTip = (): V3 => fromG([billX(0.117), -0.033, 0])

/** The blinks: every 3–4 s at uneven gaps with the odd double blink (the pato's). */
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
