// PROTOTYPE — the piñata colibrí (hummingbird), built procedurally once, in a rest pose, then posed by bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): plump teardrop torso, big round head, throat,
//             beak root, fanned tail feathers and tiny tucked feet, blended with smooth-min; eye sockets carved.
//             The long needle beak continues the beak root in two mandibles (lofted half-rounds meeting along the
//             gape), merged into the same mesh: the lower one rides a jaw bone, so the beak opens (the eat clip).
//             Bird space: +x forward (beak), +y up, +z the bird's left. The body is built already tilted
//             into a hover (head up, tail down). The mesher's even grid is then thinned (../paper/simplify.ts) to
//             about a twelfth of its triangles; the beak's mandibles are lofted and stay as they are.
//   wings   — one continuous blade each: a scimitar outline (bowed leading edge sweeping back into a pointed
//             tip) given a thickness with rounded edges; paper tabs hang off the trailing edge.
//             Meshed on their own (thinned like the body) and hinged at the shoulders; built spread flat (rest),
//             posed by rotation.
//   regions — a 3D grid of band regions painted per part (emerald, teal, dark back, magenta gorget, yellow
//             collar and tail band, cream belly, violet tail tips); ../paper/tileMaterial.ts lays paper tiles
//             over it, one region per tile, so band edges step like cut paper.
//   skin    — body vertices are weighted to four bones: root, head (neck pivot), tail (rump pivot) and the jaw (the
//             lower mandible, hinged at JAW_HINGE).
//   flaps   — tile-sized paper sheets that only exist at the silhouette (../paper/flaps.ts outline mode), and
//             a row of paper tabs along each wing's trailing edge.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Paper, Tiles } from '../paper/tileMaterial'

/** Paper tile size — the same paper as the fox (whose skull is about as big as this head). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size. */
const MESH_H = 0.012
/** The body's simplification. Looser than the burro's (0.002, normals 8): the bird stands beside the fox at 0.44 of its
 * built size, so 0.006 here moves it about as far on screen as the burro's 0.002; body 76k → 6.5k triangles. */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.006, weights: { normal: 2 } }
/** The wings': flat blades whose normals barely turn, so they weigh less still (each wing 26k → 1.2k triangles). */
const WING_SIMPLIFY: SimplifySettings = { error: 0.006, weights: { normal: 1.5 } }

// ── shape ───────────────────────────────────────────────────────────────────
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

export const HEAD_C: V3 = [0.3, 0.46, 0]
const HEAD_R: V3 = [0.3, 0.285, 0.275]
const CHEST: V3 = [0.04, 0.06, 0]
const RUMP: V3 = [-0.36, -0.36, 0]
/** bone pivots */
export const NECK: V3 = [0.16, 0.26, 0]
export const TAIL_PIVOT: V3 = [-0.38, -0.36, 0]
/** wing hinge (left; the right one mirrors z) */
export const SHOULDER: V3 = [0.0, 0.27, 0.2]
/** belly direction, perpendicular to the torso axis (drives the torso's PartInfo.a) */
const TORSO_AXIS = norm(sub(RUMP, CHEST))
const BELLY: V3 = norm([-TORSO_AXIS[1], TORSO_AXIS[0], 0])
/** from the head centre toward the chest: the collar ring is cut across this axis */
const DOWN_NECK = norm(sub(CHEST, HEAD_C))

// the needle beak: a lathe from inside the head, forward and a touch down
const BEAK_ROOT: V3 = [0.5, 0.415, 0]
const BEAK_DIR = norm([1, -0.09, 0])
const BEAK_LEN = 1.08
/** [u along the beak, radius] */
const BEAK_R: [number, number][] = [
  [0, 0.075],
  [0.08, 0.06],
  [0.16, 0.046],
  [0.35, 0.033],
  [0.6, 0.023],
  [0.82, 0.014],
  [0.95, 0.007],
  [1, 0.0015],
]
const lerpTable = (tab: [number, number][], t: number) => {
  for (let i = 1; i < tab.length; i++) {
    const [t1, v1] = tab[i]!
    const [t0, v0] = tab[i - 1]!
    if (t <= t1) return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0)
  }
  return tab[tab.length - 1]![1]
}

/** the tail points back and down; its feathers fan out flat around that direction */
const TAIL_DIR = norm([-0.86, -0.5, 0])
/** "up" across the tail (perpendicular to it, in the bird's mid-plane) */
const TAIL_N = norm(cross(TAIL_DIR, [0, 0, 1]))
/**
 * The fan is two flat halves meeting along the tail's direction in a shallow V (each lifted this much from
 * level): from above it's a forked fan, from the side it shows its face, and no feather hangs below the body.
 */
