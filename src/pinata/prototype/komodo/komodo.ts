// PROTOTYPE — el dragón de Komodo, the piñata Komodo dragon, built procedurally once, standing low on its sprawled legs,
// then posed by bones. Built from the iguana's recipe (itself the cocodrilo's: the jaw a solid of its own, its teeth,
// membranes and ink).
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a long heavy barrel that sags between four sprawling legs
//             (elbows and knees out to the side, the feet planted under the shoulders and hips, five stout toes with dark
//             curved claws), a thick muscular neck, a long flat-topped head with a rounded snout and a brow ridge over
//             each small eye, a baggy throat hung with loose skin folds, and a long thick tail tapering to the ground. Eye
//             sockets, comma nostrils near the snout's tip and the long, slightly drooping mouth line are carved in.
//             Komodo space: +x forward (snout), +y up (the ground is y = 0), +z the dragon's left. Fox units.
//   jaw     — the iguana's recipe: the lower jaw cut off the head along the mouth's line and meshed as a solid of its own
//             on the jaw bone; open, the cut faces are a dusky pink palate and floor darkening to a plum throat, small
//             teeth seated under the lips, dark membranes closing the corners. The throat folds stay on the body (on
//             their own bone). The long forked tongue is the stage's, on a bone of its own that slides out of the mouth.
//   variant — a build argument, so each bakes on its own: the user's two picks, both the real Komodo dragon's shape (A)
//             in a palette: AA dusky grey-brown with an ochre speckle, AC a black alebrije with marigold, fuchsia and
//             turquoise bands.
//   regions — a 3D grid of band regions painted per part; ../paper/tileMaterial.ts lays paper tiles over it.
//   skin    — body vertices are weighted to 21 bones (root, chest, hips, head, six tail bones, an upper and a lower bone
//             per leg, the jaw, the throat, the tongue); the spine's share is split along its length.
//   flaps   — a few tile-sized paper sheets on the topline's silhouette only.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (the dragon is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size. */
const MESH_H = 0.011
/** The body's simplification: about half a mesher cell, the normals weighed 3 (the cerdo's, the vaca's). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0055, weights: { normal: 3, planeBias: 4 } }
/** Vertices this close to an ink feature (the nostrils, the mouth's line and inside, round the teeth) keep the fine
 * mesh's spacing. */
const INK_KEEP = 0.03
/** …except inside the mouth: only this far (model units) from the lips' rim, a tooth's root and the tongue's edge, and
 * where the ink is near the throat's ring; the rest of the palate and the floor thins like the paper */
const MOUTH_KEEP = { rim: 0.015, tooth: 0.008, tongue: 0.005, ring: [-0.42, -0.24] }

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
/** piecewise-linear through [x, value] knots (x descending or ascending), held past the ends */
const knotted = (knots: [number, number][], x: number) => {
  const k = knots[0]![0] > knots[knots.length - 1]![0] ? knots : [...knots].reverse()
  if (x >= k[0]![0]) return k[0]![1]
  for (let i = 1; i < k.length; i++) {
    const [x1, v1] = k[i]!
    const [x0, v0] = k[i - 1]!
    if (x >= x1) return v1 + ((v0 - v1) * (x - x1)) / (x0 - x1 || 1)
  }
  return k[k.length - 1]![1]
}

// ── shape ───────────────────────────────────────────────────────────────────
/** the kept variants (the user's picks): the real Komodo's shape (A) in its own colours (A) or the alebrije's (C) */
export const VARIANTS = ['AA', 'AC'] as const
export type KomodoVariant = (typeof VARIANTS)[number]
export type KomodoPalette = 'A' | 'C'
export const paletteOf = (v: KomodoVariant) => v[1] as KomodoPalette

/** One shape. Head-local numbers (x forward, y up, z left; the head is level) are × headK; the rest is world (fox units). */
interface Shape {
  headK: number
  headC: V3
  /** the skull (long and flat-topped) and the jowls at its lower back (left; mirrored) */
  skull: { c: V3; r: V3 }
  cheek: { c: V3; r: V3 }
  /** the snout: the x of its end point (its round cap adds the end radius), its half-width at the base and the end, and
   * its height over its width */
  snout: { end: number; r: [number, number]; flat: number }
  /** the lower jaw's height over its width */
  jawFlat: number
  /** the mouth's corner (head-local x), under the eye's rear */
  corner: number
  /** the brow ridge over each eye (left; mirrored) */
  brow: { c: V3; r: V3 }
  /** the eye: cast from `from` (head-local, inside the head) along `dir` (z per side) onto the head's side */
  eye: { from: V3; dir: V3 }
  /** the throat: a baggy pouch under the jaw's rear and the neck (head-local centre and radii), and `folds` loose skin
   * folds hung round it (each a soft ridge round the underside from one side to the other), from `from` to `to`
   * (head-local x), `r` thick (world) */
  throat: { c: V3; r: V3; folds: number; from: number; to: number; r_: number }
  /** the torso's axis (chest → hips) and radii, its height over its width; the belly's and hips' ellipsoids */
  torso: { pts: [V3, V3]; r: [number, number]; flat: number }
  belly: { c: V3; r: V3 }
  hips: { c: V3; r: V3 }
  neck: { pts: V3[]; r: number[] }
  /** the tail's axis and radii (its width over its height `flat`) */
  tail: { pts: V3[]; r: number[]; flat: number }
  /** each leg (left): shoulder/hip → elbow/knee → wrist/ankle, the limb's radii, the toes' lengths and their angles
   * (rad from straight ahead toward the outside); the palm's radii */
  legs: Record<'F' | 'B', { pts: V3[]; r: number[]; toes: number[]; spread: number[] }>
  palm: V3
  toeR: number
  /** the claws' length (world) */
  claw: number
  /** the chest and hips turn about here; the head about the neck's base */
  mid: V3
  headPivot: V3
}

/** A — Komodo dragon: the real proportions from the photos (side-walking.jpg: the head ≈ 0.13 of the length, the back
 * ≈ 0.1 of the length off the ground, a deep barrel, a tail as long as the snout–vent length; head-close.jpg: a long
 * low head, depth ≈ 0.45 of its length, the eye small and set back, the baggy folded throat). Nose to tail tip ≈ 5.4
 * (1.8 fox lengths), the back ≈ 0.5 high. */
const SHAPE_A: Shape = {
  headK: 1.58,
  headC: [1.7, 0.5, 0],
  skull: { c: [0, 0.004, 0], r: [0.16, 0.066, 0.072] },
  cheek: { c: [-0.07, -0.036, 0.045], r: [0.12, 0.068, 0.064] },
  snout: { end: 0.25, r: [0.068, 0.052], flat: 0.76 },
  jawFlat: 0.62,
  corner: -0.035,
  brow: { c: [0.0, 0.055, 0.046], r: [0.075, 0.021, 0.028] },
  eye: { from: [0.0, 0.024, 0], dir: [0.38, 0.2, 1] },
  throat: { c: [-0.2, -0.095, 0], r: [0.14, 0.07, 0.07], folds: 4, from: -0.1, to: -0.29, r_: 0.016 },
  torso: {
    pts: [
      [1.02, 0.46, 0],
      [-0.38, 0.45, 0],
    ],
    r: [0.26, 0.26],
    flat: 0.85,
  },
  belly: { c: [0.3, 0.31, 0], r: [0.68, 0.16, 0.25] },
  hips: { c: [-0.36, 0.44, 0], r: [0.24, 0.19, 0.22] },
  neck: {
    pts: [
      [1.0, 0.48, 0],
      [1.46, 0.51, 0],
    ],
    r: [0.23, 0.165],
  },
  tail: {
    pts: [
      [-0.38, 0.44, 0],
      [-0.85, 0.37, 0],
      [-1.35, 0.28, 0],
      [-1.9, 0.18, 0],
      [-2.45, 0.105, 0],
      [-2.95, 0.062, 0],
      [-3.35, 0.04, 0],
    ],
    r: [0.22, 0.195, 0.16, 0.122, 0.085, 0.052, 0.026],
    flat: 0.84,
  },
  legs: {
    F: {
      pts: [
        [1.0, 0.41, 0.18],
        [0.94, 0.32, 0.45],
        [1.0, 0.075, 0.46],
      ],
      r: [0.12, 0.088, 0.068],
      toes: [0.07, 0.09, 0.1, 0.095, 0.075],
      spread: [-0.5, -0.1, 0.3, 0.7, 1.1],
    },
    B: {
      pts: [
        [-0.34, 0.4, 0.18],
        [-0.2, 0.33, 0.48],
        [-0.36, 0.075, 0.48],
      ],
      r: [0.15, 0.1, 0.072],
      toes: [0.07, 0.09, 0.11, 0.11, 0.08],
      spread: [-0.3, 0.1, 0.45, 0.8, 1.3],
    },
  },
  palm: [0.058, 0.032, 0.052],
  toeR: 0.023,
  claw: 0.05,
  mid: [0.35, 0.46, 0],
  headPivot: [1.22, 0.5, 0],
}

/** The head's frame: head-local (x forward, y up, z left; the head is level) ↔ komodo space. */
interface Head {
  K: number
  C: V3
  at: (l: V3) => V3
  local: (p: V3) => V3
}
const headFrame = (s: Shape): Head => ({
  K: s.headK,
  C: s.headC,
  at: (l) => add(s.headC, l, s.headK),
  local: (p) => mul(sub(p, s.headC), 1 / s.headK),
})

/** where the snout starts (head-local x) */
const SNOUT_FROM = 0.04
/** the lower jaw: from under the jowls (`from` behind the mouth's corner) forward to `end` past the snout's end; its
 * half-width the snout's less `inset`, its top `overlap` over the snout's underside */
const JAW_PART = { from: -0.05, inset: 0.008, overlap: 0.01, end: 0.008 }

/** leg keys (left legs at +z) */
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
const legPts = (s: Shape, k: LegKey): V3[] => s.legs[k[0] as 'F' | 'B'].pts.map(([x, y, z]) => [x, y, z * legSide(k)])
/** the legs' union with each other (only closes slivers; no web), and their blend onto the body */
const LEG_UNION_K = 0.008
const LEG_K = 0.06
/** the claws: dark points at the toes' tips */
const CLAW_R: V3 = [0.017, 0.0085, 0.0085]

/** the elbow's / knee's place along its leg (0 shoulder … 1 wrist), where the upper bone hands over to the lower */
const elbowT = (s: Shape, k: LegKey) => {
  const [a, b, c] = legPts(s, k) as [V3, V3, V3]
  const l1 = Math.hypot(...sub(b, a))
  return l1 / (l1 + Math.hypot(...sub(c, b)))
}

/** A part made of sub-parts blended together; `sub` says which one is nearest (for painting). */
interface Compound extends Part {
  sub(x: number, y: number, z: number): number
}

/** One leg: the tapered limb, a small palm under the wrist, five long toes splayed round its front and outer edge
 * (each a tapering tube along the ground), a dark claw on each, blended into one piece, the sole cut flat.
 * Sub-parts: 0 limb, 1 palm, then the toes, then the claws. */
/** One leg: the thick tapered limb, a broad palm under the wrist, five stout toes splayed round its front and outer edge
 * (each a tapering tube along the ground), a dark curved claw hooking down off each, blended into one piece, the sole
 * cut flat. Sub-parts: 0 limb, 1 palm, then the toes, then the claws. */
