// PROTOTYPE — la medusa, the piñata jellyfish (a Pacific sea nettle, Chrysaora, as the base), built procedurally once,
// floating through the garden air like the manta and the koi, then posed by bones.
//   bell    — ONE smooth implicit surface (../paper/sdf.ts): a revolved profile (a deep, solid dome whose margin tucks in
//             under its widest point to a thick rounded lip, and a gently concave underside), warped round the rim into
//             rounded lappets with notches between them and soft vertical pleats up its lower third, a short stalk (the
//             manubrium) blended under the middle. NO FACE (the user's call): the only mouth is the real one, a
//             cross-shaped slit carved up into the stalk's bottom between the oral arms' roots, four lips round it
//             that swing apart to open it. Medusa space: +x its front, +y up (the ground is y = 0; it hovers), +z its
//             left. Fox units.
//   ribbons — the four oral arms (broad twisting ribbons with a frilled outer edge, rooted in the stalk) and the
//             streamer tentacles (flat crepe-paper ribbons from the notches between lappets), swept as explicit
//             ribbons with a rounded-rectangle section, merged into one mesh, each a chain of bones.
//   regions — a 3D grid of band regions per paint, the markings placed on the parts' own terms (lappets, tile rows,
//             shares of the bell's height) so a shape takes any paint; ../paper/tileMaterial.ts lays paper tiles over it, one region per tile. The
//             mouth is per-fragment ink. How see-through the paper is (the glass) is the stage's, not the bake's.
//   skin    — root · bell · 8 rim bones (they swing the lower third in and down for the pulse) · 4 lip bones round the
//             mouth (each holds a quarter of the stalk's bottom and its oral arm) · 3 bones per oral arm · 4 per
//             streamer (the first a child of its rim bone).
//   flaps   — tile-sized paper sheets at the silhouette only (../paper/flaps.ts outline mode): on the lappets where one
//             rim bone holds the skin, and along the oral arms' frills; never on the dome or the streamers.
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type V3, ellipsoid, fieldOf, gradient, smin, surfaceNets } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (the medusa is built in fox units at its own size). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size. */
const MESH_H = 0.011
/** The body's simplification: about a mesher cell, the normals weighing 3, the ink 3 (the smooth dome keeps its shape).
 * Looser than the other animals': the translucent bell is drawn three times a frame (see MedusaStage). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.012, weights: { normal: 3, ink: 3 } }

/** The three kept variants (the user's picks from round 2's shape × palette sheet), each a shape with a paint and a glass
 * (the stage's, see MedusaStage): CA 'Ortiga' (the sea-nettle bell and its 16 streamers of alternating lengths in the
 * nettle's marigold and maroon stripes, lantern glass) · BB 'Medusita' (the chunky toy in moon-jelly periwinkle, jelly
 * glass) · CC 'Farolito' (the sea-nettle bell in piñata bands, lantern glass). Each bakes on its own. */
export type Variant = 'CA' | 'BB' | 'CC'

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
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)
/** the direction at azimuth `az` (0 = +x, the front; + toward +z, its left) and elevation `el` */
const dirOf = (az: number, el: number): V3 => [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)]
/** an angle's distance from 0, wrapped to [0, π] */
const wrap = (a: number) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

// ── the profile ─────────────────────────────────────────────────────────────
type P2 = [number, number]

/** corner cutting (Chaikin), closed */
const chaikin = (pts: P2[], passes: number) => {
  let p = pts
  for (let i = 0; i < passes; i++) {
    const out: P2[] = []
    for (let j = 0; j < p.length; j++) {
      const a = p[j]!
      const b = p[(j + 1) % p.length]!
      out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75])
    }
    p = out
  }
  return p
}

/** signed distance to a closed polygon (iq's), − inside */
function polyDist(poly: P2[], x: number, y: number) {
  let d = (x - poly[0]![0]) ** 2 + (y - poly[0]![1]) ** 2
  let s = 1
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i++) {
    const [vix, viy] = poly[i]!
    const [vjx, vjy] = poly[j]!
    const ex = vjx - vix
    const ey = vjy - viy
    const wx = x - vix
    const wy = y - viy
    const k = Math.min(1, Math.max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1)))
    const bx = wx - ex * k
    const by = wy - ey * k
    d = Math.min(d, bx * bx + by * by)
    const c1 = y >= viy
    const c2 = y < vjy
    const c3 = ex * wy > ey * wx
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s
  }
  return s * Math.sqrt(d)
}

/** The profile's distance, sampled once on a fine (r, u) grid and read back bilinearly (the manta's planform raster). */
interface Raster {
  x0: number
  y0: number
  step: number
  nx: number
  ny: number
  d: Float32Array
}
function rasterize(poly: P2[], step: number, x1: number, y1: number): Raster {
  const x0 = -0.1
  const y0 = -0.25
  const nx = Math.ceil((x1 - x0) / step) + 1
  const ny = Math.ceil((y1 - y0) / step) + 1
  const d = new Float32Array(nx * ny)
  for (let k = 0; k < ny; k++) for (let i = 0; i < nx; i++) d[i + nx * k] = polyDist(poly, x0 + i * step, y0 + k * step)
  return { x0, y0, step, nx, ny, d }
}
function sampleRaster(r: Raster, x: number, y: number) {
  const fx = (x - r.x0) / r.step
  const fy = (y - r.y0) / r.step
  const cx = Math.min(r.nx - 1.001, Math.max(0, fx))
  const cy = Math.min(r.ny - 1.001, Math.max(0, fy))
  const i = Math.floor(cx)
  const k = Math.floor(cy)
  const u = cx - i
  const v = cy - k
  const at = (a: number, b: number) => r.d[a + r.nx * b]!
  const d = (at(i, k) * (1 - u) + at(i + 1, k) * u) * (1 - v) + (at(i, k + 1) * (1 - u) + at(i + 1, k + 1) * u) * v
  return d + Math.hypot((fx - cx) * r.step, (fy - cy) * r.step)
}

// ── the shapes ──────────────────────────────────────────────────────────────
/** a ribbon family's rest shape (oral arms or streamers) */
interface RibbonShape {
  /** length along the curve (streamers: [shortest, longest], dealt per streamer) */
  len: [number, number]
  /** width at the root and at the tip; thickness */
  width: [number, number]
  thick: number
  /** lean away from hanging straight down, toward the out direction (rad): at the root, the middle, the end */
  lean: [number, number, number]
  /** the tip curls out and up by this (rad) over the last `curlFrom` → 1 of the length */
  curl: number
  curlFrom: number
  /** the out direction turns round the axis by this over the length (rad): the arms twist together */
  turn: number
  /** a sideways wave (rad amplitude, waves along the length) */
  sway: [number, number]
  /** the ribbon's own twist about its length (rad over the whole length) */
  roll: number
  /** the frill on the outer edge: amplitude and wavelength (0 = a plain edge) */
  ruffle: [number, number]
}

/** The shape: the bell, its lappets and pleats, the stalk, the ribbons, the face's placement. */
interface Shape {
  /** the bell's widest radius, its height (rim bottom to crown), the rim bottom's height (world) */
  R: number
  H: number
  yRim: number
  /** the widest point's height over the rim; the crown's fullness (1 an ellipse, < 1 fuller and rounder-shouldered) */
  wideAt: number
  crownP: number
  /** the margin tucks in under the widest point by this share of R; the lip's radial thickness; the underside's middle
   * height over the rim */
  tuck: number
  lip: number
  under: number
  /** the lappets round the rim: how many, how far each notch rises and cuts in */
  lappets: number
  lobe: { rise: number; inset: number }
  /** the pleats: the grooves' depth (a share of the radius) and how high they reach (a share of H) */
  pleat: { depth: number; top: number }
  /** the stalk under the middle: its centre's height over the rim, its radii */
  stalk: { y: number; r: V3 }
  arms: RibbonShape
  /** the streamers hang from the notches between lappets, all but the notches `skip` (indices round from the front);
   * `alternate`: long and short in turn; `segs`: sections along each */
  streamers: RibbonShape & { skip: number[]; alternate: boolean; segs: number }
}

/** The sea nettle, faithful: a deep dome, 16 lappets, long twisting arms, 16 long streamers (SHAPE_C's base, not a
 * variant of its own). */
