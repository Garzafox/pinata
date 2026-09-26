// PROTOTYPE — la manta, the piñata manta ray, built procedurally once, flying slowly through the garden air above the
// grass, then posed by bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): the planform (a diamond of wide, pointed, swept-back wings:
//             the leading edge convex, the trailing edge a concave sickle) extruded as a lens whose half thickness runs
//             from the body's out to a rounded rim a few mesher cells thick (see discPart), with a soft central body
//             (thickest at the chest), a pelvic mass, a broad flat head block blended onto its front, a small dorsal fin,
//             two pelvic fins and a thin whip tail. The two cephalic lobes (rolled horns either side of the mouth) are
//             flattened tubes blended onto the head's front corners; eye sockets are carved in.
//             Manta space: +x forward (the head), +y up (the ground is y = 0; it hovers, its middle at YC), +z its left.
//             Fox units.
//   jaw     — the tortuga's / tiburón's recipe with a flat cut: the lower half of the head's front (under the mouth's
//             plane YM, in front of the hinge XH) cut off and meshed as a solid of its own on the jaw bone, hinged under
//             the eyes. Closed the seam is the mouth's thin line (per-fragment ink); open the cut faces are the palate and
//             the floor (flat dark ink, drawn after the lights by the stage), the gape open at the sides so it shows
//             through, with three pale gill-raker slats across it that stretch from the palate to the floor.
//   regions — a 3D grid of band regions (Noche: a charcoal back, a round cream collar, a cream belly with dark spots,
//             dorsal spots over the back and out across the wings in three colours, SPOT_COLORS; rings on the tail);
//             ../paper/tileMaterial.ts lays paper tiles over it, one region per tile. The gill slits are per-fragment ink in the stage (see GillSpec).
//   skin    — 16 bones: root, head, jaw, two per lobe (root, curl), three per wing along the span (smooth weights, so a
//             wave can run out to the tips), three down the tail.
//   flaps   — tile-sized paper sheets at the silhouette only (../paper/flaps.ts outline mode), on the wings' trailing
//             edges and tips, sparse; never on the face, mouth, lobes, belly or the leading edge near the head.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (the manta is built in fox units at its own size). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size. */
const MESH_H = 0.011
/** The body's simplification: about half a mesher cell, the normals weighing 3, the ink 3 (the vaca's, the cerdo's). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0055, weights: { normal: 3, planeBias: 4, ink: 3 } }
/** Vertices this close to the mouth's line (ink under it, and above the inside's) keep the fine mesh's spacing. */
const INK_KEEP = 0.03

/** the body's middle height (the tiburón's cruising height, a little higher: the wings stroke below it) */
export const YC = 0.8
/** the mouth's plane (world y), the hinge (world x, under the eyes) and the jaw's half width (past the head's sides) */
export const YM = YC - 0.015
export const XH = 0.46
const JAW_W = 0.3
/** the cut's fillet: the lips' round edges (a mesher cell: a sharper crease meshes as a zigzag), a hair of groove
 * between them along the closed mouth */
const JAW_FILLET = 0.012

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
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)
/** a piecewise-linear table [x, y] (x ascending or descending), held past its ends */
const lerpTable = (tab: [number, number][], x: number) => {
  const asc = tab[0]![0] < tab[tab.length - 1]![0]
  const t = asc ? tab : [...tab].reverse()
  if (x <= t[0]![0]) return t[0]![1]
  for (let i = 1; i < t.length; i++) {
    const [x1, y1] = t[i]!
    const [x0, y0] = t[i - 1]!
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1)
  }
  return t[t.length - 1]![1]
}

// ── outlines ────────────────────────────────────────────────────────────────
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

/** distance from (x, z) to an open polyline */
function lineDist(pts: P2[], x: number, z: number): [number, number] {
  let bd = Infinity
  let bt = 0
  let acc = 0
  let total = 0
  for (let i = 0; i < pts.length - 1; i++) total += Math.hypot(pts[i + 1]![0] - pts[i]![0], pts[i + 1]![1] - pts[i]![1])
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i]!
    const [bx, bz] = pts[i + 1]!
    const ex = bx - ax
    const ez = bz - az
    const l2 = ex * ex + ez * ez || 1
    const k = Math.min(1, Math.max(0, ((x - ax) * ex + (z - az) * ez) / l2))
    const d = Math.hypot(x - ax - ex * k, z - az - ez * k)
    if (d < bd) {
      bd = d
      bt = (acc + k * Math.sqrt(l2)) / (total || 1)
    }
    acc += Math.sqrt(l2)
  }
  return [bd, bt]
}

/** The planform's distance, sampled once on a fine (x, z) grid and read back bilinearly: the mesher asks for it a million
 * times, and the smoothed outline has a couple of hundred edges. */
interface Raster {
  x0: number
  z0: number
  step: number
  nx: number
  nz: number
  d: Float32Array
}
function rasterize(poly: P2[], step: number): Raster {
  const xs = poly.map((p) => p[0])
  const zs = poly.map((p) => p[1])
  const pad = 0.2
  const x0 = Math.min(...xs) - pad
  const z0 = Math.min(...zs) - pad
  const nx = Math.ceil((Math.max(...xs) + pad - x0) / step) + 1
  const nz = Math.ceil((Math.max(...zs) + pad - z0) / step) + 1
  const d = new Float32Array(nx * nz)
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) d[i + nx * k] = polyDist(poly, x0 + i * step, z0 + k * step)
  return { x0, z0, step, nx, nz, d }
}
function sampleRaster(r: Raster, x: number, z: number) {
  const fx = (x - r.x0) / r.step
  const fz = (z - r.z0) / r.step
  const cx = Math.min(r.nx - 1.001, Math.max(0, fx))
  const cz = Math.min(r.nz - 1.001, Math.max(0, fz))
  const i = Math.floor(cx)
  const k = Math.floor(cz)
  const u = cx - i
  const v = cz - k
  const at = (a: number, b: number) => r.d[a + r.nx * b]!
  const d = (at(i, k) * (1 - u) + at(i + 1, k) * u) * (1 - v) + (at(i, k + 1) * (1 - u) + at(i + 1, k + 1) * u) * v
  // past the grid (well outside the outline): add how far past
  return d + Math.hypot((fx - cx) * r.step, (fz - cz) * r.step)
}

// ── the spec ────────────────────────────────────────────────────────────────
export type Region = (typeof REGIONS)[number]
/** `spot` — the belly's ID spots; `star0`–`star2` — the back's dorsal spots, one per SPOT_COLORS entry; the rest the
 * tail's rings and the accents */
export const REGIONS = ['back', 'belly', 'shoulder', 'spot', 'star0', 'star1', 'star2', 'fuchsia', 'turquoise', 'marigold'] as const
const STAR_REGIONS = ['star0', 'star1', 'star2'] as const

/** a colour band `[from, to]` of some measure (span, distance from an edge), and its colour */
type Band = [number, number, Region]