function legPart(s: Shape, k: LegKey): Compound {
  const side = legSide(k)
  const fb = k[0] as 'F' | 'B'
  const L = s.legs[fb]
  const pts = legPts(s, k)
  const limb = tube(`leg${k}`, pts, L.r, 0, [0, -1, 0])
  const wrist = pts[2]!
  const pc: V3 = [wrist[0], s.palm[1] * 0.85, wrist[2] + 0.01 * side]
  const palm = ellipsoid('palm', pc, s.palm, 0)
  const toes: Part[] = []
  const claws: Part[] = []
  L.toes.forEach((len, i) => {
    const a = L.spread[i]!
    const along: V3 = [Math.cos(a), 0, Math.sin(a) * side]
    const root = add(pc, along, s.palm[0] * 0.5)
    const mid: V3 = add(add(root, along, len * 0.5), [0, -0.003, 0])
    const tip: V3 = add(add(root, along, len), [0, -0.006, 0])
    toes.push(tube('toe', [root, mid, tip], [s.toeR * 1.1, s.toeR, s.toeR * 0.85], 0, [0, 1, 0]))
    // the claw: out of the toe's tip, curving down to a point on the ground
    const C = s.claw
    const c0 = add(tip, along, s.toeR * 0.4)
    const c1 = add(add(c0, along, C * 0.55), [0, 0.002, 0])
    const c2: V3 = add(add(c0, along, C), [0, -c0[1] + 0.004, 0])
    claws.push(tube('claw', [c0, c1, c2], [s.toeR * 0.62, s.toeR * 0.42, 0.0045], 0, [0, 1, 0]))
  })
  const subs = [limb, palm, ...toes, ...claws]
  const raw = (x: number, y: number, z: number) => {
    let d = smin(limb.dist(x, y, z), palm.dist(x, y, z), 0.035)
    for (const t of toes) d = smin(d, t.dist(x, y, z), 0.012)
    for (const c of claws) d = smin(d, c.dist(x, y, z), 0.004)
    return -smin(-d, y, 0.006)
  }
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const q of subs)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i]!, q.bc[i]! - q.br)
      hi[i] = Math.max(hi[i]!, q.bc[i]! + q.br)
    }
  return {
    name: `leg${k}`,
    k: LEG_K,
    bc: mul(add(lo, hi), 0.5),
    br: Math.hypot(...sub(hi, lo)) / 2,
    dist: raw,
    info: (x, y, z, out) => limb.info(x, y, z, out),
    sub: (x, y, z) => {
      let best = 0
      let bd = Infinity
      subs.forEach((q, i) => {
        const d = q.dist(x, y, z)
        if (d < bd) {
          bd = d
          best = i
        }
      })
      return best
    },
  }
}
const FIRST_CLAW = 2 + 5

/**
 * A flattened tube along head-local points (their y the axis's height as drawn), each cross-section an ellipse
 * `radius` wide and `flat` × that high. PartInfo.a is 0 at the underside.
 */
function flatTube(h: Head, name: string, pts: V3[], radii: number[], flat: number, k: number): Part {
  const c = h.at(pts[0]!)
  const raw = pts.map((l) => {
    const w = h.at(l)
    return [w[0], c[1] + (w[1] - c[1]) / flat, w[2]] as V3
  })
  return squashed(
    tube(
      name,
      raw,
      radii.map((r) => r * h.K),
      k,
      [0, -1, 0],
    ),
    c,
    [0, 1, 0],
    flat,
  )
}

/** the snout's half-width at head-local x, and its underside's height there (the mouth runs along it) */
const snoutR = (s: Shape, x: number) => s.snout.r[0] + (s.snout.r[1] - s.snout.r[0]) * Math.min(1, Math.max(0, (x - SNOUT_FROM) / (s.snout.end - SNOUT_FROM)))
const snoutBottom = (s: Shape, x: number) => -snoutR(s, x) * s.snout.flat

/** The head's parts (each blended into what came before): skull, jowls, snout, lower jaw, brows. */
function headParts(s: Shape, h: Head): Part[] {
  const parts: Part[] = []
  const ell = (name: string, c: V3, r: V3, k: number) => ellipsoid(name, h.at(c), mul(r, h.K), k * h.K)
  parts.push(ell('skull', s.skull.c, s.skull.r, 0.05))
  parts.push(ell('cheekL', s.cheek.c, s.cheek.r, 0.05))
  parts.push(ell('cheekR', [s.cheek.c[0], s.cheek.c[1], -s.cheek.c[2]], s.cheek.r, 0.05))
  // the snout: its top easing down from the skull's toward the blunt tip
  parts.push(flatTube(h, 'snout', [[SNOUT_FROM, 0, 0], [s.snout.end, 0, 0]], [s.snout.r[0], s.snout.r[1]], s.snout.flat, 0.06 * h.K))
  // the lower jaw, a little narrower than the snout, running back under the jowls
  const jawPts: V3[] = []
  const jawR: number[] = []
  for (const x of [s.corner + JAW_PART.from, SNOUT_FROM, (SNOUT_FROM + s.snout.end) / 2, s.snout.end + JAW_PART.end]) {
    const r = snoutR(s, Math.max(x, SNOUT_FROM)) - JAW_PART.inset
    jawPts.push([x, snoutBottom(s, x) + JAW_PART.overlap - r * s.jawFlat, 0])
    jawR.push(r)
  }
  parts.push(flatTube(h, 'jaw', jawPts, jawR, s.jawFlat, 0.04 * h.K))
  // the brow ridges over the eyes (the eyes sit flush under them, never on turrets)
  for (const side of [1, -1]) parts.push(ell(side === 1 ? 'browL' : 'browR', [s.brow.c[0], s.brow.c[1], s.brow.c[2] * side], s.brow.r, 0.03))
  return parts
}

function coreParts(s: Shape, h: Head): Part[] {
  const parts: Part[] = []
  // a long low torso (a little deeper than wide toward the belly), the hips carrying into the tail
  parts.push(squashed(tube('torso', s.torso.pts, s.torso.r, 0, [0, -1, 0]), s.torso.pts[0], [0, 1, 0], s.torso.flat))
  parts.push(ellipsoid('belly', s.belly.c, s.belly.r, 0.08))
  parts.push(ellipsoid('hips', s.hips.c, s.hips.r, 0.08))
  parts.push(tube('neck', s.neck.pts, s.neck.r, 0.08, [0, -1, 0]))
  parts.push(...headParts(s, h))
  parts.push(squashed(tube('tail', s.tail.pts, s.tail.r, 0.08, [0, -1, 0]), [0, 0, 0], [0, 0, 1], s.tail.flat))
  return parts
}

/** the tail's length along its axis */
const tailLength = (s: Shape) => {
  let l = 0
  for (let i = 1; i < s.tail.pts.length; i++) l += Math.hypot(...sub(s.tail.pts[i]!, s.tail.pts[i - 1]!))
  return l
}
/** the tail's axis point `d` along it from its root */
const tailAt = (s: Shape, d: number): { p: V3; r: number } => {
  let left = d
  for (let i = 1; i < s.tail.pts.length; i++) {
    const a = s.tail.pts[i - 1]!
    const b = s.tail.pts[i]!
    const l = Math.hypot(...sub(b, a))
    if (left <= l || i === s.tail.pts.length - 1) {
      const k = Math.min(1, left / l)
      return { p: add(a, sub(b, a), k), r: s.tail.r[i - 1]! + (s.tail.r[i]! - s.tail.r[i - 1]!) * k }
    }
    left -= l
  }
  return { p: s.tail.pts[s.tail.pts.length - 1]!, r: s.tail.r[s.tail.r.length - 1]! }
}

/** The throat: a baggy pouch under the jaw's rear and the neck's front, its top buried in them, and loose skin folds
 * hung round it: each a soft ridge (a tube through points cast onto the pouch round its underside, from one side up to
 * the other), leaning back a little as it goes up, so the throat reads as slack folded skin (head-close.jpg). */
function throatParts(s: Shape, h: Head, without: Field): Part[] {
  const T = s.throat
  const out: Part[] = [ellipsoid('throat', h.at(T.c), mul(T.r, h.K), 0.05 * h.K)]
  const pouch = (x: number, y: number, z: number) => smin(without(x, y, z), out[0]!.dist(x, y, z), 0.05 * h.K)
  for (let i = 0; i < T.folds; i++) {
    const x = T.from + ((T.to - T.from) * i) / Math.max(1, T.folds - 1)
    const c = h.at([x, T.c[1] + T.r[1] * 0.35, 0])
    const pts: V3[] = []
    for (let a = -1.25; a <= 1.2501; a += 0.25) {
      // straight down at a = 0, round to each side; the fold leans back as it rises
      const dir: V3 = [-0.25 * Math.abs(Math.sin(a)), -Math.cos(a), Math.sin(a)]
      const { p, n } = hitSurface(pouch, c, dir, 0.6)
      pts.push(add(p, n, T.r_ * 0.15))
    }
    const radii = pts.map((_, j) => T.r_ * (0.55 + 0.45 * Math.sin((Math.PI * j) / (pts.length - 1))))
    out.push(tube('fold', pts, radii, 0.012, [0, 1, 0]))
  }
  return out
}