const TAIL_DIHEDRAL = 0.9
/** each half's in-plane direction across the fan, and its normal (pointing up) */
const fanHalf = (side: 1 | -1) => {
  const across = norm(add([0, 0, side * Math.cos(TAIL_DIHEDRAL)], TAIL_N, Math.sin(TAIL_DIHEDRAL)))
  let n = norm(cross(across, TAIL_DIR))
  if (dot(n, TAIL_N) < 0) n = [-n[0], -n[1], -n[2]]
  return { across, n }
}
const FAN_HALVES = [fanHalf(1), fanHalf(-1)]
/**
 * [fan angle, length] of the five feathers: the outer pair is longest, the middle one shortest, so the fan's end
 * steps into a clear V notch.
 */
const FEATHERS: [number, number][] = [
  [-0.78, 0.68],
  [-0.39, 0.54],
  [0, 0.36],
  [0.39, 0.54],
  [0.78, 0.68],
]
/** each feather's end is squarish (rounded corners), with a small notch where it meets the next */
const FEATHER_HALF = 0.24
const fanRadius = (theta: number) => {
  let r = 0
  for (const [a, len] of FEATHERS) {
    const x = (theta - a) / FEATHER_HALF
    if (Math.abs(x) < 1) r = Math.max(r, len * (1 - 0.3 * x ** 4))
  }
  return r
}
const FAN_MAX = 0.78 + FEATHER_HALF
/** the tail blade's half-thickness along its length */
const tailHalf = (rho: number) => Math.max(0.015, 0.025 - 0.015 * rho)
const TAIL_ROOT = add(RUMP, TAIL_DIR, 0.06)
/** violet tips: this deep (model units, ≈2.5–3 tiles) */
const TAIL_TIP = 0.07

/** A point in the fan's own polar coordinates (in the half-fan whose plane it's nearer; theta ≥ 0 across it). */
function tailPolar(p: V3) {
  const q = sub(p, TAIL_ROOT)
  const along = dot(q, TAIL_DIR)
  let best = { rho: 0, theta: 0, off: Infinity }
  let bestScore = Infinity
  for (const h of FAN_HALVES) {
    const across = dot(q, h.across)
    const off = dot(q, h.n)
    const rho = Math.hypot(along, across)
    const theta = Math.atan2(across, along)
    // points past a half's centre line belong to the other half
    const score = Math.abs(off) + (theta < 0 ? rho * Math.sin(Math.min(Math.PI / 2, -theta)) : 0)
    if (score < bestScore) {
      bestScore = score
      best = { rho, theta, off }
    }
  }
  return best
}

/** The tail: one thin paper fan (a polar outline given a thickness, with rounded edges). */
function tailPart(): Part {
  return {
    name: 'tail',
    k: 0.05,
    bc: add(TAIL_ROOT, TAIL_DIR, 0.3),
    br: 0.62,
    dist(x, y, z) {
      const { rho, theta, off } = tailPolar([x, y, z])
      const h = tailHalf(rho)
      const dy = Math.abs(off) - h
      if (dy > 0.05) return dy
      // inside the half-fan's angular range: radial distance to the outline; outside it: distance to the edge ray
      // (or to the root, behind it)
      const ray = (a: number) => (a > Math.PI / 2 ? rho : rho * Math.sin(a))
      const d2 =
        theta < 0
          ? Math.max(ray(-theta), rho - fanRadius(0))
          : theta > FAN_MAX
            ? Math.max(ray(theta - FAN_MAX), rho - fanRadius(FAN_MAX))
            : rho - fanRadius(theta)
      const rr = h * 0.85
      const w0 = d2 + rr
      const w1 = dy + rr
      return Math.min(Math.max(w0, w1), 0) + Math.hypot(Math.max(w0, 0), Math.max(w1, 0)) - rr
    },
    info(x, y, z, out) {
      const { rho, theta } = tailPolar([x, y, z])
      out.t = rho / Math.max(0.01, fanRadius(Math.min(FAN_MAX, Math.max(0, theta))))
      out.a = theta
      out.r = rho
    },
  }
}

/** the wing blade (left, rest pose: spread flat in the xz plane, leading edge forward, span along +z) */
const WING_Y = 0.27
const WING_Z0 = 0.1
const WING_SPAN = 1.2
/** leading edge: bowed forward, then sweeping back hard into the pointed tip */
const leadX = (u: number) => 0.08 + 0.1 * Math.sin(Math.PI * u * 0.85) - 0.58 * Math.max(0, u) ** 2.4
/** chord along the span: stays over two tiles wide until the last ~10%, then closes to the point */
const WING_CHORD: [number, number][] = [
  [0, 0.24],
  [0.25, 0.3],
  [0.5, 0.27],
  [0.72, 0.2],
  [0.9, 0.11],
  [0.96, 0.06],
  [1, 0],
]
/** paper tabs along the trailing edge */
const WING_TABS = 7
/** half-thickness and mid-surface height along the span (the tip curls up a little) */
const wingHalf = (u: number) => 0.022 - 0.008 * u
const wingMidY = (u: number) => WING_Y + 0.05 * u * u