interface Spec {
  /** the planform's half outline (x, z ≥ 0): under the head from the midline to the leading edge's root, the leading
   * edge out to the tip (the last point), the trailing edge back in to the pelvic fins, the rear edge to the midline */
  front: P2[]
  lead: P2[]
  trail: P2[]
  rear: P2[]
  /** the wing's half thickness by span |z| (inside the rim's ramp, see THICK) */
  thick: [number, number][]
  /** the tips raised this much (a slight dihedral) */
  camber: number
  /** the central body, the pelvic mass (ellipsoids: x, height over YC, z = 0; radii) */
  body: { c: [number, number]; r: V3 }
  rearBody: { c: [number, number]; r: V3 }
  /** the head block (a rounded box: centre x and height over YC, half sizes, rounding) */
  head: { c: [number, number]; half: V3; round: number }
  /** a cephalic lobe (the left one): its root (x, height over YC, z) and a curve from it, radii along it, how flat it is
   * side to side, and the point where its curl bone sits (index into pts) */
  lobe: { root: V3; pts: V3[]; r: number[]; flat: number; curlAt: number }
  /** the eye: height over YC and x of its ray from the midline, and how far it's turned forward */
  eye: { x: number; dy: number; dir: V3; turn: number }
  /** the tail: its axis (x, height over YC) and radii */
  tail: { pts: P2[]; r: number[] }
}

/** the wing's rim: the half thickness at the outline, and how far in it ramps up to the span's (THICK) */
const T_EDGE = 0.022
const THICK_RAMP = 0.26

/**
 * The reef glider (the user's pick of the first pass, B): broad, less swept wings with blunter tips, a broad, chunky
 * head and a wide mouth, long straight horns, painted Noche (the user's pick of the second pass, A; see PAINT).
 */
const SPEC: Spec = {
  front: [
    [0.53, 0],
    [0.52, 0.13],
  ],
  lead: [
    [0.435, 0.22],
    [0.425, 0.37],
    [0.39, 0.56],
    [0.315, 0.78],
    [0.2, 1.0],
    [0.045, 1.2],
    [-0.12, 1.335],
    [-0.26, 1.405],
    [-0.37, 1.42],
  ],
  trail: [
    [-0.38, 1.33],
    [-0.36, 1.15],
    [-0.39, 0.95],
    [-0.45, 0.75],
    [-0.53, 0.55],
    [-0.62, 0.38],
    [-0.7, 0.25],
    [-0.76, 0.16],
  ],
  rear: [
    [-0.78, 0.08],
    [-0.79, 0],
  ],
  thick: [
    [0, 0.075],
    [0.3, 0.062],
    [0.7, 0.044],
    [1.1, 0.031],
    [1.45, 0.024],
  ],
  camber: 0.03,
  body: { c: [0.1, 0.027], r: [0.57, 0.16, 0.32] },
  rearBody: { c: [-0.48, 0.005], r: [0.33, 0.078, 0.17] },
  head: { c: [0.51, 0.012], half: [0.07, 0.045, 0.14], round: 0.085 },
  lobe: {
    root: [0.59, 0.012, 0.15],
    pts: [
      [0, 0, 0],
      [0.08, 0.01, 0.01],
      [0.16, 0.004, 0.02],
      [0.222, -0.016, 0.026],
      [0.252, -0.046, 0.026],
    ],
    r: [0.04, 0.042, 0.04, 0.034, 0.028],
    flat: 0.8,
    curlAt: 2,
  },
  eye: { x: 0.51, dy: 0.076, dir: [0.25, 0.1, 1], turn: 0.3 },
  tail: {
    pts: [
      [-0.74, 0.005],
      [-0.96, 0.008],
      [-1.25, 0.012],
      [-1.6, 0.016],
      [-1.86, 0.02],
    ],
    r: [0.052, 0.03, 0.024, 0.02, 0.013],
  },
}

/** the round collar behind the head: a curve (x, z ≥ 0), its half width at the start and the end */
const COLLAR: { pts: P2[]; w: [number, number] } = {
  pts: [
    [0.3, 0],
    [0.27, 0.13],
    [0.18, 0.27],
  ],
  w: [0.048, 0.034],
}
/** the belly's ID spots: (x, z, r) */
const BELLY_SPOTS: [number, number, number][] = [
  [0.2, 0.0, 0.038],
  [0.04, 0.08, 0.04],
  [-0.06, -0.08, 0.036],
  [-0.16, 0.14, 0.034],
  [0.05, -0.24, 0.035],
]

/** The paint: the back, the collar, the dorsal spots, the accents. */
interface Paint {
  back: Rgb
  collar: Rgb
  /** the dorsal spots' scatter: a seed, the radii to pick from (each ≥ 2×2 tiles), how many tries, the gap kept between
   * two spots (their colours: SPOT_COLORS) */
  stars: { seed: number; r: number[]; tries: number; gap: number }
  /** the belly's spots */
  bellySpot: Rgb
  /** the closed mouth's thin line (it has to read on the head's colour) */
  line: Rgb
  /** the lobes' inner faces, the dorsal fin's tip */
  lobeIn: Region
  dorsalTip: Region
  /** the tail's rings by x, and its tip from this far along */
  tail: Band[]
  tailTip: [number, Region]
}

/**
 * The dorsal spots' three colours, dealt out evenly and scattered (see dealSpots): cream white (Noche's stars),
 * marigold and turquoise — the three that stand out most from the charcoal (fuchsia, the other choice, is darker and
 * sits closer to it).
 * Swap any entry to recolour a third of the spots.
 */
export const SPOT_COLORS: [Rgb, Rgb, Rgb] = [
  [0xff, 0xfb, 0xee],
  [0xfb, 0x9a, 0x1a],
  [0x1c, 0xbd, 0xbd],
]

/**
 * Noche: the charcoal back and cream collar, plain wings (no rings) scattered with spots over the back and out across
 * the wings, marigold lobe linings and dorsal tip, the tail's marigold-fuchsia-turquoise rings and marigold tip.
 */
const PAINT: Paint = {
  back: [0x26, 0x26, 0x34],
  collar: [0xfd, 0xf6, 0xe4],
  stars: { seed: 11, r: [0.05, 0.054, 0.06, 0.066], tries: 12000, gap: 0.03 },
  bellySpot: [0x3a, 0x34, 0x52],
  line: [0x9a, 0x3a, 0x6a],
  lobeIn: 'marigold',
  dorsalTip: 'marigold',
  tail: [
    [-0.86, -0.92, 'marigold'],
    [-0.92, -0.98, 'fuchsia'],
    [-0.98, -1.04, 'turquoise'],
  ],
  tailTip: [-1.62, 'marigold'],
}

export const PALETTE: Record<Region, Rgb> = {
  back: PAINT.back,
  // cream white underneath
  belly: [0xfb, 0xf2, 0xdc],
  shoulder: PAINT.collar,
  spot: PAINT.bellySpot,
  star0: SPOT_COLORS[0],
  star1: SPOT_COLORS[1],
  star2: SPOT_COLORS[2],
  fuchsia: [0xee, 0x2a, 0x8a],
  turquoise: [0x1c, 0xbd, 0xbd],
  // cempasúchil
  marigold: [0xfb, 0x9a, 0x1a],
}
export const mantaPaper = (tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTE[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})
/** the back's colour as a CSS colour (the eyes' lids are skin) */
export const BACK_HEX = `#${PAINT.back.map((c) => c.toString(16).padStart(2, '0')).join('')}`

// ── parts ───────────────────────────────────────────────────────────────────
/** the planform as one closed polygon (both halves), smoothed */
function planform(s: Spec): P2[] {
  const half: P2[] = [...s.front, ...s.lead, ...s.trail, ...s.rear]
  const mirror = half
    .slice(1, -1)
    .reverse()
    .map(([x, z]) => [x, -z] as P2)
  return chaikin([...half, ...mirror], 2)
}