/** The whole body field: the core (with its throat) and the legs' union blended onto it. */
function assemble(parts: Part[]): Field {
  const legs = parts.filter((p) => p.name.startsWith('leg'))
  const body = fieldOf(parts.filter((p) => !legs.includes(p)))
  return (x, y, z) => {
    const d = body(x, y, z)
    let l = Infinity
    for (const p of legs) {
      if (Math.hypot(x - p.bc[0], y - p.bc[1], z - p.bc[2]) - p.br > Math.min(l, d + LEG_K)) continue
      l = smin(l, p.dist(x, y, z), LEG_UNION_K)
    }
    return smin(d, l, LEG_K)
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['body', 'belly', 'throat', 'speckle', 'band1', 'band2', 'band3', 'claw'] as const
export type Region = (typeof REGIONS)[number]

/** A palette: the colours and where its markings go, laid relative to the parts (a tile's hash for the speckle, tile
 * columns along the torso between the shoulders and the hips, rings along the tail's own length), so it paints any
 * shape on purpose. */
export interface Palette {
  colors: Record<Region, Rgb>
  /** the share of the back's and flanks' cells painted as speckle (one region cell is under a tile, so tile by tile) */
  speckle: number
  /** cross bands over the back and flanks, evenly between the shoulders and the hips, each two tile columns wide,
   * cycling through these regions; or none */
  backBands: { count: number; regions: Region[] } | null
  /** the tail's rings: from `start` along it (× the tail's length), `count` of them evenly to `end`, `width` wide (model
   * units along the tail), cycling through these regions; or none */
  rings: { start: number; end: number; count: number; width: number; regions: Region[] } | null
  /** the forked tongue's colour (the stage's), and the lump of it resting on the mouth's floor */
  tongue: Rgb
  /** the eye's lid and rim colours (the stage's eye) */
  eye: { lid: string; rim: string; iris: string }
}

export const PALETTES: Record<KomodoPalette, Palette> = {
  // A — the real Komodo: dusky grey-brown with a faint ochre speckle, a paler belly, a lighter throat, dark claws, the
  // yellow tongue (head-close.jpg, tongue-out.jpg)
  A: {
    colors: {
      body: [0x7a, 0x6e, 0x60],
      belly: [0xb4, 0xa6, 0x8c],
      throat: [0x98, 0x8c, 0x78],
      speckle: [0xa8, 0x8a, 0x52],
      band1: [0x8c, 0x7e, 0x6a],
      band2: [0x8c, 0x7e, 0x6a],
      band3: [0x8c, 0x7e, 0x6a],
      claw: [0x2a, 0x24, 0x20],
    },
    speckle: 0.12,
    backBands: null,
    rings: null,
    tongue: [0xf0, 0xc8, 0x3c],
    eye: { lid: '#6e6356', rim: '#3a322a', iris: '#8c4a22' },
  },
  // C — an alebrije on a black dragon: bands of marigold, fuchsia and turquoise across the back and round the tail, a
  // scatter of marigold speckles between them, a deep plum belly and a turquoise throat
  C: {
    colors: {
      body: [0x24, 0x20, 0x28],
      belly: [0x4c, 0x2e, 0x52],
      throat: [0x1c, 0xb4, 0xb0],
      speckle: [0xf6, 0xa8, 0x22],
      band1: [0xfa, 0x9c, 0x18],
      band2: [0xec, 0x2a, 0x8a],
      band3: [0x18, 0xbc, 0xc0],
      claw: [0x12, 0x10, 0x14],
    },
    speckle: 0.1,
    backBands: { count: 6, regions: ['band1', 'band2', 'band3'] },
    rings: { start: 0.1, end: 0.85, count: 6, width: 0.07, regions: ['band2', 'band3', 'band1'] },
    tongue: [0xd8, 0x5c, 0xa8],
    eye: { lid: '#2a2630', rim: '#120e14', iris: '#e0a020' },
  },
}

/** regions without paper (plain colour): the claws */
export const BARE_REGIONS: Region[] = ['claw']
export const KOMODO_PAPER = (palette: KomodoPalette, tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTES[palette].colors[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** how far round from the underside (rad, 0 = straight down) the belly colour reaches, on the body, neck and tail; on
 * the lower jaw; on the jowls (their angle runs from straight up) */
const UNDER = { body: 1.05, tail: 0.85, jaw: 0.95, cheek: 2.3 }
/** …and only where the body's real surface faces down at least this much (its normal's y below it) */
const BELLY_NY = { head: -0.6, body: -0.45, throat: -0.7 }

const HEAD_PARTS = new Set(['skull', 'cheekL', 'cheekR', 'snout', 'jaw', 'browL', 'browR'])
const THROAT_PARTS = new Set(['throat', 'fold'])

interface PaintCtx {
  core: Field
  s: Shape
  pal: Palette
  tailLen: number
}

/**
 * Band layout. `jit` is ±half a tile (model units) per region cell. Body, neck, tail and head by their own part's
 * angle round it (the belly follows each form), bands along each part's own axis; the speckle by the cell's hash.
 */
function regionOf(part: Part, info: PartInfo, jit: number, p: V3, cell: [number, number, number], ctx: PaintCtx): Region {
  const { pal, s } = ctx
  const name = part.name
  if (name.startsWith('leg')) {
    const sub = (part as Compound).sub(...p)
    if (sub >= FIRST_CLAW) return 'claw'
    return hash(...cell, 3) < pal.speckle * 0.6 ? 'speckle' : 'body'
  }
  if (THROAT_PARTS.has(name)) return 'throat'
  const a = Math.abs(info.a) + jit * 2
  if (HEAD_PARTS.has(name)) {
    if (name === 'jaw' && a < UNDER.jaw) return 'belly'
    if ((name === 'cheekL' || name === 'cheekR') && a > UNDER.cheek) return 'belly'
    return hash(...cell, 3) < pal.speckle * 0.5 ? 'speckle' : 'body'
  }
  let under = false
  if (name === 'tail') under = a < UNDER.tail
  else if (name === 'belly' || name === 'hips') under = Math.PI - a < UNDER.body + (name === 'belly' ? 0.25 : 0)
  else under = a < UNDER.body
  if (under) return 'belly'
  // the tail's rings, whole round it above the belly, along its own length
  if (name === 'tail' && pal.rings) {
    const R = pal.rings
    const t = info.t
    for (let i = 0; i < R.count; i++) {
      const c = (R.start + ((R.end - R.start) * i) / Math.max(1, R.count - 1)) * ctx.tailLen
      if (Math.abs(t * ctx.tailLen - c) < R.width / 2) return R.regions[i % R.regions.length]!
    }
  }
  // the back's cross bands, two tile columns wide, evenly from the shoulders to the hips
  if ((name === 'torso' || name === 'hips' || name === 'belly') && pal.backBands) {
    const [fx, bx] = [s.torso.pts[0][0], s.torso.pts[1][0]]
    const n = pal.backBands.count
    for (let i = 0; i < n; i++) {
      const cx = fx - (fx - bx) * ((i + 0.5) / n)
      if (Math.abs(p[0] - cx) < TILE_W) return pal.backBands.regions[i % pal.backBands.regions.length]!
    }
  }
  return hash(...cell, 3) < pal.speckle ? 'speckle' : 'body'
}

/** the surface's facing up (its unit normal's y) measured over a wide step, so the blends where the legs and the neck
 * meet the body don't make it flicker from cell to cell */
const WIDE = 0.025
const wideNy = (f: Field, [x, y, z]: V3) => {
  const g: V3 = [f(x + WIDE, y, z) - f(x - WIDE, y, z), f(x, y + WIDE, z) - f(x, y - WIDE, z), f(x, y, z + WIDE) - f(x, y, z - WIDE)]
  return g[1] / (Math.hypot(...g) || 1)
}

function paint(parts: Part[], min: V3, dims: V3, ctx: PaintCtx): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        const cell = i + ni * (j + nj * k)
        let best = VOX * 3
        let part: Part | null = null
        for (const q of parts) {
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
        let r = regionOf(part, info, jit, p, [i, j, k], ctx)
        if (r === 'belly' && wideNy(ctx.core, p) > (HEAD_PARTS.has(part.name) ? BELLY_NY.head : part.name === 'neck' ? BELLY_NY.throat : BELLY_NY.body + jit * 4)) r = 'body'
        data[cell] = REGIONS.indexOf(r)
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
/** root · chest · hips · head (at the neck's base) · six tail bones · upper legs (shoulders/hips) · lower legs
 * (elbows/knees) · jaw · throat · tongue (the jaw's child: the stage's forked tongue rides it, no skin) */
export const BONES = [
  'root',
  'chest',
  'hips',
  'head',
  'tail1',
  'tail2',
  'tail3',
  'tail4',
  'tail5',
  'tail6',
  'upFL',
  'upFR',
  'upBL',
  'upBR',
  'lowFL',
  'lowFR',
  'lowBL',
  'lowBR',
  'jaw',
  'throat',
  'tongue',
] as const
export const BONE_PARENT: number[] = [-1, 0, 0, 1, 2, 4, 5, 6, 7, 8, 1, 1, 2, 2, 10, 11, 12, 13, 3, 3, 18]
export const HEAD_BONE = 3
export const JAW_BONE = 18
export const THROAT_BONE = 19
export const TONGUE_BONE = 20
export const TAIL_BONES = [4, 5, 6, 7, 8, 9]
const LEG_UP = 10
const LEG_LOW = 14
/** the tail bones' pivots, as fractions of the tail's length */
const TAIL_AT = [0.02, 0.15, 0.3, 0.46, 0.62, 0.78]

/** the spine's share split along x between the head (the neck's front), chest, hips and the tail bones: [bone, x]
 * knots, weights eased in between */
const spineKnots = (s: Shape): [number, number][] => {
  const T = tailLength(s)
  return [
    [HEAD_BONE, s.headC[0] - 0.16 * s.headK],
    [1, s.mid[0] + 0.25],
    [2, s.hips.c[0] + 0.02],
    ...TAIL_BONES.map((b, i) => [b, tailAt(s, T * (TAIL_AT[i]! + 0.07)).p[0]] as [number, number]),
  ]
}

/** skinning groups: 0 spine (split along x), 1 head, 2–5 legs, 6 throat */
const groupOf = (name: string) => {
  if (HEAD_PARTS.has(name)) return 1
  if (THROAT_PARTS.has(name)) return 6
  if (name.startsWith('leg')) return 2 + LEGS.indexOf(name.slice(3) as LegKey)
  return 0
}
const GROUPS = 7
/** how quickly a vertex's weight falls off with its distance to a group, past the nearest one */
const SKIN_TAU = 0.03

/** Bone weights (all 21) for a rest-pose point on the body; `throatShare` is how much of the head's weight the jaw
 * takes there (the throat stretching with it). Only the nearest leg counts (no webs). */
function skinner(s: Shape, parts: Part[], throatShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  const groups = parts.map((q) => groupOf(q.name))
  const elbows = LEGS.map((k) => elbowT(s, k))
  const knots = spineKnots(s)
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    const legOf: (Part | null)[] = [null, null, null, null]
    parts.forEach((q, qi) => {
      const g = groups[qi]!
      if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > d[g]!) return
      const dd = q.dist(...p)
      if (dd < d[g]!) {
        d[g] = dd
        if (g >= 2 && g < 6) legOf[g - 2] = q
      }
    })
    let leg = 2
    for (let g = 3; g < 6; g++) if (d[g]! < d[leg]!) leg = g
    for (let g = 2; g < 6; g++) if (g !== leg) d[g] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    // the spine, eased from knot to knot along x
    const sw = e[0]! / sum
    const x = p[0]
    const first = knots[0]!
    const last = knots[knots.length - 1]!
    if (x >= first[1]) w[first[0]] = sw
    else if (x <= last[1]) w[last[0]] = sw
    else
      for (let i = 0; i < knots.length - 1; i++) {
        const [b0, x0] = knots[i]!
        const [b1, x1] = knots[i + 1]!
        if (x > x0 || x < x1) continue
        const k = smooth(x0, x1, x)
        w[b0] = w[b0]! + sw * (1 - k)
        w[b1] = w[b1]! + sw * k
        break
      }
    w[HEAD_BONE] = w[HEAD_BONE]! + e[1]! / sum
    // the throat's folds hang off the head: half on the head, half on their own bone (which follows the jaw down)
    w[HEAD_BONE] = w[HEAD_BONE]! + (0.5 * e[6]!) / sum
    w[THROAT_BONE] = (0.5 * e[6]!) / sum
    // the leg splits between its upper and lower bone at the elbow / knee, along the limb
    const li = leg - 2
    const lw = e[leg]! / sum
    const lp = legOf[li]
    if (lw > 0 && lp) {
      lp.info(...p, info)
      const te = elbows[li]!
      const low = smooth(te - 0.08, te + 0.08, info.t)
      w[LEG_UP + li] = lw * (1 - low)
      w[LEG_LOW + li] = lw * low
    }
    // the jaw: the throat's skin behind the lower jaw stretches with it
    if (w[HEAD_BONE]! > 1e-4) {
      const j = throatShare(p)
      w[JAW_BONE] = w[HEAD_BONE]! * j
      w[HEAD_BONE] = w[HEAD_BONE]! * (1 - j)
    }
    return w
  }
}

/** The four biggest weights, renormalised, as skinIndex / skinWeight (`weights` of a vertex's position and index). */
function addSkin(geo: THREE.BufferGeometry, weights: (p: V3, v: number) => Float64Array) {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const idx = new Uint16Array(pos.count * 4)
  const wt = new Float32Array(pos.count * 4)
  const order = BONES.map((_, i) => i)
  for (let v = 0; v < pos.count; v++) {
    const w = weights([pos.getX(v), pos.getY(v), pos.getZ(v)], v)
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
const EYE_SINK = 0.038
/** the socket's sphere centre sits this far out from the surface, and its radius (× eye scale) */
const SOCKET_OUT = 0.035
const SOCKET_R = 0.08
/**
 * The mouth: ONE family of rays (the llama's, the cocodrilo's), so the line has no joint. Each ray leaves the snout's
 * middle at the height of its underside there, turning `yaw` round the tip; past π/2 it keeps pointing straight out
 * while its origin slides back along the head, `run` per radian, back to the corner under the eye's rear. Over the last
 * `kinkFrom` of the way the line rises `kink` (head-local): a slight droop at the corner (never a smile). `el`: the rays' tilt (rad);
 * `r`: the groove's radius at the front, along the side and at the corner (head-local).
 */
const MOUTH = { run: 0.1, kink: -0.01, kinkFrom: 0.82, el: -0.05, r: [0.0045, 0.0052, 0.004] as V3, steps: 60 }
/** samples along the finished line, and its smoothing passes */
const MOUTH_STEPS = 96
const MOUTH_SMOOTH = 30
/** the mouth's ink line: the amount added to the distance from it (see tileMaterial's `line`) */
const MOUTH_LINE = { side: -0.002, front: -0.0024 }
/** the line fades off inside the lip's edge (see lineAt) */
const LINE_UNDER = 500
/** The groove and the upper lip's bead: soft bell-shaped profiles across the line (the llama's `mouthCarve`). */
const GROOVE = { wide: 2.4, depth: 0.3, ends: 0.06, ink: -1.0, lip: 2.7, bead: { w: 2.2, h: 0.3 } }
/** The ink values of the mouth's parts (see mouthInk): the teeth; the mouth's inside, from the palate and the floor in
 * front to the throat at the back; the tongue; `clear` on the paper round them. */
const INK = { tooth: -0.075, palate: -0.2, tongue: -0.32, throat: -1.0, clear: 40 }
/** the throat's colours, from the rose just past the tongue's pink to the deep plum at the back */
const THROAT_RAMP: Rgb[] = Array.from({ length: 40 }, (_, i) => {
  const k = i / 39
  const [a, b] = [
    [0xd0, 0x74, 0x7c],
    [0x34, 0x0a, 0x1c],
  ] as const
  return [0, 1, 2].map((j) => Math.round(a[j]! + (b[j]! - a[j]!) * k ** 0.8)) as Rgb
})
/** the mouth's inside darkens toward the throat by its distance from the hinge's middle, `x` along and `z` across
 * (head-local, ellipse radii), from `from` of that distance out */
const THROAT_INK = { x: 0.2, z: 0.07, from: 0.25 }
/** The face's ink, in value order (the cocodrilo's): the mouth's line and the nostrils; the teeth's ivory; the palate
 * and floor a pale rosy pink-orange (the open-mouth photo); the tongue's pink; then to the plum throat. */
const mouthInk = (pale: Rgb, tongue: Rgb): Ink => [
  { below: 0.0028, color: [0x3a, 0x2a, 0x22] },
  { below: -0.0045, color: [0x1c, 0x12, 0x10] },
  { below: -0.022, color: [0x0c, 0x06, 0x06] },
  { below: -0.05, color: [0xfc, 0xf6, 0xe6] },
  { below: -0.1, color: pale },
  { below: -0.3, color: tongue },
  ...THROAT_RAMP.map((color, i) => ({ below: -0.34 - (0.64 * i) / (THROAT_RAMP.length - 1), color })),
]
/** the head's ink: its cut face (the palate) faces down, away from the lights, so its colour is lifted past white */
export const headInk = () => mouthInk([310, 200, 210], [310, 200, 210])
/** the lower jaw's: the floor's dusky pink and the resting tongue in the palette's tongue colour */
export const jawInk = (palette: KomodoPalette) => mouthInk([0xdc, 0x96, 0x9e], PALETTES[palette].tongue).slice(4)
/** On the lower jaw the ink runs through the floor's rim's edge on a slope (per model unit, from the pale band's top) */
const RIM_SLOPE = 10
const INK_FLOOR = -0.04
/**
 * The lower jaw (the cocodrilo's recipe): everything of the head under the mouth's surface, in front of its back face,
 * above `floorY` and nearer the jaw than the throat, cut off with a `fillet` along the mouth and meshed as a solid of
 * its own on the jaw bone. The hinge is `behind` the corners and `below` them (under the eye's rear, as on a real
 * skull: mouth-open.jpg); the back face a plane through the hinge's axis, `back` rad down from straight ahead. The jaw
 * bone takes a lower-jaw point's weight from none at the back face to all of it `bend` in front of it.
 */
const JAW = { behind: 0.025, below: 0.01, back: Math.PI / 2 + 0.08, floorY: 0.02, fillet: 0.004, bend: 0.05, rearSteps: 8 }
const jawShare = (front: number) => smooth(0, JAW.bend, front)
/** The throat stretches with the opening jaw (see the cocodrilo's THROAT) */
const THROAT = { len: 0.08, depth: 0.04 }
/**
 * The teeth: small rounded ivory cones meshed on their own, a row along both jaws (arc distance from the snout's front
 * middle, head-local), seated in the cut faces just inside the lips (see the cocodrilo's TEETH).
 */
const TEETH = {
  upper: [0.03, 0.065, 0.1, 0.135, 0.17],
  lower: [0.048, 0.083, 0.118, 0.153],
  r: 0.0058,
  tip: 0.55,
  len: 0.011,
  lower_: 1.0,
  lowerR: 1.0,
  root: 0.008,
  flare: 0.12,
  back: 0.75,
  gap: 0.015,
  rimGap: 0.002,
  splay: 0.002,
  splayLower: 0.001,
  segs: 6,
  rings: 2,
  tipRings: 1,
}
/** the lower jaw is drawn in under the upper teeth (see the cocodrilo's JAW_INSET) */
const JAW_INSET = { clear: 0.0025, depth: 0.026, fade: 0.04, teeth: false }
/** the cut faces keep a lip of paper this far in from the slit (head-local × K) */
const LIP = { head: 0.016, jaw: 0.014, rear: 0.016 }
/** the teeth's colour at the gum, easing to plain ivory */
const TOOTH_GUM = { color: [1, 0.8, 0.78] as V3, len: 0.3 }
/** the tongue: a thick pink lump on the mouth's floor (head-local centre x, and radii), standing `rise` over it */
const TONGUE = { x: 0.06, r: [0.075, 0.012, 0.028] as V3, rise: 0.002 }
/** The mouth's side walls when open: membranes closing the corners only (see the cocodrilo's MEMBRANE); in front the
 * gape stays open (a lizard has no cheeks there) */
const MEMBRANE = { inset: 0.016, reach: 0.06, notch: 0.6, fold: 0.006, off: 0.003, start: 0.4, cols: 10, rows: 4 }
const MEMBRANE_SHADE: { edge: Rgb; front: Rgb; fold: Rgb; hinge: Rgb; top: number } = {
  edge: [0x8a, 0x3a, 0x4c],
  front: [0xd0, 0x84, 0x88],
  fold: [0x4a, 0x14, 0x24],
  hinge: [0x2a, 0x08, 0x14],
  top: 0.3,
}
/** sRGB bytes → linear 0–1 (a vertex colour) */
const linear = (c: number) => {
  const v = c / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}
/** The nostrils: commas carved into the snout's sides near its tip, the tails sweeping back and up: the direction from
 * inside the tip (head-local, z per side) and radii (head-local). */
const NOSTRIL_AT: V3 = [0.55, 0.45, 0.72]
const NOSTRIL_HEAD: V3 = [0.0075, 0.0068, 0.008]
const NOSTRIL_TAIL: V3 = [0.009, 0.0045, 0.006]
const NOSTRIL_SHADE = { dark: 0.45, depth: 0.01 }

/** Eyes, nostrils, the mouth and the teeth, placed on the plain body field `f`. */
function face(f: Field, s: Shape, h: Head, eyeScale: number, throatSplit: (p: V3) => number) {
  const S = eyeScale
  const K = h.K
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, h.at([s.eye.from[0], s.eye.from[1], 0]), norm([s.eye.dir[0], s.eye.dir[1], s.eye.dir[2] * side]))
    return { p: add(p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * S), r: SOCKET_R * S }))

  // nostrils: on the snout's upper sides near the tip, the tails sweeping back and up
  const tipX = s.snout.end + s.snout.r[1]
  const noseC = h.at([s.snout.end - 0.01, 0, 0])
  const nostrils: Part[] = []
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, noseC, norm([NOSTRIL_AT[0], NOSTRIL_AT[1], NOSTRIL_AT[2] * side]))
    const along = norm(tangent([-1, 0.35, 0], n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.003 * K), mul(NOSTRIL_HEAD, K), 0, [along, across, n]))
    nostrils.push(ellipsoid('nostril', add(add(p, along, 0.008 * K), n, 0.002 * K), mul(NOSTRIL_TAIL, K), 0, [along, across, n]))
  }

  // the mouth: one line round the tip and back along each side to the corner
  const M = MOUTH
  const run = s.snout.end - s.corner
  const sweep = Math.PI / 2 + run / M.run
  const rough: { p: V3; r: number }[] = []
  for (let i = 0; i <= M.steps; i++) {
    const u = (2 * i) / M.steps - 1
    const side = u < 0 ? -1 : 1
    const psi = Math.abs(u) * sweep
    const yaw = Math.min(psi, Math.PI / 2)
    const back = Math.max(0, psi - Math.PI / 2) * M.run
    const k = back / run
    const x = s.snout.end - back
    const y = snoutBottom(s, x) + 0.005 + M.kink * smooth(M.kinkFrom, 1, k) ** 1.4
    const r = M.r[0] + (M.r[1] - M.r[0]) * smooth(0.5, 1, psi / (Math.PI / 2)) + (M.r[2] - M.r[1]) * smooth(0.7, 1, k)
    const d: V3 = [Math.cos(yaw) * Math.cos(M.el), Math.sin(M.el), Math.sin(yaw) * Math.cos(M.el) * side]
    const { p } = hitSurface(f, h.at([x, y, 0]), d, 0.6)
    rough.push({ p, r: r * K })
  }
  const cum = [0]
  for (let i = 1; i < rough.length; i++) cum.push(cum[i - 1]! + Math.hypot(...sub(rough[i]!.p, rough[i - 1]!.p)))
  const total = cum[cum.length - 1]!
  let line: V3[] = []
  const radii: number[] = []
  for (let i = 0, j = 0; i <= MOUTH_STEPS; i++) {
    const sl = (i / MOUTH_STEPS) * total
    while (j < rough.length - 2 && cum[j + 1]! < sl) j++
    const k = (sl - cum[j]!) / (cum[j + 1]! - cum[j]! || 1)
    line.push(add(mul(rough[j]!.p, 1 - k), rough[j + 1]!.p, k))
    radii.push(rough[j]!.r * (1 - k) + rough[j + 1]!.r * k)
  }
  const snap = (p: V3): V3 => {
    let q = p
    for (let it = 0; it < 6; it++) q = add(q, gradient(f, ...q), -f(...q))
    return q
  }
  for (let pass = 0; pass < MOUTH_SMOOTH; pass++) {
    line = line.map((p, i) => (i === 0 || i === line.length - 1 ? p : snap(add(mul(p, 0.5), add(line[i - 1]!, line[i + 1]!), 0.25))))
    for (let i = 1; i < radii.length - 1; i++) radii[i] = (radii[i - 1]! + 2 * radii[i]! + radii[i + 1]!) / 4
  }
  const up: V3 = [0, 1, 0]
  const surf = line.slice()
  const upper: V3[] = []
  const normals = line.map((p) => gradient(f, ...p))
  line.forEach((p, i) => {
    const u = norm(tangent(up, normals[i]!))
    upper.push(snap(add(p, u, radii[i]! * GROOVE.lip)))
    line[i] = add(p, u, -radii[i]! * GROOVE.ink)
  })
  const mouthBox = surf.reduce((a, q) => add(a, q, 1 / surf.length), [0, 0, 0] as V3)
  const mouthBoxR = Math.max(...surf.map((q) => Math.hypot(...sub(q, mouthBox)))) + 0.05
  const nearestOn = (P: V3[], p: V3): [number, number] => {
    let bd = Infinity
    let bt = 0
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i]!
      const ab = sub(P[i + 1]!, a)
      const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
      const dd = Math.hypot(...sub(add(a, ab, k), p))
      if (dd < bd) {
        bd = dd
        bt = i + k
      }
    }
    return [bd, bt]
  }
  const radiusAt = (t: number) => {
    const i = Math.min(radii.length - 2, Math.floor(t))
    return radii[i]! + (radii[i + 1]! - radii[i]!) * (t - i)
  }
  const mouthCarve = (p: V3) => {
    if (Math.hypot(...sub(p, mouthBox)) > mouthBoxR) return 0
    const [dg, tg] = nearestOn(surf, p)
    const rg = radiusAt(tg)
    const t = tg / MOUTH_STEPS
    const env = smooth(0, GROOVE.ends, t) * smooth(1, 1 - GROOVE.ends, t)
    let d = GROOVE.depth * rg * env * Math.exp(-((dg / (GROOVE.wide * rg)) ** 2))
    const [db, tb] = nearestOn(upper, p)
    const rb = radiusAt(tb)
    d -= GROOVE.bead.h * rb * env * Math.exp(-((db / (GROOVE.bead.w * rb)) ** 2))
    return d
  }

  // the hinge (head-local x, y), behind and below the corners, and the slit: the line, and a straight run from each
  // corner down and back to the hinge along the head's side
  const lineLocal = surf.map(h.local)
  const cornerL: V3 = [lineLocal[0]![0], lineLocal[0]![1], 0]
  const hingeL: [number, number] = [cornerL[0] - JAW.behind, cornerL[1] - JAW.below]
  const rear = (side: number) => {
    const out: V3[] = []
    for (let i = 0; i < JAW.rearSteps; i++) {
      const t = i / JAW.rearSteps
      const x = hingeL[0] + (cornerL[0] - hingeL[0]) * t
      const y = hingeL[1] + (cornerL[1] - hingeL[1]) * t
      out.push(h.local(hitSurface(f, h.at([x, y, 0]), [0, 0, side], 0.4).p))
    }
    return out
  }
  const rearR = rear(-1)
  const rearL = rear(1)
  const slitLocal = [...rearR, ...lineLocal, ...[...rearL].reverse()]
  const slitY = (x: number, z: number) => {
    let sw = 0
    let sy = 0
    for (const q of slitLocal) {
      const w = 1 / ((q[0] - x) ** 2 + (q[2] - z) ** 2 + 1e-4) ** 1.5
      sw += w
      sy += w * q[1]
    }
    return sy / sw
  }
  const backN: [number, number] = [Math.sin(JAW.back), Math.cos(JAW.back)]
  const jawDepths = (p: V3): [number, number] => {
    const l = h.local(p)
    return [(slitY(l[0], l[2]) - l[1]) * K, ((l[0] - hingeL[0]) * backN[0] + (l[1] - hingeL[1]) * backN[1]) * K]
  }
  const headC = h.at([0.05, -0.03, 0])
  const nearHead = (p: V3, r: number) => Math.hypot(p[0] - headC[0], p[1] - headC[1], p[2] - headC[2]) < r * K
  const HEAD_R = 0.36
  /** the lower jaw's region (signed, < 0 inside): under the mouth's surface, in front of its back face, off the ground,
   * and nearer the jaw than the throat (the throat stays on the body, on its own bone) */
  const jawRegion = (p: V3) => {
    const [under, front] = jawDepths(p)
    return Math.max(-under, -front, JAW.floorY - p[1], throatSplit(p))
  }
  const frontOf = (p: V3) => smooth(cornerL[0] - 0.02, cornerL[0] + 0.03, h.local(p)[0])
  const filletAt = (p: V3) => {
    const [under, front] = jawDepths(p)
    const back = Math.max(smooth(-0.004, 0.004, under - front), smooth(cornerL[0] + 0.004, cornerL[0] - 0.012, h.local(p)[0]))
    return JAW.fillet * (1 - back)
  }
  const slitMidX = lineLocal.reduce((a, q) => a + q[0], 0) / lineLocal.length
  const slitPlan = (l: V3): [number, number, number] => {
    let bd = Infinity
    let sign = 1
    let ox = 0
    let oz = 0
    for (let i = 0; i < slitLocal.length - 1; i++) {
      const a = slitLocal[i]!
      const b = slitLocal[i + 1]!
      const ex = b[0] - a[0]
      const ez = b[2] - a[2]
      const k = Math.min(1, Math.max(0, ((l[0] - a[0]) * ex + (l[2] - a[2]) * ez) / (ex * ex + ez * ez || 1)))
      const dx = l[0] - a[0] - ex * k
      const dz = l[2] - a[2] - ez * k
      const d = Math.hypot(dx, dz)
      if (d >= bd) continue
      bd = d
      let nx = -ez
      let nz = ex
      if (nx * (slitMidX - a[0]) + nz * -a[2] < 0) {
        nx = -nx
        nz = -nz
      }
      sign = dx * nx + dz * nz >= 0 ? 1 : -1
      const ln = Math.hypot(nx, nz) || 1
      ox = -nx / ln
      oz = -nz / ln
    }
    return [sign * bd * K, ox, oz]
  }
  const inwardAt = (l: V3) => slitPlan(l)[0]

  // the teeth: along each side from the snout's front middle, by arc length
  const arc = [0]
  for (let i = 1; i < surf.length; i++) arc.push(arc[i - 1]! + Math.hypot(...sub(surf[i]!, surf[i - 1]!)))
  const mid = arc[MOUTH_STEPS / 2]!
  const sampleAt = (d: number, side: number) => {
    let bi = MOUTH_STEPS / 2
    let bd = Infinity
    arc.forEach((a, i) => {
      if (lineLocal[i]![2] * side < 0) return
      const dd = Math.abs(Math.abs(a - mid) - d)
      if (dd < bd) {
        bd = dd
        bi = i
      }
    })
    return bi
  }
  const toothK = (d: number) => 1 + (TEETH.back - 1) * (d / TEETH.upper[TEETH.upper.length - 1]!)
  const upperWidth = (d: number) => 2 * TEETH.r * toothK(d) * (1 + TEETH.flare) * K
  const insetKnots = TEETH.upper.map((d) => [h.local(surf[sampleAt(d * K, 1)]!)[0], (JAW_INSET.teeth ? upperWidth(d) + TEETH.gap * K : 0) + JAW_INSET.clear * K] as const)
  const insetD = (x: number) => {
    const n = insetKnots.length
    if (x >= insetKnots[0]![0]) return insetKnots[0]![1]
    if (x <= insetKnots[n - 1]![0]) return insetKnots[n - 1]![1]
    for (let i = 0; i < n - 1; i++) {
      const [x0, d0] = insetKnots[i]!
      const [x1, d1] = insetKnots[i + 1]!
      if (x <= x0 && x >= x1) return d0 + ((d1 - d0) * (x - x0)) / (x1 - x0 || 1)
    }
    return insetKnots[n - 1]![1]
  }
  const jawPushed = (p: V3): V3 => {
    if (!nearHead(p, HEAD_R)) return p
    const under = jawDepths(p)[0]
    const J = JAW_INSET
    if (under > (J.depth + J.fade) * K) return p
    const fr = frontOf(p)
    if (fr <= 0) return p
    const l = h.local(p)
    const [, ox, oz] = slitPlan(l)
    const amt = insetD(l[0]) * fr * (1 - smooth(J.depth * K, (J.depth + J.fade) * K, under))
    return [p[0] + ox * amt, p[1], p[2] + oz * amt]
  }

  interface Tooth {
    root: V3
    gum: V3
    tip: V3
    r: number
    upper: boolean
  }
  const teeth: Tooth[] = []
  for (const lowerRow of [false, true])
    for (const d of lowerRow ? TEETH.lower : TEETH.upper)
      for (const side of [1, -1]) {
        const k = toothK(d)
        const i = sampleAt(d * K, side)
        const q = surf[i]!
        const n = normals[i]!
        const out = norm([n[0], 0, n[2]])
        const r = TEETH.r * k * (lowerRow ? TEETH.lowerR : 1) * K
        const len = TEETH.len * k * (lowerRow ? TEETH.lower_ : 1) * K
        const wide = r * (1 + TEETH.flare)
        const inward = lowerRow ? insetD(h.local(q)[0]) + (LIP.jaw + TEETH.rimGap) * K + wide : TEETH.gap * K + wide
        const g0 = add(q, out, -inward)
        const gl = h.local(g0)
        const gum: V3 = [g0[0], h.at([0, slitY(gl[0], gl[2]), 0])[1], g0[2]]
        const dir = norm(add([0, lowerRow ? len : -len, 0], out, (lowerRow ? TEETH.splayLower : TEETH.splay) * K))
        teeth.push({ root: add(gum, dir, -TEETH.root * k * K), gum, tip: add(gum, dir, len), r, upper: !lowerRow })
      }

  const lineTaper = (t: number) => {
    const m = Math.abs(t - 0.5) * 2
    return MOUTH_LINE.side + (MOUTH_LINE.front - MOUTH_LINE.side) * (1 - smooth(0.1, 0.3, m)) + 0.004 * smooth(0.95, 1, m)
  }
  const lineAt = (p: V3, part: 'head' | 'jaw'): [number, number, number, number] => {
    if (part === 'jaw' || Math.hypot(...sub(p, mouthBox)) > mouthBoxR) return [0.1, 0, 0, 0]
    const l = h.local(p)
    if (inwardAt(l) > LIP.head * K && Math.abs(slitY(l[0], l[2]) - l[1]) * K < 0.004) return [0.1, 0, 0, 0]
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
      const n = norm(add(mul(normals[i]!, 1 - k), normals[i + 1]!, k))
      const t = tangent(off, n)
      best = [t[0], t[1], t[2], lineTaper((i + k) / (line.length - 1))]
    }
    const under = 1 + LINE_UNDER * Math.max(0, inwardAt(l))
    return [best[0] * under, best[1] * under, best[2] * under, best[3]]
  }

  const near = (g: Part, p: V3, m: number) => Math.hypot(p[0] - g.bc[0], p[1] - g.bc[1], p[2] - g.bc[2]) - g.br < m
  const nearest = (list: Part[], p: V3, m: number) => {
    let d = 1
    for (const g of list) if (near(g, p, m)) d = Math.min(d, g.dist(...p))
    return d
  }

  /** the face carved into a field, the jaw still on: sockets, the lip's bead, the nostrils */
  const whole =
    (base: Field): Field =>
    (x, y, z) => {
      const p: V3 = [x, y, z]
      let d = base(x, y, z)
      for (const sk of sockets) d = -smin(-d, Math.hypot(x - sk.c[0], y - sk.c[1], z - sk.c[2]) - sk.r, 0.016)
      d += mouthCarve(p)
      for (const o of nostrils) if (near(o, p, 0.02)) d = -smin(-d, o.dist(x, y, z), 0.005)
      return d
    }
  /** the head and body: the carved field with the lower jaw cut away (its cut face is the palate) */
  const head = (base: Field): Field => {
    const w = whole(base)
    return (x, y, z) => {
      const d = w(x, y, z)
      const p: V3 = [x, y, z]
      if (!nearHead(p, HEAD_R)) return d
      return -smin(-d, jawRegion(p), filletAt(p))
    }
  }
  const tongue = (() => {
    const c = h.at([TONGUE.x, slitY(TONGUE.x, 0) - TONGUE.r[1] + TONGUE.rise, 0])
    return ellipsoid('tongue', c, mul(TONGUE.r, K), 0)
  })()
  /** the lower jaw alone: the carved field (drawn in at its top edge) inside the jaw's region, the tongue on its floor */
  const jaw = (base: Field): Field => {
    const w = whole(base)
    return (x, y, z) => {
      const p: V3 = [x, y, z]
      const d = w(x, y, z)
      const j = -smin(-w(...jawPushed(p)), -jawRegion(p), filletAt(p))
      return Math.min(j, Math.max(tongue.dist(x, y, z), d + 0.02))
    }
  }
  const wholeF = whole(f)

  const inkAt = (p: V3, part: 'head' | 'jaw') => {
    const depth = Math.max(0, -f(...p))
    const o = nearest(nostrils, p, 0.02)
    let ink = o < 0.04 ? Math.max(INK_FLOOR, o + 0.005 - 1.5 * depth) : 1
    if (!nearHead(p, HEAD_R)) return ink
    const l = h.local(p)
    const w = wholeF(...p)
    const fr = frontOf(p)
    const onMouth = Math.abs(slitY(l[0], l[2]) - l[1]) * K < 0.012 * K
    const lip = (part === 'head' ? LIP.head * K : insetD(l[0]) + LIP.jaw * K) * fr + LIP.rear * K * (1 - fr)
    if (onMouth && inwardAt(l) > lip && Math.abs(jawRegion(p)) < 0.012 * K) {
      const r = Math.hypot((l[0] - hingeL[0]) / THROAT_INK.x, l[2] / THROAT_INK.z)
      ink = INK.throat + (INK.palate - INK.throat) * smooth(THROAT_INK.from, 1, r)
      if (part === 'jaw') ink = Math.max(ink, -0.1 - RIM_SLOPE * (inwardAt(l) - lip))
    } else if (onMouth && inwardAt(l) > lip - 0.012 && Math.abs(jawRegion(p)) < 0.012 * K) ink = part === 'jaw' ? -0.1 - RIM_SLOPE * (inwardAt(l) - lip) : INK.clear
    if (part === 'jaw' && w < -0.006 && tongue.dist(...p) < 0.004 && ink < 0) ink += (INK.tongue - ink) * smooth(0.0005, 0.0035, -jawDepths(p)[0])
    return ink
  }
  const shadeAt = (p: V3) => {
    if (nearest(nostrils, p, 0.02) > 0.008) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / NOSTRIL_SHADE.depth))
    return 1 - NOSTRIL_SHADE.dark * k * k * (3 - 2 * k)
  }
  const nearFeature = (p: V3) => {
    if (nearest(nostrils, p, 0.02) < 0.015) return true
    if (Math.hypot(...sub(p, mouthBox)) > mouthBoxR) return false
    return surf.some((q) => Math.hypot(...sub(p, q)) < 0.025)
  }

  // the membranes at the mouth's corners (the cocodrilo's)
  const cheek = { pts: [] as V3[], tris: [] as number[], colors: [] as number[], blend: [] as number[], groups: [] as number[] }
  const MB = MEMBRANE
  const sidePath = (side: number) => {
    const rearRun = side > 0 ? rearL : rearR
    const fwd = side > 0 ? lineLocal.slice().reverse() : lineLocal
    const onSide = fwd.filter((_, i) => i < fwd.length / 2)
    const pts = [...rearRun, ...onSide]
    const arcs = [0]
    for (let i = 1; i < pts.length; i++) arcs.push(arcs[i - 1]! + Math.hypot(...sub(pts[i]!, pts[i - 1]!)))
    return { pts, arcs, corner: arcs[rearRun.length]! }
  }
  for (const side of [1, -1]) {
    const { pts, arcs, corner } = sidePath(side)
    const at = (a: number): [V3, number, number] => {
      let i = 0
      while (i < arcs.length - 2 && arcs[i + 1]! < a) i++
      const k = Math.min(1, Math.max(0, (a - arcs[i]!) / (arcs[i + 1]! - arcs[i]! || 1)))
      const A = pts[i]!
      const B = pts[i + 1]!
      const nx = -(B[2] - A[2]) * -side
      const nz = (B[0] - A[0]) * -side
      const ln = Math.hypot(nx, nz) || 1
      return [add(A, sub(B, A), k), nx / ln, nz / ln]
    }
    const base = cheek.pts.length
    const J = MB.cols
    const R = MB.rows
    for (let r = 0; r <= R; r++) {
      const v = r / R
      const bow = Math.sin(Math.PI * v)
      const len = corner + MB.reach * (1 - MB.notch * bow)
      for (let j = 0; j <= J; j++) {
        const a = MB.start * corner + (j / J) * (len - MB.start * corner)
        const [q, nx, nz] = at(a)
        const inset = MB.inset + MB.fold * bow * smooth(0, 0.04, a)
        const x = q[0] + nx * inset
        const z = q[2] + nz * inset
        cheek.pts.push(h.at([x, slitY(x, z) + MB.off * (2 * v - 1) * smooth(corner, corner + 0.06, a), z]))
        cheek.blend.push(v)
        const MS = MEMBRANE_SHADE
        const toHinge = 1 - smooth(0, corner + 0.02, a)
        const c = [0, 1, 2].map((i) => {
          const lining = MS.edge[i]! + (MS.front[i]! - MS.edge[i]!) * smooth(corner, corner + MB.reach, a)
          const edge = lining + (MS.hinge[i]! - lining) * MS.top * (1 - v)
          const fold = edge + (MS.fold[i]! - edge) * bow
          return fold + (MS.hinge[i]! - fold) * toHinge
        })
        cheek.colors.push(...c.map(linear))
      }
    }
    const tris: number[] = []
    for (let r = 0; r < R; r++)
      for (let j = 0; j < J; j++) {
        const a0 = base + r * (J + 1) + j
        const b0 = a0 + 1
        const a1 = a0 + J + 1
        const b1 = a1 + 1
        if (side > 0) tris.push(a0, b0, a1, a1, b0, b1)
        else tris.push(a0, a1, b0, a1, b1, b0)
      }
    cheek.tris.push(...tris)
    cheek.groups.push(tris.length)
  }

  const hinge = h.at([hingeL[0], hingeL[1], 0])
  const throatWeight = (p: V3) => {
    if (!nearHead(p, HEAD_R)) return 0
    const [under, front] = jawDepths(p)
    return smooth(-THROAT.len * K, 0, front) * smooth(0, THROAT.depth * K, under) * (1 - smooth(0.004, 0.012, front))
  }
  const jawWeight = (p: V3) => {
    const [under, front] = jawDepths(p)
    return Math.max(jawShare(front), smooth(0, THROAT.depth * K, under))
  }
  const nose = hitSurface(f, noseC, [1, 0.3, 0]).p
  // the bite: the front of the closed mouth, just behind the tip (rest pose)
  const biteX = s.snout.end - 0.02
  const bite = h.at([biteX, slitY(biteX, 0), 0])
  const tongueC = h.at([TONGUE.x, slitY(TONGUE.x, 0) + TONGUE.rise * 0.5, 0])
  const jawBox = {
    min: [h.at([hingeL[0] - 0.1, 0, 0])[0], h.at([0, -0.2, 0])[1], -0.2] as V3,
    max: [h.at([tipX + 0.04, 0, 0])[0], h.at([0, 0.05, 0])[1], 0.2] as V3,
  }
  const nearMouth = (p: V3) => {
    if (!nearHead(p, HEAD_R)) return false
    const [under, front] = jawDepths(p)
    return Math.abs(under) < 0.035 && front > -0.015
  }
  const mouthInside = (p: V3, part: 'head' | 'jaw') => {
    if (!nearMouth(p)) return false
    const l = h.local(p)
    const fr = frontOf(p)
    const lip = (part === 'head' ? LIP.head * K : insetD(l[0]) + LIP.jaw * K) * fr + LIP.rear * K * (1 - fr)
    if (inwardAt(l) < lip + MOUTH_KEEP.rim * K) return false
    if (teeth.some((t) => Math.hypot(...sub(p, t.gum)) < t.r * (1 + TEETH.flare) + MOUTH_KEEP.tooth * K)) return false
    return part === 'head' || Math.abs(tongue.dist(...p)) > MOUTH_KEEP.tongue * K
  }
  // the forked tongue's root (the stage's, on the tongue bone): inside the shut mouth, far enough back that the fork's
  // tips rest just behind the lips, level with the slit's front
  const tipL = s.snout.end + s.snout.r[1]
  const tongueRoot = h.at([tipL - 0.035 - TONGUE_LEN, slitY(tipL - 0.06, 0) - 0.003, 0])
  return { eyes, nose, mouth: line, bite, tongue: tongueC, tongueRoot, hinge, head, jaw, jawBox, cheek, nearFeature, nearMouth, mouthInside, inkAt, lineAt, shadeAt, throatWeight, jawWeight, teeth }
}