/** The blade's outline in (x, z), counter-clockwise-ish: leading edge root → tip, trailing edge tip → root. */
function wingOutline(): Float64Array {
  const pts: number[] = []
  const zOf = (u: number) => WING_Z0 + WING_SPAN * u
  const nl = 30
  for (let i = 0; i <= nl; i++) {
    const u = i / nl
    pts.push(leadX(u), zOf(u))
  }
  const nt = 84
  for (let i = nt - 1; i >= 0; i--) {
    const u = i / nt
    const e = 1e-3
    const tx = (leadX(u + e) - leadX(u - e)) / (2 * e)
    const tz = WING_SPAN
    const l = Math.hypot(tx, tz)
    // perpendicular on the concave (trailing) side
    const px = -tz / l
    const pz = tx / l
    const c = lerpTable(WING_CHORD, u)
    pts.push(leadX(u) + px * c, zOf(u) + pz * c)
  }
  return new Float64Array(pts)
}

/** iq's polygon SDF in 2D. */
function polygonSdf(v: Float64Array, px: number, pz: number) {
  const n = v.length / 2
  let d = Infinity
  let sgn = 1
  for (let i = 0, j = n - 1; i < n; j = i, i++) {
    const vix = v[i * 2]!
    const viz = v[i * 2 + 1]!
    const ex = v[j * 2]! - vix
    const ez = v[j * 2 + 1]! - viz
    const wx = px - vix
    const wz = pz - viz
    const h = Math.min(1, Math.max(0, (wx * ex + wz * ez) / (ex * ex + ez * ez)))
    const bx = wx - ex * h
    const bz = wz - ez * h
    d = Math.min(d, bx * bx + bz * bz)
    const c1 = pz >= viz
    const c2 = pz < v[j * 2 + 1]!
    const c3 = ex * wz > ez * wx
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) sgn = -sgn
  }
  return sgn * Math.sqrt(d)
}

const WING_OUTLINE = wingOutline()

/** One wing, rest pose; `side` +1 = left (+z). PartInfo.t runs root → tip along the span. */
function wingPart(side: 1 | -1): Part {
  const uOf = (z: number) => Math.min(1, Math.max(0, (z * side - WING_Z0) / WING_SPAN))
  let maxX = -Infinity
  let minX = Infinity
  for (let i = 0; i < WING_OUTLINE.length; i += 2) {
    maxX = Math.max(maxX, WING_OUTLINE[i]!)
    minX = Math.min(minX, WING_OUTLINE[i]!)
  }
  const bc: V3 = [(maxX + minX) / 2, WING_Y + 0.03, (WING_Z0 + WING_SPAN / 2) * side]
  const br = Math.hypot((maxX - minX) / 2, WING_SPAN / 2) + 0.06
  return {
    name: side === 1 ? 'wingL' : 'wingR',
    k: 0,
    bc,
    br,
    dist(x, y, z) {
      const u = uOf(z)
      const h = wingHalf(u)
      const dy = Math.abs(y - wingMidY(u)) - h
      // far above or below the blade: the slab distance is a fine lower bound
      if (dy > 0.05) return dy
      const d2 = polygonSdf(WING_OUTLINE, x, z * side)
      // a slab with rounded edges
      const rho = h * 0.85
      const w0 = d2 + rho
      const w1 = dy + rho
      return Math.min(Math.max(w0, w1), 0) + Math.hypot(Math.max(w0, 0), Math.max(w1, 0)) - rho
    },
    info(_x, _y, z, out) {
      out.t = uOf(z)
      out.a = 0
      out.r = 0
    },
  }
}

function bodyParts(): Part[] {
  const parts: Part[] = []
  parts.push(tube('torso', [CHEST, RUMP], [0.37, 0.19], 0, BELLY))
  parts.push(ellipsoid('head', HEAD_C, HEAD_R, 0.17))
  // a full chin/throat under the beak, where the gorget sits
  parts.push(ellipsoid('throat', [0.38, 0.29, 0], [0.2, 0.15, 0.2], 0.1))
  parts.push(tube('beakRoot', [BEAK_ROOT, add(BEAK_ROOT, BEAK_DIR, 0.16)], [0.075, 0.046], 0.07))
  parts.push(tailPart())
  return parts
}

/**
 * Tiny tucked feet: short toes poking out under the rear of the belly, pointing down and back
 * (placed on the finished body surface).
 */
function feetParts(f: Field): Part[] {
  const c = add(CHEST, sub(RUMP, CHEST), 0.8)
  const toward = norm([-0.9, -0.6, 0])
  return [1, -1].map((side) => {
    const { p, n } = hitSurface(f, add(c, [0, 0, 0.06 * side]), add(BELLY, [0, 0, 0.1 * side]))
    return tube(side === 1 ? 'footL' : 'footR', [add(p, n, -0.03), add(p, toward, 0.05)], [0.03, 0.021], 0.025)
  })
}

