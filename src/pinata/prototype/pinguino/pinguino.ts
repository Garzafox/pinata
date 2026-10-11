// PROTOTYPE — el pingüino, a Humboldt penguin (Spheniscus humboldti) for the piñata garden, built procedurally once,
// standing, then posed by bones. A garden bird that can't fly: it waddles, flaps its flippers, swallows paper fish
// and toboggans on its belly.
//   body     — ONE smooth implicit surface (../paper/sdf.ts): an upright torpedo / bowling pin (a torso, a fuller belly
//              low in front, a chest the head flows into with almost no neck), a small round head, a stout pointed
//              bill (a cone and a culmen ridge ending in a small hook), a short stubby tail wedge touching the ground,
//              and two short legs under the body's mass on broad webbed feet (the body rests low on them; soles cut
//              flat on y = 0). Pingüino space: +x forward (bill), +y up (the ground is y = 0), +z the bird's left.
//   shape    — SHAPE: the Humboldt's markings on a king-penguin-tall column (height ≈ 1.24, the user's pick).
//   paint    — PALETTE: black and white, the breast band, the C-stripe, belly speckles, pink skin at the bill's root,
//              a black bill with a pale band, pink feet mottled black; every marking is laid on the parts' own frames
//              (the head's ring, the column's azimuth and tile rows counted from the chest).
//   face     — eyes flush in shallow sockets; the bill meshed whole and cut along its gape (the gallo's splitBeak), the
//              jaw hinged just behind the gape so it opens as a V onto a dark mouth with a pink tongue; the pink bare
//              skin at the bill's root, the bill's pale band and the gape's line drawn in ink.
//   flippers — rigid pieces meshed on their own (the gallo's wing pieces), laid on the flank at rest (foldedArm) and
//              hinged at the shoulder: they lift off the flanks, open and beat.
//   skin     — 10 bones (root, body, neck, head, jaw, tail, a leg and a foot each side); the legs hang off the root so
//              planted feet stay put while the body rolls.
//   flaps    — paper fringe only at the outline of the flippers' edges and the tail's tip.
import * as THREE from 'three'
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'

/** Paper tile size — the fox's paper (the pingüino is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size: the bill's cut stays a hairline and its hook three cells thick. */
const MESH_H = 0.009
/** The body's simplification: about half a mesher cell with the normals weighed 3 (the vaca's), the ink weighed 3 and
 * only the gape's cut and the mouth's inside pinned. */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0045, weights: { normal: 3, shade: 4, ink: 3 } }

// ── vectors ─────────────────────────────────────────────────────────────────
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const norm = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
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
/** A shape: every length in model units (the fox's head top is at 1.04). */
interface Shape {
  torsoC: V3
  torsoR: V3
  /** the column's lean (rad, − = its top forward) */
  torsoTilt: number
  bellyC: V3
  bellyR: V3
  chestC: V3
  chestR: V3
  headC: V3
  headR: V3
  /** the bill: its axis' height (the gape's plane), its root (inside the face) and tip x, its radii from root to tip,
   * its squash across (z), and the culmen's rise over the axis along it (root → tip) */
  bill: { y: number; x0: number; x1: number; r: number[]; flat: number; ridge: number[] }
  /** the gape's corners (x): where the bill leaves the face */
  gape: number
  /** the tail wedge: points from its root down to its tip on the ground, radii, and how flat it is */
  tail: { pts: V3[]; r: number[]; flat: number }
  /** the left hip and ankle (the right mirrors them); the leg's radii hip → ankle */
  hip: V3
  ankle: V3
  legR: [number, number]
  /** the webbed foot: toe length, the toes' fan (rad), the toes' radii root → tip */
  foot: { len: number; fan: number; toeR: [number, number] }
  /** the flipper: its root on the flank (x, y), length, widest chord, and how far it hangs back (rad) */
  flipper: { root: [number, number]; len: number; chord: number; lean: number }
  /** the eye's place: a direction from the head's centre (left side), and the eye's size × the stage's */
  eyeDir: V3
  eyeSize: number
  /** the bow that brings the bill to the ground (the eat clip's pick, × the reach the rig solves): body pitch, the
   * upper body's bend and the head's nod (rad) */
  bow: { pitch: number; lean: number; nod: number }
}

// The pingüino: the Humboldt's bowling pin made king-penguin tall (height ≈ 1.24): a long column and chest, a head
// with no neck, a long slim level bill, flippers hanging from ≈ 0.69 of the height, feet under the belly.
export const SHAPE: Shape = {
  torsoC: [-0.02, 0.5, 0],
  torsoR: [0.24, 0.46, 0.22],
  torsoTilt: -0.05,
  bellyC: [0.035, 0.4, 0],
  bellyR: [0.21, 0.32, 0.205],
  chestC: [0.015, 0.86, 0],
  chestR: [0.16, 0.2, 0.15],
  headC: [0.055, 1.125, 0],
  headR: [0.125, 0.11, 0.108],
  bill: { y: 1.09, x0: 0.12, x1: 0.4, r: [0.047, 0.038, 0.028, 0.017, 0.007], flat: 0.8, ridge: [0.015, 0.018, 0.014, 0.008, 0.003] },
  gape: 0.172,
  tail: {
    pts: [
      [-0.17, 0.18, 0],
      [-0.28, 0.075, 0],
      [-0.33, 0.024, 0],
    ],
    r: [0.078, 0.043, 0.02],
    flat: 0.55,
  },
  hip: [0.01, 0.17, 0.09],
  ankle: [0.035, 0.05, 0.097],
  legR: [0.052, 0.033],
  foot: { len: 0.135, fan: 0.38, toeR: [0.021, 0.012] },
  flipper: { root: [0.02, 0.85], len: 0.45, chord: 0.11, lean: 0.2 },
  eyeDir: [0.42, 0.3, 0.86],
  eyeSize: 0.95,
  bow: { pitch: -0.85, lean: -0.3, nod: -0.4 },
}

/** the bill's axis points, root → tip (evenly spaced) */
const billPts = (S: Shape): V3[] => S.bill.r.map((_, i, a) => [S.bill.x0 + ((S.bill.x1 - S.bill.x0) * i) / (a.length - 1), S.bill.y, 0])

function bodyParts(S: Shape): Part[] {
  const parts: Part[] = []
  parts.push(ellipsoid('torso', S.torsoC, S.torsoR, 0, tilted(S.torsoTilt)))
  // the belly's fuller curve low in front (the bowling pin's widest part)
  parts.push(ellipsoid('belly', S.bellyC, S.bellyR, 0.1))
  // the chest: the column narrows into the head with no neck
  parts.push(ellipsoid('chest', S.chestC, S.chestR, 0.12, tilted(S.torsoTilt)))
  parts.push(ellipsoid('head', S.headC, S.headR, 0.12))
  // the bill: a stout cone, squashed a little across, with the culmen's ridge along its top curving down to a small
  // hook over the tip (never below the gape's plane, so it stays on the upper mandible)
  const pts = billPts(S)
  const mid: V3 = [(S.bill.x0 + S.bill.x1) / 2, S.bill.y, 0]
  parts.push(squashed(tube('bill', pts, S.bill.r, 0.03), mid, [0, 0, 1], S.bill.flat))
  const ridge: V3[] = pts.map((p, i) => [p[0] + (i === pts.length - 1 ? 0.004 : 0.01), p[1] + S.bill.ridge[i]!, 0])
  const ridgeR = S.bill.r.map((r, i) => (i === S.bill.r.length - 1 ? 0.005 : r * 0.55))
  parts.push(squashed(tube('hook', ridge, ridgeR, 0.014), mid, [0, 0, 1], S.bill.flat))
  // the tail: a short stiff wedge, wide and flat, down to the ground behind
  const T = S.tail
  const dir = norm(sub(T.pts[T.pts.length - 1]!, T.pts[0]!))
  const n: V3 = [-dir[1], dir[0], 0]
  parts.push(squashed(tube('tail', T.pts, T.r, 0.05), T.pts[1]!, n, T.flat))
  return parts
}

/** leg sub-parts (PartInfo.a of a leg) */
const LEG_SUB = { leg: 0, foot: 1, claw: 2 } as const

/** One leg (side +1 = left): a short thick leg from inside the body to the ankle, a broad webbed foot of three toes
 * fanned forward with a web between them, a claw each. The sole is cut flat on y = 0. */