const spanOf = (s: Spec) => s.lead[s.lead.length - 1]![1]
/** the wing's mid surface height at span |z| */
const midY = (s: Spec, az: number) => YC + s.camber * smooth(0.4, spanOf(s), az) ** 2

/**
 * The wings and the body's floor as one lens: the planform (a 2D outline in x, z) extruded round a mid surface, its half
 * thickness the span's (`thick`) inside, ramping down to T_EDGE over THICK_RAMP from the outline, and the outline's
 * edge fully round (a sphere of the local half thickness swept along it, as the tiburón's fins).
 */
function discPart(s: Spec, r: Raster): Part {
  const span = spanOf(s)
  const thick = (az: number, inside: number) => T_EDGE + (lerpTable(s.thick, az) - T_EDGE) * smooth(0, THICK_RAMP, inside)
  return {
    name: 'disc',
    k: 0,
    bc: [-0.2, YC, 0],
    br: span + 0.4,
    dist(x, y, z) {
      const pd = sampleRaster(r, x, z)
      const az = Math.abs(z)
      const t = thick(az, -pd)
      return Math.hypot(Math.max(pd + t, 0), y - midY(s, az)) - t
    },
    info(x, _y, z, out) {
      out.t = Math.abs(z) / span
      out.a = x
      out.r = -sampleRaster(r, x, z)
    },
  }
}

/** A rounded box (the head): half sizes `half`, every edge rounded by `round`. */
function roundBox(name: string, c: V3, half: V3, round: number, k: number): Part {
  return {
    name,
    k,
    bc: c,
    br: Math.hypot(...half) + round,
    dist(x, y, z) {
      const qx = Math.abs(x - c[0]) - half[0]
      const qy = Math.abs(y - c[1]) - half[1]
      const qz = Math.abs(z - c[2]) - half[2]
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - round
    },
    info(x, y, z, out) {
      out.t = (x - c[0]) / (half[0] + round)
      out.a = Math.atan2(z - c[2], y - c[1])
      out.r = Math.hypot(y - c[1], z - c[2])
    },
  }
}

/** An ellipsoid, axis aligned (the body's masses). */
function blob(name: string, c: V3, r: V3, k: number): Part {
  return {
    name,
    k,
    bc: c,
    br: Math.max(...r),
    dist(x, y, z) {
      const lx = x - c[0]
      const ly = y - c[1]
      const lz = z - c[2]
      const k0 = Math.hypot(lx / r[0], ly / r[1], lz / r[2])
      const k1 = Math.hypot(lx / (r[0] * r[0]), ly / (r[1] * r[1]), lz / (r[2] * r[2]))
      return k1 < 1e-9 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1
    },
    info(x, y, z, out) {
      out.t = ((x - c[0]) / r[0] + 1) / 2
      out.a = Math.atan2(z - c[2], y - c[1])
      out.r = Math.hypot(y - c[1], z - c[2])
    },
  }
}

/** A small fin: a 2D outline in its own plane (span, chord), swept round by a sphere of half thickness t (root → tip),
 * its root buried in the body (the tiburón's finPart). Info: t = along the span (× its reach), r = inside the outline. */
function finPart(name: string, o: V3, span: V3, chord: V3, outline: P2[], t: [number, number], k: number): Part {
  const S = norm(span)
  const C = norm(tangent(chord, S))
  const N = cross(S, C)
  const poly = chaikin(outline, 2)
  const aMax = Math.max(...poly.map((q) => q[0]))
  const pts3 = poly.map(([a, b]) => add(add(o, S, a), C, b))
  const bc = mul(
    pts3.reduce((acc, q) => add(acc, q), [0, 0, 0] as V3),
    1 / pts3.length,
  )
  const br = Math.max(...pts3.map((q) => Math.hypot(...sub(q, bc)))) + t[0] + 0.01
  const local = (x: number, y: number, z: number): V3 => {
    const d: V3 = [x - o[0], y - o[1], z - o[2]]
    return [dot(d, S), dot(d, C), dot(d, N)]
  }
  const thick = (a: number) => t[0] + (t[1] - t[0]) * smooth(0, 1, Math.max(0, a) / aMax)
  return {
    name,
    k,
    bc,
    br,
    dist(x, y, z) {
      const [a, b, w] = local(x, y, z)
      const T = thick(a)
      return Math.hypot(Math.max(polyDist(poly, a, b) + T, 0), w) - T
    },
    info(x, y, z, out) {
      const [a, b] = local(x, y, z)
      out.t = a / aMax
      out.a = b
      out.r = -polyDist(poly, a, b)
    },
  }
}

const DORSAL: P2[] = [
  [-0.04, -0.06],
  [0.03, -0.04],
  [0.08, -0.005],
  [0.085, 0.02],
  [0.05, 0.03],
  [0.0, 0.05],
  [-0.04, 0.07],
]
const PELVIC: P2[] = [
  [-0.03, -0.05],
  [0.05, -0.04],
  [0.1, -0.01],
  [0.11, 0.015],
  [0.07, 0.025],
  [0.0, 0.04],
  [-0.03, 0.05],
]

/** the lobes (left, then right), their curve points in manta space and their curl pivots */
function lobeGeometry(s: Spec) {
  const L = s.lobe
  return [1, -1].map((side) => {
    const root: V3 = [L.root[0], YC + L.root[1], L.root[2] * side]
    const pts = L.pts.map((q) => [root[0] + q[0], root[1] + q[1], root[2] + q[2] * side] as V3)
    const part = squashed(tube(side > 0 ? 'lobeL' : 'lobeR', pts, L.r, 0.035), root, [0, 0, 1], L.flat)
    // the curl pivot's share of the lobe's length
    let total = 0
    let at = 0
    for (let i = 1; i < pts.length; i++) {
      const l = Math.hypot(...sub(pts[i]!, pts[i - 1]!))
      if (i <= L.curlAt) at += l
      total += l
    }
    return { part, root, curl: pts[L.curlAt]!, curlT: at / total, side }
  })
}

/** The main body's parts, in blend order (the lobes come after the jaw's cut: see buildManta). */
function bodyParts(s: Spec, r: Raster): Part[] {
  const parts: Part[] = [discPart(s, r)]
  parts.push(blob('body', [s.body.c[0], YC + s.body.c[1], 0], s.body.r, 0.12))
  parts.push(blob('rear', [s.rearBody.c[0], YC + s.rearBody.c[1], 0], s.rearBody.r, 0.1))
  parts.push(roundBox('head', [s.head.c[0], YC + s.head.c[1], 0], s.head.half, s.head.round, 0.1))
  // the dorsal fin just in front of the tail's root, raked back; the pelvic fins flat, either side of it
  const rx = s.rear[0]![0]
  parts.push(finPart('dorsal', [rx + 0.12, YC + 0.045, 0], [-0.75, 1, 0], [-1, 0, 0], DORSAL, [0.02, 0.016], 0.03))
  for (const side of [1, -1])
    parts.push(finPart(side > 0 ? 'pelvicL' : 'pelvicR', [rx + 0.06, YC - 0.012, 0.08 * side], [-0.55, 0, 0.8 * side], [-1, 0, 0], PELVIC, [0.02, 0.017], 0.028))
  const T = s.tail
  parts.push(tube('tail', T.pts.map(([x, dy]) => [x, YC + dy, 0] as V3), T.r, 0.04))
  return parts
}