/**
 * The teeth as one mesh (the cocodrilo's toothGeometry): a lathe round each tooth's axis, closed at both ends, a gum
 * tint easing to ivory. `upper` per vertex: which bone it rides.
 */
function toothGeometry(teeth: { root: V3; gum: V3; tip: V3; r: number; upper: boolean }[]) {
  const T = TEETH
  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const upper: number[] = []
  for (const t of teeth) {
    const axis = norm(sub(t.tip, t.gum))
    const len = Math.hypot(...sub(t.tip, t.gum))
    const rootLen = Math.hypot(...sub(t.gum, t.root))
    const u = norm(cross(axis, Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]))
    const w = cross(axis, u)
    const rt = t.r * T.tip
    const rings: [number, number, number][] = [[-rootLen, t.r * (1 + T.flare), 1]]
    for (let i = 0; i <= T.rings; i++) {
      const s = i / T.rings
      const cone = t.r * (1 - (1 - T.tip) * s)
      const flare = 1 + T.flare * (1 - smooth(0, 0.3, s))
      rings.push([s * len, cone * flare, 1 - smooth(0, TOOTH_GUM.len, s)])
    }
    for (let i = 1; i <= T.tipRings; i++) {
      const a = (i / (T.tipRings + 1)) * (Math.PI / 2)
      rings.push([len + rt * Math.sin(a), rt * Math.cos(a), 0])
    }
    const base = pos.length / 3
    pos.push(...add(t.gum, axis, -rootLen))
    col.push(...TOOTH_GUM.color)
    for (const [a, r, g] of rings)
      for (let j = 0; j < T.segs; j++) {
        const th = (j / T.segs) * Math.PI * 2
        const p = add(add(t.gum, axis, a), add(mul(u, Math.cos(th) * r), w, Math.sin(th) * r))
        pos.push(...p)
        col.push(...[0, 1, 2].map((c) => 1 + (TOOTH_GUM.color[c]! - 1) * g))
      }
    pos.push(...add(t.gum, axis, len + rt))
    col.push(1, 1, 1)
    const n = rings.length
    const ring = (i: number, j: number) => base + 1 + i * T.segs + (j % T.segs)
    for (let j = 0; j < T.segs; j++) idx.push(base, ring(0, j + 1), ring(0, j))
    for (let i = 0; i < n - 1; i++)
      for (let j = 0; j < T.segs; j++) idx.push(ring(i, j), ring(i, j + 1), ring(i + 1, j), ring(i + 1, j), ring(i, j + 1), ring(i + 1, j + 1))
    const top = base + 1 + n * T.segs
    for (let j = 0; j < T.segs; j++) idx.push(ring(n - 1, j), ring(n - 1, j + 1), top)
    for (let i = 0; i < 2 + n * T.segs; i++) upper.push(t.upper ? 1 : 0)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return { geo, upper }
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept on the topline (the brief: no fringe; a few paper scales on the back's outline) */
const FLAP_KEEP = 0.05
/** a flap only where one bone holds at least this much of the skin */
const FLAP_OWN = 0.85

/** A few silhouette flaps along the topline of the back and tail, each riding its dominant bone. */
function bodyFlaps(body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, pal: Palette, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[]): Flap[][] {
  const toward = norm([-1, 0.15, 0])
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => Math.hypot(p[0] - a.p[0], p[1] - a.p[1], p[2] - a.p[2]) < a.r)) return null
      const w = weights(p)
      const b = dominant(w)
      if (w[b]! < FLAP_OWN || !SPINE_BONES.includes(b)) return null
      if (Math.abs(p[2]) > 0.06 || p[1] < 0.12) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP ? pal.colors[regionAt(tiles, p)] : null
    },
    () => toward,
    19,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    f.scale *= 0.65
    f.lift *= 0.4
    out[dominant(weights(f.p))]!.push(f)
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Komodo {
  /** the whole body but the lower jaw (the upper teeth on it), skinned to BONES; it carries `ink`, `inkLine`, `shade`
   * and `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  /** the lower jaw (with the tongue's resting lump), a solid of its own on the jaw bone; the same attributes */
  jaw: THREE.BufferGeometry
  /** the mouth's corner webs: groups 0 the left one (+z), 1 the right one */
  cheeks: THREE.BufferGeometry
  /** the teeth: the upper ones on the head bone, the lower ones on the jaw's */
  teeth: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  /** silhouette flaps per bone */
  flaps: Flap[][]
  /** each bone's pivot (rest pose), and the jaw's and the tongue's rest positions under their parents */
  pivots: V3[]
  jawRest: V3
  tongueRest: V3
  /** the front of the closed mouth (rest pose): where the eat clip's egg is bitten */
  bite: V3
  /** how far the tongue's bone slides forward to put the fork `TONGUE_OUT` past the snout's tip, and the head's scale
   * (the stage sizes the forked tongue by it) */
  tongueTravel: number
  headK: number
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
  min[2] = Math.max(min[2]!, -0.7)
  max[2] = Math.min(max[2]!, 0.7)
  max[1] = Math.min(max[1]!, 1.0)
  return { min, max }
}