/** The beak as a paint-only part (it's meshed as a lathe). */
function beakPart(): Part {
  const n = 8
  const pts: V3[] = []
  const radii: number[] = []
  for (let i = 0; i <= n; i++) {
    const u = i / n
    pts.push(add(BEAK_ROOT, BEAK_DIR, u * BEAK_LEN))
    radii.push(Math.max(0.01, lerpTable(BEAK_R, u)))
  }
  return tube('beak', pts, radii, 0)
}

/** the beak's "up" across it (perpendicular to BEAK_DIR, in the bird's mid-plane) */
const BEAK_UP = norm(cross([0, 0, 1], BEAK_DIR))
/**
 * The two mandibles: each a half-round loft along the beak, an ellipse `ry` tall and `rz` wide (× the beak's radius
 * there) whose centre sits `off` above (upper) or below (lower) the beak's axis. Together they're the round needle
 * beak, overlapping a little across the axis (so shut, no gap shows between them); the lower one swings down from
 * JAW_HINGE, and the gape opens as a V from the root.
 */
const MANDIBLE = { off: 0.42, ry: 0.6, rz: 0.96 }
/** the jaw's hinge: on the beak's axis, where it leaves the face (the lower mandible behind it is buried in the head) */
export const JAW_HINGE: V3 = add(BEAK_ROOT, BEAK_DIR, 0.12)
/** the beak's direction's angle (rad, about z) */
export const BEAK_ANGLE = Math.atan2(BEAK_DIR[1], BEAK_DIR[0])
export { BEAK_LEN }

function mandibleGeometry(side: 1 | -1): THREE.BufferGeometry {
  const rings = 40
  const seg = 18
  const pos: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= rings; i++) {
    const u = i / rings
    const r = lerpTable(BEAK_R, u)
    const c = add(add(BEAK_ROOT, BEAK_DIR, u * BEAK_LEN), BEAK_UP, side * MANDIBLE.off * r)
    for (let j = 0; j < seg; j++) {
      const th = (j / seg) * Math.PI * 2
      const p = add(add(c, BEAK_UP, Math.sin(th) * MANDIBLE.ry * r), [0, 0, 1], Math.cos(th) * MANDIBLE.rz * r)
      pos.push(...p)
    }
  }
  // the tip's point and the root's cap (inside the head)
  const tip = pos.length / 3
  pos.push(...add(BEAK_ROOT, BEAK_DIR, BEAK_LEN * 1.004))
  const root = pos.length / 3
  pos.push(...add(BEAK_ROOT, BEAK_UP, side * MANDIBLE.off * BEAK_R[0]![1]))
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * seg + j
      const b = i * seg + ((j + 1) % seg)
      const c = a + seg
      const d = b + seg
      idx.push(a, b, d, a, d, c)
    }
  for (let j = 0; j < seg; j++) {
    idx.push(rings * seg + j, rings * seg + ((j + 1) % seg), tip)
    idx.push(root, (j + 1) % seg, j)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['emerald', 'teal', 'back', 'crown', 'gorget', 'yellow', 'cream', 'violet', 'beak', 'foot'] as const
export type Region = (typeof REGIONS)[number]
export const PALETTE: Record<Region, Rgb> = {
  emerald: [0x1f, 0xb5, 0x8a],
  teal: [0x1f, 0xb5, 0xa8],
  // the back and crown: emerald, ~28% darker
  back: [0x16, 0x82, 0x63],
  // the crown and nape catch the key light from above, so they're cut darker still to read like the back
  crown: [0x12, 0x6a, 0x51],
  gorget: [0xe4, 0x00, 0x7c],
  yellow: [0xf7, 0xc5, 0x1e],
  cream: [0xfb, 0xf1, 0xd8],
  violet: [0x7a, 0x2b, 0xd6],
  beak: [0x2c, 0x1d, 0x26],
  foot: [0x3b, 0x26, 0x30],
}
export const BIRD_PAPER = (tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTE[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})

const bands = (t: number, stops: [number, Region][]): Region => {
  for (const [hi, r] of stops) if (t < hi) return r
  return stops[stops.length - 1]![1]
}

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/**
 * Band layout. `jit` is ±half a tile (model units) per region cell, so every boundary steps.
 * Head, throat and torso are painted as one continuous piece by position; limbs by their own t.
 */
function regionOf(name: string, info: PartInfo, jit: number, p: V3, torso: Part): Region {
  // the beak's dark paper starts where it leaves the face (a neat one-tile collar at its base); the face's own
  // colours run right up to it
  if ((name === 'beak' || name === 'beakRoot') && dot(sub(p, BEAK_ROOT), BEAK_DIR) + jit * 0.3 > 0.135) return 'beak'
  if (name.startsWith('foot')) return 'foot'
  if (name === 'tail') {
    // a violet band of whole tiles along the feather ends; yellow at the root, then emerald, then teal
    const { rho, theta } = tailPolar(p)
    if (fanRadius(Math.min(FAN_MAX, Math.max(0, theta))) - rho + jit < TAIL_TIP) return 'violet'
    return rho + jit < 0.07 ? 'yellow' : rho + jit < 0.24 ? 'emerald' : 'teal'
  }
  if (name === 'wingL' || name === 'wingR')
    return bands(info.t + jit / 1.2, [
      [0.12, 'back'],
      [0.4, 'emerald'],
      [0.47, 'yellow'],
      [0.86, 'teal'],
      [2, 'back'],
    ])
  // head / throat / torso: rings across the neck axis, then the torso's own bands
  const rel = sub(p, HEAD_C)
  const s = dot(rel, DOWN_NECK) + jit
  const x = rel[0] + jit
  const y = rel[1] + jit
  if (s < 0.32) {
    // the gorget: everything under a line from the beak's chin back to below the eye
    if (y < -0.07 + (x - 0.2) * 0.22 && x > -0.2) return 'gorget'
    // a darker crown and nape over the top and back of the head, running into the back
    if ((y > 0.06 - x * 0.4 && x < 0.12) || x < -0.1) return 'crown'
    return 'emerald'
  }
  if (s < 0.4) return 'yellow'
  const ti: PartInfo = { t: 0, a: 0, r: 0 }
  torso.info(...p, ti)
  const t = ti.t + jit / 0.6
  if (t > 0.9) return 'emerald'
  if (t > 0.8) return 'yellow'
  const a = Math.abs(ti.a) + jit * 3
  if (a < 1.05) return 'cream'
  if (a > 1.95) return 'back'
  return 'teal'
}

function paint(parts: Part[], torso: Part, min: V3, dims: V3): Tiles {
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
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(part.name, info, jit, p, torso))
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
/** [root, head, tail] weights for a rest-pose point (the jaw takes only the lower mandible, see addSkin). */
export function skinWeights(p: V3): [number, number, number] {
  const up = norm(sub(HEAD_C, NECK))
  const h = smooth(-0.1, 0.08, dot(sub(p, NECK), up))
  const t = smooth(-0.02, 0.1, dot(sub(p, TAIL_PIVOT), TAIL_DIR))
  const tail = Math.min(t, 1 - h)
  return [Math.max(0, 1 - h - tail), h, tail]
}

/** Skins to [root, head, tail, jaw]: vertices from `jawFrom` on (the lower mandible) ride the jaw alone. */
function addSkin(geo: THREE.BufferGeometry, jawFrom: number) {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const idx = new Uint16Array(pos.count * 4)
  const w = new Float32Array(pos.count * 4)
  for (let i = 0; i < pos.count; i++) {
    const s = i >= jawFrom ? [0, 0, 0] : skinWeights([pos.getX(i), pos.getY(i), pos.getZ(i)])
    idx.set([0, 1, 2, 3], i * 4)
    w.set([s[0]!, s[1]!, s[2]!, i >= jawFrom ? 1 : 0], i * 4)
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4))
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4))
}