function legPart(S: Shape, side: 1 | -1): Part {
  const hip: V3 = [S.hip[0], S.hip[1], S.hip[2] * side]
  const ankle: V3 = [S.ankle[0], S.ankle[1], S.ankle[2] * side]
  const F = S.foot
  const heel: V3 = [ankle[0] - 0.02, 0.022, ankle[2]]
  const pieces: { part: Part; sub: number; k: number }[] = [{ part: tube('leg', [hip, ankle, heel], [S.legR[0], S.legR[1], S.legR[1] * 0.9], 0), sub: LEG_SUB.leg, k: 0 }]
  // the toes turn out a little (0.12 rad) and fan
  const tips: V3[] = []
  for (const a of [-F.fan, 0, F.fan]) {
    const yaw = a + 0.12 * side
    const d: V3 = [Math.cos(yaw), 0, Math.sin(yaw) * side]
    const tip: V3 = [heel[0] + d[0] * F.len, 0.013, heel[2] + d[2] * F.len]
    tips.push(tip)
    pieces.push({ part: tube('toe', [heel, tip], F.toeR, 0), sub: LEG_SUB.foot, k: 0.016 })
    pieces.push({ part: tube('claw', [add(tip, d, 0.006), add(add(tip, d, 0.024), [0, -0.004, 0])], [0.01, 0.0045], 0), sub: LEG_SUB.claw, k: 0.006 })
  }
  // the web: a thin plate under the toes, out to just short of their tips
  const webC: V3 = [heel[0] + F.len * 0.5, 0.012, heel[2] + 0.012 * side]
  const webR: V3 = [F.len * 0.5, 0.011, F.len * Math.sin(F.fan) * 0.95]
  pieces.push({ part: ellipsoid('web', webC, webR, 0, tilted(0)), sub: LEG_SUB.foot, k: 0.012 })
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
    dist(x, y, z) {
      let d = 1e9
      for (const { part: q, k } of pieces) {
        if (dist3(x, y, z, q.bc) - q.br > d + k) continue
        d = smin(d, q.dist(x, y, z), k)
      }
      return -smin(-d, y, 0.004)
    },
    info(x, y, z, out) {
      let bd = Infinity
      let best = pieces[0]!
      for (const p of pieces) {
        const d = p.part.dist(x, y, z)
        if (d < bd) {
          bd = d
          best = p
        }
      }
      best.part.info(x, y, z, out)
      out.a = best.sub
    },
  }
}

const LEG_UNION_K = 0.008
const LEG_K = 0.04