/** the flanks keep their tiles on the side plane (z) up toward the back and down to the belly */
const FLANK_BIAS = 0.3
/** round the mouth and the nostrils the tiles keep to the plane the uncarved surface faces most */
const FEATURE_BIAS = 0.5
/** the top of the head keeps its tiles on the top plane (y) */
const TOP_BIAS = 0.25
const SPINE_BONES = [1, 2, 4, 5, 6, 7, 8, 9]
/** the stage's forked tongue: its length from the root to the fork's tips (head-local), and how far past the snout's
 * tip the tips reach when it is all the way out (head-local, ≈ half the head: tongue-out.jpg) */
export const TONGUE_LEN = 0.3
const TONGUE_OUT = 0.2

/** `variant`: AA or AC (the shape is A in both; the palette is its second letter). `simplify`: null keeps the mesher's
 * full grid. */
export function buildKomodo(variant: KomodoVariant, eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null = null): Komodo {
  const s = SHAPE_A
  const pal = PALETTES[paletteOf(variant)] ?? PALETTES.A
  const h = headFrame(s)
  const legs = LEGS.map((k) => legPart(s, k))
  const core0 = coreParts(s, h)
  const withoutThroat = assemble([...core0, ...legs])
  const throat = throatParts(s, h, withoutThroat)
  const parts = [...core0, ...throat, ...legs]
  const core = assemble([...core0, ...throat, ...legs])
  const plain = assemble(parts)
  // the jaw's cut leaves the throat on the body: (nearest jaw part − nearest throat part) / 2, > 0 nearer the throat
  const jawish = parts.filter((p) => p.name === 'jaw' || p.name === 'snout')
  const throatSplit = (p: V3) => {
    let dj = Infinity
    for (const q of jawish) dj = Math.min(dj, q.dist(...p))
    let dd = Infinity
    for (const q of throat) dd = Math.min(dd, q.dist(...p))
    return (dj - dd) * 0.5
  }
  const fc = face(plain, s, h, eyeScale, throatSplit)
  const b = bounds(parts, 0.03)
  const weights = skinner(s, parts, fc.throatWeight)
  const jawWeights = (p: V3) => {
    const w = weights(p)
    const hj = w[HEAD_BONE]! + w[JAW_BONE]!
    const j = fc.jawWeight(p)
    w[JAW_BONE] = hj * j
    w[HEAD_BONE] = hj * (1 - j)
    return w
  }
  const dress = (geo: THREE.BufferGeometry, part: 'head' | 'jaw', wf: (p: V3) => Float64Array) => {
    const pos = geo.attributes.position as THREE.BufferAttribute
    const nrm = geo.attributes.normal as THREE.BufferAttribute
    const ink = new Float32Array(pos.count)
    const inkLine = new Float32Array(pos.count * 4)
    const shade = new Float32Array(pos.count)
    const bias = new Float32Array(pos.count * 3)
    const lock = new Uint8Array(pos.count)
    for (let i = 0; i < pos.count; i++) {
      const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      ink[i] = fc.inkAt(p, part)
      inkLine.set(fc.lineAt(p, part), i * 4)
      shade[i] = fc.shadeAt(p)
      const w = wf(p)
      let spine = 0
      for (const bn of SPINE_BONES) spine += w[bn]!
      bias[i * 3 + 2] = FLANK_BIAS * spine * smooth(0.55, 0.85, Math.abs(nrm.getZ(i)) + 0.2) * smooth(-0.75, -0.45, nrm.getY(i))
      const head = w[HEAD_BONE]! + w[JAW_BONE]!
      bias[i * 3 + 1] = TOP_BIAS * head * smooth(0.55, 0.8, nrm.getY(i))
      if (fc.nearFeature(p)) {
        const n = gradient(plain, ...p).map(Math.abs)
        const m = Math.max(...n)
        bias[i * 3 + n.indexOf(m)]! += FEATURE_BIAS * smooth(0.6, 0.8, m)
      }
      const line = inkLine.subarray(i * 4, i * 4 + 3)
      const ring = ink[i]! > MOUTH_KEEP.ring[0]! && ink[i]! < MOUTH_KEEP.ring[1]!
      lock[i] = !ring && fc.mouthInside(p, part) ? 0 : ink[i]! < INK_KEEP || ink[i] === INK.clear || fc.nearMouth(p) || Math.hypot(line[0]!, line[1]!, line[2]!) < INK_KEEP || shade[i]! < 0.999 ? 1 : 0
    }
    geo.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
    geo.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
    geo.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
    geo.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
    addSkin(geo, wf)
    return lock
  }
  const body = surfaceNets(fc.head(plain), b.min, b.max, MESH_H)
  const lock = dress(body, 'head', weights)
  const jaw0 = surfaceNets(fc.jaw(plain), fc.jawBox.min, fc.jawBox.max, MESH_H)
  const jawLock = dress(jaw0, 'jaw', jawWeights)
  const tw = toothGeometry(fc.teeth)
  const headOnly = new Float64Array(BONES.length)
  headOnly[HEAD_BONE] = 1
  const jawOnly = new Float64Array(BONES.length)
  jawOnly[JAW_BONE] = 1
  addSkin(tw.geo, (_, i) => (tw.upper[i] ? headOnly : jawOnly))
  const cheeks = new THREE.BufferGeometry()
  cheeks.setAttribute('position', new THREE.Float32BufferAttribute(fc.cheek.pts.flat(), 3))
  addSkin(cheeks, (p, i) => {
    const v = fc.cheek.blend[i]!
    const a = Float64Array.from(weights(p))
    const bw = jawWeights(p)
    return a.map((w, k) => w + (bw[k]! - w) * v)
  })
  cheeks.setAttribute('color', new THREE.Float32BufferAttribute(fc.cheek.colors, 3))
  cheeks.setIndex(fc.cheek.tris)
  let start = 0
  fc.cheek.groups.forEach((n, i) => {
    cheeks.addGroup(start, n, i)
    start += n
  })
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(parts, b.min, dims, { core, s, pal, tailLen: tailLength(s) })
  const avoid = [...fc.eyes.map((e) => ({ p: e.p, r: 0.08 * eyeScale })), { p: fc.nose, r: 0.06 }, ...fc.mouth.map((p) => ({ p, r: 0.03 }))]
  const flaps = bodyFlaps(body, tiles, flapSettings, pal, weights, avoid)
  const T = tailLength(s)
  const pivots: V3[] = [
    [0, 0, 0],
    s.mid,
    s.mid,
    s.headPivot,
    ...TAIL_AT.map((f) => tailAt(s, T * f).p),
    ...LEGS.map((k) => legPts(s, k)[0]!),
    ...LEGS.map((k) => legPts(s, k)[1]!),
    fc.hinge,
    fc.hinge,
    fc.tongueRoot,
  ]
  const jawRest = sub(pivots[JAW_BONE]!, pivots[HEAD_BONE]!)
  const tongueRest = sub(pivots[TONGUE_BONE]!, pivots[JAW_BONE]!)
  const tipX = h.at([s.snout.end + s.snout.r[1], 0, 0])[0]
  const tongueTravel = tipX + TONGUE_OUT * h.K - (fc.tongueRoot[0] + TONGUE_LEN * h.K)
  const jaw = simplify ? simplifyMesh(jaw0, simplify, jawLock) : jaw0
  const thin = simplify ? simplifyMesh(body, simplify, lock) : body
  return { body: thin, jaw, cheeks, teeth: tw.geo, tiles, eyes: fc.eyes, flaps, pivots, jawRest, tongueRest, bite: fc.bite, tongueTravel, headK: h.K }
}