// ── face ────────────────────────────────────────────────────────────────────
/** how deep the eye sits in its socket (the rim stays proud of the surface) */
const EYE_SINK = 0.03
/** the crater's sphere centre sits this far out from the surface (× eye scale) */
const SOCKET_OUT = 0.035

function eyesOn(f: Field, scale: number) {
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    // forward on the head, about 50° off the beak line, and a little high
    const { p, n } = hitSurface(f, add(HEAD_C, [0.04, 0.04, 0]), [0.62, 0.2, 0.74 * side])
    return { p: add(p, n, -EYE_SINK * scale), n, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * scale), r: 0.078 * scale }))
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      let d = base(x, y, z)
      for (const s of sockets) d = -smin(-d, Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) - s.r, 0.02)
      return d
    }
  return { eyes, carve }
}

// ── flaps ───────────────────────────────────────────────────────────────────
const tint = (rgb: Rgb, k: number): Rgb => [rgb[0] * k, rgb[1] * k, rgb[2] * k]

/** the share of the stage's flap density the body keeps: the bird is sampled over its big built surface, so at full
 * density it grew ~2100 flaps (8 triangles each) to the burro's ~220 */
const FLAP_KEEP = 0.5

/**
 * Silhouette flaps over the body, tail included, grouped by the bone they ride on (0 root, 1 head, 2 tail).
 * None on the beak or feet, nor around the wing roots; on the crown they're smaller and flatter so the head's
 * outline stays smooth; the cream belly and gorget lie neater (half the jitter).
 */