const NETTLE: Shape = {
  R: 0.75,
  H: 0.96,
  yRim: 1.2,
  wideAt: 0.2,
  crownP: 1,
  tuck: 0.05,
  lip: 0.068,
  under: 0.2,
  lappets: 16,
  lobe: { rise: 0.055, inset: 0.033 },
  pleat: { depth: 0.06, top: 0.38 },
  stalk: { y: 0.02, r: [0.14, 0.15, 0.14] },
  arms: { len: [0.8, 0.96], width: [0.15, 0.065], thick: 0.03, lean: [0.22, -0.02, -0.08], curl: 0, curlFrom: 1, turn: 3.4, sway: [0.1, 1.2], roll: 1.6, ruffle: [0.018, 0.075] },
  streamers: { len: [0.94, 1.1], width: [0.05, 0.044], thick: 0.02, lean: [0.2, 0.06, 0.02], curl: 0, curlFrom: 1, turn: 0, sway: [0.18, 1.1], roll: 2.6, ruffle: [0, 1], skip: [], alternate: false, segs: 28 },
}

/** B 'Medusita' — the chunky toy: a big puffy bell wider than tall, 10 fat lappets, short curly arms, 8 thick short
 * streamers whose tips curl gently open (a loose spiral, never a hook). */
const SHAPE_B: Shape = {
  R: 0.82,
  H: 0.86,
  yRim: 1.26,
  wideAt: 0.22,
  crownP: 0.8,
  tuck: 0.07,
  lip: 0.095,
  under: 0.18,
  lappets: 10,
  lobe: { rise: 0.07, inset: 0.05 },
  pleat: { depth: 0.03, top: 0.3 },
  stalk: { y: 0.02, r: [0.14, 0.14, 0.14] },
  arms: { len: [0.54, 0.64], width: [0.17, 0.095], thick: 0.034, lean: [0.4, 0.05, 0.3], curl: 3.2, curlFrom: 0.5, turn: 1.6, sway: [0.1, 1], roll: 0.8, ruffle: [0.02, 0.08] },
  // (round 1's tips curled 2.9 rad up and back and read as octopus hooks: now the curl opens out and the tip turns
  // round the axis as it goes, a loose spiral)
  streamers: { len: [0.9, 1.0], width: [0.095, 0.08], thick: 0.028, lean: [0.22, 0.08, 0.1], curl: 1.25, curlFrom: 0.45, turn: 0.9, sway: [0.1, 0.8], roll: 0.9, ruffle: [0, 1], skip: [0, 5], alternate: false, segs: 26 },
}

/** C — the sea nettle's bell, the streamers many crepe tails of alternating lengths. */
const SHAPE_C: Shape = {
  ...NETTLE,
  streamers: { ...NETTLE.streamers, len: [0.88, 1.12], width: [0.046, 0.042], roll: 3.2, sway: [0.22, 1.4], alternate: true },
}

// ── the paints ──────────────────────────────────────────────────────────────
export type Region = (typeof REGIONS)[number]
/** `bell` the dome (C: the crown and the face), `stripe` A's radial stripes, `rim`/`rim2` the rim band and lappets,
 * `under` the underside and stalk, `arm`/`ruffle` the oral arms and their frills, `st0`–`st3` the streamers, `tip`
 * their tips, `band1`/`band2` C's bands, `deco` B's clover rings and C's zig-zag */
export const REGIONS = ['bell', 'stripe', 'rim', 'rim2', 'rim3', 'under', 'arm', 'ruffle', 'st0', 'st1', 'st2', 'st3', 'tip', 'band1', 'band2', 'deco'] as const

type Pattern = 'stripes' | 'clover' | 'bands'
interface Paint {
  colors: Partial<Record<Region, Rgb>>
  pattern: Pattern
  /** the streamers' colours, dealt round in turn, and their tips: `tip`, the next streamer's colour, or none */
  streamers: Region[]
  tip: 'tip' | 'next' | null
  /** the lappets' colours, dealt round in turn (one = a whole ring) */
  lappets: Region[]
  /** the scene's background (a pale body needs a tint) */
  bg: string
}

const FUCHSIA: Rgb = [0xee, 0x2a, 0x8a]
const TURQUOISE: Rgb = [0x1c, 0xbd, 0xbd]
const MARIGOLD: Rgb = [0xfb, 0x9a, 0x1a]
const LIME: Rgb = [0x8f, 0xd1, 0x4f]

/** A: a warm marigold dome with maroon radial stripes all the way round, a fuchsia rim, cream arms with pink frills, maroon and fuchsia
 * streamers tipped marigold. */
const PAINT_A: Paint = {
  colors: {
    bell: [0xf6, 0x8e, 0x22],
    stripe: [0x8e, 0x26, 0x3a],
    rim: FUCHSIA,
    under: [0xf8, 0xdc, 0xcc],
    arm: [0xfb, 0xf0, 0xdc],
    ruffle: [0xf2, 0x8c, 0xb4],
    st0: [0x8e, 0x26, 0x3a],
    st1: FUCHSIA,
    tip: MARIGOLD,
  },
  pattern: 'stripes',
  streamers: ['st0', 'st1'],
  tip: 'tip',
  lappets: ['rim'],
  bg: '#cfe8ee',
}

/** B: the moon jelly's palette: a pale periwinkle bell with a clover of fuchsia horseshoes on top, a turquoise rim,
 * pale arms with fuchsia frills, turquoise and fuchsia streamers tipped lilac. */
const PAINT_B: Paint = {
  colors: {
    bell: [0xc4, 0xbe, 0xf2],
    deco: FUCHSIA,
    rim: TURQUOISE,
    under: [0xf1, 0xe6, 0xf6],
    arm: [0xfb, 0xf2, 0xf8],
    ruffle: [0xee, 0x5a, 0xa4],
    st0: TURQUOISE,
    st1: FUCHSIA,
    tip: [0x9c, 0x8c, 0xea],
  },
  pattern: 'clover',
  streamers: ['st0', 'st1'],
  tip: 'tip',
  lappets: ['rim'],
  bg: '#dde6f6',
}

/** C: bold stepped piñata bands wrapping the whole bell (a marigold crown, a fuchsia band, a turquoise band with a lime
 * zig-zag; their edges scalloped with the lappets, so no edge runs straight round like a hat's brim), lappets
 * alternating fuchsia, marigold and lime, fuchsia arms with marigold frills, and multicolour crepe streamers. */
const PAINT_C: Paint = {
  colors: {
    bell: MARIGOLD,
    band1: FUCHSIA,
    band2: TURQUOISE,
    deco: LIME,
    rim: FUCHSIA,
    rim2: MARIGOLD,
    rim3: LIME,
    under: [0xfb, 0xe4, 0xd2],
    arm: FUCHSIA,
    ruffle: MARIGOLD,
    st0: MARIGOLD,
    st1: FUCHSIA,
    st2: TURQUOISE,
    st3: LIME,
  },
  pattern: 'bands',
  streamers: ['st0', 'st1', 'st2', 'st3'],
  tip: 'next',
  lappets: ['rim', 'rim2', 'rim3'],
  bg: '#cfe8ee',
}

/** each variant's shape and paint */
const VARIANT_PARTS: Record<Variant, { shape: Shape; paint: Paint }> = {
  CA: { shape: SHAPE_C, paint: PAINT_A },
  BB: { shape: SHAPE_B, paint: PAINT_B },
  CC: { shape: SHAPE_C, paint: PAINT_C },
}

export const medusaPaper = (v: Variant): Paper => ({
  colors: REGIONS.map((r) => VARIANT_PARTS[v].paint.colors[r] ?? VARIANT_PARTS[v].paint.colors.bell ?? [0xff, 0xff, 0xff]),
  tileW: TILE_W,
  tileH: TILE_H,
  vox: VOX,
})
/** the scene's background for a variant's paint */
export const backgroundOf = (v: Variant) => VARIANT_PARTS[v].paint.bg

// ── the bell ────────────────────────────────────────────────────────────────
/** The bell's half profile (r ≥ 0, u = height over the rim's bottom), closed through its mirror image: the dome from the
 * crown to the widest point, the margin tucking in to the lip, the lip's rounded bottom, the underside back up to the
 * middle. */