// ── pose ────────────────────────────────────────────────────────────────────
type Four = [number, number, number, number]
type Six = [number, number, number, number, number, number]
const four = (f: (i: number) => number) => [0, 1, 2, 3].map(f) as Four
const six = (f: (i: number) => number) => [0, 1, 2, 3, 4, 5].map(f) as Six

export interface KomodoPose {
  /** whole-body bob (model units), a lunge forward (model units along x) and breath (a tiny swell) */
  bob: number
  lunge: number
  breath: number
  /** the spine's turns about y (rad): chest, hips; the chest's pitch (+ = the front up); each tail bone's turn and
   * pitch (+ = the tip up) */
  chest: number
  hips: number
  pitch: number
  tail: Six
  tailPitch: Six
  /** head turn (+ = toward its left), nod (+ = snout up), roll (+ = the crown toward its left) */
  headYaw: number
  nod: number
  roll: number
  /** per leg FL, FR, BL, BR: swing (+ = forward), lift (+ = the elbow up) and fold (+ = the foot tucked in) */
  swing: Four
  lift: Four
  fold: Four
  /** the jaw: open (rad) and a sideways grind (rad) */
  jaw: number
  jawSide: number
  /** the forked tongue: out of the mouth (0 in … 1 all the way out), its flick (rad, the tip up / down) */
  tongue: number
  flick: number
}