// ── face ────────────────────────────────────────────────────────────────────
/** how deep the eye sits in its socket; the socket's sphere centre out from the surface and its radius (× eye scale) */
const EYE_SINK = 0.03
const SOCKET_OUT = 0.035
const SOCKET_R = 0.08

/** the mouth's ink values: the thin closed line (a rose that reads on the charcoal head), the lips' dark rim, then the
 * inside (near black, drawn flat by the stage after the lights) */
export const MOUTH_INKS: Ink = [
  { below: 0.0034, color: PAINT.line },
  { below: -0.004, color: [0x2c, 0x0e, 0x22] },
  { below: -0.02, color: [0x0c, 0x05, 0x0a] },
]
const INK_INSIDE = -0.06
/** clear of the mouth (kept small: the simplifier weighs the ink, and a jump to it would pin a seam of vertices) */
const INK_CLEAR = 0.1
/** the line thins toward the hinge over this (world x), by this much */
const LINE_FADE = { len: 0.06, by: 0.005 }
/** a vertex this far inside the plain body is on a cut face (the palate, the floor): its ink ramps to the inside's by
 * CUT_DEEP */
const CUT_IN = 0.006
const CUT_DEEP = 0.03

/** the gill slits (world x, |z|): five lines across each side of the chest's underside, the first at `x0`, each `step`
 * further back, from |z| `z0` to `z1`, bowed back at their ends by `bend` × (|z| − middle)². Drawn per fragment in the
 * stage (see withGills). */
export interface GillSpec {
  x0: number
  step: number
  z0: number
  z1: number
  bend: number
  width: number
}
const GILLS: GillSpec = { x0: 0.3, step: 0.042, z0: 0.075, z1: 0.205, bend: 3.2, width: 0.0034 }

/** Eyes and the mouth's cut, on the plain body field `f` (no lobes). */
function face(f: Field, s: Spec, eyeScale: number) {
  const S = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, [s.eye.x, YC + s.eye.dy, 0], norm([s.eye.dir[0], s.eye.dir[1], s.eye.dir[2] * side]))
    const nt = norm(add(n, [s.eye.turn, 0, 0]))
    return { p: add(p, n, -EYE_SINK * S), n: nt, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * S), r: SOCKET_R * S }))
  const whole: Field = (x, y, z) => {
    let d = f(x, y, z)
    for (const sk of sockets) d = -smin(-d, Math.hypot(x - sk.c[0], y - sk.c[1], z - sk.c[2]) - sk.r, 0.02)
    return d
  }
  /** the jaw's region: under the mouth's plane, in front of the hinge, within its width (− inside) */
  const jawRegion = (x: number, y: number, z: number) => Math.max(y - YM, XH - x, Math.abs(z) - JAW_W)
  // (the fillet only along the mouth: at the back of the cut, under the eye, the two solids meet flush, no groove)
  const fillet = (x: number) => JAW_FILLET * smooth(XH + 0.005, XH + 0.03, x)
  const head: Field = (x, y, z) => smax(whole(x, y, z), -jawRegion(x, y, z), fillet(x))
  const jaw: Field = (x, y, z) => smax(whole(x, y, z), jawRegion(x, y, z), fillet(x))
  const front = s.head.c[0] + s.head.half[0] + s.head.round
  return { eyes, whole, head, jaw, front, jawBox: { min: [XH - 0.03, YC - 0.2, -JAW_W - 0.02] as V3, max: [front + 0.03, YM + 0.02, JAW_W + 0.02] as V3 } }
}

/** the mouth's ink at a rest-pose vertex of the head's mesh or the jaw's (see mouthInks) */
function mouthInk(p: V3, part: 'head' | 'jaw', whole: Field, onLobe: boolean) {
  // (behind the hinge there's no mouth: the cut's back face, flush with the other solid, keeps the paper)
  if (onLobe || Math.abs(p[2]) > JAW_W + 0.02 || p[0] < XH + 0.004) return INK_CLEAR
  const off = part === 'head' ? p[1] - YM : YM - p[1]
  const line = Math.min(INK_CLEAR, Math.max(-0.002, off) + LINE_FADE.by * smooth(XH + LINE_FADE.len, XH, p[0]))
  // the cut faces (the palate, the floor) darken from the lips' rim in: a rose lining, then the flat dark inside
  if (Math.abs(off) > 0.015) return line
  return line + (INK_INSIDE - line) * smooth(CUT_IN, CUT_DEEP, -whole(...p))
}

/** The gill rakers: five thin pale slats across the mouth, a little in front of the hinge, each stretching from the palate
 * (v 0, the head) to the floor (v 1, the jaw); at rest they lie flat in the closed seam. */