function profile(s: Shape): P2[] {
  const pts: P2[] = []
  const N = 28
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * (Math.PI / 2)
    pts.push([s.R * Math.sin(a), s.wideAt + (s.H - s.wideAt) * Math.cos(a) ** s.crownP])
  }
  const rb = s.R * (1 - s.tuck)
  const M = 10
  for (let i = 1; i <= M; i++) {
    const b = (i / M) * (Math.PI / 2)
    pts.push([rb + (s.R - rb) * Math.cos(b), s.wideAt * (1 - Math.sin(b))])
  }
  // the lip's bottom, rounded, then its inner wall rising into the underside
  const L = s.lip
  pts.push([rb - L * 0.35, -0.004], [rb - L * 0.72, 0.004], [rb - L * 0.95, 0.022])
  const rin = rb - L
  const y0 = 0.045
  const K = 14
  for (let i = 1; i <= K; i++) {
    const c = (i / K) * (Math.PI / 2)
    pts.push([rin * Math.cos(c), y0 + (s.under - y0) * Math.sin(c)])
  }
  const mirror = pts
    .slice(1, -1)
    .reverse()
    .map(([r, u]) => [-r, u] as P2)
  return chaikin([...pts, ...mirror], 2)
}

/** where azimuth φ falls in its lappet: 0 at a lobe's middle, 1 at a notch between two (a lobe faces the front) */
const lobeW = (n: number, phi: number) => {
  const f = (n * phi) / (2 * Math.PI) + 0.5
  return Math.abs(2 * (f - Math.floor(f)) - 1)
}
/**
 * The bell: the profile revolved round the axis, warped low down by azimuth: each notch between lappets rises and cuts
 * in (so the rim is a ring of rounded lobes), and a soft groove runs up the lower third from each notch (the pleats),
 * all the way round.
 */
function bellPart(s: Shape, ras: Raster): Part {
  return {
    name: 'bell',
    k: 0,
    bc: [0, s.yRim + s.H / 2, 0],
    br: Math.hypot(s.R, s.H / 2) + 0.1,
    dist(x, y, z) {
      const r = Math.hypot(x, z)
      const u = y - s.yRim
      if (u > 0.45 * s.H) return sampleRaster(ras, r, u)
      const phi = Math.atan2(z, x)
      const w = lobeW(s.lappets, phi)
      const rise = s.lobe.rise * w ** 2.4 * (1 - smooth(0.05, 0.17, u))
      const notch = s.lobe.inset * smooth(0.45, 1, w) * (1 - smooth(0.03, 0.12, u))
      const pleat = s.pleat.depth * smooth(0.2, 1, w) * (1 - smooth(0.06, s.pleat.top * s.H, u))
      return sampleRaster(ras, r * (1 + pleat) + notch * smooth(0.5 * s.R, 0.8 * s.R, r), u - rise)
    },
    info(x, y, z, out) {
      out.t = (y - s.yRim) / s.H
      out.a = Math.atan2(z, x)
      out.r = Math.hypot(x, z)
    },
  }
}

// ── the mouth ───────────────────────────────────────────────────────────────
/**
 * The real mouth (the manubrium's): a cross-shaped slit carved up into the stalk's bottom, its four slots running out
 * between the oral arms' roots (along ±x and ±z) `len` from the axis, `w` half wide (≥ 1.5 mesher cells, or the lips
 * fuse into a curtain), `depth` up into the stalk, rounded by `k`. The four quarters between the slots are the lips:
 * each rides its lip bone and carries its arm, and they swing apart to open a four-cornered hole with the dark pocket
 * behind it.
 */
const MOUTH = { len: 0.075, w: 1.5 * MESH_H, depth: 0.075, k: 0.01 }
/** the arms' roots: their inner edges this far from the axis, just past the slots' ends */
const ARM_IN = 0.055

/** the mouth's ink: a plum line round the slots' edges, the dark lining just inside, the near-black pocket (drawn flat
 * by the stage after the lights) */
export const MOUTH_INKS: Ink = [
  { below: 0.0042, color: [0x5a, 0x16, 0x34] },
  { below: -0.004, color: [0x2c, 0x0a, 0x1e] },
  { below: -0.02, color: [0x10, 0x05, 0x0c] },
]
/** clear of the mouth */
const INK_CLEAR = 0.08

interface Mouth {
  /** the carved field */
  carved: Field
  /** the slit's own distance (− inside the slots) */
  slit: Field
  /** the mouth's middle (the stalk's bottom, rest pose) */
  at: V3
}

function mouthOf(plain: Field, s: Shape): Mouth {
  const yb = s.yRim + s.stalk.y - s.stalk.r[1]
  const slit: Field = (x, y, z) => {
    const arm = Math.min(Math.abs(x), Math.abs(z)) - MOUTH.w
    const d = smax(arm, Math.hypot(x, z) - MOUTH.len, MOUTH.k)
    return smax(d, y - (yb + MOUTH.depth), MOUTH.k)
  }
  const carved: Field = (x, y, z) => {
    const d = plain(x, y, z)
    if (y > yb + MOUTH.depth + 0.04 || Math.hypot(x, z) > MOUTH.len + 0.04) return d
    return smax(d, -slit(x, y, z), MOUTH.k)
  }
  return { carved, slit, at: [0, yb, 0] }
}

// ── ribbons ─────────────────────────────────────────────────────────────────
interface Ribbon {
  root: V3
  /** the out direction's azimuth at the root */
  az: number
  len: number
  shape: RibbonShape
  /** the width lies round the axis ('tangent': the broad face outward, the streamers) or out from it ('radial', the arms:
   * their frilled edge outward) */
  across: 'tangent' | 'radial'
  /** phase for the sway and the roll */
  phase: number
  /** section points per ring (4: a flat strip with square edges, the streamers; 8: rounded edges, the arms) */
  ring: number
  segs: number
}

/** The ribbon's centre line and frames at `segs` + 1 samples: position, tangent, width direction, face normal. */
function ribbonFrames(rb: Ribbon) {
  const S = rb.shape
  const n = rb.segs
  const step = rb.len / n
  const lean = (s: number) => {
    const [a, b, c] = S.lean
    const base = s < 0.5 ? a + (b - a) * smooth(0, 0.5, s) : b + (c - b) * smooth(0.5, 1, s)
    return S.curl ? base + S.curl * smooth(S.curlFrom, 1, s) ** 1.3 : base
  }
  const pts: V3[] = [rb.root]
  const T: V3[] = []
  const B: V3[] = []
  const N: V3[] = []
  for (let i = 0; i <= n; i++) {
    const s = i / n
    const a = rb.az + S.turn * s
    const out: V3 = [Math.cos(a), 0, Math.sin(a)]
    const side: V3 = [-Math.sin(a), 0, Math.cos(a)]
    const ln = lean(s)
    const sw = S.sway[0] * Math.sin(2 * Math.PI * S.sway[1] * s + rb.phase) * smooth(0, 0.25, s)
    const dir = norm(add(add(mul([0, -1, 0], Math.cos(ln) * Math.cos(sw)), out, Math.sin(ln)), side, Math.sin(sw) * Math.cos(ln)))
    T.push(dir)
    if (i < n) pts.push(add(pts[i]!, dir, step))
    const w0 = rb.across === 'tangent' ? side : out
    const b0 = norm(sub(w0, mul(dir, dot(w0, dir))))
    const ro = S.roll * s + (rb.across === 'tangent' ? 0.25 * Math.sin(rb.phase) : 0)
    const tb = cross(dir, b0)
    const b = norm(add(mul(b0, Math.cos(ro)), tb, Math.sin(ro)))
    B.push(b)
    N.push(cross(dir, b))
  }
  return { pts, T, B, N }
}

/** The ribbon swept: a rounded-rectangle section (`ring` points: two rounded edges joined by flat faces; 4, a plain
 * rectangle, its sides halfway out to where the rounded edges reach, the width those read at) along the
 * frames, the width tapering root → tip and closing in a round tip, the outer edge frilled. Returns positions, each
 * vertex's share along the length and across the width (−1 … 1), and the index. */