function bodyFlaps(body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, avoid: { p: V3; r: number }[]): Flap[][] {
  const toward = norm([-1, -0.45, 0])
  const keepOff = [...avoid, { p: SHOULDER, r: 0.26 }, { p: [SHOULDER[0], SHOULDER[1], -SHOULDER[2]] as V3, r: 0.26 }]
  const flaps = outlineFlaps(
    body,
    { ...s, density: s.density * FLAP_KEEP },
    (p) => {
      if (keepOff.some((a) => Math.hypot(p[0] - a.p[0], p[1] - a.p[1], p[2] - a.p[2]) < a.r)) return null
      const r = regionAt(tiles, p)
      return r === 'beak' || r === 'foot' ? null : PALETTE[r]
    },
    (p) => (skinWeights(p)[2] > 0.5 ? TAIL_DIR : toward),
    11,
    (p) => {
      const r = regionAt(tiles, p)
      return r === 'cream' || r === 'gorget' ? 0.5 : 1
    },
  )
  const out: Flap[][] = [[], [], []]
  for (const f of flaps) {
    if (f.n[1] > 0.55) {
      // the crown: small and nearly flat
      f.scale *= 0.6
      f.lift *= 0.5
    }
    const w = skinWeights(f.p)
    out[w[1] > 0.5 ? 1 : w[2] > 0.5 ? 2 : 0]!.push(f)
  }
  return out
}