const RAKERS = { at: 0.09, half: 0.15, bands: [0.2, 0.26, 0.36, 0.42, 0.52, 0.58, 0.68, 0.74, 0.84, 0.9], segs: 10 }
function rakerGeometry() {
  const pos: number[] = []
  const v: number[] = []
  const idx: number[] = []
  const x = XH + RAKERS.at
  const B = RAKERS.bands
  for (let b = 0; b < B.length; b += 2) {
    const base = pos.length / 3
    for (const vv of [B[b]!, B[b + 1]!])
      for (let j = 0; j <= RAKERS.segs; j++) {
        const z = -RAKERS.half + (2 * RAKERS.half * j) / RAKERS.segs
        pos.push(x, YM, z)
        v.push(vv)
      }
    const n = RAKERS.segs + 1
    for (let j = 0; j < RAKERS.segs; j++) idx.push(base + j, base + n + j, base + j + 1, base + j + 1, base + n + j, base + n + j + 1)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setIndex(idx)
  return { geo, v }
}

// ── paint ───────────────────────────────────────────────────────────────────
/** within this of the outline (inside), the top and the bottom stay the back's colour: the rim, where the top plane's
 * tiles hand over to the edge's, keeps one colour, and the belly's edge lies on the flat underside */
const TOP_RIM = 0.05
const BELLY_RIM = 0.065

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

const bandOf = (bands: Band[], v: number): Region | null => {
  for (const [a, b, c] of bands) if (v >= Math.min(a, b) && v < Math.max(a, b)) return c
  return null
}

interface Painter {
  s: Spec
  paint: Paint
  raster: Raster
  /** the dorsal spots, (x, z, r, colour: an index into SPOT_COLORS) */
  stars: [number, number, number, number][]
  lobes: Part[]
  tail: Part
  dorsal: Part
  pelvics: Part[]
  headBack: number
  headHalf: number
  headFront: number
}

/** the region at a point near the surface, `n` its outward normal (the full field's gradient) */
function regionOf(P: Painter, p: V3, n: V3, full: Field): Region {
  const s = P.s
  const pt = P.paint
  const [x, y, z] = p
  const az = Math.abs(z)
  const d = full(x, y, z)
  // the lobes: the back's colour outside, the inner face (toward the mouth) its own
  for (const lb of P.lobes) if (lb.dist(x, y, z) < d + 0.004 && lb.dist(x, y, z) < 0.02) return n[2] * Math.sign(z) < -0.6 ? pt.lobeIn : 'back'
  if (P.tail.dist(x, y, z) < 0.012 && x < s.rear[0]![0] + 0.02) {
    if (x < pt.tailTip[0]) return pt.tailTip[1]
    return bandOf(pt.tail, x) ?? 'back'
  }
  if (P.dorsal.dist(x, y, z) < 0.008) {
    const info: PartInfo = { t: 0, a: 0, r: 0 }
    P.dorsal.info(x, y, z, info)
    return info.t > 0.62 ? pt.dorsalTip : 'back'
  }
  if (P.pelvics.some((q) => q.dist(x, y, z) < 0.008)) return n[1] < 0 ? 'belly' : 'back'
  // the head: dark but for its underside (the jaw's)
  // (the chin's front stays dark: cream there read as a row of teeth under the mouth; and the cream's edge keeps to the
  // flat underside, clear of the rounded edge, where it stepped into a row of triangles)
  if (x > P.headBack && az < P.headHalf) return y < YM && n[1] < -0.3 && az < P.headHalf - 0.085 && x < P.headFront - 0.07 ? 'belly' : 'back'
  const inside = -sampleRaster(P.raster, x, z)
  if (n[1] > 0.2) {
    if (inside < TOP_RIM) return 'back'
    const [ds, ts] = lineDist(COLLAR.pts, x, az)
    if (ds < COLLAR.w[0] + (COLLAR.w[1] - COLLAR.w[0]) * ts) return 'shoulder'
    for (const [sx, sz, sr, sc] of P.stars) if (Math.hypot(x - sx, z - sz) < sr) return STAR_REGIONS[sc]!
    return 'back'
  }
  if (n[1] < -0.2) {
    if (inside < BELLY_RIM) return 'back'
    for (const [sx, sz, sr] of BELLY_SPOTS) if (Math.hypot(x - sx, z - sz) < sr) return 'spot'
    return 'belly'
  }
  return 'back'
}

/** a small seeded generator (mulberry32) */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** clear of the spots: the collar, the head and the dorsal fin by this; the rim seam (TOP_RIM) by STAR_RIM */
const STAR_CLEAR = 0.03
const STAR_RIM = 0.016

/**
 * The dorsal spots: a seeded dart throw over the back and out across the wings (a whale shark's, an eagle ray's), each
 * spot kept whole — clear of the collar, the rim seam (TOP_RIM), the head and the dorsal fin — and apart from the others
 * by the paint's gap. Big ones are thrown first so the small fill in. Then their colours are dealt (dealSpots).
 */
function scatterStars(s: Spec, pt: Paint, raster: Raster, headBack: number): [number, number, number, number][] {
  const rand = rng(pt.stars.seed)
  const out: [number, number, number][] = []
  const span = spanOf(s)
  const radii = [...pt.stars.r].sort((a, b) => b - a)
  for (let t = 0; t < pt.stars.tries; t++) {
    // the larger radii for the first third of the tries, then any
    const r = t < pt.stars.tries / 3 ? radii[Math.floor(rand() * Math.ceil(radii.length / 2))]! : radii[Math.floor(rand() * radii.length)]!
    const x = -0.8 + rand() * 1.2
    const z = (rand() * 2 - 1) * span
    const az = Math.abs(z)
    const c = r + STAR_CLEAR
    if (-sampleRaster(raster, x, z) < TOP_RIM + r + STAR_RIM) continue
    if (x > headBack - c) continue
    if (x < -0.52 && az < 0.07 + c) continue
    const [dc] = lineDist(COLLAR.pts, x, az)
    if (dc < COLLAR.w[0] + c) continue
    if (out.some(([ox, oz, or]) => Math.hypot(x - ox, z - oz) < r + or + pt.stars.gap)) continue
    out.push([x, z, r])
  }
  return dealSpots(out, rand)
}

/**
 * The spots' colours (indices into SPOT_COLORS), mixed evenly and scattered: going from the head back, each spot takes
 * the colour its three nearest already-coloured neighbours have least (the nearest counting most, so no patch of one
 * colour gathers), weighed against how often each is used so far (so the three come out about a third each), ties
 * broken by the seed.
 */
function dealSpots(spots: [number, number, number][], rand: () => number): [number, number, number, number][] {
  const order = [...spots].sort((a, b) => b[0] - a[0])
  const out: [number, number, number, number][] = []
  const count = [0, 0, 0]
  for (const [x, z, r] of order) {
    const near = [...out].sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z)).slice(0, 3)
    const cost = (c: number) => near.reduce((k, q, i) => k + (q[3] === c ? 3 - i : 0), 0) * 4 + count[c]! * 2 + rand() * 0.5
    const c = [0, 1, 2].reduce((best, c) => (cost(c) < cost(best) ? c : best), 0)
    count[c]!++
    out.push([x, z, r, c])
  }
  return out
}

function paint(P: Painter, full: Field, min: V3, dims: V3): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        if (Math.abs(full(...p)) > VOX * 2.5) continue
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(P, p, gradient(full, ...p, 0.006), full))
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
/** root · head · jaw · the lobes (root, curl) · the wings (root → mid → tip, left then right) · the tail (3) */
export const BONES = ['root', 'head', 'jaw', 'lobeL', 'lobeLcurl', 'lobeR', 'lobeRcurl', 'wingL1', 'wingL2', 'wingL3', 'wingR1', 'wingR2', 'wingR3', 'tail1', 'tail2', 'tail3'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 1, 3, 1, 5, 0, 7, 8, 0, 10, 11, 0, 13, 14]
export const HEAD_BONE = 1
export const JAW_BONE = 2
export const LOBE_BONES = [3, 4, 5, 6]
export const WING_BONES = [7, 8, 9, 10, 11, 12]
export const TAIL_BONES = [13, 14, 15]
/** the wing chain's joints along the span |z| (each bone takes over across [a, b]) */
const WING_KNOTS: [number, number][] = [
  [0.24, 0.44],
  [0.6, 0.8],
  [0.98, 1.18],
]
/** the tail's joints along x (world, back from the root) */
const TAIL_KNOTS: [number, number][] = [
  [-0.66, -0.8],
  [-1.0, -1.2],
  [-1.4, -1.6],
]
/** the head bone's share grows over this (world x) */
const HEAD_SHARE: [number, number] = [0.12, 0.36]
/** the lobes' skin share: a softmax of their distance against the head's */
const LOBE_TAU = 0.012
/** the throat's skin under the mouth, behind the hinge, shares the jaw (see the tortuga's THROAT) */
const THROAT = { len: 0.12, depth: 0.05 }