function sweepRibbon(rb: Ribbon) {
  const { pts, B, N } = ribbonFrames(rb)
  const S = rb.shape
  const ring = rb.ring
  // the section: angles round each rounded edge (the +B edge, then the −B one)
  const edge = ring === 8 ? [-Math.PI / 2, -Math.PI / 6, Math.PI / 6, Math.PI / 2] : ring === 6 ? [-Math.PI / 2, 0, Math.PI / 2] : [-Math.PI / 2, Math.PI / 2]
  const sec: { side: number; a: number }[] = [...edge.map((a) => ({ side: 1, a })), ...edge.map((a) => ({ side: -1, a: a + Math.PI }))]
  const pos: number[] = []
  const along: number[] = []
  const acrossA: number[] = []
  const idx: number[] = []
  let arc = 0
  for (let i = 0; i < pts.length; i++) {
    const s = i / (pts.length - 1)
    if (i > 0) arc += Math.hypot(...sub(pts[i]!, pts[i - 1]!))
    const tipK = s > 0.93 ? Math.sqrt(Math.max(0, 1 - ((s - 0.93) / 0.07) ** 2)) : 1
    const hw = (S.width[0] + (S.width[1] - S.width[0]) * s) * 0.5 * tipK
    const ht = Math.min(S.thick * 0.5, hw * 0.9) * (0.35 + 0.65 * tipK)
    const frill = S.ruffle[0] * Math.sin((2 * Math.PI * arc) / S.ruffle[1]) * smooth(0, 0.08, s) * tipK
    for (const { side, a } of sec) {
      const c = side * Math.max(0, hw - (ring === 4 ? 0.5 : 1) * ht)
      const bo = c + ht * Math.cos(a)
      const no = ht * Math.sin(a) + frill * Math.max(0, bo / (hw || 1)) ** 2
      const p = add(add(pts[i]!, B[i]!, bo), N[i]!, no)
      pos.push(...p)
      along.push(s)
      acrossA.push(hw > 0 ? bo / hw : 0)
    }
    if (i > 0) {
      const b0 = (i - 1) * ring
      const b1 = i * ring
      for (let k = 0; k < ring; k++) {
        const k1 = (k + 1) % ring
        idx.push(b0 + k, b1 + k, b1 + k1, b0 + k, b1 + k1, b0 + k1)
      }
    }
  }
  return { pos, along, across: acrossA, idx, pts, B }
}

// ── bones ───────────────────────────────────────────────────────────────────
export const ROOT_BONE = 0
export const BELL_BONE = 1
/** the rim bones: 8 round the margin, at these azimuths */
export const RIM_COUNT = 8
const RIM_AZ = Array.from({ length: RIM_COUNT }, (_, k) => ((k + 0.5) * 2 * Math.PI) / RIM_COUNT)
export const RIM_BONES = RIM_AZ.map((_, k) => 2 + k)
/** the lips round the mouth: one per quarter of the stalk's bottom, at the oral arms' azimuths (the diagonals) */
const LIP_AZ = [0, 1, 2, 3].map((k) => Math.PI / 4 + (k * Math.PI) / 2)
export const LIP_BONES = LIP_AZ.map((_, k) => 2 + RIM_COUNT + k)
/** a rim bone owns its skin outright within this of its azimuth (so the lappets there can carry flaps), blending to
 * the next one over the rest */
const RIM_OWN = 0.14
const ARM_BONES = 3
const STREAMER_BONES = 4

/** An oral arm or a streamer: its bones (root first), its azimuth, and the rest-pose point of its tip. */
export interface Chain {
  kind: 'arm' | 'streamer'
  az: number
  bones: number[]
  tip: V3
}

// ── paint ───────────────────────────────────────────────────────────────────
interface Painter {
  s: Shape
  pt: Paint
}

/** the rim band's top: the first tile-row edge (rows are TILE_H tall from y = 0) at least `over` above the rim's bottom */
const rowAbove = (y: number) => Math.ceil(y / TILE_H - 1e-6) * TILE_H

/** the region at a point near the bell's surface, `n` its outward normal */
function regionOf(P: Painter, p: V3, n: V3): Region {
  const s = P.s
  const pt = P.pt
  const [x, y, z] = p
  const r = Math.hypot(x, z)
  const u = y - s.yRim
  const phi = Math.atan2(z, x)
  const rb = s.R * (1 - s.tuck)
  const radial = r > 1e-6 ? (n[0] * x + n[2] * z) / r : 0
  // the underside and the stalk: inside the lip's inner wall and low (the dome's outside is far higher there), or
  // facing down or in inside the lip
  if (r < rb - s.lip - 0.015 && u < s.under + 0.12) return 'under'
  if (r < rb - s.lip * 0.55 && (n[1] < -0.35 || radial < -0.3 || u < 0)) return 'under'
  // the rim band and the lappets: a whole ring, its top on a tile row
  const bandTop = rowAbove(s.yRim + 0.07) - s.yRim
  if (u < bandTop) {
    const k = Math.round((s.lappets * phi) / (2 * Math.PI))
    const kk = ((k % pt.lappets.length) + pt.lappets.length) % pt.lappets.length
    return pt.lappets[kk]!
  }
  if (pt.pattern === 'stripes') {
    // the radial stripes: on the lobes' middles, from near the crown down to the rim band, all the way round
    const N = s.lappets
    const k = Math.round((N * phi) / (2 * Math.PI))
    const phik = (k * 2 * Math.PI) / N
    const arcD = wrap(phi - phik) * r
    const hw = 0.026 + 0.016 * smooth(0.25 * s.R, s.R, r)
    if (r > 0.3 * s.R && arcD < hw) return 'stripe'
    return 'bell'
  }
  if (pt.pattern === 'clover') {
    // the moon jelly's four horseshoe rings on top, open toward the middle (seen from above), sized to the bell
    if (n[1] > 0.35) {
      const f = s.R / 0.82
      const rc = 0.21 * f
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + (k * Math.PI) / 2
        const cx = Math.cos(a) * rc
        const cz = Math.sin(a) * rc
        const dx = x - cx
        const dz = z - cz
        const d = Math.hypot(dx, dz)
        // open toward the middle: skip the arc facing the axis
        const facing = (dx * -cx + dz * -cz) / ((d || 1) * rc)
        if (Math.abs(d - 0.105 * f) < 0.03 && facing < 0.55) return 'deco'
      }
    }
    return 'bell'
  }
  // bands, all the way round, on tile rows at shares of the bell's height: the crown, the fuchsia band, then the
  // turquoise one with a lime zig-zag. Each edge rises and falls a tile row with the lappets (a scallop), so none runs
  // straight round the dome like a hat's brim.
  const scallop = 0.035 * Math.cos(s.lappets * phi)
  const y1 = rowAbove(s.yRim + 0.49 * s.H + scallop) - s.yRim
  const y2 = rowAbove(s.yRim + 0.31 * s.H - scallop) - s.yRim
  if (u >= y1) return 'bell'
  if (u >= y2) return 'band1'
  // the zig-zag: two tile rows thick, 20 teeth round, between the fuchsia band and the rim band
  const mid = (y2 + bandTop) / 2
  const amp = Math.max(0.012, Math.min(0.045, (y2 - bandTop) / 2 - 0.035))
  const teeth = 20
  const f = (teeth * phi) / (2 * Math.PI)
  const tri = Math.abs(2 * (f - Math.floor(f)) - 1) * 2 - 1
  if (Math.abs(u - (mid + amp * tri)) < 0.027) return 'deco'
  return 'band2'
}

/** a ribbon's region along it (streamers: their colour, the tip; arms: the frill along the outer edge) */
interface RibbonPaint {
  body: Region
  tip: Region | null
  frill: Region | null
}