/** A pleasant rest pose for screenshots: a gentle S through the body and tail, the legs a little staggered. */
export const FROZEN: KomodoPose = {
  bob: 0,
  lunge: 0,
  breath: 1,
  chest: 0.03,
  hips: -0.03,
  pitch: 0,
  tail: [-0.03, 0.04, 0.06, 0.08, 0.1, 0.12],
  tailPitch: [0, 0, 0, 0, 0, 0],
  headYaw: 0,
  nod: 0,
  roll: 0,
  swing: [0.12, -0.1, -0.1, 0.12],
  lift: [0, 0, 0, 0],
  fold: [0, 0, 0, 0],
  jaw: 0,
  jawSide: 0,
  tongue: 0,
  flick: 0,
}

/** How much of each motion (1 = as designed, 0 = still) and the rate. The animation panel's sliders. */
export interface KomodoAmount {
  legs: number
  /** the trunk's side-to-side S-bend */
  body: number
  tail: number
  head: number
  jaw: number
  tongue: number
  bob: number
  rate: number
}
export const KOMODO_AMOUNT: KomodoAmount = { legs: 1, body: 1, tail: 1, head: 1, jaw: 1, tongue: 1, bob: 1, rate: 1 }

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

/** a run of tongue flicks: out over `out` s, then flicking `n` times (up, down) at `hz`, back in over `out` s, starting
 * at `at`; returns [out 0…1, flick rad] */