/** Bone weights for a rest-pose point of the body's mesh. */
function skinner(main: Field, lobes: ReturnType<typeof lobeGeometry>) {
  const w = new Float64Array(BONES.length)
  return (p: V3): Float64Array => {
    w.fill(0)
    const [x, y, z] = p
    const az = Math.abs(z)
    const dm = main(x, y, z)
    // the lobes, against the rest of the body
    let restShare = 1
    for (const lb of lobes) {
      const dl = lb.part.dist(x, y, z)
      if (dl > dm + 0.08) continue
      const m = Math.min(dl, dm)
      const el = Math.exp(-(dl - m) / LOBE_TAU)
      const em = Math.exp(-(dm - m) / LOBE_TAU)
      const share = (el / (el + em)) * restShare
      const info: PartInfo = { t: 0, a: 0, r: 0 }
      lb.part.info(x, y, z, info)
      const curl = smooth(lb.curlT - 0.12, lb.curlT + 0.12, info.t)
      const [b0, b1] = lb.side > 0 ? [3, 4] : [5, 6]
      w[b0] = w[b0]! + share * (1 - curl)
      w[b1] = w[b1]! + share * curl
      restShare -= share
    }
    // the wings along the span
    const k = WING_KNOTS.map(([a, b]) => smooth(a, b, az))
    const wb = z >= 0 ? [7, 8, 9] : [10, 11, 12]
    const wing = [k[0]! - k[1]!, k[1]! - k[2]!, k[2]!]
    wing.forEach((s, i) => (w[wb[i]!] = w[wb[i]!]! + s * restShare))
    const core = (1 - k[0]!) * restShare
    // the tail along x; the head forward; the root the rest
    const t = TAIL_KNOTS.map(([a, b]) => smooth(a, b, x))
    const tail = [t[0]! - t[1]!, t[1]! - t[2]!, t[2]!]
    tail.forEach((s, i) => (w[TAIL_BONES[i]!] = w[TAIL_BONES[i]!]! + s * core))
    const head = smooth(HEAD_SHARE[0], HEAD_SHARE[1], x) * core
    // the throat, under the mouth behind the hinge, shares the jaw
    const throat = az < JAW_W ? smooth(XH - THROAT.len, XH, x) * smooth(YM - 0.01, YM - THROAT.depth, y) : 0
    w[HEAD_BONE] = w[HEAD_BONE]! + head * (1 - throat)
    w[JAW_BONE] = w[JAW_BONE]! + head * throat
    w[0] = w[0]! + core * (1 - t[0]!) - head
    return w
  }
}