function paint(P: Painter, full: Field, ribbons: { sweep: ReturnType<typeof sweepRibbon>; rb: Ribbon; paint: RibbonPaint }[], min: V3, dims: V3): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const bodyD = new Float32Array(ni * nj * nk).fill(1e9)
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        const d = full(...p)
        if (Math.abs(d) > VOX * 2.5) continue
        const at = i + ni * (j + nj * k)
        bodyD[at] = Math.abs(d)
        data[at] = REGIONS.indexOf(regionOf(P, p, gradient(full, ...p, 0.006)))
      }
  // the ribbons: each voxel near one takes the nearest ribbon's colour there, unless the bell's surface is nearer
  const ribD = new Float32Array(ni * nj * nk).fill(1e9)
  for (const { sweep, rb, paint: rp } of ribbons) {
    const { pts, B } = sweep
    const hw0 = rb.shape.width[0] / 2
    const reach = hw0 + 2.2 * VOX
    for (let q = 0; q < pts.length; q++) {
      const s = q / (pts.length - 1)
      const c = pts[q]!
      const b = B[q]!
      const hw = (rb.shape.width[0] + (rb.shape.width[1] - rb.shape.width[0]) * s) / 2
      const region = rp.tip && s > 0.86 ? rp.tip : rp.body
      const i0 = Math.floor((c[0] - reach - min[0]) / VOX)
      const j0 = Math.floor((c[1] - reach - min[1]) / VOX)
      const k0 = Math.floor((c[2] - reach - min[2]) / VOX)
      const span = Math.ceil((2 * reach) / VOX) + 1
      for (let dk = 0; dk <= span; dk++)
        for (let dj = 0; dj <= span; dj++)
          for (let di = 0; di <= span; di++) {
            const i = i0 + di
            const j = j0 + dj
            const k = k0 + dk
            if (i < 0 || j < 0 || k < 0 || i >= ni || j >= nj || k >= nk) continue
            const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
            const off = sub(p, c)
            const across = dot(off, b)
            const d = Math.hypot(...off)
            if (d > hw + 2 * VOX) continue
            const at = i + ni * (j + nj * k)
            const dr = Math.max(0, Math.abs(across) - hw) + Math.abs(Math.hypot(...off) - Math.abs(across)) * 0.5
            if (dr >= ribD[at]! || full(...p) < -0.012) continue
            if (bodyD[at]! < 1e8 && bodyD[at]! < dr) continue
            ribD[at] = dr
            data[at] = REGIONS.indexOf(rp.frill && across > hw - 0.034 ? rp.frill : region)
          }
    }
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

// ── skin ────────────────────────────────────────────────────────────────────
/** The four biggest weights, renormalised, as skinIndex / skinWeight. */
function addSkin(geo: THREE.BufferGeometry, count: number, weights: (v: number) => Map<number, number>) {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const idx = new Uint16Array(pos.count * 4)
  const wt = new Float32Array(pos.count * 4)
  for (let v = 0; v < pos.count; v++) {
    const w = [...weights(v).entries()].filter(([b, x]) => b < count && x > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4)
    const s = w.reduce((t, [, x]) => t + x, 0) || 1
    w.forEach(([b, x], j) => {
      idx[v * 4 + j] = b
      wt[v * 4 + j] = x / s
    })
    if (!w.length) wt[v * 4] = 1
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4))
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wt, 4))
}