/** The whole field: the body's parts blended in order, the legs unioned with each other, then onto the body. */
function pinguinoField(parts: Part[], legs: Part[]): Field {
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
export const REGIONS = ['back', 'belly', 'stripe', 'band', 'speck', 'flipper', 'edge', 'bill', 'foot', 'mottle'] as const
export type Region = (typeof REGIONS)[number]

/** The palette: the colours, the page's background, the eye's and the inked colours. */
export interface PinguinoPalette {
  colors: Record<Region, Rgb>
  bg: string
  /** the bare skin at the bill's root, the bill's pale band, the tongue */
  skin: Rgb
  billBand: Rgb
  tongue: Rgb
  eye: { iris: string; rim: [string, string] }
}

// Humboldt: charcoal back, head and flippers, a white belly and C-stripe, the charcoal breast band and a few charcoal
// speckles, pink bare skin at the bill, a black bill with a pale band, pink feet mottled black
export const PALETTE: PinguinoPalette = {
  colors: {
    back: [0x2c, 0x2c, 0x36],
    belly: [0xf7, 0xf4, 0xec],
    stripe: [0xf7, 0xf4, 0xec],
    band: [0x2c, 0x2c, 0x36],
    speck: [0x2c, 0x2c, 0x36],
    flipper: [0x34, 0x34, 0x40],
    edge: [0xec, 0xe8, 0xe0],
    bill: [0x24, 0x22, 0x28],
    foot: [0xe8, 0x9a, 0xa4],
    mottle: [0x3c, 0x34, 0x40],
  },
  bg: '#dcebf6',
  skin: [0xec, 0x86, 0x9a],
  billBand: [0xcf, 0xc8, 0xbe],
  tongue: [0xe0, 0x6a, 0x84],
  eye: { iris: '#7c2a1e', rim: ['#2a1a20', '#ec869a'] },
}
/** the belly's speckles */
const SPECKS = 6
/** no paper on the bill and claws */
export const BARE_REGIONS: Region[] = ['bill']
export const pinguinoPaper = (): Paper => ({ colors: REGIONS.map((r) => PALETTE.colors[r]), tileW: TILE_W, tileH: TILE_H, vox: VOX })

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** a height snapped to the tile rows (side-plane rows are TILE_H tall from y = 0) */
const row = (y: number) => Math.round(y / TILE_H) * TILE_H

/**
 * Where the markings go (all measured from the parts):
 * - the face's C-stripe: an elliptical curve in the side projection round a centre a little in front of and below
 *   the head's, open at the front-lower sector where the bill and chin are, kept apart over the forehead; the crown
 *   lies outside it (black), the eye inside it (on black, the stripe arcing over it), its bottom crosses under the
 *   chin into the white throat;
 * - the white front: an azimuth band round the column (|a| < aEdge) below the ring's bottom;
 * - the breast band: a U in (azimuth × K, height): across the chest at `yb`, down both flanks at azimuth `aBand`;
 * - speckles on the belly inside the U.
 */
function marksOf(S: Shape) {
  const H = S.headR
  const ringC: V3 = [S.headC[0] + 0.25 * H[0], S.headC[1] - 0.2 * H[1], 0]
  const ringR: [number, number] = [0.82 * H[0], 0.76 * H[1]]
  const yTop = ringC[1] - ringR[1] - 0.012
  // the band hangs off the throat, not the chest: a white collar about 1.6 band widths tall under the bib (the
  // photos'), so on the tall column it stays up across the upper chest instead of sliding down to the flippers' root
  const yb = row(yTop - 0.128)
  return {
    ringC,
    ringR,
    /** the stripe's half-width (about two tile rows across) */
    ringW: 0.021,
    /** the ring is open here (θ round its centre in the side plane, 0 = forward) */
    open: [-1.25, 0.42] as [number, number],
    yTop,
    aEdge: [1.5, 1.1] as [number, number],
    yb,
    K: 0.2,
    aBand: 0.95,
    corner: 0.08,
    bw: 0.031,
    axisX: S.torsoC[0] + 0.02,
  }
}
type Marks = ReturnType<typeof marksOf>

/** the column's azimuth at p (0 = straight ahead, ±π behind) */
const azimuth = (M: Marks, p: V3) => Math.atan2(Math.abs(p[2]), p[0] - M.axisX)

/** distance (in the (azimuth × K, y) map) from p to the breast band's U centre line */
function bandDist(M: Marks, p: V3) {
  const s = azimuth(M, p) * M.K
  const v = p[1]
  const sB = M.aBand * M.K
  const R = M.corner
  let d = Infinity
  if (s <= sB - R) d = Math.min(d, Math.abs(v - M.yb))
  if (v <= M.yb - R) d = Math.min(d, Math.abs(s - sB))
  if (s >= sB - R && v >= M.yb - R) d = Math.min(d, Math.abs(Math.hypot(s - (sB - R), v - (M.yb - R)) - R))
  return d
}

/** the belly speckles (s = azimuth × K signed by side, y below the band) */
function specksOf(M: Marks, n: number): [number, number][] {
  const out: [number, number][] = []
  const span = M.yb - 0.16
  for (let i = 0; i < n; i++) {
    const s = (hash(i, 3, 1, 5) * 2 - 1) * 0.11
    const y = M.yb - 0.13 - (span - 0.05) * ((i + 0.5 + (hash(i, 7, 2, 5) - 0.5) * 0.6) / n)
    out.push([s, y])
  }
  return out
}
const SPECK_R = 0.017

interface PaintCtx {
  S: Shape
  M: Marks
  specks: [number, number][]
  eyes: V3[]
}

/** The column's and head's markings at p (see marksOf). */
function markAt(c: PaintCtx, p: V3): Region {
  const { S, M } = c
  const H = S.headR
  // the face: the distance to the stripe's curve in the side projection
  const qx = (p[0] - M.ringC[0]) / M.ringR[0]
  const qy = (p[1] - M.ringC[1]) / M.ringR[1]
  const ring = Math.abs(Math.hypot(qx, qy) - 1) * (M.ringR[0] + M.ringR[1]) * 0.5 < M.ringW
  const th = Math.atan2(qy, qx)
  // open at the front-lower sector (the bill and chin), and the two stripes kept apart over the forehead
  const inOpen = (th > M.open[0] && th < M.open[1]) || (th >= M.open[1] && th < 1.45 && Math.abs(p[2]) < 0.42 * H[2])
  if (p[1] > M.yTop) {
    if (!inOpen && ring) return 'stripe'
    return 'back'
  }
  // the ring's bottom crosses under the chin and joins the white throat
  if (!inOpen && ring && p[1] > M.yTop - 0.03) return 'stripe'
  const a = azimuth(M, p)
  const aEdge = M.aEdge[0] + (M.aEdge[1] - M.aEdge[0]) * smooth(S.chestC[1] - 0.1, M.yTop, p[1])
  if (a > aEdge) return 'back'
  const d = bandDist(M, p)
  if (d < M.bw) return 'band'
  const s = a * M.K
  const sB = M.aBand * M.K
  const inside = s < sB && p[1] < M.yb
  if (inside) {
    const ss = s * Math.sign(p[2] || 1)
    for (const [sx, sy] of c.specks) if (Math.hypot(ss - sx, p[1] - sy) < SPECK_R) return 'speck'
  }
  return 'belly'
}

/** Band layout per part: the bill bare, the feet pink (mottled), the tail the back's colour, the rest by markAt. */
function regionOf(c: PaintCtx, name: string, info: PartInfo, p: V3): Region {
  if (name === 'legL' || name === 'legR') {
    if (info.a === LEG_SUB.claw) return 'mottle'
    if (info.a === LEG_SUB.foot || p[1] < c.S.ankle[1] + 0.02) {
      return hash(Math.floor(p[0] / 0.034), Math.floor(p[2] / 0.034), 0, 9) < 0.32 ? 'mottle' : 'foot'
    }
    return markAt(c, p)
  }
  // the bill: only the bill itself, not the fillets round its root (the throat under it is nearer the bill's tube
  // than the head's ellipsoid in places)
  if (name === 'bill' || name === 'hook') return p[0] > c.S.gape - 0.012 && Math.abs(p[1] - c.S.bill.y) < c.S.bill.r[0]! * 1.15 ? 'bill' : markAt(c, p)
  if (name === 'tail') return 'back'
  return markAt(c, p)
}

function paint(c: PaintCtx, parts: Part[], min: V3, dims: V3): Tiles {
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
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(c, part.name, info, p))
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
/** root · body (pivoting at the hips) · neck (the upper body's bend) · head · jaw · tail · a leg and a foot each side
 * (the legs hang off the root, so planted feet stay put while the body rolls and bows) */
export const BONES = ['root', 'body', 'neck', 'head', 'jaw', 'tail', 'legL', 'legR', 'footL', 'footR'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 3, 1, 0, 0, 6, 7]
export const BODY_BONE = 1
export const NECK_BONE = 2
export const HEAD_BONE = 3
export const JAW_BONE = 4
export const TAIL_BONE = 5

/** the rig's pivots (rest-pose pingüino space) for a shape */
function pivotsOf(S: Shape): V3[] {
  const neckY = S.flipper.root[1] + 0.045
  return [
    [0, 0, 0],
    [0, S.hip[1], 0],
    [S.chestC[0], neckY, 0],
    [S.headC[0] - 0.03, S.headC[1] - 0.075, 0],
    // the jaw's hinge just behind and above the gape's corners, so the lower mandible swings down as a V
    [S.gape - 0.014, S.bill.y + 0.006, 0],
    S.tail.pts[0]!,
    S.hip,
    [S.hip[0], S.hip[1], -S.hip[2]],
    S.ankle,
    [S.ankle[0], S.ankle[1], -S.ankle[2]],
  ]
}

/** skinning groups: the column, the head, the tail, each leg */
const GROUP_OF: Record<string, number> = { torso: 0, belly: 0, chest: 0, head: 1, bill: 1, hook: 1, tail: 2, legL: 3, legR: 4 }
const GROUPS = 5
const SKIN_TAU = 0.03

/** Bone weights (all 10) for a rest-pose point; `jawShare` is how much of the head's weight the jaw takes there,
 * unless the vertex's own share `jaw` is given (not NaN). */
function skinner(S: Shape, parts: Part[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const piv = pivotsOf(S)
  const neckY = piv[NECK_BONE]![1]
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
    const col = e[0]! / sum
    const up = smooth(neckY - 0.12, neckY + 0.05, p[1])
    w[BODY_BONE] = col * (1 - up)
    w[NECK_BONE] = col * up
    const head = e[1]! / sum
    const j = head > 1e-4 ? (Number.isNaN(jaw) ? jawShare(p) : jaw) : 0
    w[HEAD_BONE] = head * (1 - j)
    w[JAW_BONE] = head * j
    w[TAIL_BONE] = e[2]! / sum
    for (let s = 0; s < 2; s++) {
      const lw = e[3 + s]! / sum
      if (lw < 1e-6) continue
      const foot = smooth(S.ankle[1] + 0.03, S.ankle[1] - 0.01, p[1])
      w[6 + s] = lw * (1 - foot)
      w[8 + s] = lw * foot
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
/** how far forward the jaw reaches past the bill's tip */
const JAW_TIP = 0.03
/** the mouth's inside: dark, and the tongue pink */
const MOUTH_DARK = -0.001
const TONGUE_INK = -0.02
/** The face's ink, in order (each later band over the earlier), each colour its own range of values, laid so that
 * the colours that meet on the face are neighbouring ranges (an ink value interpolated between them passes through no
 * third colour) and the bill's own range is wide (the gape line's steep antialiasing never reaches the skin's): the bare
 * skin at the bill's root [0.09, 0.15), the bill itself [0.0285, 0.09), its pale band [0.028, 0.0285), the mouth's dark
 * under 0.028 (its inside and the gape's line), the tongue under −0.01 (a mesh of its own, never next to the line). The
 * gape's line is stored LINE_SCALE× (its offsets and width), so it crosses the band's very narrow range within a hair
 * (the band itself is an affine ramp along the bill, so its edges stay crisp over the thinned mesh). */
export const pinguinoInk = (): Ink => [
  { below: 0.15, color: PALETTE.skin },
  { below: 0.09, color: PALETTE.colors.bill },
  { below: 0.0285, color: PALETTE.billBand },
  { below: DARK_BELOW, color: [0x2a, 0x10, 0x18] },
  { below: -0.01, color: PALETTE.tongue },
]
const LINE_SCALE = 10
/** the dark band's threshold, and the line's half-width (fading out toward the corners) */
const DARK_BELOW = 0.028
const GAPE_HALF = 0.0016
/** the bill's pale band: its span as shares of the bill from the gape to the tip */
const BAND_AT: [number, number] = [0.62, 0.74]

/** The gape's outline on the plain field `f`: per x from the corners forward, the bill's half-width in its parting
 * plane, and the x where it ends. */
function beakOutline(S: Shape, f: Field): { side: [number, number][]; tipX: number } {
  const y0 = S.bill.y
  const edgeZ = (x: number) => {
    let z = 0.08
    while (z > 0 && f(x, y0, z) > 0) z -= 0.0005
    return z
  }
  const side: [number, number][] = []
  for (let x = S.gape; x < S.bill.x1 + JAW_TIP; x += 0.004) {
    const z = edgeZ(x)
    if (z > 0) side.push([x, z])
  }
  let tipX = side[side.length - 1]![0]
  while (f(tipX, y0, 0) < 0) tipX += 0.0005
  return { side, tipX }
}

/** Eyes and the gape on the plain field `f`; `carve` cuts the sockets, `inkAt` / `lineAt` colour the bill, its root's
 * bare skin and the gape's line. */
function face(S: Shape, f: Field, eyeScale: number, beak: Part[], head: Part) {
  const E = eyeScale * S.eyeSize
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, add(S.headC, [0.02, 0, 0]), [S.eyeDir[0], S.eyeDir[1], S.eyeDir[2] * side])
    return { p: add(p, n, -EYE_SINK * E), n, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * E), r: 0.078 * E }))
  const y0 = S.bill.y
  const tip = S.bill.x1 + JAW_TIP
  const zMax = S.bill.r[0]! * 1.4
  /** the jaw's share of the head's weight (the gallo's rule): all of it under the parting from the gape's corners
   * forward, a ramp behind them */
  const jawShare = (p: V3) => {
    if (Math.abs(p[2]) > zMax || p[1] > y0 + 0.06 || p[1] < y0 - 0.075) return 0
    const below = p[0] >= S.gape ? (p[1] < y0 ? 1 : 0) : smooth(-0.004, 0.004, y0 - p[1])
    return below * smooth(S.gape - 0.05, S.gape, p[0]) * smooth(tip + 0.004, tip - 0.002, p[0])
  }
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      let d = base(x, y, z)
      for (const s of sockets) d = -smin(-d, dist3(x, y, z, s.c) - s.r, 0.02)
      return d
    }
  const near = (q: Part, p: V3, m: number) => dist3(...p, q.bc) - q.br < m
  // the bare skin: an oval round the bill's root reaching back toward the eyes (head-local radii)
  const H = S.headR
  const skinC: V3 = [S.gape - 0.022, y0 + 0.03, 0]
  const skinR: V3 = [0.46 * H[0], 0.39 * H[1], 0.85 * H[2]]
  const len = S.bill.x1 - S.gape
  const inkAt = (p: V3) => {
    let db = 1
    for (const b of beak) if (near(b, p, 0.04)) db = Math.min(db, b.dist(...p))
    const dh = head.dist(...p)
    // on the bill itself (not the fillet under its root, nearer the bill's tube than the head's ellipsoid in places)
    if (db < dh + 0.004 && p[0] > S.gape - 0.012 && Math.abs(p[1] - y0) < S.bill.r[0]! * 1.15) {
      // on the bill: its pale band
      const t = (p[0] - S.gape) / len
      const out = Math.max(BAND_AT[0] - t, t - BAND_AT[1]) * len
      // affine along the bill (so it interpolates exactly over the thinned mesh's long triangles), inside the bill's
      // and the band's ranges from the root to the tip
      return Math.min(0.085, 0.0285 + 0.0215 * out)
    }
    const e = (Math.hypot((p[0] - skinC[0]) / skinR[0], (p[1] - skinC[1]) / skinR[1], (p[2] - skinC[2]) / skinR[2]) - 1) * Math.min(...skinR)
    return e > 0.05 ? 1 : Math.max(0.1, 0.15 + e)
  }
  const { side, tipX } = beakOutline(S, f)
  const line: V3[] = [...side.map(([x, z]): V3 => [x, y0, z]), [tipX, y0, 0], ...[...side].reverse().map(([x, z]): V3 => [x, y0, -z])]
  const lineC: V3 = [(S.gape + tipX) / 2, y0, 0]
  const lineR = (tipX - S.gape) / 2 + 0.05
  const lineAt = (p: V3): [number, number, number, number] => {
    if (dist3(...p, lineC) > lineR) return [1, 0, 0, 0]
    let best: [number, number, number, number] = [1, 0, 0, 0]
    let bd = Infinity
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i]!
      const ab = sub(line[i + 1]!, a)
      const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
      const off = sub(add(a, ab, k), p)
      const dd = dot(off, off)
      if (dd >= bd) continue
      bd = dd
      const fade = smooth(S.gape + 0.012, S.gape, a[0] + ab[0] * k)
      best = [off[0] * LINE_SCALE, off[1] * LINE_SCALE, off[2] * LINE_SCALE, DARK_BELOW - (GAPE_HALF - 0.006 * fade) * LINE_SCALE]
    }
    // away from the gape (the face above it, the bill's far side) the line can't show: a wide margin, so offsets that
    // flip between the line's two sides never interpolate to a false crack
    if (Math.abs(p[1] - y0) > 0.02 || p[0] < S.gape - 0.012) best[3] = 1
    return best
  }
  return { eyes, carve, inkAt, lineAt, jawShare, side, tipX }
}