/** The four biggest weights, renormalised, as skinIndex / skinWeight. */
function addSkin(geo: THREE.BufferGeometry, weights: (p: V3, v: number) => Float64Array) {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const idx = new Uint16Array(pos.count * 4)
  const wt = new Float32Array(pos.count * 4)
  const order = BONES.map((_, i) => i)
  for (let v = 0; v < pos.count; v++) {
    const w = weights([pos.getX(v), pos.getY(v), pos.getZ(v)], v)
    order.sort((a, b) => w[b]! - w[a]!)
    let s = 0
    for (let j = 0; j < 4; j++) s += Math.max(0, w[order[j]!]!)
    for (let j = 0; j < 4; j++) {
      idx[v * 4 + j] = order[j]!
      wt[v * 4 + j] = Math.max(0, w[order[j]!]!) / (s || 1)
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

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept, per bone (BONES order): the wings' outer bones only, sparse */
const FLAP_KEEP = BONES.map((_, i) => (i === 8 || i === 11 ? 0.3 : i === 9 || i === 12 ? 0.4 : 0))
const FLAP_OWN = 0.95

/** Silhouette flaps: only on the wings' trailing edges and tips, where one wing bone holds the skin. */
function wingFlaps(s: Spec, body: THREE.BufferGeometry, tiles: Tiles, fs: OutlineFlapSettings, raster: Raster, weights: (p: V3) => Float64Array): Flap[][] {
  const span = spanOf(s)
  const leadX = (az: number) => lerpTable(s.lead.map(([x, z]) => [z, x] as [number, number]), az)
  const trailX = (az: number) => lerpTable(s.trail.map(([x, z]) => [z, x] as [number, number]), az)
  const flaps = outlineFlaps(
    body,
    fs,
    (p) => {
      const [x, , z] = p
      const az = Math.abs(z)
      if (az < 0.6) return null
      if (-sampleRaster(raster, x, z) > 0.035) return null
      // the trailing half and the tip, never the leading edge
      if (az < span - 0.12 && x > (leadX(az) + trailX(az)) / 2) return null
      const w = weights(p)
      const b = dominant(w)
      if (w[b]! < FLAP_OWN) return null
      const r = regionAt(tiles, p)
      return hash(Math.round(x * 997), Math.round(p[1] * 997), Math.round(z * 997), 7) < FLAP_KEEP[b]! ? PALETTE[r] : null
    },
    (p) => {
      const e = 0.01
      const gx = sampleRaster(raster, p[0] + e, p[2]) - sampleRaster(raster, p[0] - e, p[2])
      const gz = sampleRaster(raster, p[0], p[2] + e) - sampleRaster(raster, p[0], p[2] - e)
      return norm([gx, 0, gz])
    },
    29,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) out[dominant(weights(f.p))]!.push(f)
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Manta {
  /** the whole body but the lower jaw, skinned to BONES; `ink`, `planeBias` for tileMaterial and `gill` (1 on the
   * chest's underside where the gill slits are drawn) */
  body: THREE.BufferGeometry
  /** the lower jaw, a solid of its own on the jaw bone */
  jaw: THREE.BufferGeometry
  /** the gill-raker slats, skinned between the head and the jaw */
  rakers: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  flaps: Flap[][]
  /** each bone's pivot (rest pose) */
  pivots: V3[]
  /** the mouth's front middle (rest pose): where the plankton goes */
  mouth: V3
  gills: GillSpec
  /** the wingspan's half and the tail tip's x, for the stage's framing and shadow */
  span: number
}

/** the wings' top and bottom keep their tiles on the y plane until the rim turns well over */
const RIM_BIAS = 0.18
/** the head's front keeps its tiles on the front plane (x) round the mouth */
const FRONT_BIAS = 0.25

export function buildManta(eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null = null): Manta {
  const s = SPEC
  const pt = PAINT
  const raster = rasterize(planform(s), 0.005)
  const parts = bodyParts(s, raster)
  const plain = fieldOf(parts)
  const lobes = lobeGeometry(s)
  const fc = face(plain, s, eyeScale)
  const LOBE_K = 0.035
  const withLobes =
    (base: Field): Field =>
    (x, y, z) => {
      let d = base(x, y, z)
      for (const lb of lobes) {
        const q = lb.part
        if (Math.hypot(x - q.bc[0], y - q.bc[1], z - q.bc[2]) - q.br > d + LOBE_K) continue
        d = smin(d, q.dist(x, y, z), LOBE_K)
      }
      return d
    }
  const headF = withLobes(fc.head)
  const full = withLobes(fc.whole)
  const span = spanOf(s)
  const tailEnd = s.tail.pts[s.tail.pts.length - 1]![0]
  const min: V3 = [tailEnd - 0.04, YC - 0.2, -span - 0.08]
  const max: V3 = [fc.front + 0.2, YC + 0.22, span + 0.08]
  const weights = skinner(fc.whole, lobes)
  const jawOnly = new Float64Array(BONES.length)
  jawOnly[JAW_BONE] = 1
  const onLobe = (p: V3) => lobes.some((lb) => lb.part.dist(...p) < fc.whole(...p) - 0.001)
  const dress = (geo: THREE.BufferGeometry, part: 'head' | 'jaw') => {
    const pos = geo.attributes.position as THREE.BufferAttribute
    const nrm = geo.attributes.normal as THREE.BufferAttribute
    const ink = new Float32Array(pos.count)
    const bias = new Float32Array(pos.count * 3)
    const gill = new Float32Array(pos.count)
    const lock = new Uint8Array(pos.count)
    const G = GILLS
    const gillBack = G.x0 - 4 * G.step
    for (let i = 0; i < pos.count; i++) {
      const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      const ny = nrm.getY(i)
      const nx = nrm.getX(i)
      ink[i] = mouthInk(p, part, fc.whole, part === 'head' && onLobe(p))
      const az = Math.abs(p[2])
      if (az > 0.3) bias[i * 3 + 1] = RIM_BIAS * smooth(0.25, 0.45, Math.abs(ny))
      if (p[0] > XH - 0.02 && az < JAW_W) bias[i * 3] = FRONT_BIAS * smooth(0.55, 0.8, nx)
      if (part === 'head' && ny < -0.5 && p[0] < G.x0 + 0.03 && p[0] > gillBack - 0.04 && az > G.z0 - 0.03 && az < G.z1 + 0.03) gill[i] = 1
      lock[i] = ink[i]! < INK_KEEP && ink[i]! > INK_INSIDE + 0.001 ? 1 : 0
    }
    geo.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
    geo.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
    geo.setAttribute('gill', new THREE.BufferAttribute(gill, 1))
    addSkin(geo, part === 'head' ? weights : () => jawOnly)
    return lock
  }
  const body0 = surfaceNets(headF, min, max, MESH_H)
  const lock = dress(body0, 'head')
  const jaw0 = surfaceNets(fc.jaw, fc.jawBox.min, fc.jawBox.max, MESH_H)
  const jawLock = dress(jaw0, 'jaw')
  const rk = rakerGeometry()
  const headOnly = new Float64Array(BONES.length)
  addSkin(rk.geo, (_, i) => {
    headOnly.fill(0)
    const v = rk.v[i]!
    headOnly[HEAD_BONE] = 1 - v
    headOnly[JAW_BONE] = v
    return headOnly
  })

  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((max[i]! - min[i]!) / VOX) + 1) as V3
  const headBack = XH - 0.08
  const painter: Painter = {
    s,
    paint: pt,
    raster,
    stars: scatterStars(s, pt, raster, headBack),
    lobes: lobes.map((l) => l.part),
    tail: parts.find((q) => q.name === 'tail')!,
    dorsal: parts.find((q) => q.name === 'dorsal')!,
    pelvics: parts.filter((q) => q.name.startsWith('pelvic')),
    headBack,
    headHalf: s.head.half[2] + s.head.round + 0.035,
    headFront: fc.front,
  }
  const tiles = paint(painter, full, min, dims)
  const flaps = wingFlaps(s, body0, tiles, flapSettings, raster, weights)

  const lobePiv = lobes.flatMap((l) => [l.root, l.curl])
  const wingPiv = [1, -1].flatMap((side) =>
    [
      [-0.02, 0.3],
      [-0.08, 0.7],
      [-0.18, 1.08],
    ].map(([x, az]) => [x!, midY(s, az!), az! * side] as V3),
  )
  const tailPiv = [-0.74, -1.1, -1.5].map((x) => [x, YC + lerpTable(s.tail.pts, x), 0] as V3)
  const pivots: V3[] = [[0, YC, 0], [0.3, YC, 0], [XH, YM, 0], ...lobePiv, ...wingPiv, ...tailPiv]
  return {
    body: simplify ? simplifyMesh(body0, simplify, lock) : body0,
    jaw: simplify ? simplifyMesh(jaw0, simplify, jawLock) : jaw0,
    rakers: rk.geo,
    tiles,
    eyes: fc.eyes,
    flaps,
    pivots,
    mouth: [fc.front, YM, 0],
    gills: GILLS,
    span,
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
type Three = [number, number, number]
const three = (f: (i: number) => number) => [0, 1, 2].map(f) as Three

export interface MantaPose {
  /** the whole body: forward and up (model units), pitch (+ = nose up), roll and yaw; a slow breath (root scale y) */
  fwd: number
  bob: number
  pitch: number
  roll: number
  yaw: number
  breath: number
  /** the head's nod (+ = up) */
  nod: number
  /** the wings' chains (rad, + = up at each joint, root → tip), left and right */
  wingL: Three
  wingR: Three
  /** the tail's chain: yaw (+ = toward its left) and pitch (+ = up) */
  tail: Three
  tailPitch: Three
  /** the lobes: 0 rolled up (cruising) → 1 unrolled forward as scoops; a little extra curl (+ = tighter) */
  lobes: number
  curl: number
  /** the jaw's opening (rad) */
  jaw: number
}

/** A pleasant rest pose for screenshots: wings level, a slight droop down the tail. */
export const FROZEN: MantaPose = {
  fwd: 0,
  bob: 0,
  pitch: 0,
  roll: 0,
  yaw: 0,
  breath: 1,
  nod: 0,
  wingL: [0, 0, 0],
  wingR: [0, 0, 0],
  tail: [0, 0.02, 0.04],
  tailPitch: [0, -0.02, -0.03],
  lobes: 0,
  curl: 0,
  jaw: 0,
}

/** How much of each motion (1 = as designed) and the rate. The animation panel's sliders. */
export interface MantaAmount {
  wings: number
  wave: number
  body: number
  tail: number
  lobes: number
  rate: number
}
export const MANTA_AMOUNT: MantaAmount = { wings: 1, wave: 1, body: 1, tail: 1, lobes: 1, rate: 1 }

/** one wing stroke (s) */
const STROKE = 2.4
/** the stroke at each joint (rad, root → tip) and its lag per joint (rad): the tips trail the root */
const STROKE_AMP: Three = [0.24, 0.2, 0.28]
const STROKE_LAG = 0.75

/** the blinks: every 3–4 s at uneven gaps with the odd double blink, over one BLINK_PERIOD (s, repeating); each closes in
 * `close` s, holds `hold` s, opens in `open` s */
const BLINKS = [1.1, 4.5, 7.9, 8.22, 11.6]
const BLINK_PERIOD = 14.2
const BLINK = { close: 0.08, hold: 0.05, open: 0.15 }

/** How shut the eyes are at time t (0 open, 1 shut), for every clip. */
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

/** The wings' chains at stroke phase `ph`: each joint `amp` × the root's, the wave's lag `lag` per joint. */
const strokeChain = (ph: number, amp: number, wave: number, scale: Three = STROKE_AMP): Three => three((i) => amp * scale[i]! * Math.sin(ph - STROKE_LAG * wave * i))

/** Flying in place: a slow stroke, the wave running out along the span (the tips lagging), the body rising a little on
 * the downstroke and pitching gently, the tail trailing, the lobes rolled. */
export function swimPose(t: number, a: MantaAmount = MANTA_AMOUNT): MantaPose {
  const ph = (2 * Math.PI * t * a.rate) / STROKE
  const slow = (2 * Math.PI * t) / 7.3
  const wing = strokeChain(ph, a.wings, a.wave)
  return {
    ...FROZEN,
    // (lowest with the wings up, rising through the downstroke)
    bob: -a.body * 0.035 * Math.sin(ph),
    pitch: a.body * 0.03 * Math.sin(ph - 0.9),
    roll: a.body * 0.02 * Math.sin(slow),
    wingL: wing,
    wingR: wing,
    tail: three((i) => a.tail * [0.02, 0.05, 0.08][i]! * Math.sin(slow * 1.7 - 0.8 * i)),
    tailPitch: three((i) => FROZEN.tailPitch[i]! + a.tail * [0.04, 0.07, 0.1][i]! * Math.sin(ph - 1.3 - 0.7 * i)),
    curl: a.lobes * 0.05 * Math.sin(slow + 1),
  }
}

/** Hovering: the wings held out, their tips rippling slowly, the lobes curling and uncurling a little, a slow breath. */
export function idlePose(t: number, a: MantaAmount = MANTA_AMOUNT): MantaPose {
  const ph = (2 * Math.PI * t * a.rate) / 3.8
  const slow = (2 * Math.PI * t * a.rate) / 6.1
  const wing = (lag: number) => strokeChain(ph + lag, a.wings, a.wave * 1.4, [0.04, 0.07, 0.14])
  return {
    ...FROZEN,
    bob: a.body * 0.025 * Math.sin(slow),
    pitch: a.body * 0.02 * Math.sin(slow + 1.2),
    roll: a.body * 0.03 * Math.sin((2 * Math.PI * t) / 8.3),
    breath: 1 + a.body * 0.012 * Math.sin((2 * Math.PI * t) / 4.2),
    wingL: wing(0),
    wingR: wing(0.9),
    tail: three((i) => a.tail * [0.03, 0.06, 0.1][i]! * Math.sin(slow - 0.9 * i)),
    tailPitch: three((i) => FROZEN.tailPitch[i]! + a.tail * [0.02, 0.04, 0.06][i]! * Math.sin(ph - 0.8 * i)),
    lobes: a.lobes * 0.12 * (0.5 + 0.5 * Math.sin((2 * Math.PI * t) / 5.3)),
    curl: a.lobes * 0.18 * Math.sin((2 * Math.PI * t) / 3.7),
  }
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

/** one feed (s) */
const EAT = 6.4
/** how wide the jaw opens (rad) */
export const JAW_OPEN = 0.62
/** The eat clip's timing, for the stage: the plankton is drawn in from `from` to `to` (s), and `open` is a wide moment
 * (for screenshots). */
export const EAT_TIMES = { period: EAT, from: 1.3, to: 4.5, open: 2.0 }

/**
 * Feeding: cruising into a cloud of paper plankton, the lobes unroll forward into scoops (0.6–1.3 s), the mouth opens
 * wide (1.6 s), three gulps (the mouth nearly shuts and opens again: 2.3, 3.3, 4.3 s), then it shuts, the lobes roll
 * back up and it cruises on.
 */
export function eatPose(t: number, a: MantaAmount = MANTA_AMOUNT): MantaPose {
  const u = (t * a.rate) % EAT
  const base = swimPose(t, { ...a, wings: a.wings * 0.6, body: a.body * 0.6 })
  const open = keyed(
    [
      [0, 0],
      [1.0, 0],
      [1.6, 1],
      [2.1, 1],
      [2.35, 0.14],
      [2.7, 1],
      [3.1, 1],
      [3.35, 0.14],
      [3.7, 1],
      [4.1, 1],
      [4.35, 0.14],
      [4.7, 0.3],
      [5.0, 0],
    ],
    u,
  )
  const lobes = keyed(
    [
      [0, 0],
      [0.6, 0],
      [1.3, 1],
      [4.7, 1],
      [5.5, 0],
    ],
    u,
  )
  // the head dips a little into the cloud, then levels
  const dip = keyed(
    [
      [0, 0],
      [0.8, 0],
      [1.4, -0.07],
      [4.4, -0.05],
      [5.2, 0],
    ],
    u,
  )
  return {
    ...base,
    pitch: base.pitch + a.body * dip,
    nod: a.body * 0.6 * dip,
    lobes: a.lobes * lobes,
    jaw: JAW_OPEN * open,
  }
}

/** one loop (s) */
const LOOP = 6.0
/** the loop's radius (model units) */
const LOOP_R = 0.55

/** The somersault: a slow backward loop about its span while feeding (nose up, over on its back, down behind and level
 * again), the wings stroking all the way round, the tail trailing the turn. */
export function somersaultPose(t: number, a: MantaAmount = MANTA_AMOUNT): MantaPose {
  const u = (t * a.rate) % LOOP
  const base = swimPose(t, { ...a, wings: a.wings * 1.1 })
  const phi = 2 * Math.PI * keyed(
    [
      [0, 0],
      [0.8, 0],
      [4.8, 1],
      [6.0, 1],
    ],
    u,
  )
  const turning = smooth(0.6, 1.2, u) * (1 - smooth(4.4, 5.0, u))
  const R = LOOP_R * a.body
  return {
    ...base,
    fwd: R * Math.sin(phi),
    bob: base.bob * (1 - turning) + R * (1 - Math.cos(phi)),
    pitch: phi,
    // the tail trails the turn (bent back against it)
    tailPitch: three((i) => base.tailPitch[i]! - a.tail * turning * [0.08, 0.14, 0.2][i]!),
    lobes: a.lobes * 0.35 * turning,
  }
}

/** the jaw's rest turn (rad) past shut and its lift (model units): the floor pressed up into the palate all along, so
 * the seam is a line */
const JAW_SHUT = 0.025
const JAW_LIFT = 0.003
/** the lobes unrolled: the root dips (rad, about z), splays out past the mouth's corners (about y: inside them they hung
 * in front of the open mouth like two pillars), and the curl straightens (about z) */
const LOBE_OPEN = { dip: -0.35, splay: 0.55, uncurl: 1.0 }

/** Sets the rig's bones (in BONES order) to a pose; `pivots` are the model's. */
export function applyPose(bones: THREE.Bone[], pose: MantaPose, pivots: V3[]) {
  const rest = (i: number): V3 => {
    const p = BONE_PARENT[i]!
    const a = pivots[i]!
    const b: V3 = p < 0 ? [0, 0, 0] : pivots[p]!
    return sub(a, b)
  }
  const root = bones[0]!
  const r0 = rest(0)
  root.position.set(r0[0] + pose.fwd, r0[1] + pose.bob, r0[2])
  root.rotation.set(pose.roll, pose.yaw, pose.pitch, 'YZX')
  root.scale.set(1, pose.breath, 1)
  bones[HEAD_BONE]!.rotation.set(0, 0, pose.nod)
  const shut = 1 - smooth(0, 0.05, pose.jaw)
  const rj = rest(JAW_BONE)
  bones[JAW_BONE]!.position.set(rj[0], rj[1] + JAW_LIFT * shut, rj[2])
  bones[JAW_BONE]!.rotation.set(0, 0, JAW_SHUT * shut - pose.jaw)
  for (const [i, side] of [
    [3, 1],
    [5, -1],
  ] as const) {
    // (a turn about +y swings +x toward −z: out for the right lobe, in for the left)
    bones[i]!.rotation.set(0, -side * LOBE_OPEN.splay * pose.lobes, LOBE_OPEN.dip * pose.lobes, 'YZX')
    bones[i + 1]!.rotation.set(0, 0, LOBE_OPEN.uncurl * pose.lobes - pose.curl)
  }
  // (a left bone lifts its tip with a turn about −x, a right one about +x)
  for (let j = 0; j < 3; j++) {
    bones[7 + j]!.rotation.set(-pose.wingL[j]!, 0, 0)
    bones[10 + j]!.rotation.set(pose.wingR[j]!, 0, 0)
  }
  TAIL_BONES.forEach((b, i) => bones[b]!.rotation.set(0, pose.tail[i]!, pose.tailPitch[i]!, 'YZX'))
}