/** the rim bones' shares at azimuth φ (each owns RIM_OWN outright, blending to its neighbour between) */
function rimShares(phi: number): [number, number][] {
  const step = (2 * Math.PI) / RIM_COUNT
  const f = (phi - RIM_AZ[0]!) / step
  const k0 = Math.floor(f)
  const t = f - k0
  const span = RIM_OWN / step
  const b = smooth(span, 1 - span, t)
  const a = ((k0 % RIM_COUNT) + RIM_COUNT) % RIM_COUNT
  return [
    [RIM_BONES[a]!, 1 - b],
    [RIM_BONES[(a + 1) % RIM_COUNT]!, b],
  ]
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Medusa {
  variant: Variant
  /** the bell (and stalk), skinned; `ink` for the mouth */
  body: THREE.BufferGeometry
  /** the oral arms and the streamers, one mesh, skinned to their chains */
  ribbons: THREE.BufferGeometry
  tiles: Tiles
  flaps: Flap[][]
  /** the bones: names, parents, rest pivots */
  bones: string[]
  parent: number[]
  pivots: V3[]
  chains: Chain[]
  /** the mouth's middle under the bell (rest pose), where the shrimp goes */
  mouth: V3
  /** the bell's widest radius, its height and the rim's height, for the stage's framing, shadow and glow */
  radius: number
  height: number
  yRim: number
}

/** a lip's shares at a point of the stalk's bottom: its quarter's (hard across the slots, whose walls are separate
 * surfaces; soft past their ends, where the skin is whole), fading out up the stalk */
function lipShares(s: Shape, p: V3): [number, number][] {
  const [x, y, z] = p
  const r = Math.hypot(x, z)
  const down = smooth(s.yRim - 0.0, s.yRim - 0.07, y) * smooth(s.stalk.r[0] + 0.06, s.stalk.r[0] - 0.02, r)
  if (down <= 0) return []
  const phi = (Math.atan2(z, x) + 2 * Math.PI) % (2 * Math.PI)
  const k = Math.min(3, Math.floor(phi / (Math.PI / 2)))
  // ψ: from the quarter's middle (its arm's azimuth), ±π/4 at the slots
  const psi = phi - LIP_AZ[k]!
  const hard = smooth(MOUTH.len + 0.035, MOUTH.len + 0.005, r)
  const soft = 0.5 * smooth(Math.PI / 4 - 0.35, Math.PI / 4, Math.abs(psi))
  const other = (1 - hard) * soft
  const nb = (k + (psi > 0 ? 1 : 3)) % 4
  return [
    [LIP_BONES[k]!, down * (1 - other)],
    [LIP_BONES[nb]!, down * other],
  ]
}

export function buildMedusa(variant: Variant, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null = null): Medusa {
  const { shape: s, paint: pt } = VARIANT_PARTS[variant]
  const ras = rasterize(profile(s), 0.004, s.R + 0.2, s.H + 0.2)
  const bell = bellPart(s, ras)
  const stalk = ellipsoid('stalk', [0, s.yRim + s.stalk.y, 0], s.stalk.r, 0.08)
  const plain = fieldOf([bell, stalk])
  const mo = mouthOf(plain, s)
  const full = mo.carved

  // ── bones: root, bell, the rim, the lips, then the chains
  const bones: string[] = ['root', 'bell', ...RIM_AZ.map((_, k) => `rim${k}`), ...LIP_AZ.map((_, k) => `lip${k}`)]
  const parent: number[] = [-1, ROOT_BONE, ...RIM_AZ.map(() => BELL_BONE), ...LIP_AZ.map(() => BELL_BONE)]
  const bellC: V3 = [0, s.yRim + s.H * 0.42, 0]
  const pivots: V3[] = [
    [0, s.yRim, 0],
    bellC,
    ...RIM_AZ.map((a) => [Math.cos(a) * s.R * 0.95, s.yRim + 0.3 * s.H, Math.sin(a) * s.R * 0.95] as V3),
    // (each lip hinges high in the stalk, over its quarter: swung out, its bottom parts from the others)
    ...LIP_AZ.map((a) => [Math.cos(a) * 0.03, s.yRim + s.stalk.y + 0.05, Math.sin(a) * 0.03] as V3),
  ]
  const chains: Chain[] = []

  // ── ribbons
  const rb0 = s.R * (1 - s.tuck)
  const ribbons: { sweep: ReturnType<typeof sweepRibbon>; rb: Ribbon; paint: RibbonPaint; chain: number; buried: number; rim: number }[] = []
  // the oral arms: four, diagonal, rooted in the stalk at the mouth's four corners (their inner edges just past the
  // slots' ends), each riding its lip
  for (let i = 0; i < 4; i++) {
    const az = LIP_AZ[i]!
    const hw = s.arms.width[0] / 2
    const rootR = hw + ARM_IN
    const root: V3 = [Math.cos(az) * rootR, s.yRim + s.stalk.y - s.stalk.r[1] * 0.35, Math.sin(az) * rootR]
    const len = s.arms.len[0] + (s.arms.len[1] - s.arms.len[0]) * [0.55, 1, 0.2, 0.75][i]!
    const rb: Ribbon = { root, az, len, shape: s.arms, across: 'radial', phase: i * 1.7, ring: 8, segs: 34 }
    ribbons.push({ sweep: sweepRibbon(rb), rb, paint: { body: 'arm', tip: null, frill: 'ruffle' }, chain: chains.length, buried: 0.1, rim: LIP_BONES[i]! })
    chains.push({ kind: 'arm', az, bones: [], tip: [0, 0, 0] })
  }
  // the streamers: from the notches between lappets (all but the shape's skipped ones)
  const nl = s.lappets
  let si = 0
  for (let k = 0; k < nl; k++) {
    const az = ((k + 0.5) * 2 * Math.PI) / nl
    if (s.streamers.skip.includes(k)) continue
    const rn = rb0 - s.lip * 0.45 - s.lobe.inset
    const root: V3 = [Math.cos(az) * rn, s.yRim + s.lobe.rise + 0.035, Math.sin(az) * rn]
    const h = hash(k, 3, 7, nl)
    const len = s.streamers.len[0] + (s.streamers.len[1] - s.streamers.len[0]) * (s.streamers.alternate ? (k % 2 ? 0.25 + 0.2 * h : 0.8 + 0.2 * h) : h)
    const rb: Ribbon = { root, az, len, shape: s.streamers, across: 'tangent', phase: k * 2.3 + h * 3, ring: 4, segs: s.streamers.segs }
    const body = pt.streamers[si % pt.streamers.length]!
    const nextTip = pt.streamers[(si + 1) % pt.streamers.length]!
    ribbons.push({
      sweep: sweepRibbon(rb),
      rb,
      paint: { body, tip: pt.tip === 'tip' ? 'tip' : pt.tip === 'next' ? nextTip : null, frill: null },
      chain: chains.length,
      buried: 0.045 / len,
      rim: rimShares(az).sort((a, b) => b[1] - a[1])[0]![0],
    })
    chains.push({ kind: 'streamer', az, bones: [], tip: [0, 0, 0] })
    si++
  }
  // each chain's bones: pivots along its centre line, the first a child of its lip (arms) or its rim bone (streamers)
  const knots: number[][] = []
  for (const r of ribbons) {
    const ch = chains[r.chain]!
    const n = ch.kind === 'arm' ? ARM_BONES : STREAMER_BONES
    const pts = r.sweep.pts
    const ks: number[] = []
    for (let j = 0; j < n; j++) {
      const sj = r.buried + ((1 - r.buried) * j) / n
      ks.push(sj)
      const q = pts[Math.round(sj * (pts.length - 1))]!
      bones.push(`${ch.kind}${r.chain}_${j}`)
      parent.push(j === 0 ? r.rim : bones.length - 2)
      pivots.push(q)
      ch.bones.push(bones.length - 1)
    }
    knots.push(ks)
    ch.tip = pts[pts.length - 1]!
  }

  // ── the bell's mesh, ink and skin
  const min: V3 = [-s.R - 0.06, s.yRim + s.stalk.y - s.stalk.r[1] - 0.04, -s.R - 0.06]
  const max: V3 = [s.R + 0.06, s.yRim + s.H + 0.05, s.R + 0.06]
  const body0 = surfaceNets(full, min, max, MESH_H)
  const pos = body0.attributes.position as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const lock = new Uint8Array(pos.count)
  const bodyW: Map<number, number>[] = []
  const rimShare = (u: number, r: number) => smooth(0.3 * s.H, 0.07, u) * smooth(0.5 * s.R, 0.78 * s.R, r)
  const yb = mo.at[1]
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    let v = INK_CLEAR
    if (p[1] < yb + MOUTH.depth + 0.04 && Math.hypot(p[0], p[2]) < MOUTH.len + 0.04) {
      // round the slots' edges (the slit's distance), then inside by depth under the plain surface: the lips' rounded
      // edges plum, the walls dark, the pocket black
      const edge = Math.max(0, mo.slit(...p))
      const depth = Math.max(0, -plain(...p))
      v = Math.min(INK_CLEAR, edge, 0.02 - 3 * depth)
      if (edge < 0.02) lock[i] = 1
    }
    ink[i] = v
    const w = new Map<number, number>()
    let rest = 1
    for (const [b, x] of lipShares(s, p)) {
      w.set(b, (w.get(b) ?? 0) + x)
      rest -= x
    }
    const rim = rest * rimShare(p[1] - s.yRim, Math.hypot(p[0], p[2]))
    for (const [b, x] of rimShares(Math.atan2(p[2], p[0]))) w.set(b, (w.get(b) ?? 0) + rim * x)
    w.set(BELL_BONE, rest - rim)
    bodyW.push(w)
  }
  body0.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  addSkin(body0, bones.length, (v) => bodyW[v]!)

  // ── the ribbons' mesh and skin
  const rpos: number[] = []
  const ridx: number[] = []
  const rw: Map<number, number>[] = []
  ribbons.forEach((r, ri) => {
    const base = rpos.length / 3
    rpos.push(...r.sweep.pos)
    for (const q of r.sweep.idx) ridx.push(q + base)
    const ch = chains[r.chain]!
    const ks = knots[ri]!
    const chainBones = [r.rim, ...ch.bones]
    for (const sv of r.sweep.along) {
      // boundaries: rim/lip → bone 0 at the buried length, then each knot
      const c = ks.map((kn, j) => (j === 0 ? smooth(kn - 0.02, kn + 0.02, sv) : smooth(kn - 0.05, kn + 0.05, sv)))
      const w = new Map<number, number>()
      w.set(chainBones[0]!, 1 - c[0]!)
      for (let j = 0; j < ch.bones.length; j++) w.set(chainBones[j + 1]!, (c[j] ?? 0) - (c[j + 1] ?? 0))
      rw.push(w)
    }
  })
  const ribbonGeo = new THREE.BufferGeometry()
  ribbonGeo.setAttribute('position', new THREE.Float32BufferAttribute(rpos, 3))
  ribbonGeo.setIndex(ridx)
  ribbonGeo.computeVertexNormals()
  addSkin(ribbonGeo, bones.length, (v) => rw[v]!)

  // ── paint
  const rmin: V3 = [-s.R - 0.3, 0.02, -s.R - 0.3]
  const rmax: V3 = [s.R + 0.3, s.yRim + s.H + 0.06, s.R + 0.3]
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((rmax[i]! - rmin[i]!) / VOX) + 1) as V3
  const tiles = paint({ s, pt }, full, ribbons, rmin, dims)
  const colors = medusaPaper(variant).colors

  // ── flaps: the lappets where one rim bone holds the skin, and the arms' frills
  const flaps: Flap[][] = bones.map(() => [])
  const bodyFlaps = outlineFlaps(
    body0,
    flapSettings,
    (p) => {
      const u = p[1] - s.yRim
      const r = Math.hypot(p[0], p[2])
      if (u > 0.09 || r < rb0 - s.lip * 0.6) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < 0.3 ? colors[REGIONS.indexOf(regionAt(tiles, p))]! : null
    },
    (p) => norm([p[0] * 0.3, -1, p[2] * 0.3]),
    29,
  )
  // (each flap rides the one bone that holds its skin; shared skin carries none)
  const nearestW = (p: V3) => {
    let best = 0
    let bd = Infinity
    for (let i = 0; i < pos.count; i += 3) {
      const d = (pos.getX(i) - p[0]) ** 2 + (pos.getY(i) - p[1]) ** 2 + (pos.getZ(i) - p[2]) ** 2
      if (d < bd) {
        bd = d
        best = i
      }
    }
    return bodyW[best]!
  }
  for (const f of bodyFlaps) {
    const w = nearestW(f.p)
    const [b, x] = [...w.entries()].sort((a, c) => c[1] - a[1])[0]!
    if (x >= 0.95 && RIM_BONES.includes(b)) flaps[b]!.push(f)
  }
  // the frills: along each arm's outer edge, sparse, away from the knots (where the skin is shared)
  ribbons.forEach((r, ri) => {
    if (chains[r.chain]!.kind !== 'arm') return
    const ks = knots[ri]!
    const ch = chains[r.chain]!
    const ring = r.rb.ring
    const nr = r.sweep.along.length / ring
    for (let q = 2; q < nr - 2; q++) {
      const sv = r.sweep.along[q * ring]!
      if (hash(ri, q, 5, 11) > 0.4) continue
      const j = ks.findIndex((kn, jj) => sv >= kn + 0.06 && sv <= (ks[jj + 1] ?? 1.1) - 0.06)
      if (j < 0) continue
      // the outer edge's middle vertex (+B, the first edge's middle point)
      const vi = q * ring + 1
      const p: V3 = [r.sweep.pos[vi * 3]!, r.sweep.pos[vi * 3 + 1]!, r.sweep.pos[vi * 3 + 2]!]
      const b = r.sweep.B[q]!
      const n = norm(cross(r.sweep.B[q]!, sub(r.sweep.pts[q + 1]!, r.sweep.pts[q]!)))
      const col = colors[REGIONS.indexOf('ruffle')]!
      flaps[ch.bones[j]!]!.push({ p, n, dir: b, lift: 0.3, color: col, scale: 0.9, spin: 0, tilt: 0.6 })
    }
  })

  return {
    variant,
    body: simplify ? simplifyMesh(body0, simplify, lock) : body0,
    ribbons: ribbonGeo,
    tiles,
    flaps,
    bones,
    parent,
    pivots,
    chains,
    mouth: mo.at,
    radius: s.R,
    height: s.H,
    yRim: s.yRim,
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface MedusaPose {
  /** the whole medusa: forward, up and sideways (model units), pitch (+ = top back), roll, yaw */
  fwd: number
  bob: number
  side: number
  pitch: number
  roll: number
  yaw: number
  /** the bell's pulse: 0 at rest, 1 contracted (the rim in and down, the dome taller and narrower), − spread */
  pulse: number
  /** the mouth under the bell: 0 shut, 1 wide open (the lips swung apart) */
  mouth: number
  /** the streamers: a lean toward a direction in the bell's frame (rad, and its unit (x, z)), a travelling wave
   * (rad, its phase), a flare outward (rad, a skirt) and a sideways lean round the axis (rad, + toward +φ) */
  trail: number
  trailDir: [number, number]
  wave: number
  wavePh: number
  flare: number
  sway: number
  /** the oral arms: flare outward (− gathers them in under the mouth), their own wave, and the feeding arm's curl in
   * and up under the mouth (the eat clip: it hands the shrimp up) */
  armFlare: number
  armWave: number
  armCurl: number
  /** the eat clip's streamer: curled up and forward (0 … 1) */
  snag: number
}

/** A pleasant rest pose for screenshots: relaxed, the streamers hanging with a gentle trail. */
export const FROZEN: MedusaPose = {
  fwd: 0,
  bob: 0,
  side: 0,
  pitch: 0,
  roll: 0,
  yaw: 0,
  pulse: 0,
  mouth: 0,
  trail: 0,
  trailDir: [-1, 0],
  wave: 0,
  wavePh: 0,
  flare: 0,
  sway: 0,
  armFlare: 0,
  armWave: 0,
  armCurl: 0,
  snag: 0,
}

/** How much of each motion (1 = as designed) and the rate. The animation panel's sliders. */
export interface MedusaAmount {
  pulse: number
  arms: number
  streamers: number
  drift: number
  rate: number
  spin: number
}
export const MEDUSA_AMOUNT: MedusaAmount = { pulse: 1, arms: 1, streamers: 1, drift: 1, rate: 1, spin: 1 }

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

/** one stroke's pulse at phase f (0 … 1): a quick contraction (the first 28%), then a slow relax that spreads the rim a
 * little past rest before settling */
const stroke = (f: number) => {
  const g = f - Math.floor(f)
  if (g < 0.28) return smooth(0, 0.28, g)
  return 1 - smooth(0.28, 0.8, g) - 0.18 * Math.sin(Math.PI * smooth(0.45, 1, g))
}

/** one swim stroke (s) */
const STROKE = 1.4

/**
 * Swimming: the bell pulses (a quick contraction, the body surging up and forward; then a slow relax, gliding and
 * sinking a little), tilted a little into the way it goes; the arms and streamers trail back with a wave running down
 * them and flare after each stroke.
 */
export function swimPose(t: number, a: MedusaAmount = MEDUSA_AMOUNT): MedusaPose {
  const ph = (t * a.rate) / STROKE
  const f = ph - Math.floor(ph)
  const p = stroke(ph) * a.pulse
  const lag = stroke(ph - 0.12) * a.pulse
  return {
    ...FROZEN,
    fwd: a.drift * 0.05 * (smooth(0.05, 0.45, f) - smooth(0.45, 1, f)),
    bob: a.drift * 0.07 * (smooth(0.05, 0.4, f) - smooth(0.4, 1, f)),
    pitch: -a.drift * (0.14 + 0.04 * p),
    roll: a.drift * 0.03 * Math.sin((2 * Math.PI * t) / 5.3),
    pulse: p,
    trail: a.streamers * (0.3 + 0.1 * lag),
    trailDir: [-1, 0],
    wave: a.streamers * 0.1,
    wavePh: 2 * Math.PI * ph,
    flare: a.streamers * 0.2 * lag,
    armFlare: a.arms * 0.14 * lag,
    armWave: a.arms * 0.12,
  }
}

/** Hovering: a slow gentle pulse, bobbing in place, the streamers swaying, a look round now and then. */
export function idlePose(t: number, a: MedusaAmount = MEDUSA_AMOUNT): MedusaPose {
  const ph = (t * a.rate) / 3.4
  const slow = (2 * Math.PI * t * a.rate) / 7.1
  const look = keyed(
    [
      [0, 0],
      [2.2, 0],
      [2.8, 0.45],
      [4.6, 0.45],
      [5.3, -0.35],
      [7.0, -0.35],
      [7.7, 0],
      [11, 0],
    ],
    (t * a.rate) % 11,
  )
  return {
    ...FROZEN,
    bob: a.drift * 0.045 * Math.sin(slow),
    side: a.drift * 0.02 * Math.sin(slow * 0.6),
    pitch: a.drift * 0.03 * Math.sin(slow + 1.1),
    roll: a.drift * 0.04 * Math.sin(slow * 0.7),
    yaw: a.drift * look,
    pulse: a.pulse * 0.45 * stroke(ph),
    trail: a.streamers * 0.06 * Math.sin(slow * 0.8),
    trailDir: [0, 1],
    wave: a.streamers * 0.12,
    wavePh: 2 * Math.PI * ph * 0.7,
    flare: a.streamers * 0.08 * stroke(ph - 0.15),
    sway: a.streamers * 0.06 * Math.sin(slow * 1.3),
    armWave: a.arms * 0.14,
    armFlare: a.arms * 0.05 * stroke(ph - 0.1),
  }
}

/** one feed (s) */
const EAT = 7.6
/** how far each lip swings out when the mouth is wide open (rad) */
export const MOUTH_OPEN = 0.42
/**
 * The eat clip's timing, for the stage (s): the shrimp drifts in to the snagging streamer's tip over `drift`, rides it
 * up over `snag`, hops to the feeding arm's tip over `hand`, rides it in and up under the bell over `arm`, goes up into
 * the mouth over `mouth`; `open` is a wide moment (for screenshots).
 */
export const EAT_TIMES = {
  period: EAT,
  drift: [0, 1.6] as [number, number],
  snag: [1.6, 2.6] as [number, number],
  hand: [2.6, 3.0] as [number, number],
  arm: [3.0, 3.9] as [number, number],
  mouth: [3.9, 4.35] as [number, number],
  open: 4.05,
}

/**
 * Feeding: a paper shrimp drifts in; a front streamer flicks to it and curls up with it (1.2–2.6 s); the front-left
 * oral arm takes it and curls in and up under the bell while the others make room (2.6–3.9), the bell tilting back to
 * show its underside; the mouth between the arms' roots opens wide (3.6–4.1), the shrimp goes up in, the mouth shuts
 * and the four arms close round it (4.3–5.2), a satisfied pulse (4.7), three small mouthings, then it floats on.
 */
export function eatPose(t: number, a: MedusaAmount = MEDUSA_AMOUNT): MedusaPose {
  const u = (t * a.rate) % EAT
  const base = idlePose(t, { ...a, drift: a.drift * 0.4, pulse: a.pulse * 0.6 })
  const open = keyed(
    [
      [0, 0],
      [3.55, 0],
      [3.95, 1],
      [4.3, 1],
      [4.55, 0],
      [5.0, 0],
      [5.2, 0.3],
      [5.4, 0],
      [5.6, 0.3],
      [5.8, 0],
      [6.0, 0.3],
      [6.25, 0],
    ],
    u,
  )
  const snag = keyed(
    [
      [0, 0],
      [1.2, 0],
      [1.6, 0.3],
      [2.6, 1],
      [2.9, 1],
      [3.6, 0],
    ],
    u,
  )
  const curl = keyed(
    [
      [0, 0],
      [2.6, 0],
      [3.0, 0.15],
      [3.9, 1],
      [4.3, 1],
      [4.9, 0.3],
      [5.8, 0],
    ],
    u,
  )
  // the arms: making room (out) while the feeding arm curls in, then closing round the shrimp (in)
  const room = keyed(
    [
      [0, 0],
      [2.8, 0],
      [3.4, 0.45],
      [4.2, 0.45],
      [4.6, -0.3],
      [5.4, -0.3],
      [6.4, 0],
    ],
    u,
  )
  const tilt = keyed(
    [
      [0, 0],
      [2.6, 0],
      [3.4, 0.24],
      [5.6, 0.2],
      [6.6, 0],
    ],
    u,
  )
  const gulp = keyed(
    [
      [0, 0],
      [4.55, 0],
      [4.75, 1],
      [5.15, 0],
    ],
    u,
  )
  const face = smooth(0.6, 1.5, u) * (1 - smooth(5.8, 6.8, u))
  return {
    ...base,
    // (+ pitch tips the top back: the underside turns to the front, where the shrimp comes from)
    pitch: base.pitch + a.drift * tilt,
    bob: base.bob - 0.02 * gulp,
    pulse: base.pulse * (1 - 0.7 * curl) + 0.45 * gulp,
    // (turned toward the shrimp, which comes in from its front-left)
    yaw: base.yaw * (1 - face) - 0.5 * a.drift * face,
    mouth: open,
    snag: a.streamers * snag,
    armFlare: base.armFlare + a.arms * room,
    armCurl: a.arms * curl,
  }
}

/** one twirl (s) */
const TWIRL = 5.4
/** the spin's turns over one twirl */
const TURNS = 2
const spinAt = (u: number) => 2 * Math.PI * TURNS * smooth(0.4, 3.9, u)

/**
 * The twirl (a folk-dance spin): the medusa spins about its axis with quick pulses, rising a little, and the streamers
 * and oral arms flare out like a jarabe dancer's skirt, trailing the turn, then settle.
 */
export function twirlPose(t: number, a: MedusaAmount = MEDUSA_AMOUNT): MedusaPose {
  const u = (t * a.rate) % TWIRL
  const speed = ((spinAt(u + 0.02) - spinAt(u - 0.02)) / 0.04) * a.spin
  const whirl = Math.min(1, Math.abs(speed) / 5)
  const ph = u / 0.7
  const p = stroke(ph) * (0.25 + 0.6 * whirl) * a.pulse
  return {
    ...FROZEN,
    yaw: spinAt(u) * a.spin,
    bob: a.drift * 0.1 * smooth(0.3, 2.0, u) * (1 - smooth(3.8, 5.2, u)),
    pulse: p,
    // (clamped well short of level, so no streamer ever rises in front of the face)
    flare: a.streamers * Math.min(1.05, 0.18 * Math.abs(speed)),
    sway: -a.streamers * Math.sign(speed) * Math.min(0.35, 0.05 * Math.abs(speed)),
    wave: a.streamers * (0.06 + 0.06 * whirl),
    wavePh: 2 * Math.PI * ph,
    armFlare: a.arms * Math.min(0.75, 0.12 * Math.abs(speed)),
    armWave: a.arms * 0.1,
  }
}

/** the rim bones' turn in (rad) when contracted; the bell's squash (x/z narrower, y taller) */
const RIM_IN = 0.34
const SQUASH = { wide: 0.05, tall: 0.07 }
/** each streamer bone's share of the flare (a skirt: most at the root) and of the trail */
const FLARE_SHARE = [0.62, 0.14, 0.12, 0.12]
const TRAIL_SHARE = [0.4, 0.25, 0.2, 0.15]
/** the wave's lag per bone down a chain (rad) */
const WAVE_LAG = 0.9
/** the eat clip's feeding-arm curl per bone (rad, in toward the axis and up) and the snagging streamer's (per bone) */
const ARM_CURL = [0.35, 1.0, 1.05]
const SNAG_CURL = 0.52

const q = new THREE.Quaternion()
const axis = new THREE.Vector3()

/** a bone's rotation from a rotation vector (rad × unit axis, in its rest frame) */
function setRot(b: THREE.Bone, rx: number, ry: number, rz: number) {
  const l = Math.hypot(rx, ry, rz)
  if (l < 1e-6) {
    b.quaternion.identity()
    return
  }
  axis.set(rx / l, ry / l, rz / l)
  b.quaternion.copy(q.setFromAxisAngle(axis, l))
}

/** Sets the rig's bones to a pose. */
export function applyPose(bones: THREE.Bone[], pose: MedusaPose, m: Medusa) {
  const rest = (i: number): V3 => {
    const p = m.parent[i]!
    return sub(m.pivots[i]!, p < 0 ? [0, 0, 0] : m.pivots[p]!)
  }
  const root = bones[ROOT_BONE]!
  const r0 = rest(ROOT_BONE)
  root.position.set(r0[0] + pose.fwd, r0[1] + pose.bob, r0[2] + pose.side)
  root.rotation.set(pose.roll, pose.yaw, pose.pitch, 'YZX')
  const p = pose.pulse
  bones[BELL_BONE]!.scale.set(1 - SQUASH.wide * p, 1 + SQUASH.tall * p, 1 - SQUASH.wide * p)
  // the lips: each swings out about its tangent (its quarter's bottom parts from the others), carrying its arm
  LIP_BONES.forEach((b, k) => {
    const a = LIP_AZ[k]!
    setRot(bones[b]!, -Math.sin(a) * MOUTH_OPEN * pose.mouth, 0, Math.cos(a) * MOUTH_OPEN * pose.mouth)
  })
  const feed = feedArm(m)
  // the rim: each bone turns its lower third in (about its tangent) as it contracts
  RIM_BONES.forEach((b, k) => {
    const a = RIM_AZ[k]!
    const tn: V3 = [-Math.sin(a), 0, Math.cos(a)]
    setRot(bones[b]!, tn[0] * -RIM_IN * p, 0, tn[2] * -RIM_IN * p)
  })
  const snag = snagChain(m)
  const [dx, dz] = pose.trailDir
  // (a turn about k = down × d swings a hanging chain toward d)
  const kx = -dz
  const kz = dx
  for (const ch of m.chains) {
    const a = ch.az
    const t: V3 = [-Math.sin(a), 0, Math.cos(a)]
    const rr: V3 = [Math.cos(a), 0, Math.sin(a)]
    ch.bones.forEach((b, j) => {
      let rx = 0
      let ry = 0
      let rz = 0
      const turn = (v: V3, amt: number) => {
        rx += v[0] * amt
        ry += v[1] * amt
        rz += v[2] * amt
      }
      if (ch.kind === 'streamer') {
        const n = ch.bones.length
        // a turn about the tangent swings it out; about the radial, round the axis (toward −t)
        turn(t, pose.flare * FLARE_SHARE[j]! + pose.wave * Math.sin(pose.wavePh - WAVE_LAG * j + 2 * a) * 0.6)
        turn(rr, -pose.sway * (1 / n) * 1.4 + pose.wave * Math.cos(0.7 * pose.wavePh - WAVE_LAG * j + 3 * a) * 0.7)
        turn([kx, 0, kz], pose.trail * TRAIL_SHARE[j]!)
        if (ch === snag) turn([0, 0, 1], pose.snag * SNAG_CURL)
      } else {
        // (the open lips swing the arms' roots out: their first bones take most of it back, so the arms part at the
        // root and don't fling out)
        const feeding = ch === feed ? pose.armCurl : 0
        turn(t, pose.armFlare * (j === 0 ? 0.7 : 0.15) * (1 - feeding) + pose.armWave * Math.sin(pose.wavePh * 0.8 - WAVE_LAG * j + a) * 0.5 * (1 - feeding))
        if (j === 0) turn(t, -MOUTH_OPEN * 0.7 * pose.mouth)
        turn(rr, pose.armWave * Math.cos(0.6 * pose.wavePh - WAVE_LAG * j + 2 * a) * 0.4)
        turn([kx, 0, kz], pose.trail * 0.7 * TRAIL_SHARE[j]!)
        // the feeding arm curls in toward the axis and up, under the mouth
        turn(t, -feeding * ARM_CURL[j]!)
      }
      setRot(bones[b]!, rx, ry, rz)
    })
  }
}

/** The streamer that snags the shrimp in the eat clip: the one nearest the front-left (toward the side camera). */
export function snagChain(m: Medusa): Chain {
  let best = m.chains[0]!
  let bd = Infinity
  for (const c of m.chains) {
    if (c.kind !== 'streamer') continue
    const d = wrap(c.az - 0.75)
    if (d < bd) {
      bd = d
      best = c
    }
  }
  return best
}
/** The oral arm that hands the shrimp up: the front-left one. */
export function feedArm(m: Medusa): Chain {
  return m.chains.find((c) => c.kind === 'arm' && Math.cos(c.az) > 0 && Math.sin(c.az) > 0) ?? m.chains[0]!
}