/** A row of paper tabs hanging off the wing's trailing edge (rest pose, in the wing's own coordinates). */
function wingTabs(side: 1 | -1, tiles: Tiles): Flap[] {
  const out: Flap[] = []
  for (let i = 0; i < WING_TABS; i++) {
    const u = 0.13 + (0.75 * i) / (WING_TABS - 1)
    const e = 1e-3
    const tx = (leadX(u + e) - leadX(u - e)) / (2 * e)
    const l = Math.hypot(tx, WING_SPAN)
    const perp: [number, number] = [-WING_SPAN / l, tx / l]
    const tang: [number, number] = [tx / l, WING_SPAN / l]
    const c = lerpTable(WING_CHORD, u)
    const z = WING_Z0 + WING_SPAN * u
    const at = (k: number): V3 => [leadX(u) + perp[0] * k, wingMidY(u), (z + perp[1] * k) * side]
    const root = at(c - 0.025)
    root[1] += wingHalf(u) * 0.8
    const region = regionAt(tiles, at(c * 0.8))
    // pointing off the edge, swept a little toward the tip
    const dir = norm([perp[0] + tang[0] * 0.3, 0, (perp[1] + tang[1] * 0.3) * side])
    out.push({
      p: root,
      n: [0, 1, 0],
      dir,
      lift: 0.14,
      color: tint(PALETTE[region], i % 2 ? 0.9 : 1.02),
      scale: 1 - 0.25 * (i / (WING_TABS - 1)),
    })
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Bird {
  /** head, throat, torso, tail, feet and beak: skinned to [root, head, tail, jaw] */
  body: THREE.BufferGeometry
  /** rest-pose wings (left, right), hinged at ±SHOULDER */
  wings: [THREE.BufferGeometry, THREE.BufferGeometry]
  tiles: Tiles
  eyes: EyeSpec[]
  /** silhouette flaps per bone [root, head, tail] */
  flaps: Flap[][]
  /** paper tabs along each wing's trailing edge (left, right) */
  tabs: [Flap[], Flap[]]
}

function bounds(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  return { min, max }
}

function wingBounds(side: 1 | -1): { min: V3; max: V3 } {
  let minX = Infinity
  let maxX = -Infinity
  for (let i = 0; i < WING_OUTLINE.length; i += 2) {
    minX = Math.min(minX, WING_OUTLINE[i]!)
    maxX = Math.max(maxX, WING_OUTLINE[i]!)
  }
  const z0 = WING_Z0 - 0.04
  const z1 = WING_Z0 + WING_SPAN + 0.04
  return {
    min: [minX - 0.04, WING_Y - 0.05, side === 1 ? z0 : -z1],
    max: [maxX + 0.04, WING_Y + 0.11, side === 1 ? z1 : -z0],
  }
}

/** `simplify`: null keeps the mesher's full grid (for comparison, ?mesh=full). */
export function buildBird(eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Bird {
  const core = bodyParts()
  const torso = core[0]!
  const feet = feetParts(fieldOf(core))
  const parts = [...core, ...feet]
  const plain = fieldOf(parts)
  const { eyes, carve } = eyesOn(plain, eyeScale)
  const b = bounds(parts, 0.05)
  const mesh = surfaceNets(carve(plain), b.min, b.max, MESH_H)
  const upper = mandibleGeometry(1)
  const lower = mandibleGeometry(-1)
  const body = mergeGeometries([simplify ? simplifyMesh(mesh, simplify) : mesh, upper, lower])
  addSkin(body, body.attributes.position!.count - lower.attributes.position!.count)
  const wl = wingPart(1)
  const wr = wingPart(-1)
  const wings = ([wl, wr] as const).map((w, i) => {
    const wb = wingBounds(i === 0 ? 1 : -1)
    const wing = surfaceNets(fieldOf([w]), wb.min, wb.max, MESH_H * 0.6)
    return simplify ? simplifyMesh(wing, WING_SIMPLIFY) : wing
  }) as [THREE.BufferGeometry, THREE.BufferGeometry]
  const all = [...parts, beakPart(), wl, wr]
  const pb = bounds(parts, 0.06)
  for (const side of [1, -1] as const) {
    const wb = wingBounds(side)
    for (let i = 0; i < 3; i++) {
      pb.min[i] = Math.min(pb.min[i]!, wb.min[i]!)
      pb.max[i] = Math.max(pb.max[i]!, wb.max[i]!)
    }
  }
  pb.max[0] = Math.max(pb.max[0]!, BEAK_ROOT[0] + BEAK_LEN + 0.06)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((pb.max[i]! - pb.min[i]!) / VOX) + 1) as V3
  const tiles = paint(all, torso, pb.min, dims)
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), { p: BEAK_ROOT, r: 0.11 }]
  // on the full mesh, so they sit the same with or without simplification
  const flaps = bodyFlaps(mesh, tiles, flapSettings, avoid)
  return { body, wings, tiles, eyes, flaps, tabs: [wingTabs(1, tiles), wingTabs(-1, tiles)] }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface BirdPose {
  /** whole-bird bob (model units), pitch (rad, + = nose up) and bank (rad, + = rolls toward its right) */
  bob: number
  pitch: number
  roll?: number
  /** head turn: yaw + = toward the bird's left, pitch + = up */
  headYaw: number
  headPitch: number
  /** tail flick (rad, + = down, − = cocked up) */
  tail: number
  /** wing stroke: sweep (+ = forward), elevation (+ = raised), twist about the wing's long axis */
  sweep: number
  elev: number
  twist: number
  /** the whole bird darting forward (model units, + = toward the beak), the beak's gape (rad, + = open) and the tongue
   * (0 = hidden; 1 = its tip at the beak's tip, more = out past it by TONGUE_OUT per unit) */
  reach?: number
  jaw?: number
  tongue?: number
}

/** A fixed, pleasing mid-stroke pose: wings raised and spread. */
export const FROZEN: BirdPose = { bob: 0, pitch: 0, headYaw: 0.1, headPitch: 0.04, tail: -0.28, sweep: -0.1, elev: 0.4, twist: -0.4 }

const BEAT_HZ = 9

/** Piecewise darting target: the head snaps to a new direction every so often and holds. */
const DARTS: [number, number][] = [
  [0, 0],
  [0.35, 0.05],
  [0.1, -0.06],
  [-0.3, 0.02],
  [-0.05, 0.08],
  [0.25, -0.03],
]

export function darting(t: number, amount = 1): [number, number] {
  const [yaw, pitch] = DARTS[Math.floor(t / 0.85) % DARTS.length]!
  return [yaw * amount, pitch * amount]
}

/** How much of each hover motion (1 = as designed, 0 = still), and the wingbeat rate (Hz). */
export interface HoverAmount {
  wings: number
  beat: number
  bob: number
  tail: number
}

export const HOVER: HoverAmount = { wings: 1, beat: BEAT_HZ, bob: 1, tail: 1 }

/** Everything but the head (which is damped toward `darting` by the caller). */
export function hoverPose(t: number, a: HoverAmount = HOVER): Omit<BirdPose, 'headYaw' | 'headPitch'> {
  const w = 2 * Math.PI * a.beat * t
  // tail: a quick flick every 1.9 s plus a small shiver with the wingbeat
  const ph = (t % 1.9) / 1.9
  const flick = Math.exp(-(((ph - 0.12) / 0.05) ** 2)) - 0.5 * Math.exp(-(((ph - 0.22) / 0.06) ** 2))
  return {
    bob: a.bob * (0.035 * Math.sin(2 * Math.PI * 1.4 * t) + 0.015 * Math.sin(2 * Math.PI * 0.55 * t)),
    pitch: a.bob * 0.035 * Math.sin(2 * Math.PI * 1.4 * t + 0.8),
    tail: -0.28 + a.tail * (0.04 * Math.sin(w) + 0.22 * flick),
    // figure eight: sweep at the beat, elevation at twice the beat, twist flipping at each stroke end
    sweep: -0.1 + a.wings * 0.8 * Math.sin(w),
    elev: 0.42 + a.wings * 0.3 * Math.sin(2 * w + Math.PI / 2),
    twist: a.wings * 0.75 * Math.cos(w),
  }
}

/**
 * Forward flight, on the spot: the body levels out and noses down a touch, the stroke turns more up-and-down
 * (less sweep, more lift) and a little faster, the tail trails straight back, and the bird banks gently side to side.
 */
export function flyPose(t: number, a: HoverAmount = HOVER): Omit<BirdPose, 'headYaw' | 'headPitch'> {
  const w = 2 * Math.PI * a.beat * 1.15 * t
  return {
    bob: a.bob * 0.02 * Math.sin(2 * Math.PI * 0.9 * t),
    pitch: -0.14 + a.bob * 0.03 * Math.sin(2 * Math.PI * 0.9 * t + 1.2),
    roll: a.bob * 0.12 * Math.sin(2 * Math.PI * 0.45 * t),
    tail: -0.06 + a.tail * 0.05 * Math.sin(w * 0.5),
    sweep: -0.3 + a.wings * 0.4 * Math.sin(w),
    elev: 0.3 + a.wings * 0.55 * Math.sin(w + Math.PI / 2),
    twist: a.wings * 0.5 * Math.cos(w),
  }
}

/**
 * Perched: wings folded back along the body, a slow breath, and every so often the tail flicks and the wings
 * shuffle (a small half-open twitch before settling).
 */
export function perchPose(t: number, a: HoverAmount = HOVER): Omit<BirdPose, 'headYaw' | 'headPitch'> {
  const ph = (t % 3.3) / 3.3
  const flick = Math.exp(-(((ph - 0.3) / 0.04) ** 2)) - 0.4 * Math.exp(-(((ph - 0.38) / 0.05) ** 2))
  const pw = (t % 5.2) / 5.2
  const shuffle = a.wings * Math.exp(-(((pw - 0.6) / 0.03) ** 2))
  return {
    bob: a.bob * 0.006 * Math.sin(2 * Math.PI * 0.7 * t),
    pitch: 0.08 + a.bob * 0.015 * Math.sin(2 * Math.PI * 0.7 * t + 0.6),
    tail: -0.1 + a.tail * 0.3 * flick,
    sweep: -1.25 + 0.3 * shuffle,
    elev: -0.05 + 0.35 * shuffle,
    twist: 0.35,
  }
}

/** One visit to the flower (s): see eatPose. */
export const SIP = 6.4
/** the flower's mouth, in the bird's rest space: the beak's tip is at it with `reach` = 0, and the sip pushes the beak
 * SIP_IN into it (the corolla is FLOWER_TUBE long) */
export const FLOWER_MOUTH: V3 = add(BEAK_ROOT, BEAK_DIR, BEAK_LEN + 0.03)
export const FLOWER_TUBE = 0.5
const SIP_IN = 0.3
const BACK_OFF = -0.32
/** how far the tongue reaches past the beak's tip, per unit of `tongue` over 1 */
export const TONGUE_OUT = 0.2

/**
 * Feeding at a paper flower, hovering the whole time (the wings keep their figure eight): the bird hangs back off the
 * flower, darts in until the beak is deep in the corolla (0.9–1.35 s), sips there with little pumping pushes while the
 * gape parts a crack and the tongue laps inside (to 3.3 s), backs out, then opens the beak and licks it clean: three
 * quick flicks of the tongue out past the tip (3.9–5.5 s), and shuts it. The head stays on the flower (no darting).
 */
export function eatPose(t: number, a: HoverAmount = HOVER): BirdPose {
  const u = t % SIP
  const hover = hoverPose(u, { ...a, bob: a.bob * 0.35 })
  const inAt = smooth(0.9, 1.35, u) * (1 - smooth(3.3, 3.8, u))
  // pumping while in: pushes of a few cm, three a second
  const sipping = smooth(1.35, 1.6, u) * (1 - smooth(3.1, 3.3, u))
  const pump = sipping * 0.035 * (0.5 - 0.5 * Math.cos(2 * Math.PI * 3 * (u - 1.35)))
  const reach = BACK_OFF + (SIP_IN - BACK_OFF) * inAt - pump
  // the lick: the beak opens, then three flicks of the tongue
  const open = smooth(3.8, 4.05, u) * (1 - smooth(5.45, 5.75, u))
  const lick = (u - 4.05) / 1.35
  const flick = lick > 0 && lick < 1 ? Math.sin(Math.PI * ((lick * 3) % 1)) : 0
  // each flick draws the head back a touch, as if tasting
  const nod = open * 0.04 * flick
  return {
    ...hover,
    // settling level while it sips, so the beak goes straight in
    pitch: hover.pitch * (1 - inAt),
    bob: hover.bob * (1 - 0.8 * inAt),
    headYaw: 0,
    headPitch: 0.02 * open + nod,
    reach,
    jaw: 0.035 * sipping + 0.15 * open,
    // lapping inside the flower (hidden in the corolla), then out past the tip on each flick
    tongue: sipping * (1 + 0.3 * Math.max(0, Math.sin(2 * Math.PI * 6 * u))) + open * (0.5 + 1.2 * flick),
  }
}

const _q = new THREE.Quaternion()
const _e = new THREE.Euler()

/** Wing hinge rotation for a pose; side +1 = left (+z). */
export function wingQuaternion(pose: BirdPose, side: 1 | -1, out: THREE.Quaternion) {
  // twist about the wing's long axis (z), then raise (about x), then sweep (about y)
  out.setFromAxisAngle(new THREE.Vector3(0, 1, 0), pose.sweep * side)
  out.multiply(_q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -pose.elev * side))
  out.multiply(_q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), pose.twist))
  return out
}

export function headEuler(pose: BirdPose) {
  return _e.set(0, -pose.headYaw, pose.headPitch, 'YZX')
}