const flicks = (u: number, at: number, n: number, hz = 6, out = 0.12): [number, number] => {
  const hold = n / hz
  const d = u - at
  if (d < 0 || d > out * 2 + hold) return [0, 0]
  const o = d < out ? d / out : d < out + hold ? 1 : 1 - (d - out - hold) / out
  const f = d > out && d < out + hold ? Math.sin((d - out) * hz * 2 * Math.PI) : 0
  return [o * o * (3 - 2 * o), 0.22 * f]
}
/** the jaw parts a little while the tongue is out, so it never passes through the lips */
const TONGUE_GAP = 0.05

/** one stride (s): a big lizard's slow, swaggering walk */
const STRIDE = 1.35
/** leg phases: diagonal pairs (FL with BR, FR with BL) move together */
const LEG_PHASE = [0, Math.PI, Math.PI, 0]

/** The sprawling walk on the spot: diagonal leg pairs, elbows and knees out, the spine bending side to side in an S so
 * each shoulder swings forward with its stepping leg, the head swinging against it, a wave running down the tail, and
 * now and then a tongue flick. */
export function walkPose(t: number, headYaw = 0, a: KomodoAmount = KOMODO_AMOUNT): KomodoPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const lift = four((i) => a.legs * 0.4 * Math.max(0, Math.cos(ph + LEG_PHASE[i]!)) ** 1.5)
  const bend = a.body * 0.18 * Math.sin(ph)
  const [out, flick] = flicks((t * a.rate) % 5.4, 3.2, 3)
  return {
    ...FROZEN,
    bob: a.bob * (0.01 - 0.005 * (1 - Math.cos(2 * ph))),
    breath: 1 + 0.01 * Math.sin((2 * Math.PI * t) / 3.4),
    chest: bend,
    hips: -0.9 * bend,
    tail: six((i) => -a.tail * [0.1, 0.12, 0.14, 0.16, 0.18, 0.2][i]! * Math.sin(ph - 0.7 * (i + 1))),
    tailPitch: six((i) => a.tail * 0.008 * i * Math.sin(2 * ph - i)),
    headYaw: headYaw - a.head * 0.55 * bend,
    nod: a.head * (0.03 * Math.sin(2 * ph + 0.4) - 0.04),
    swing: four((i) => a.legs * 0.4 * Math.sin(ph + LEG_PHASE[i]!)),
    lift,
    fold: lift.map((l) => l * 0.6) as Four,
    jaw: a.jaw * TONGUE_GAP * out * a.tongue,
    tongue: a.tongue * out,
    flick: a.tongue * flick,
  }
}

/** Still, alert: a slow breath, the head lifting and swinging slowly to look about and back, the tail tip stirring,
 * and the tongue flicking in and out (a run of three, a pause, a run of two). */
export function idlePose(t: number, headYaw = 0, a: KomodoAmount = KOMODO_AMOUNT): KomodoPose {
  const breath = Math.sin((2 * Math.PI * t) / 4)
  const u = t % 8
  const look = keyed(
    [
      [0, 0],
      [0.8, 0],
      [2.2, 0.4],
      [4.0, 0.4],
      [5.4, -0.25],
      [7.0, -0.25],
      [8, 0],
    ],
    u,
  )
  const lift = keyed(
    [
      [0, 0],
      [1.2, 0.14],
      [6.0, 0.14],
      [7.4, 0],
    ],
    u,
  )
  const f1 = flicks(u, 1.4, 3)
  const f2 = flicks(u, 4.8, 2)
  const out = Math.max(f1[0], f2[0])
  return {
    ...FROZEN,
    bob: -a.bob * 0.003 * (1 - breath),
    breath: 1 + a.bob * 0.016 * breath,
    chest: FROZEN.chest + a.body * 0.04 * look,
    pitch: a.body * 0.03 * lift,
    tail: FROZEN.tail.map((v, j) => v + a.tail * 0.03 * Math.sin(t * 0.7 + j * 0.8) * (j / 5)) as Six,
    headYaw: headYaw + a.head * look,
    nod: a.head * lift,
    jaw: a.jaw * TONGUE_GAP * out * a.tongue,
    tongue: a.tongue * out,
    flick: a.tongue * (f1[1] + f2[1]),
  }
}

/** one meal (s) */
const EAT = 6
/** how wide the jaws open for the strike (rad): ~45° (mouth-open.jpg) */
const JAW_OPEN = 0.62
/** The eat clip's timing, for the stage: the egg shows from the start; `bite` is when the jaws close on it (the stage
 * places it where the mouth is then), `open` the widest moment (for screenshots), `gone` when the last gulp swallows it. */
export const EAT_EGG = { period: EAT, bite: 1.35, open: 1.15, gone: 3.6 }

/**
 * Eating an egg: the head lowers and the body draws back (0–0.7 s), then the lunge: the body surges forward, the head
 * drops onto the egg with the jaws open wide (–1.15 s), they snap shut on it (1.35 s); it pulls back, then two gulps,
 * each a toss of the head up with the jaws parting a little (2.2, 3.2 s), and the head comes back to rest.
 */
export function eatPose(t: number, headYaw = 0, a: KomodoAmount = KOMODO_AMOUNT): KomodoPose {
  const u = (t * a.rate) % EAT
  const lunge = keyed(
    [
      [0, 0],
      [0.7, -0.06],
      [1.15, 0.14],
      [1.35, 0.14],
      [1.9, 0.02],
      [3.8, 0],
    ],
    u,
  )
  const open = keyed(
    [
      [0, 0],
      [0.7, 0.1],
      [1.15, 1],
      [1.35, 0.06],
      [2.0, 0.06],
      [2.25, 0.4],
      [2.5, 0.05],
      [3.2, 0.05],
      [3.45, 0.42],
      [3.75, 0],
    ],
    u,
  )
  const nod = keyed(
    [
      [0, 0],
      [0.7, -0.08],
      [1.15, -0.16],
      [1.35, -0.38],
      [1.8, -0.1],
      [2.25, 0.42],
      [2.6, 0.05],
      [3.2, 0.05],
      [3.45, 0.48],
      [3.9, 0.05],
      [4.8, 0],
    ],
    u,
  )
  const pitch = keyed(
    [
      [0, 0],
      [0.7, -0.03],
      [1.15, -0.06],
      [1.35, -0.09],
      [1.9, 0],
      [2.25, 0.06],
      [2.6, 0],
      [3.45, 0.07],
      [3.9, 0],
    ],
    u,
  )
  const breath = Math.sin((2 * Math.PI * t) / 3.6)
  return {
    ...FROZEN,
    bob: -a.bob * 0.003 * (1 - breath),
    lunge: a.body * lunge,
    breath: 1 + a.bob * 0.012 * breath,
    pitch: a.body * pitch,
    swing: [0.12 + 0.6 * lunge * a.legs, -0.1 + 0.4 * lunge * a.legs, -0.1 - 0.5 * lunge * a.legs, 0.12 - 0.6 * lunge * a.legs],
    headYaw,
    nod: a.head * nod,
    jaw: a.jaw * JAW_OPEN * open,
    tail: FROZEN.tail.map((v, j) => v + a.tail * 0.2 * lunge * Math.sin(j)) as Six,
  }
}

/** one taste (s) */
const TASTE = 5.5
/**
 * The tongue-flick taste: the head lowers toward the ground and swings slowly side to side while the tongue slides out
 * long and flicks, three runs of quick flicks (tongue-out.jpg, walking-tongue.jpg), then the head comes back up.
 */
export function tastePose(t: number, headYaw = 0, a: KomodoAmount = KOMODO_AMOUNT): KomodoPose {
  const u = (t * a.rate) % TASTE
  const low = keyed(
    [
      [0, 0],
      [0.7, 1],
      [4.6, 1],
      [5.4, 0],
    ],
    u,
  )
  const sweep = Math.sin(((u - 0.7) / 3.9) * 2 * Math.PI) * (u > 0.7 && u < 4.6 ? 1 : 0)
  const runs = [flicks(u, 0.9, 5, 7, 0.1), flicks(u, 2.2, 5, 7, 0.1), flicks(u, 3.4, 6, 7, 0.1)]
  const out = Math.max(...runs.map((r) => r[0]))
  const breath = Math.sin((2 * Math.PI * t) / 3.6)
  return {
    ...FROZEN,
    bob: -a.bob * 0.003 * (1 - breath),
    breath: 1 + a.bob * 0.012 * breath,
    pitch: -a.body * 0.08 * low,
    chest: FROZEN.chest + a.body * 0.06 * sweep,
    headYaw: headYaw + a.head * 0.3 * sweep,
    nod: -a.head * 0.2 * low,
    jaw: a.jaw * TONGUE_GAP * out * a.tongue,
    tongue: a.tongue * out,
    flick: a.tongue * runs.reduce((s2, r) => s2 + r[1], 0),
  }
}

/** Sets the rig's bones (in BONES order) to a pose; `jawRest`, `tongueRest` and `tongueTravel` are the model's (see
 * Komodo). */
export function applyPose(bones: THREE.Bone[], pose: KomodoPose, m: { jawRest: V3; tongueRest: V3; tongueTravel: number }) {
  const [root, chest, hips, head] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  root.position.set(pose.lunge, pose.bob, 0)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  chest.rotation.set(0, pose.chest, pose.pitch, 'YZX')
  hips.rotation.set(0, pose.hips, 0)
  // the head keeps level against part of the chest's pitch
  head.rotation.set(pose.roll, -pose.headYaw, pose.nod - pose.pitch * 0.4, 'YZX')
  TAIL_BONES.forEach((b, i) => bones[b]!.rotation.set(0, pose.tail[i]!, pose.tailPitch[i]!, 'YZX'))
  for (let i = 0; i < 4; i++) {
    const side = legSide(LEGS[i]!)
    // the front legs turn back against the chest's pitch, so they stay upright as it tips
    const counter = i < 2 ? -pose.pitch : 0
    bones[LEG_UP + i]!.rotation.set(-side * pose.lift[i]!, side * pose.swing[i]!, counter, 'YXZ')
    bones[LEG_LOW + i]!.rotation.set(side * pose.fold[i]!, 0, 0)
  }
  bones[JAW_BONE]!.position.set(...m.jawRest)
  bones[JAW_BONE]!.rotation.set(0, pose.jawSide, -pose.jaw, 'YZX')
  // the throat's folds follow the chin down as the jaw opens
  bones[THROAT_BONE]!.position.set(...m.jawRest)
  bones[THROAT_BONE]!.rotation.set(0, 0, -pose.jaw * 0.6)
  // the tongue slides out of the mouth along the jaw, turned back up halfway between the jaws (its fork flicks: the
  // stage's, about the lips, so the stem never sweeps through them)
  const tg = bones[TONGUE_BONE]!
  tg.position.set(m.tongueRest[0] + m.tongueTravel * pose.tongue, m.tongueRest[1], m.tongueRest[2])
  tg.rotation.set(0, 0, pose.jaw * 0.5)
}