/** Cuts the mesh along the bill's parting (the gallo's): every bill triangle crossing y = y0 from the gape's corners
 * forward is split there, each cut edge's new vertex doubled (+1 the upper copy, −1 the lower, 0 elsewhere). */
function splitBeak(S: Shape, geo: THREE.BufferGeometry): { geo: THREE.BufferGeometry; cut: Int8Array } {
  const y0 = S.bill.y
  const back = S.gape
  const tip = S.bill.x1 + JAW_TIP
  const pos = Array.from(geo.attributes.position!.array as Float32Array)
  const nrm = Array.from(geo.attributes.normal!.array as Float32Array)
  const index = Array.from(geo.index!.array)
  const cut: number[] = new Array(pos.length / 3).fill(0)
  const y = (v: number) => pos[v * 3 + 1]!
  const up = (v: number) => y(v) >= y0
  const zMax = S.bill.r[0]! * 1.4
  const yBand = 0.035
  const inBeak = (a: number, b: number, c: number) => {
    const cx = (pos[a * 3]! + pos[b * 3]! + pos[c * 3]!) / 3
    const cz = (pos[a * 3 + 2]! + pos[b * 3 + 2]! + pos[c * 3 + 2]!) / 3
    return cx >= back && cx < tip && Math.abs(cz) < zMax && Math.abs(y(a) - y0) < yBand
  }
  const made = new Map<string, [number, number]>()
  const crossing = (a: number, b: number): [number, number] => {
    const key = a < b ? `${a},${b}` : `${b},${a}`
    const had = made.get(key)
    if (had) return had
    const t = (y0 - y(a)) / (y(b) - y(a))
    const p = [0, 1, 2].map((j) => pos[a * 3 + j]! + (pos[b * 3 + j]! - pos[a * 3 + j]!) * t)
    const n = norm([0, 1, 2].map((j) => nrm[a * 3 + j]! + (nrm[b * 3 + j]! - nrm[a * 3 + j]!) * t) as V3)
    const pair: [number, number] = [pos.length / 3, pos.length / 3 + 1]
    for (const side of [1, -1]) {
      pos.push(p[0]!, y0, p[2]!)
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
 * The mouth's inside, hidden in the closed bill: the roof (on the head) and the floor (on the jaw) laid on the cut
 * across its full width, a wall across the back of the mouth fanning from the head to the jaw, and a pink tongue on the
 * floor (riding the jaw; shut, it lies inside the upper mandible). No membrane in the middle: through the open V the
 * camera sees past the far mandible.
 */
function mouthParts(S: Shape, side: [number, number][], tipX: number): MouthPiece {
  const y0 = S.bill.y
  const m: MouthPiece = { pos: [], nrm: [], idx: [], jaw: [], ink: [] }
  const vert = (p: V3, n: V3, jaw: number, ink: number) => {
    m.pos.push(...p)
    m.nrm.push(...n)
    m.jaw.push(jaw)
    m.ink.push(ink)
    return m.jaw.length - 1
  }
  const tri = (a: number, b: number, c: number, n: V3) => {
    const P = (i: number): V3 => [m.pos[i * 3]!, m.pos[i * 3 + 1]!, m.pos[i * 3 + 2]!]
    const f = cross(sub(P(b), P(a)), sub(P(c), P(a)))
    if (dot(f, n) >= 0) m.idx.push(a, b, c)
    else m.idx.push(a, c, b)
  }
  const grid = (rows: number, cols: number, at: (r: number, c: number) => V3, n: V3 | ((r: number, c: number) => V3), jaw: (r: number) => number, ink: number) => {
    const base = m.jaw.length
    const nAt = typeof n === 'function' ? n : () => n
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) vert(at(r, c), nAt(r, c), jaw(r), ink)
    const face = nAt(0, 0)
    for (let r = 0; r < rows - 1; r++)
      for (let c = 0; c < cols - 1; c++) {
        const a = base + r * cols + c
        tri(a, a + cols, a + 1, face)
        tri(a + 1, a + cols, a + cols + 1, face)
      }
  }
  const outline: [number, number][] = [...side, [tipX - 0.002, 0]]
  for (const [n, jaw] of [
    [[0, -1, 0], 0],
    [[0, 1, 0], 1],
  ] as [V3, number][])
    grid(3, outline.length, (r, c) => [outline[c]![0], y0, outline[c]![1] * 0.94 * (1 - r)], n, () => jaw, MOUTH_DARK)
  // the back wall at the gape's corners, its rows fanning from the head (top) to the jaw (bottom)
  const rows = 7
  const half = 0.004
  const zb = side[0]![1] * 0.94
  grid(rows, 9, (r, c) => [S.gape + 0.002, y0 + half * (1 - (2 * r) / (rows - 1)), zb * (c / 4 - 1)], [1, 0, 0], (r) => r / (rows - 1), MOUTH_DARK)
  // the tongue: a soft lens on the floor, the back three fifths of the mouth
  const tx1 = S.gape + 0.6 * (tipX - S.gape)
  const halfAt = (x: number) => {
    let z = side[0]![1]
    for (const [sx, sz] of side) if (sx <= x) z = sz
    return z
  }
  const TR = 7
  const TC = 9
  grid(
    TR,
    TC,
    (r, c) => {
      const x = S.gape + 0.006 + ((tx1 - S.gape - 0.006) * r) / (TR - 1)
      const v = c / (TC - 1) * 2 - 1
      const w = halfAt(x) * 0.5 * Math.sqrt(Math.max(0, 1 - ((r / (TR - 1)) * 0.9) ** 4))
      return [x, y0 + 0.0015 + 0.004 * (1 - v * v), w * v]
    },
    [0, 1, 0],
    () => 1,
    TONGUE_INK,
  )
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
/** Silhouette flaps on the body: only round the tail's tip (the flippers' edges get theirs in flipperPieces). */
function bodyFlaps(S: Shape, body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, pal: PinguinoPalette): Flap[][] {
  const tipP = S.tail.pts[S.tail.pts.length - 1]!
  const rootP = S.tail.pts[0]!
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (dominant(weights(p)) !== TAIL_BONE || dist3(...p, tipP) > 0.1 || p[1] < 0.012) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < 0.55 ? pal.colors[regionAt(tiles, p)] : null
    },
    (p) => norm(sub(p, rootP)),
    29,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) out[TAIL_BONE]!.push(f)
  return out
}

// ── flippers ────────────────────────────────────────────────────────────────
/** a flipper's half-thickness, its rounded edge, its mesher cell, its simplification */
const FLIP_TH = 0.012
const FLIP_RIM = 0.008
const FLIP_H = 0.006
const FLIP_SIMPLIFY: SimplifySettings = { error: 0.003, weights: { normal: 2 } }
/** how far the flipper's inner face sinks into the flank at rest */
const FLIP_SINK = 0.004
/** the edge band's width, in from the outline */
const EDGE_W = 0.024
/** the flipper's chord along it (× its widest), root → tip: narrow at the shoulder, broadest a third down, tapering to
 * a rounded point */
const FLIP_W: [number, number][] = [
  [0, 0.78],
  [0.14, 1],
  [0.4, 0.94],
  [0.72, 0.68],
  [0.9, 0.42],
  [1, 0.12],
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

/** The flipper's outline in its own plane: x the chord (+ the leading edge), s down its span from the shoulder (0) to
 * the tip (len); the leading edge nearly straight, the trailing edge curving in to the tip. */
function flipperOutline(S: Shape): [number, number][] {
  const { len, chord } = S.flipper
  const w = (u: number) => chord * lerpTable(FLIP_W, u)
  const le = (u: number) => 0.4 * w(u) - 0.1 * chord * u
  const te = (u: number) => -0.6 * w(u) - 0.1 * chord * u
  const pts: [number, number][] = []
  const N = 24
  for (let i = 0; i <= N; i++) pts.push([le(i / N), (len * i) / N])
  pts.push([(le(1) + te(1)) / 2, len + 0.006])
  for (let i = N; i >= 0; i--) pts.push([te(i / N), (len * i) / N])
  // round over the shoulder
  pts.push([(le(0) + te(0)) / 2, -0.02])
  return pts
}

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
      let hi = 0.45
      if (body(x, y, 0) >= 0) hi = 0
      else {
        let s = 0
        while (body(x, y, s) < 0 && s < 0.45) s += 0.01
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

/** the flipper's frame in the side plane: down its span (and back by its lean), and its chord forward */
const flipAxes = (S: Shape) => {
  const a = S.flipper.lean
  return { D: [-Math.sin(a), -Math.cos(a)] as [number, number], X: [Math.cos(a), -Math.sin(a)] as [number, number] }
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

export interface Flippers {
  /** [left, right], each laid on its flank (rest-pose pingüino space) */
  pieces: THREE.BufferGeometry[]
  /** the left shoulder's hinge (the right mirrors it), the flipper's span direction at rest (left) */
  hinge: V3
  span: V3
  tiles: Tiles
  /** outline flaps along each flipper's edge, in its piece's coordinates [left, right] */
  flaps: Flap[][]
}

/** The flippers: a flat paddle meshed on its own in its plane (x chord, y down the span, z thickness), then laid on the
 * flank (the gallo's foldedArm): each point placed in the side plane by the flipper's frame and pushed out so the
 * paddle's mid-surface lies on the body's side there, its thickness kept. */
function flipperPieces(S: Shape, body: Field, simplify: boolean, s: OutlineFlapSettings, pal: PinguinoPalette): Flippers {
  const outline = flipperOutline(S)
  const sdf = outlineSdf(outline)
  const field: Field = (x, y, z) => {
    const a = sdf(x, -y) + FLIP_RIM
    // a little thicker along the leading edge
    const th = FLIP_TH * (0.8 + 0.2 * smooth(-0.05, 0.03, x))
    const b = Math.abs(z) - th + FLIP_RIM
    return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - FLIP_RIM
  }
  const { len, chord, root } = S.flipper
  const fine = surfaceNets(field, [-chord * 0.9, -len - 0.03, -0.03], [chord * 0.6, 0.04, 0.03], FLIP_H)
  const geo = simplify ? simplifyMesh(fine, FLIP_SIMPLIFY) : fine
  const { D, X } = flipAxes(S)
  const flank = flankOf(body, [root[0] - 0.3, root[1] - len - 0.1], [root[0] + 0.2, root[1] + 0.1], 0.005)
  const pos = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const sp = -pos.getY(i)
    const h = pos.getZ(i)
    const bx = root[0] + X[0] * x + D[0] * sp
    const by = root[1] + X[1] * x + D[1] * sp
    pos.setXYZ(i, bx, by, flank(bx, by) + FLIP_TH - FLIP_SINK + h)
  }
  geo.computeVertexNormals()
  const pieces = [geo, mirrored(geo)]
  // paper: the flipper's colour with an edge band in from its outline (not across the shoulder)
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
  const toPlane = (p: V3): [number, number] => {
    const rx = p[0] - root[0]
    const ry = p[1] - root[1]
    return [rx * X[0] + ry * X[1], rx * D[0] + ry * D[1]]
  }
  const regionIn = (p: V3): Region => {
    const [x, sp] = toPlane(p)
    // along the trailing edge and round the tip (the paler underside showing at its edge), never the leading edge
    const trailing = x < -0.1 * S.flipper.chord * (sp / len) - 0.004 || sp > len * 0.8
    return -sdf(x, sp) < EDGE_W && sp > 0.05 && trailing ? 'edge' : 'flipper'
  }
  const data = new Uint8Array(dims[0] * dims[1] * dims[2])
  for (let k = 0; k < dims[2]; k++)
    for (let j = 0; j < dims[1]; j++)
      for (let i = 0; i < dims[0]; i++) data[i + dims[0] * (j + dims[1] * k)] = REGIONS.indexOf(regionIn([min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, 0]))
  const tiles: Tiles = { data, min, dims }
  // the edge's fringe: outline flaps only near the outline, pointing out from the span's line
  const left = outlineFlaps(
    geo,
    s,
    (p) => {
      const [x, sp] = toPlane(p)
      if (sp < 0.06 || -sdf(x, sp) > 0.012) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 11) < 0.5 ? pal.colors.edge : null
    },
    (p) => {
      const [x, sp] = toPlane(p)
      const c = add([root[0], root[1], p[2]], [D[0] * sp, D[1] * sp, 0])
      return x > 0 && sp < len * 0.85 ? norm(sub(p, c)) : norm([D[0], D[1], 0])
    },
    31,
  )
  const right = left.map((f) => ({ ...f, p: [f.p[0], f.p[1], -f.p[2]] as V3, n: [f.n[0], f.n[1], -f.n[2]] as V3, dir: [f.dir[0], f.dir[1], -f.dir[2]] as V3 }))
  const hinge: V3 = [root[0], root[1] - 0.01, flank(root[0], root[1] - 0.01) - 0.012]
  return { pieces, hinge, span: [D[0], D[1], 0], tiles, flaps: [left, right] }
}

export interface FlipperRig {
  pos: THREE.Vector3
  q: THREE.Quaternion
}
const X_AXIS = new THREE.Vector3(1, 0, 0)
const Z_AXIS = new THREE.Vector3(0, 0, 1)
const _q = new THREE.Quaternion()
const _span = new THREE.Vector3()
/** The flipper `side` (0 left, 1 right) for a pose: turned about its span (twist), swung forward (sweep) and lifted out
 * off the flank (flip), all about the shoulder's hinge. */
export function flipperRig(pose: PinguinoPose, side: 0 | 1, f: { hinge: V3; span: V3 }, out: FlipperRig) {
  out.pos.set(f.hinge[0], f.hinge[1], f.hinge[2])
  _span.set(f.span[0], f.span[1], f.span[2]).normalize()
  out.q.setFromAxisAngle(_span, pose.twist[side])
  _q.setFromAxisAngle(Z_AXIS, pose.sweep[side])
  out.q.premultiply(_q)
  _q.setFromAxisAngle(X_AXIS, -pose.flip[side])
  out.q.premultiply(_q)
  if (side === 1) {
    out.pos.z = -out.pos.z
    out.q.set(-out.q.x, -out.q.y, out.q.z, out.q.w)
  }
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Pinguino {
  /** the whole body, skinned to BONES; it carries `ink`, `inkLine` and `shade` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  flaps: Flap[][]
  flippers: Flippers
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

const AO_STEPS: [number, number][] = [
  [0.012, 0.5],
  [0.024, 0.3],
  [0.04, 0.2],
]
const AO_K = 0.9
const AO_MIN = 0.5

/** `simplify`: null keeps the mesher's full grid. */
export function buildPinguino(eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Pinguino {
  const S = SHAPE
  const pal = PALETTE
  const parts = bodyParts(S)
  const legs = [legPart(S, 1), legPart(S, -1)]
  const plain = pinguinoField(parts, legs)
  const beak = parts.filter((q) => q.name === 'bill' || q.name === 'hook')
  const headPart = parts.find((q) => q.name === 'head')!
  const { eyes, carve, inkAt, lineAt, jawShare, side, tipX } = face(S, plain, eyeScale, beak, headPart)
  const f = carve(plain)
  const all = [...parts, ...legs]
  const b = bounds(all, 0.03)
  const { geo: whole, cut } = splitBeak(S, surfaceNets(f, b.min, b.max, MESH_H))
  const mouth = mouthParts(S, side, tipX)
  const body = withMouth(whole, mouth)
  const jawOf = new Float32Array(body.attributes.position!.count).fill(NaN)
  cut.forEach((c, i) => c && (jawOf[i] = c > 0 ? 0 : 1))
  mouth.jaw.forEach((j, i) => (jawOf[cut.length + i] = j))
  const skin = skinner(S, all, jawShare)
  const weights = (p: V3) => skin(p, NaN)
  const weightsOf = (i: number, p: V3) => skin(p, jawOf[i]!)
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const lock = new Uint8Array(pos.count)
  const y0 = S.bill.y
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const mouthIn = i >= cut.length
    ink[i] = mouthIn ? mouth.ink[i - cut.length]! : inkAt(p)
    inkLine.set(mouthIn ? [1, 0, 0, 0] : lineAt(p), i * 4)
    const w = weightsOf(i, p)
    // pin only the gape's cut rim and the mouth's inside (the bill's ink is weighed, not pinned: the pato's lesson)
    // and the bill round its band (its ink is a ramp kinked at the band's middle, which a long triangle would skip)
    const t = (p[0] - S.gape) / (S.bill.x1 - S.gape)
    const nearBand = t > BAND_AT[0] - 0.08 && t < BAND_AT[1] + 0.08 && Math.abs(p[1] - y0) < S.bill.r[0]! * 1.15
    lock[i] = mouthIn || cut[i] || nearBand || (Math.abs(p[1] - y0) < 0.012 && p[0] > S.gape - 0.01 && Math.abs(p[2]) < S.bill.r[0]! * 1.3) ? 1 : 0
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
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  addSkin(body, weightsOf)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const M = marksOf(S)
  const tiles = paint({ S, M, specks: specksOf(M, SPECKS), eyes: eyes.map((e) => e.p) }, all, b.min, dims)
  const flaps = bodyFlaps(S, body, tiles, flapSettings, weights, pal)
  let out = body
  if (simplify) {
    body.setAttribute('lock', new THREE.BufferAttribute(Float32Array.from(lock), 1))
    out = simplifyMesh(body, simplify, lock)
    out.deleteAttribute('lock')
  }
  return { body: out, tiles, eyes, flaps, flippers: flipperPieces(S, plain, simplify !== null, flapSettings, pal) }
}

// ── pose ────────────────────────────────────────────────────────────────────
/** A foot's target: moved (dx, dy) from its rest place, and its toes curled (rad, − = toes down, + = toes up). */
export interface Foot {
  dx: number
  dy: number
  curl: number
}

export interface PinguinoPose {
  /** the whole bird moved (forward, up) and turned (pitch: − = onto its belly; roll), about its feet */
  lunge: number
  hop: number
  rootPitch: number
  rootRoll: number
  /** the column's lift, roll (rad, + = leans onto its left) and pitch (− = bows forward), about the hips */
  bob: number
  roll: number
  pitch: number
  /** the upper body's bend (rad, − = forward) */
  lean: number
  /** the head's nod (+ = bill up), turn (+ = toward its left) and tilt */
  nod: number
  headYaw: number
  tilt: number
  /** the bill open (rad, + = the lower mandible drops) */
  jaw: number
  /** each flipper [left, right]: lifted out off the flank (rad), swung forward (rad), turned about its span (rad) */
  flip: [number, number]
  sweep: [number, number]
  twist: [number, number]
  /** the tail lifted (rad, + = up) and swung to the side */
  tail: number
  tailSwing: number
  feet: [Foot, Foot]
}

const PLANTED: Foot = { dx: 0, dy: 0, curl: 0 }

/** Standing: square on its feet, the flippers a hair off the flanks, head level. */
export const FROZEN: PinguinoPose = {
  lunge: 0,
  hop: 0,
  rootPitch: 0,
  rootRoll: 0,
  bob: 0,
  roll: 0,
  pitch: 0,
  lean: 0,
  nod: 0,
  headYaw: 0,
  tilt: 0,
  jaw: 0,
  flip: [0.06, 0.06],
  sweep: [0, 0],
  twist: [0, 0],
  tail: 0,
  tailSwing: 0,
  feet: [PLANTED, PLANTED],
}

/** How much of each motion (1 = as designed, 0 = still) and the rate (× the clip's). */
export interface PinguinoAmount {
  legs: number
  head: number
  flippers: number
  tail: number
  bob: number
  rate: number
}
export const PINGUINO_AMOUNT: PinguinoAmount = { legs: 1, head: 1, flippers: 1, tail: 1, bob: 1, rate: 1 }

/** The rig: its pivots, and what the clips need from it (solved once, by forward kinematics). */
export interface PinguinoRig {
  S: Shape
  pivots: V3[]
  /** the eat clip's bow at the pick (× the shape's `bow`), solved so the grip reaches the fish */
  reach: number
  /** where the bill grips the fish (rest pose: between the mandibles near the tip) */
  grip: V3
  /** the belly slide's lift: the column's lowest point on its belly, off the ground */
  slideLift: number
}

/** where the grip meets the fish at the pick (above the ground): a penguin's bow from the hips doesn't reach the
 * ground, so the fish lies on its side on a flat paper rock (the stage's) of that height */
export const GRIP_Y = 0.17
/** the belly slide's turn (rad: nearly flat on its belly) */
const SLIDE_PITCH = -1.32

function bonesFor(pivots: V3[]) {
  const bones = BONES.map(() => new THREE.Bone())
  bones.forEach((b, i) => {
    const parent = BONE_PARENT[i]!
    const pv = pivots[i]!
    const pp: V3 = parent < 0 ? [0, 0, 0] : pivots[parent]!
    b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
    if (parent >= 0) bones[parent]!.add(b)
  })
  return bones
}

export function pinguinoRig(): PinguinoRig {
  const S = SHAPE
  const pivots = pivotsOf(S)
  const grip: V3 = [S.gape + 0.72 * (S.bill.x1 - S.gape), S.bill.y, 0]
  const R: PinguinoRig = { S, pivots, reach: 1, grip, slideLift: 0 }
  // the reach: bisect the bow's scale until the grip meets the fish
  const bones = bonesFor(pivots)
  const head = bones[HEAD_BONE]!
  const hp = pivots[HEAD_BONE]!
  const gripY = (k: number) => {
    applyPose(bones, { ...FROZEN, pitch: S.bow.pitch * k, lean: S.bow.lean * k, nod: S.bow.nod * k }, R)
    bones[0]!.updateMatrixWorld(true)
    return new THREE.Vector3(grip[0] - hp[0], grip[1] - hp[1], grip[2] - hp[2]).applyMatrix4(head.matrixWorld).y
  }
  let lo = 0.3
  let hi = 1.5
  if (gripY(hi) > GRIP_Y) R.reach = hi
  else {
    for (let i = 0; i < 24; i++) {
      const m = (lo + hi) / 2
      if (gripY(m) > GRIP_Y) lo = m
      else hi = m
    }
    R.reach = (lo + hi) / 2
  }
  // the slide's lift: the lowest point of the torso and belly turned onto the belly
  const s = Math.sin(SLIDE_PITCH)
  const c = Math.cos(SLIDE_PITCH)
  let low = Infinity
  for (const [C, Rr] of [
    [S.torsoC, S.torsoR],
    [S.bellyC, S.bellyR],
    [S.chestC, S.chestR],
  ] as [V3, V3][])
    low = Math.min(low, C[0] * s + C[1] * c - Math.hypot(Rr[0] * s, Rr[1] * c))
  R.slideLift = -low + 0.004
  return R
}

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
const wrap = (t: number, period: number) => ((t % period) + period) % period

/** one full stride (s), its length, how high a foot lifts, the share of it a foot is planted: short penguin steps */
const STRIDE = { t: 0.78, len: 0.075, lift: 0.032, stance: 0.58 }

function strideFoot(u: number, a: number): Foot {
  if (u < STRIDE.stance) return { dx: a * STRIDE.len * (0.5 - u / STRIDE.stance), dy: 0, curl: 0 }
  const v = (u - STRIDE.stance) / (1 - STRIDE.stance)
  const s = Math.sin(Math.PI * v)
  return { dx: a * STRIDE.len * (-0.5 + v * v * (3 - 2 * v)), dy: a * STRIDE.lift * s, curl: a * 0.25 * s }
}

/**
 * The waddle, on the spot: short steps, each foot lifted just clear; the whole column rolls onto the planted foot and
 * back, the head counter-tilting to stay level; the flippers held out from the flanks for balance, rocking with the
 * roll; the tail swings a beat behind.
 */
export function walkPose(t: number, headYaw = 0, a: PinguinoAmount = PINGUINO_AMOUNT): PinguinoPose {
  const u = wrap((t * a.rate) / STRIDE.t, 1)
  const roll = a.bob * 0.15 * Math.sin(2 * Math.PI * u + 0.5)
  const rock = a.flippers * 0.08 * Math.sin(2 * Math.PI * u + 0.5)
  return {
    ...FROZEN,
    bob: -a.bob * 0.008 * (0.5 + 0.5 * Math.cos(4 * Math.PI * u)),
    roll,
    pitch: -0.03,
    lean: 0.02,
    nod: 0.02 + a.head * 0.03 * Math.sin(4 * Math.PI * u),
    headYaw,
    tilt: -roll * 0.75,
    flip: [a.flippers * 0.42 + rock, a.flippers * 0.42 - rock],
    sweep: [a.flippers * 0.05, a.flippers * 0.05],
    twist: [a.flippers * -0.15, a.flippers * -0.15],
    tail: a.tail * 0.03,
    tailSwing: a.tail * 0.22 * Math.sin(2 * Math.PI * u - 0.6),
    feet: [strideFoot(u, a.legs), strideFoot(wrap(u + 0.5, 1), a.legs)],
  }
}

/** one idle loop (s) */
export const IDLE = 7
/**
 * Standing about: a slow breath; it looks round to its left and right (–1.7 s); preens, the head turned back and down
 * into its left flank, the bill nibbling there and the flipper lifted out of the way (–3.8 s); comes back level and
 * shakes its head (–5.2 s); then a little flipper stretch. (The blinks are the stage's, blinkAt.)
 */
export function idlePose(t: number, headYaw = 0, a: PinguinoAmount = PINGUINO_AMOUNT): PinguinoPose {
  const u = wrap(t * a.rate, IDLE)
  const look = keyed(
    [
      [0.2, 0],
      [0.55, 0.55],
      [0.95, 0.55],
      [1.35, -0.5],
      [1.75, -0.5],
      [2.0, 0],
    ],
    u,
  )
  const preen = keyed(
    [
      [2.0, 0],
      [2.4, 1],
      [3.5, 1],
      [3.9, 0],
    ],
    u,
  )
  const nibble = preen * (0.5 - 0.5 * Math.cos(2 * Math.PI * 4 * (u - 2.4)))
  const shakeOn = smooth(4.2, 4.3, u) * (1 - smooth(5.0, 5.25, u))
  const shake = shakeOn * Math.sin(2 * Math.PI * 7 * (u - 4.2))
  const stretch = keyed(
    [
      [5.4, 0],
      [5.8, 1],
      [6.3, 1],
      [6.7, 0],
    ],
    u,
  )
  const breath = Math.sin((2 * Math.PI * t) / 3)
  return {
    ...FROZEN,
    bob: a.bob * 0.004 * breath,
    pitch: a.bob * 0.006 * breath,
    lean: a.head * (0.02 * breath - 0.18 * preen),
    nod: a.head * (0.04 * Math.abs(look) - 0.75 * preen + 0.05 * shakeOn),
    headYaw: headYaw * (1 - Math.max(Math.abs(look) * 1.6, preen)) + a.head * (look + 1.25 * preen + 0.4 * shake),
    tilt: a.head * (0.25 * look - 0.45 * preen + 0.25 * shake),
    jaw: a.head * (0.16 * nibble + 0.06 * shakeOn),
    flip: [a.flippers * (0.04 + 0.5 * preen + 0.55 * stretch), a.flippers * (0.04 + 0.55 * stretch)],
    sweep: [a.flippers * -0.2 * preen, 0],
    twist: [a.flippers * -0.3 * stretch, a.flippers * -0.3 * stretch],
    tail: a.tail * 0.02 * breath,
    tailSwing: a.tail * (0.06 * Math.sin((2 * Math.PI * t) / 3.4) + 0.2 * shake),
  }
}

/** one eat loop (s) */
export const EAT = 5.4
/** the fish through the eat clip (s): picked up as the bill closes on it, tossed up and turned head first, swallowed */
export const FISH = { pick: 0.95, toss: [1.85, 2.2] as [number, number], slide: [2.25, 2.85] as [number, number] }

/** The fish at time t of the eat clip: shown (until swallowed), held in the bill (from the pick), and how far through
 * the toss and the swallow it is. */
export function fishAt(t: number, rate = 1): { shown: boolean; held: boolean; toss: number; slide: number } {
  const u = wrap(t * rate, EAT)
  return { shown: u < FISH.slide[1], held: u >= FISH.pick, toss: smooth(FISH.toss[0], FISH.toss[1], u), slide: smooth(FISH.slide[0], FISH.slide[1], u) }
}

/**
 * Swallowing a paper fish (the garza's catch): it bows down to the fish on a flat rock, the bill opening (–0.8 s) and
 * closing on it (0.95 s); comes back up holding it (–1.6 s); flicks the head up with the bill wide open, tossing the fish
 * so it turns head first (–2.2 s) and catches it in the gape; gulps it down head first, the bill wide (–2.9 s); then
 * swallows twice, the head up, and shakes its flippers, pleased.
 */
export function eatPose(t: number, headYaw = 0, a: PinguinoAmount = PINGUINO_AMOUNT, R?: PinguinoRig): PinguinoPose {
  const B = SHAPE.bow
  const k = R ? R.reach : 1
  const u = wrap(t * a.rate, EAT)
  const down = keyed(
    [
      [0.1, 0],
      [0.8, 1],
      [1.05, 1],
      [1.6, 0],
    ],
    u,
  )
  const pickOpen = smooth(0.55, 0.78, u) * (1 - smooth(0.86, 0.95, u))
  const flick = keyed(
    [
      [1.6, 0],
      [1.85, -0.15],
      [2.05, 1],
      [2.9, 0.85],
      [3.3, 0.35],
      [3.8, 0],
    ],
    u,
  )
  const gape = smooth(1.9, 2.05, u) * (1 - smooth(2.8, 2.95, u))
  const gulps = smooth(3.0, 3.1, u) * (1 - smooth(3.8, 3.95, u)) * (0.5 - 0.5 * Math.cos(2 * Math.PI * 2.5 * (u - 3.0)))
  const pleased = smooth(4.0, 4.2, u) * (1 - smooth(4.9, 5.2, u))
  const shiver = pleased * Math.sin(2 * Math.PI * 9 * u)
  const breath = Math.sin((2 * Math.PI * t) / 3)
  return {
    ...FROZEN,
    bob: a.bob * 0.004 * breath,
    pitch: a.bob * B.pitch * k * down,
    lean: a.head * (B.lean * k * down + 0.12 * flick - 0.06 * gulps),
    nod: a.head * (B.nod * k * down + 0.55 * flick + 0.1 * gulps),
    headYaw: headYaw * (1 - Math.max(down, Math.abs(flick))),
    jaw: a.head * (0.42 * pickOpen + 0.7 * gape + 0.14 * gulps),
    flip: [a.flippers * (0.08 + 0.25 * down + 0.3 * pleased + 0.12 * shiver), a.flippers * (0.08 + 0.25 * down + 0.3 * pleased - 0.12 * shiver)],
    twist: [a.flippers * -0.2 * pleased, a.flippers * -0.2 * pleased],
    tail: a.tail * (0.18 * down + 0.05 * pleased),
    tailSwing: a.tail * 0.12 * shiver,
  }
}

/** one flap loop (s) */
export const FLAP = 3.6
/**
 * Flapping and braying: it rises a little and lifts the flippers off its flanks, opening them out to the sides (–0.5 s),
 * beats them fast six times, the body bobbing to each downstroke, the head thrown up and the bill open in a bray
 * (–2.6 s); folds them back against the flanks (–3.1 s) and settles.
 */
export function flapPose(t: number, headYaw = 0, a: PinguinoAmount = PINGUINO_AMOUNT): PinguinoPose {
  const u = wrap(t * a.rate, FLAP)
  const open = keyed(
    [
      [0.1, 0],
      [0.5, 1],
      [2.6, 1],
      [3.1, 0],
    ],
    u,
  )
  const beating = smooth(0.4, 0.6, u) * (1 - smooth(2.4, 2.65, u))
  const ph = 2 * Math.PI * 3.2 * (u - 0.5)
  const stroke = 1.1 + beating * 0.38 * Math.cos(ph)
  const bray = keyed(
    [
      [0.3, 0],
      [0.7, 1],
      [2.4, 1],
      [2.8, 0],
    ],
    u,
  )
  const call = bray * (0.75 + 0.25 * Math.sin(2 * Math.PI * 2.2 * u))
  const w = a.flippers
  return {
    ...FROZEN,
    bob: a.bob * (0.012 * open + 0.01 * beating * Math.cos(ph)),
    pitch: a.bob * 0.05 * open,
    lean: a.head * 0.22 * bray,
    nod: a.head * 0.6 * bray,
    headYaw: headYaw * (1 - bray),
    jaw: a.head * 0.55 * call,
    flip: [w * (stroke * open + 0.02), w * (stroke * open + 0.02)],
    sweep: [w * 0.12 * open, w * 0.12 * open],
    twist: [w * -0.45 * open, w * -0.45 * open],
    tail: a.tail * (0.08 * open + 0.04 * beating * Math.cos(ph - 1)),
    feet: [
      { dx: 0, dy: 0, curl: 0.15 * open },
      { dx: 0, dy: 0, curl: 0.15 * open },
    ],
  }
}

/** one belly-slide loop (s) */
export const SLIDE = 7.2
/**
 * Tobogganing: it leans forward, drops onto its belly (–1.0 s) and slides forward over the ground, pushing with both
 * feet behind it, the flippers out at its sides and the head up looking ahead (–4.0 s); it rocks back up onto its feet
 * (–5.0 s) and waddles back to where it started.
 */
export function slidePose(t: number, headYaw = 0, a: PinguinoAmount = PINGUINO_AMOUNT, R?: PinguinoRig): PinguinoPose {
  const u = wrap(t * a.rate, SLIDE)
  const lift = R ? R.slideLift : 0.2
  const flat = keyed(
    [
      [0.1, 0],
      [0.55, 0.25],
      [1.0, 1],
      [4.0, 1],
      [4.6, 0.3],
      [5.0, 0],
    ],
    u,
  )
  const slide = keyed(
    [
      [0.9, 0],
      [4.0, 0.36],
    ],
    u,
  )
  const back = smooth(5.1, 7.0, u)
  const lunge = slide * (1 - back)
  const pushing = smooth(1.1, 1.3, u) * (1 - smooth(3.6, 3.9, u))
  const kick = pushing * Math.max(0, Math.sin(2 * Math.PI * 1.6 * (u - 1.1)))
  // walking back: the waddle's feet and roll, while the bird returns to its mark
  const wu = wrap((u - 5.1) / STRIDE.t, 1)
  const walking = smooth(5.0, 5.2, u) * (1 - smooth(6.85, 7.0, u))
  const roll = walking * a.bob * 0.13 * Math.sin(2 * Math.PI * wu + 0.5)
  return {
    ...FROZEN,
    lunge,
    hop: lift * flat ** 0.7,
    rootPitch: SLIDE_PITCH * flat,
    roll,
    bob: 0.012 * kick * flat,
    lean: a.head * 0.45 * flat,
    nod: a.head * 0.55 * flat,
    headYaw: headYaw * (1 - flat),
    tilt: -roll * 0.7,
    flip: [a.flippers * (0.08 + 0.75 * flat + 0.35 * walking), a.flippers * (0.08 + 0.75 * flat + 0.35 * walking)],
    sweep: [a.flippers * -0.5 * flat, a.flippers * -0.5 * flat],
    twist: [a.flippers * -0.5 * flat, a.flippers * -0.5 * flat],
    tail: a.tail * 0.2 * flat,
    feet: [
      walking > 0 ? strideFoot(wu, a.legs * walking) : { dx: -a.legs * 0.03 * kick, dy: -a.legs * 0.05 * kick * flat, curl: 0.6 * flat - 0.4 * kick },
      walking > 0 ? strideFoot(wrap(wu + 0.5, 1), a.legs * walking) : { dx: -a.legs * 0.03 * kick, dy: -a.legs * 0.05 * kick * flat, curl: 0.6 * flat - 0.4 * kick },
    ],
  }
}

/** Sets the rig's bones (BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: PinguinoPose, R: PinguinoRig) {
  const P = R.pivots
  const [root, body, neck, head, jaw, tail] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  root.position.set(pose.lunge, pose.hop, 0)
  root.rotation.set(pose.rootRoll, 0, pose.rootPitch)
  body.position.set(P[BODY_BONE]![0], P[BODY_BONE]![1] + pose.bob, P[BODY_BONE]![2])
  body.rotation.set(pose.roll, 0, pose.pitch)
  neck.rotation.set(0, 0, pose.lean)
  head.rotation.set(pose.tilt, -pose.headYaw, pose.nod, 'YZX')
  jaw.rotation.set(0, 0, -pose.jaw)
  tail.rotation.set(0, pose.tailSwing, -pose.tail)
  for (let i = 0; i < 2; i++) {
    const foot = pose.feet[i]!
    const leg = bones[6 + i]!
    const pv = P[6 + i]!
    leg.position.set(pv[0] + foot.dx, pv[1] + foot.dy, pv[2])
    bones[8 + i]!.rotation.set(0, 0, foot.curl)
  }
}

/** The blinks: every 3–4 s at uneven gaps with the odd double blink (the pato's). */
const BLINKS = [1.1, 4.4, 7.6, 7.92, 11.3]
const BLINK_PERIOD = 13.8
const BLINK = { close: 0.07, hold: 0.04, open: 0.13 }
/** how shut the eyes are at time t (0 open … 1 shut) */
export function blinkAt(t: number): number {
  const u = wrap(t, BLINK_PERIOD)
  let shut = 0
  for (const b of BLINKS) {
    const d = u - b
    if (d < 0 || d > BLINK.close + BLINK.hold + BLINK.open) continue
    const k = d < BLINK.close ? d / BLINK.close : d < BLINK.close + BLINK.hold ? 1 : 1 - (d - BLINK.close - BLINK.hold) / BLINK.open
    shut = Math.max(shut, k * k * (3 - 2 * k))
  }
  return shut
}
