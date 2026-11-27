// PROTOTYPE — el rinoceronte, the piñata rhino, built procedurally once, standing, then posed by bones. The user's
// pick of the builder loop, 'Rinoceronte blanco' in the 'Piedra' colours:
//   the white rhino: a nuchal hump over the shoulders, a dip mid-back, a round rump, a deep barrel on short columns,
//   the long head carried low on a short thick neck, the wide square lip, two horns in line (the front one long,
//   curving up and a little forward), tube ears; folds round the neck and behind the shoulder.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): barrel, chest, hump, rump and belly masses, a short neck,
//             the head's parts in a pitched head frame (cranium, crown, face, cheeks, the horns' boss, the square
//             muzzle with an upper-lip bead, the jaw and chin), the horns (tubes whose stems blend into the nose), tube
//             ears with cups, the tail with a tassel, four columns (unioned with each other with a tiny blend) on round
//             feet cut flat with three toenails each. The plates are the body thickened inside a slab, cut at the rim
//             by a plane that leans back over a groove carved behind it (the tortuga's undercut). Eye sockets, comma
//             nostrils and the mouth (a slit right through the muzzle in front of the corners; the jaw's rest pose
//             presses the lips shut) are carved in.
//             Rinoceronte space: +x forward (the horns), +y up (the ground is y = 0), +z its left; world units (the fox's).
//   regions — a 3D grid of regions painted per part (body, a light underside and ear cups, three band colours, the
//             papered ivory horns, the bare toenails): collar bands on the neck folds over every part they cross, rim
//             bands on the plates' rims, cuffs above the toenails, rings near the horn's tip.
//   skin    — 16 bones (root, neck, head, jaw, both ears, two tail bones, an upper and a lower bone per leg); softmax
//             weights over part groups, the nearest leg only, the jaw taking the head under the slit.
//   flaps   — sparse tile-sized paper flaps at the silhouette only: the back line and rump, the ears' rims, the tassel.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (a bigger animal gets more tiles, never bigger ones). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size: the burro's 0.011 at the rhino's size (between the vaca's 0.0165 and the elefante's 0.018). */
const MESH_H = 0.016
/** The body's simplification: about half a mesher cell, the normals weighed 3, the ink 3; only the lips' rim pinned. */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.009, weights: { normal: 3, ink: 3, shade: 3 } }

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
/** a with its component along unit n removed */
const tangent = (a: V3, n: V3) => sub(a, mul(n, dot(a, n)))
const dist3 = (x: number, y: number, z: number, c: V3) => Math.hypot(x - c[0], y - c[1], z - c[2])
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** smooth max (a carve) */
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)
const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}
const lerpTable = (tab: [number, number][], t: number) => {
  for (let i = 1; i < tab.length; i++) {
    const [t1, v1] = tab[i]!
    const [t0, v0] = tab[i - 1]!
    if (t <= t1) return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0)
  }
  return tab[tab.length - 1]![1]
}
/** distance from p to segment ab */
function segDist(p: V3, a: V3, b: V3): number {
  const ab = sub(b, a)
  const t = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
  return len(sub(p, add(a, ab, t)))
}

/** A superellipsoid in its own frame (`axes`): ((|x/rx|ⁿ + |y/ry|ⁿ)^(m/n) + |z/rz|ᵐ = 1). n squares the side profile
 * (x, y), m the section across (z). The distance is the first-order estimate (the level's value over its gradient). */
function superPart(name: string, c: V3, r: V3, n: number, m: number, k: number, axes: [V3, V3, V3]): Part {
  const [ex, ey, ez] = axes
  return {
    name,
    k,
    bc: c,
    br: Math.hypot(...r),
    dist(x, y, z) {
      const d: V3 = [x - c[0], y - c[1], z - c[2]]
      const q = [Math.abs(dot(d, ex) / r[0]), Math.abs(dot(d, ey) / r[1]), Math.abs(dot(d, ez) / r[2])] as V3
      const A = q[0] ** n + q[1] ** n
      const F = (A ** (m / n) + q[2] ** m) ** (1 / m)
      if (F < 1e-9 || A < 1e-12) return (F - 1) * Math.min(...r)
      const a = F ** (1 - m) * A ** (m / n - 1)
      const g = Math.hypot((a * q[0] ** (n - 1)) / r[0], (a * q[1] ** (n - 1)) / r[1], (F ** (1 - m) * q[2] ** (m - 1)) / r[2])
      return (F - 1) / g
    },
    info(x, y, z, out) {
      out.t = (dot([x - c[0], y - c[1], z - c[2]], ex) / r[0] + 1) / 2
      out.a = 0
      out.r = 0
    },
  }
}

// ── the shape ──────────────────────────────────────────────────────────────
/** [x, y, radius] */
type N3 = [number, number, number]
interface Mass {
  name: string
  c: V3
  r: V3
  k: number
}
/**
 * A plate of skin (a fold, a shield): the body thickened by `t` inside a slab that starts at the rim's plane (through
 * `o`, `n` pointing into the plate) and runs `len` along n, between heights `bottom` and `top`. The rim's face leans
 * back over the skin behind it by `lean` per unit of thickness (an overhang), over a groove carved there, so the lip
 * casts a real undercut (the tortuga's shell rim). The far edge and the top and bottom fade in over `soft`.
 * `kind`: 'neck' folds are rings round the neck (painted as the collar); 'shield' plates carry the rim bands.
 */
interface Plate {
  kind: 'neck' | 'shield'
  o: V3
  n: V3
  t: number
  lean: number
  len: number
  top: number
  bottom: number
  soft: number
}
interface EarShape {
  /** the root on the crown (head-local, the left one), its direction (world, the left one) and length (head units) */
  base: V3
  dir: V3
  len: number
  /** [along 0…1, radius (head units)] */
  radii: [number, number][]
  /** thickness front to back over the width, and the cup's narrowing and depth */
  flat: number
  cup: { r: number; depth: number }
}
interface Horn {
  /** the root (head-local, on the nose's midline) and the spine as offsets from it [dx, dy, r] (head units, world
   * directions: dx forward, dy up) */
  root: V3
  pts: N3[]
}
interface Shape {
  masses: Mass[]
  /** the light underside, seen from the side: a half-ellipse (world x, y centre at the belly's bottom, radii) */
  under: { c: [number, number]; r: [number, number] }
  neck: N3[]
  /** the head's centre (world), its size (× the head-local numbers) and pitch (rad, − = nose down) */
  head: V3
  headK: number
  pitch: number
  /** head parts (head-local) */
  cranium: { c: V3; r: V3 }
  crown: { c: V3; r: V3 }
  face: { a: N3; b: N3; squeeze: number }
  cheek: { c: V3; r: V3 }
  muzzle: { c: V3; r: V3; n: number }
  jaw: { a: N3; b: N3 }
  chin: { c: V3; r: V3 }
  horns: Horn[]
  ear: EarShape
  /** the eye's ray (head-local) and its size */
  eye: { from: V3; dir: V3; scale: number }
  /** the mouth's slit (head-local): its mid-surface at `y` at x0, rising `rise` per unit back to the corners at `back` */
  mouth: { y: number; x0: number; rise: number; back: number; front: number }
  /** the nostrils' ray (head-local) */
  nostril: { from: V3; dir: V3 }
  foreX: number
  hindX: number
  foreZ: number
  hindZ: number
  fore: N3[]
  hind: N3[]
  /** the foot's radius and height; the upper arm / thigh masses (offset from the leg's top, radii) */
  foot: [number, number]
  arm: { at: V3; r: V3 }
  thigh: { at: V3; r: V3 }
  tail: N3[]
  tassel: V3
  plates: Plate[]
  /** the graze's tuft top (world) */
  tuft: number
}

/** The white rhino, from white-side.jpg: withers (the hump) 1.54, back dip 1.46, rump 1.5, belly 0.40 (0.26 of the
 * withers), chest to rump 2.24 (1.45×), the head ~0.94 long (0.42 of the body) carried low (the lip ~0.5 up), the
 * front horn ~0.56 (tip ≈ 1.4), the back one a third of it; nose to tail ≈ 3.2. */
const SHAPE: Shape = {
  masses: [
    { name: 'barrel', c: [-0.08, 0.97, 0], r: [0.92, 0.47, 0.5], k: 0 },
    { name: 'chest', c: [0.7, 0.92, 0], r: [0.4, 0.46, 0.44], k: 0.22 },
    // the nuchal hump just behind the head, over the shoulders: the highest point
    { name: 'hump', c: [0.58, 1.31, 0], r: [0.36, 0.27, 0.3], k: 0.2 },
    { name: 'rump', c: [-0.7, 1.04, 0], r: [0.46, 0.45, 0.47], k: 0.22 },
    // the deep barrel's belly, hanging low between the legs
    { name: 'belly', c: [-0.1, 0.74, 0], r: [0.72, 0.34, 0.54], k: 0.22 },
  ],
  under: { c: [-0.1, 0.4], r: [0.66, 0.2] },
  neck: [
    [0.8, 1.12, 0.42],
    [1.22, 1.06, 0.32],
  ],
  head: [1.56, 0.97, 0],
  headK: 1.08,
  pitch: -0.6,
  cranium: { c: [-0.18, 0.04, 0], r: [0.28, 0.25, 0.21] },
  crown: { c: [-0.32, 0.14, 0], r: [0.13, 0.12, 0.17] },
  face: { a: [-0.05, 0.03, 0.2], b: [0.34, 0.0, 0.155], squeeze: 0.8 },
  cheek: { c: [-0.1, -0.1, 0.1], r: [0.2, 0.14, 0.11] },
  muzzle: { c: [0.43, -0.06, 0], r: [0.13, 0.14, 0.2], n: 4 },
  jaw: { a: [-0.12, -0.15, 0.13], b: [0.42, -0.17, 0.095] },
  chin: { c: [0.44, -0.2, 0], r: [0.09, 0.055, 0.16] },
  horns: [
    {
      root: [0.36, 0.1, 0],
      pts: [
        [0, 0, 0.105],
        [0.07, 0.13, 0.088],
        [0.12, 0.27, 0.064],
        [0.14, 0.4, 0.04],
        [0.13, 0.5, 0.018],
      ],
    },
    {
      root: [0.1, 0.15, 0],
      pts: [
        [0, 0, 0.075],
        [0.03, 0.08, 0.055],
        [0.045, 0.15, 0.032],
        [0.05, 0.185, 0.016],
      ],
    },
  ],
  ear: {
    base: [-0.3, 0.2, 0.12],
    dir: [-0.15, 1, 0.4],
    len: 0.26,
    radii: [
      [0, 0.045],
      [0.2, 0.058],
      [0.5, 0.064],
      [0.78, 0.055],
      [0.93, 0.035],
      [1, 0.016],
    ],
    flat: 0.68,
    cup: { r: 0.62, depth: 0.65 },
  },
  eye: { from: [0.03, 0.05, 0], dir: [0.35, 0.12, 1], scale: 0.74 },
  mouth: { y: -0.135, x0: 0.5, rise: 0.06, back: 0.3, front: 0.7 },
  nostril: { from: [0.42, 0.02, 0], dir: [0.5, 0.08, 0.86] },
  foreX: 0.6,
  hindX: -0.72,
  foreZ: 0.3,
  hindZ: 0.29,
  fore: [
    [0, 0.88, 0.2],
    [0.02, 0.42, 0.16],
    [0.03, 0.1, 0.155],
  ],
  hind: [
    [0, 0.95, 0.22],
    [-0.07, 0.42, 0.15],
    [-0.01, 0.1, 0.15],
  ],
  foot: [0.17, 0.075],
  arm: { at: [0, -0.12, 0.03], r: [0.25, 0.33, 0.17] },
  thigh: { at: [0.02, -0.15, 0.04], r: [0.3, 0.4, 0.19] },
  tail: [
    [-1.13, 1.33, 0.045],
    [-1.2, 1.05, 0.03],
    [-1.21, 0.6, 0.022],
  ],
  tassel: [0.035, 0.075, 0.035],
  plates: [
    // two folds round the neck, rims toward the body
    { kind: 'neck', o: [0.98, 1.1, 0], n: norm([1, -0.12, 0]), t: 0.02, lean: 1.2, len: 0.07, top: 9, bottom: -9, soft: 0.03 },
    { kind: 'neck', o: [1.13, 1.08, 0], n: norm([1, -0.12, 0]), t: 0.018, lean: 1.2, len: 0.065, top: 9, bottom: -9, soft: 0.03 },
    // the fold behind the shoulder (the shield's rim), from behind the hump down behind the elbow
    { kind: 'shield', o: [0.32, 0.95, 0], n: norm([1, 0.2, 0]), t: 0.024, lean: 1.2, len: 0.52, top: 1.36, bottom: 0.5, soft: 0.08 },
  ],
  tuft: 0.12,
}

// ── the design: every derived number of the shape ───────────────────────────
function design() {
  const S = SHAPE
  const HC = S.head
  const K = S.headK
  const c = Math.cos(S.pitch)
  const s = Math.sin(S.pitch)
  /** head-local direction → world */
  const hdir = (l: V3): V3 => [l[0] * c - l[1] * s, l[0] * s + l[1] * c, l[2]]
  /** head-local → rinoceronte space */
  const hat = (l: V3): V3 => add(HC, hdir(l), K)
  const hr = (r: V3): V3 => mul(r, K)
  /** rinoceronte space → head-local */
  const hlocal = (p: V3): V3 => {
    const q = mul(sub(p, HC), 1 / K)
    return [q[0] * c + q[1] * s, -q[0] * s + q[1] * c, q[2]]
  }
  const axes: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
  const M = S.mouth
  /** the slit's mid-surface (head-local height at head-local x) */
  const slitY = (x: number) => M.y + M.rise * (M.x0 - x)
  return { S, HC, K, hdir, hat, hr, hlocal, axes, slitY }
}
type Design = ReturnType<typeof design>

// ── parts ───────────────────────────────────────────────────────────────────
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
const isFore = (k: LegKey) => k[0] === 'F'
/** the leg's spine: shoulder/hip → wrist/hock → foot (the lower bone turns at the middle point) */
function legPts(D: Design, k: LegKey): V3[] {
  const S = D.S
  const x = isFore(k) ? S.foreX : S.hindX
  const z = (isFore(k) ? S.foreZ : S.hindZ) * legSide(k)
  return (isFore(k) ? S.fore : S.hind).map(([dx, y]): V3 => [x + dx, y, z])
}
const legR = (D: Design, k: LegKey) => (isFore(k) ? D.S.fore : D.S.hind).map(([, , r]) => r)
/** legs are unioned with each other this softly (no webs), and that union is blended onto the body by LEG_K */
const LEG_UNION_K = 0.008
const LEG_K = 0.1
/** the toenails: three round nails round the foot's front, at these angles (rad from straight ahead) */
const NAILS = [-0.62, 0, 0.62]

/** A leg: a short column, the upper arm / thigh bulging as its own volume, a soft swell at the knee (the skin's fold),
 * the round foot a little wider than the column with three toenails round its front, the sole cut flat on y = 0. */
function legPart(D: Design, k: LegKey): { leg: Part; nails: Part[] } {
  const pts = legPts(D, k)
  const col = tube(`leg${k}`, pts, legR(D, k), 0)
  const side = legSide(k)
  const M = isFore(k) ? D.S.arm : D.S.thigh
  const mass = ellipsoid('leg', add(pts[0]!, [M.at[0], M.at[1], M.at[2] * side]), M.r, 0)
  const kr = legR(D, k)[1]!
  const knee = ellipsoid('leg', add(pts[1]!, [isFore(k) ? 0.02 : -0.02, 0.02, 0]), [kr * 1.02, kr * 0.5, kr * 1.06], 0)
  const [fr, fh] = D.S.foot
  const f = pts[pts.length - 1]!
  const foot = ellipsoid('foot', [f[0] + 0.012, fh * 0.9, f[2]], [fr, fh, fr * 0.96], 0)
  const nails = NAILS.map((a) =>
    ellipsoid('nail', [f[0] + 0.012 + Math.cos(a) * fr * 0.96, fh * 0.55, f[2] + Math.sin(a) * fr * 0.96], [0.032, 0.04, 0.046], 0, [
      [Math.cos(a), 0, Math.sin(a)],
      [0, 1, 0],
      [-Math.sin(a), 0, Math.cos(a)],
    ]),
  )
  const leg: Part = {
    ...col,
    br: col.br + 0.25,
    dist: (px, py, pz) => {
      let d = col.dist(px, py, pz)
      d = smin(d, mass.dist(px, py, pz), 0.12)
      d = smin(d, knee.dist(px, py, pz), 0.05)
      d = smin(d, foot.dist(px, py, pz), 0.07)
      for (const n of nails) d = smin(d, n.dist(px, py, pz), 0.01)
      return smax(d, -py, 0.008)
    },
  }
  return { leg, nails }
}

/** the ears' cup depth along the ear (0 root … 1 tip): none at the root and the tip */
const earCupEnv = (u: number) => smooth(0.12, 0.35, u) * (1 - smooth(0.8, 0.97, u))
interface Ear {
  part: Part
  /** the ear before its cup is carved, and the cup itself (the hollow's paint) */
  solid: Part
  cup: Part
  base: V3
  dir: V3
}
/** One tube ear: a round cone chain up from the crown's back corner, flattened front to back, its cup facing out and
 * forward with a rounded rim (the vaca's recipe). */
function earOf(D: Design, side: 1 | -1): Ear {
  const E = D.S.ear
  const K = D.K
  const base = D.hat([E.base[0], E.base[1], E.base[2] * side])
  const d = norm([E.dir[0], E.dir[1], E.dir[2] * side])
  // the cup looks out and forward
  const fv = norm(tangent([0.6, 0.05, side], d))
  const n = 10
  const pts: V3[] = []
  const radii: number[] = []
  for (let s = 0; s <= n; s++) {
    const u = s / n
    pts.push(add(base, d, E.len * K * u))
    radii.push(lerpTable(E.radii, u) * K)
  }
  const name = side === 1 ? 'earL' : 'earR'
  const solid = squashed(tube(name, pts, radii, 0.04, fv), base, fv, E.flat)
  const cupR = radii.map((R) => R * E.cup.r)
  const cupPts = pts.map((p, s): V3 => add(p, fv, radii[s]! * E.flat + cupR[s]! - radii[s]! * E.cup.depth * earCupEnv(s / n)))
  const cup = tube('cup', cupPts, cupR, 0)
  return { part: { ...solid, dist: (x, y, z) => -smin(-solid.dist(x, y, z), cup.dist(x, y, z), 0.012) }, solid, cup, base, dir: d }
}
/** the ear's hollow: where the cup's carve shapes the ear (the rim keeps the ear's colour) */
const inHollow = (e: Ear, p: V3) => {
  const c = e.cup.dist(...p)
  return c < 0.012 && c + e.solid.dist(...p) < -0.003
}

/** A horn: a tapering tube from its root on the nose, its stem buried in the skull (blended only a little). */
function hornPart(D: Design, h: Horn, i: number): Part {
  const root = D.hat(h.root)
  return tube(
    i === 0 ? 'horn' : 'horn2',
    h.pts.map(([dx, dy]) => add(root, [dx, dy, 0], D.K)),
    h.pts.map(([, , r]) => r * D.K),
    0.028,
  )
}
/** the horn's tip (world, rest) and root */
const hornTip = (D: Design, h: Horn): V3 => {
  const last = h.pts[h.pts.length - 1]!
  return add(D.hat(h.root), [last[0], last[1], 0], D.K)
}

/** The head's parts (the horns, ears and jaw apart). */
function headParts(D: Design): Part[] {
  const { S, hat, hr, axes, K } = D
  const parts: Part[] = []
  parts.push(ellipsoid('cranium', hat(S.cranium.c), hr(S.cranium.r), 0.15, axes))
  parts.push(ellipsoid('cranium', hat(S.crown.c), hr(S.crown.r), 0.08, axes))
  // the long face: a tube squeezed side to side, so it's narrower than the cheeks behind and the lip in front
  const face = tube('face', [hat([S.face.a[0], S.face.a[1], 0]), hat([S.face.b[0], S.face.b[1], 0])], [S.face.a[2] * K, S.face.b[2] * K], 0.08)
  parts.push(squashed(face, D.HC, [0, 0, 1], S.face.squeeze))
  for (const side of [1, -1]) parts.push(ellipsoid('cheek', hat([S.cheek.c[0], S.cheek.c[1], S.cheek.c[2] * side]), hr(S.cheek.r), 0.1, axes))
  // the nose's boss under the front horn
  const h0 = S.horns[0]!
  parts.push(ellipsoid('face', hat([h0.root[0] - 0.02, h0.root[1] - 0.02, 0]), hr([0.11, 0.06, 0.085]), 0.06, axes))
  // the square muzzle: wide and flat in front, flaring past the face
  parts.push(superPart('muzzle', hat(S.muzzle.c), hr(S.muzzle.r), S.muzzle.n, 2.6, 0.08, axes))
  // the lower jaw (a tube from under the cheeks to under the lip) and the chin
  const jaw = tube('jaw', [hat([S.jaw.a[0], S.jaw.a[1], 0]), hat([S.jaw.b[0], S.jaw.b[1], 0])], [S.jaw.a[2] * K, S.jaw.b[2] * K], 0.1)
  parts.push(squashed(jaw, D.HC, [0, 0, 1], 0.92))
  parts.push(ellipsoid('jaw', hat(S.chin.c), hr(S.chin.r), 0.06, axes))
  // the upper lip's bead along the muzzle's front, just over the mouth
  const M = S.mouth
  const by = D.slitY(M.x0) + 0.035
  const front = S.muzzle.c[0] + S.muzzle.r[0] * 0.93
  const w = S.muzzle.r[2] * 0.82
  parts.push(
    tube(
      'lip',
      [
        hat([front - 0.07, by + 0.006, w]),
        hat([front - 0.012, by, w * 0.55]),
        hat([front, by, 0]),
        hat([front - 0.012, by, -w * 0.55]),
        hat([front - 0.07, by + 0.006, -w]),
      ],
      [0.017 * K, 0.019 * K, 0.019 * K, 0.019 * K, 0.017 * K],
      0.014,
    ),
  )
  return parts
}

function tailParts(D: Design): Part[] {
  const T = D.S.tail
  const end = T[T.length - 1]!
  return [
    tube(
      'tail',
      T.map(([x, y]): V3 => [x, y, 0]),
      T.map(([, , r]) => r),
      0.04,
    ),
    ellipsoid('tassel', [end[0], end[1] - D.S.tassel[1] * 0.6, 0], D.S.tassel, 0.02),
  ]
}

/** Everything but the legs (blended on after) and the ears' cups. */
function bodyParts(D: Design): { core: Part[]; horns: Part[]; ears: [Ear, Ear] } {
  const S = D.S
  const core: Part[] = []
  for (const m of S.masses) core.push(ellipsoid(m.name, m.c, m.r, m.k))
  core.push(
    tube(
      'neck',
      S.neck.map(([x, y]): V3 => [x, y, 0]),
      S.neck.map(([, , r]) => r),
      0.16,
    ),
  )
  core.push(...headParts(D))
  const horns = S.horns.map((h, i) => hornPart(D, h, i))
  core.push(...horns)
  const ears: [Ear, Ear] = [earOf(D, 1), earOf(D, -1)]
  core.push(ears[0].part, ears[1].part)
  core.push(...tailParts(D))
  return { core, horns, ears }
}

// ── plates ──────────────────────────────────────────────────────────────────
/** where along the plate (from the rim's plane, along n) p is, and whether it's within the plate's heights */
const plateS = (P: Plate, p: V3) => dot(sub(p, P.o), P.n)
/** The plates over a body field `f`: each thickens the body inside its slab, its rim leaning back over a groove carved
 * into the skin behind it (so the lip overhangs with a real undercut). */
function plated(D: Design, f: Field): Field {
  const plates = D.S.plates
  if (!plates.length) return f
  const na: V3 = [D.S.neck[0]![0] - 0.2, D.S.neck[0]![1], 0]
  const nb: V3 = [D.HC[0], D.HC[1], 0]
  return (x, y, z) => {
    const b = f(x, y, z)
    if (b > 0.12) return b
    const p: V3 = [x, y, z]
    let d = b
    let plate = Infinity
    for (const P of plates) {
      const s0 = plateS(P, p)
      if (s0 < -0.2 || s0 > P.len + 0.2) continue
      const s = s0 + P.lean * b
      // (a neck fold is a ring round the neck only)
      const height = Math.max(y - P.top, P.bottom - y, P.kind === 'neck' ? segDist(p, na, nb) - 0.62 : -1)
      // the groove behind the rim: a channel `t` deep, as wide as the lip's overhang and a little more
      const gw = P.lean * P.t * 0.5 + 0.012
      const groove = Math.max(Math.abs(s0 + P.lean * P.t * 0.45) - gw, -(b + P.t * 0.9), height)
      d = smax(d, -groove, 0.008)
      // the plate: the body thickened by t from the rim (crisp) to its far edge and its top and bottom (soft)
      let q = b - P.t
      q = smax(q, -s, 0.006)
      q = smax(q, s - P.len, P.soft)
      q = smax(q, height, P.soft)
      plate = Math.min(plate, q)
    }
    return smin(d, plate, 0.004)
  }
}

/** how much darker the skin is in the groove under a plate's rim (baked into `shade`, the light the lamps can't show
 * under an overhang) */
const RIM_SHADE = 0.5
/** The baked shade at p (1 = lit): dark in the groove under each plate's rim and on the lip's underside. */
function rimShade(D: Design, base: Field, p: V3): number {
  const plates = D.S.plates
  if (!plates.length) return 1
  const b = base(...p)
  if (b > 0.1) return 1
  const na: V3 = [D.S.neck[0]![0] - 0.2, D.S.neck[0]![1], 0]
  const nb: V3 = [D.HC[0], D.HC[1], 0]
  let k = 1
  for (const P of plates) {
    const s0 = plateS(P, p)
    const reach = P.lean * P.t + P.lean * P.t * 0.5 + 0.03
    if (s0 > 0.01 || s0 < -reach) continue
    if (Math.max(p[1] - P.top, P.bottom - p[1], P.kind === 'neck' ? segDist(p, na, nb) - 0.62 : -1) > 0) continue
    // under the lip: below the plate's top surface (b = t), from the rim's plane back over the groove
    const under = (1 - smooth(P.t * 0.55, P.t * 0.9, b)) * smooth(-reach, -reach + 0.02, s0) * (1 - smooth(-0.002, 0.01, s0))
    k = Math.min(k, 1 - (1 - RIM_SHADE) * under)
  }
  return k
}

/** The body's field: the body parts in order, the plates over them, then the legs (unioned with each other with
 * LEG_UNION_K) blended on with LEG_K. */
function rinoField(D: Design, core: Part[], legs: Part[]): Field {
  const b0 = plated(D, fieldOf(core))
  return (x, y, z) => {
    const b = b0(x, y, z)
    let l = Infinity
    for (const p of legs) {
      if (dist3(x, y, z, p.bc) - p.br > Math.min(l, b + LEG_K)) continue
      l = smin(l, p.dist(x, y, z), LEG_UNION_K)
    }
    return smin(b, l, LEG_K)
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['body', 'light', 'band1', 'band2', 'band3', 'horn', 'nail'] as const
export type Region = (typeof REGIONS)[number]
/** regions without paper (plain colour): the toenails only (the horns are papered) */
export const BARE_REGIONS: Region[] = ['nail']

/**
 * The palette ('Piedra'): its colours and where its bands go, all relative to the parts:
 * - collar: one band per neck fold (cycled), on the fold's rim, round every part it crosses;
 * - rim: bands from each shield's rim into the plate, a band each;
 * - cuffs: whole rings above the toenails on tile rows from `cuffFrom`, two rows each;
 * - horn: rings near the main horn's tip (level tile rows: two each, a row between), from two rows under the tip;
 * - tassel, cup (the ears' hollows).
 */
interface Palette {
  colors: Record<Region, Rgb>
  collar: Region[]
  rim: Region[]
  cuffs: Region[]
  horn: Region[]
  tassel: Region
  cup: Region
}
/** 'Piedra': warm stone grey, a cream underside, terracotta, marigold and turquoise bands */
const PALETTE: Palette = {
  colors: {
    body: [0x9d, 0x92, 0x88],
    light: [0xf1, 0xe6, 0xcc],
    band1: [0xd2, 0x5c, 0x3c],
    band2: [0xf6, 0xaa, 0x1f],
    band3: [0x1f, 0xb3, 0xae],
    horn: [0xf2, 0xe7, 0xcd],
    nail: [0x5c, 0x51, 0x4a],
  },
  collar: ['band1', 'band2'],
  rim: ['band3', 'band2'],
  cuffs: ['band2', 'band1', 'band3'],
  horn: ['band1', 'band3'],
  tassel: 'band1',
  cup: 'light',
}
const paperOf = (pal: Palette): Paper => ({ colors: REGIONS.map((r) => pal.colors[r]), tileW: TILE_W, tileH: TILE_H, vox: VOX })

/** a band's width across a rim (two tiles) */
const BAND_W = 2 * TILE_W
/** the cuffs' first tile row (above the toenails) */
const CUFF_FROM = 4
/** only what stands this far off the skull is painted as horn (the fillet round its stem keeps the skin's paper) */
const HORN_OFF = 0.03
/** the parts whose underside is the light colour */
const UNDER_NAMES = new Set(['barrel', 'belly', 'chest', 'rump'])
const HEAD_NAMES = new Set(['cranium', 'face', 'cheek', 'muzzle', 'jaw', 'lip'])

interface Painter {
  D: Design
  pal: Palette
  ears: [Ear, Ear]
  headParts: Part[]
  /** the main horn's tip and root (world, rest) */
  tip: V3
  root: V3
  neckAxis: { a: V3; b: V3 }
}

/** Region layout. `jit` is ±half a tile per region cell, for the edges that step. */
function regionOf(P: Painter, part: Part, p: V3, jit: number): Region {
  const { D, pal } = P
  const name = part.name
  const [x, y] = p
  if (name === 'nail') return 'nail'
  if (name.startsWith('leg') || name === 'foot') {
    if (y < 0.02) return 'nail'
    const row = Math.floor(y / TILE_H) - CUFF_FROM
    if (row >= 0 && row < pal.cuffs.length * 2) return pal.cuffs[Math.floor(row / 2)]!
    return 'body'
  }
  if (name === 'horn' || name === 'horn2') {
    // the stem's fillet keeps the skin's colour
    let skull = Infinity
    for (const q of P.headParts) if (dist3(...p, q.bc) - q.br < skull) skull = Math.min(skull, q.dist(...p))
    if (skull < HORN_OFF) return 'body'
    if (name === 'horn') {
      const r = Math.floor(y / TILE_H)
      const top = Math.floor(P.tip[1] / TILE_H) - 2
      for (let j = 0; j < pal.horn.length; j++) {
        const hi = top - j * 3
        const lo = hi - 1
        if (lo * TILE_H < P.root[1] + 0.12 * D.K) break
        if (r >= lo && r <= hi) return pal.horn[j]!
      }
    }
    return 'horn'
  }
  if (name === 'earL' || name === 'earR') return inHollow(P.ears[name === 'earL' ? 0 : 1], p) ? pal.cup : 'body'
  if (name === 'tail') return 'body'
  if (name === 'tassel') return pal.tassel
  // the collar: a band on each neck fold's rim, over every part it crosses near the neck
  const S = D.S
  let fold = 0
  for (const Pl of S.plates) {
    if (Pl.kind !== 'neck') continue
    const s = plateS(Pl, p)
    if (s > -Pl.lean * Pl.t - 0.012 && s < BAND_W - 0.012 && segDist(p, P.neckAxis.a, P.neckAxis.b) < 0.7) return pal.collar[fold % pal.collar.length]!
    fold++
  }
  if (HEAD_NAMES.has(name)) return 'body'
  // the shields' rims: bands from the rim into the plate
  for (const Pl of S.plates) {
    if (Pl.kind !== 'shield' || y < Pl.bottom + 0.04 || y > Pl.top - 0.04) continue
    const s = plateS(Pl, p) + Pl.lean * Pl.t + 0.012
    if (s > 0 && s < BAND_W * pal.rim.length) return pal.rim[Math.floor(s / BAND_W)]!
  }
  const U = S.under
  if (UNDER_NAMES.has(name) && ((x - U.c[0]) / U.r[0]) ** 2 + ((y + jit * 0.3 - U.c[1]) / U.r[1]) ** 2 < 1) return 'light'
  return 'body'
}

function paint(P: Painter, f: Field, parts: Part[], min: V3, dims: V3): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  // blocks of B³ cells far from every surface are skipped (the field is sampled once per block)
  const B = 4
  const reach = VOX * 5 + VOX * B * 0.87
  const bi = Math.ceil(ni / B)
  const bj = Math.ceil(nj / B)
  const near = new Uint8Array(bi * bj * Math.ceil(nk / B))
  for (let k = 0; k < nk; k += B)
    for (let j = 0; j < nj; j += B)
      for (let i = 0; i < ni; i += B) {
        const p: V3 = [min[0] + (i + B / 2) * VOX, min[1] + (j + B / 2) * VOX, min[2] + (k + B / 2) * VOX]
        near[i / B + bi * (j / B + bj * (k / B))] = Math.abs(f(...p)) < reach ? 1 : 0
      }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        if (!near[Math.floor(i / B) + bi * (Math.floor(j / B) + bj * Math.floor(k / B))]) continue
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        // (cells a little way off the surface are painted too: a tile's centre laid back on its plane can land there)
        let best = VOX * 5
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
        const jit = (hash(i, j, k, 1) - 0.5) * TILE_H
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(P, part, p, jit))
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
/** root · neck · head · jaw · ears · tail (2) · upper legs · lower legs (wrists / hocks) */
export const BONES = ['root', 'neck', 'head', 'jaw', 'earL', 'earR', 'tail', 'tail2', 'upFL', 'upFR', 'upBL', 'upBR', 'lowFL', 'lowFR', 'lowBL', 'lowBR'] as const
export const NECK_BONE = 1
export const HEAD_BONE = 2
export const JAW_BONE = 3
export const EAR_BONES = [4, 5] as const
export const TAIL_BONE = 6
export const UP_BONE = 8
export const LOW_BONE = 12
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 2, 2, 0, 6, 0, 0, 0, 0, 8, 9, 10, 11]
/** the neck's pivot (in the shoulders, under the hump) and the head's (the poll, behind the skull at the ears' height) */
const NECK_PIVOT = (D: Design): V3 => [D.S.neck[0]![0] - 0.05, D.S.neck[0]![1] - 0.05, 0]
const POLL = (D: Design): V3 => D.hat([-0.32, 0.02, 0])

/** skinning groups: parts that move together */
const GROUP_OF: Record<string, number> = {
  barrel: 0,
  belly: 0,
  chest: 0,
  hump: 0,
  rump: 0,
  neck: 1,
  cranium: 2,
  face: 2,
  cheek: 2,
  muzzle: 2,
  jaw: 2,
  lip: 2,
  horn: 2,
  horn2: 2,
  earL: 3,
  earR: 4,
  tail: 5,
  tassel: 5,
  ...Object.fromEntries(LEGS.map((k, i) => [`leg${k}`, 6 + i] as const)),
}
const GROUPS = 10
const SKIN_TAU = 0.04

/** Bone weights for a rest-pose point; `jawShare` is how much of the head's weight the jaw takes there. */
function skinner(D: Design, parts: Part[], legs: Part[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const e = new Float64Array(GROUPS)
  const a = NECK_PIVOT(D)
  const b = POLL(D)
  const ndir = norm(sub(b, a))
  const nlen = len(sub(b, a))
  const knees = LEGS.map((k) => legPts(D, k)[1]![1])
  const tailMid = D.S.tail[1]![1]
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (dist3(...p, q.bc) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    for (const [i, q] of legs.entries()) d[6 + i] = dist3(...p, q.bc) - q.br > 0.3 ? Infinity : q.dist(...p)
    // only the nearest leg counts (no webs between legs)
    let leg = 6
    for (let g = 7; g < 10; g++) if (d[g]! < d[leg]!) leg = g
    for (let g = 6; g < 10; g++) if (g !== leg) d[g] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / (g === 3 || g === 4 ? 0.02 : SKIN_TAU))
    for (let g = 0; g < GROUPS; g++) e[g] = e[g]! / sum
    // the body's, the neck's and the head's shares by how far along the neck the point is
    const bnh = e[0]! + e[1]! + e[2]!
    const s = dot(sub(p, a), ndir) / nlen
    const toNeck = smooth(-0.15, 0.3, s)
    const headOwn = e[2]! / (bnh || 1)
    const head = Math.max(smooth(0.9, 1.1, s), headOwn * smooth(0.55, 0.85, s))
    w.fill(0)
    w[0] = bnh * (1 - toNeck) * (1 - head)
    w[NECK_BONE] = bnh * toNeck * (1 - head)
    w[HEAD_BONE] = bnh * head
    w[EAR_BONES[0]] = e[3]!
    w[EAR_BONES[1]] = e[4]!
    // the tail: its lower half on the second bone
    const tl = e[5]!
    const low = smooth(tailMid + 0.1, tailMid - 0.1, p[1])
    w[TAIL_BONE] = tl * (1 - low)
    w[TAIL_BONE + 1] = tl * low
    // each leg splits between its upper and lower bone at the wrist / hock
    for (let i = 0; i < 4; i++) {
      const lw = e[6 + i]!
      const ky = knees[i]!
      const lo = smooth(ky + 0.07, ky - 0.07, p[1])
      w[UP_BONE + i] = lw * (1 - lo)
      w[LOW_BONE + i] = lw * lo
    }
    // the jaw: whatever of the head lies under the mouth's slit
    if (w[HEAD_BONE]! > 1e-4) {
      const j = jawShare(p)
      w[JAW_BONE] = w[HEAD_BONE]! * j
      w[HEAD_BONE] = w[HEAD_BONE]! * (1 - j)
    }
    return w
  }
}

/** The four biggest weights, renormalised, as skinIndex / skinWeight. */
function skinOf(pos: THREE.BufferAttribute, weights: (p: V3) => Float64Array) {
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
  return { idx, wt }
}

const dominant = (w: Float64Array) => {
  let best = 0
  for (let i = 1; i < w.length; i++) if (w[i]! > w[best]!) best = i
  return best
}

// ── face ────────────────────────────────────────────────────────────────────
/** how deep the eye sits in its socket and the socket's crater (× eye scale; the oso's seating) */
const EYE_SINK = 0.034
const SOCKET = { out: -0.0045, r: 0.0588, k: 0.01 }
/** The mouth: a slit (a slab) carved right through the muzzle in front of the corners, so the lower lip and chin come
 * apart from the head there and, opened, the camera sees through the gap from the side (the vaca's `through`). Its
 * half-height is ≥ 1.5 mesher cells (or the lips fuse into a curtain as it opens). */
const SLIT_CELLS = 1.5
const SLIT_H = SLIT_CELLS * MESH_H
/** the slit's reach across (head-local; past the muzzle's sides) and the back edge's rounding toward the corners */
const SLIT_SIDE = 0.42
const SLIT_ROUND = 0.05
/** The mouth's and nostrils' ink bands: a plum rim just inside the lips, dark deeper, near black at the back (drawn
 * flat by the stage). */
export const MOUTH_INK: Ink = [
  { below: 0.004, color: [0x5e, 0x2a, 0x36] },
  { below: -0.008, color: [0x2b, 0x12, 0x18] },
  { below: -0.024, color: [0x0f, 0x06, 0x08] },
]
/** the nostrils: commas at the muzzle's top corners under the front horn (head units) */
const NOSTRIL = { r: [0.016, 0.027, 0.013] as V3, tail: 0.02, sink: 0.004 }

/** Eyes, nostrils and mouth, placed on the plain body field `f`; `carve` cuts them in, `inkAt` colours them. */
function face(D: Design, f: Field) {
  const { S, hat, hlocal, hdir, K } = D
  const scale = S.eye.scale * K
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const dir = hdir([S.eye.dir[0], S.eye.dir[1], S.eye.dir[2] * side])
    const { p, n } = hitSurface(f, hat(S.eye.from), dir)
    return { p: add(p, n, -EYE_SINK * scale), n, up: [0, 1, 0], fwd: norm([1, -0.15, 0]) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET.out) * scale), r: SOCKET.r * scale }))

  // the nostrils: a comma (a head and a tail curling down and in) at each of the muzzle's top front corners
  const nostrils: Part[] = []
  for (const side of [1, -1]) {
    const dir = hdir([S.nostril.dir[0], S.nostril.dir[1], S.nostril.dir[2] * side])
    const { p, n } = hitSurface(f, hat(S.nostril.from), dir)
    const up = norm(tangent(hdir([0.3, 1, -0.5 * side]), n))
    const across = norm(cross(n, up))
    const c = add(p, n, -NOSTRIL.sink)
    const axes: [V3, V3, V3] = [across, up, n]
    nostrils.push(ellipsoid('nostril', c, mul(NOSTRIL.r, K), 0, axes))
    nostrils.push(ellipsoid('nostril', add(add(c, up, -NOSTRIL.tail * K), across, side * 0.006 * K), mul(NOSTRIL.r, 0.66 * K), 0, axes))
  }
  const nostrilC = nostrils.map((q) => q.bc)

  const M = S.mouth
  const h = SLIT_H / K
  const inBox = (l: V3) => l[0] > M.back - 0.1 && l[0] < M.front + 0.1 && Math.abs(l[2]) < SLIT_SIDE + 0.1 && Math.abs(l[1] - D.slitY(l[0])) < 0.15
  /** the slit: negative inside (world units) */
  const slit = (p: V3) => {
    const l = hlocal(p)
    if (!inBox(l)) return 1
    const off = Math.abs(l[1] - D.slitY(l[0]))
    const dy = (off - h) * K
    // the back edge rounds off toward the slab's faces, so the corners close softly
    const back = (M.back + SLIT_ROUND * (off / (h * 3)) ** 2 - l[0]) * K
    const front = (l[0] - M.front) * K
    const sideE = (Math.abs(l[2]) - SLIT_SIDE) * K
    return Math.max(dy, back, front, sideE)
  }
  /** how much of the head's weight at p the jaw takes: all of it under the slit, none over it */
  const jawShare = (p: V3) => {
    const l = hlocal(p)
    if (l[0] < M.back - 0.12 || l[0] > M.front + 0.1 || Math.abs(l[2]) > SLIT_SIDE + 0.05) return 0
    const below = (D.slitY(l[0]) - l[1]) * K
    return smooth(-0.004, 0.004, below) * smooth(M.back - 0.1, M.back + 0.02, l[0])
  }

  /** the face carved into a field */
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      let d = base(x, y, z)
      for (const s of sockets) if (dist3(x, y, z, s.c) < s.r + 0.05) d = smax(d, -(dist3(x, y, z, s.c) - s.r), SOCKET.k)
      for (const [i, o] of nostrils.entries()) if (dist3(x, y, z, nostrilC[i]!) < 0.08) d = smax(d, -o.dist(x, y, z), 0.006)
      const s = slit([x, y, z])
      if (s < 0.05) d = smax(d, -s, 0.006)
      return d
    }
  /** The ink: the slit's walls by depth (a plum rim just inside the lips, dark deeper), the nostrils likewise. */
  const inkAt = (p: V3) => {
    const depth = Math.max(0, -f(...p))
    let k = 1
    let o = 1
    for (const [i, q] of nostrils.entries()) if (dist3(...p, nostrilC[i]!) < 0.08) o = Math.min(o, q.dist(...p))
    if (o < 0.012) k = Math.min(k, 0.006 - depth * 1.6 + Math.max(0, o) * 0.5)
    if (slit(p) < 0.012) k = Math.min(k, 0.012 - depth * 1.4)
    return k
  }
  /** is p on the lips' rim (pinned when simplifying) */
  const lipRim = (p: V3) => {
    const l = hlocal(p)
    if (!inBox(l)) return false
    return Math.abs(slit(p)) < 0.025 && -f(...p) < 0.035
  }
  // the front of the mouth, at the lower lip (head-local → world): what meets the grass
  const bite = hat([M.x0 + 0.02, D.slitY(M.x0) - 0.03, 0])
  return { eyes, scale, carve, inkAt, jawShare, lipRim, bite }
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept per bone (BONES order): the back line and rump (root), the ears' rims (small and
 * flat), the tassel; none on the face, horns, legs, feet or belly */
const FLAP_KEEP: number[] = BONES.map((b) => (b === 'root' ? 0.08 : b === 'earL' || b === 'earR' ? 0.18 : b === 'tail2' ? 0.7 : 0))

/** Silhouette flaps, grouped by the bone they ride (only where that bone holds ≥ 95% of the skin). */
function bodyFlaps(D: Design, body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, boneAt: (p: V3) => { b: number; w: number }, color: Record<Region, Rgb>): Flap[][] {
  const toward = norm([-1, -0.3, 0])
  const B = D.S.masses[0]!
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      const r = regionAt(tiles, p)
      if (r === 'light' || r === 'horn' || BARE_REGIONS.includes(r)) return null
      const { b, w } = boneAt(p)
      if (w < 0.95) return null
      // the back line and the rump only
      if (b === 0 && p[1] < B.c[1] + B.r[1] * 0.4 && p[0] > D.S.hindX) return null
      if (b === 0 && p[1] < B.c[1] - B.r[1] * 0.1) return null
      if ((b === EAR_BONES[0] || b === EAR_BONES[1]) && p[1] < D.hat(D.S.ear.base)[1] + 0.06) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? color[r] : null
    },
    (p) => {
      const { b } = boneAt(p)
      return b === TAIL_BONE + 1 ? [0, -1, 0] : b === EAR_BONES[0] || b === EAR_BONES[1] ? [0, 1, 0] : toward
    },
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const { b } = boneAt(f.p)
    if (b === EAR_BONES[0] || b === EAR_BONES[1] || (b === 0 && f.n[1] > 0.7)) {
      f.scale *= 0.7
      f.lift *= 0.5
    }
    out[b]!.push(f)
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Rinoceronte {
  /** the whole body, skinned to BONES; it carries `ink` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  paper: Paper
  colors: Record<Region, Rgb>
  eyes: EyeSpec[]
  eyeScale: number
  flaps: Flap[][]
  /** each bone's pivot (rest pose) and the jaw's rest position under the head (slid up to shut the mouth) */
  pivots: V3[]
  jawRest: V3
  /** the eat clip's graze (solved by forward kinematics on the pivots): the neck's and the head's turns that bring the
   * lower lip to the tuft with the face nearly upright (the horn running nearly level forward), and the tuft [x, h] */
  graze: { neck: number; nod: number; tuft: [number, number] }
  /** the front of the mouth at the lower lip (rest) */
  bite: V3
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

/** rotate p about c by a (rad) in the x-y plane */
const rotZ = (p: V3, c: V3, a: number): V3 => {
  const x = p[0] - c[0]
  const y = p[1] - c[1]
  return [c[0] + x * Math.cos(a) - y * Math.sin(a), c[1] + x * Math.sin(a) + y * Math.cos(a), p[2]]
}
/** the face's angle while grazing (rad from level; the face nearly upright, so the horn runs nearly level forward) */
const GRAZE_FACE = -1.32

/** The graze by forward kinematics: the turn the head needs for the face's angle, split between the neck (as little
 * as reaches) and the head, so the lower lip comes down to the tuft's top. */
function solveGraze(D: Design, pivots: V3[], bite: V3, jawRest: V3): Rinoceronte['graze'] {
  const np = pivots[NECK_BONE]!
  const poll = pivots[HEAD_BONE]!
  const total = GRAZE_FACE - D.S.pitch
  // (the jaw is shut at rest: its slide moves the lip up a little)
  const lip = add(bite, sub(jawRest, sub(pivots[JAW_BONE]!, poll)))
  const at = (n: number) => rotZ(rotZ(lip, poll, total - n), np, n)
  let best = { n: 0, err: Infinity }
  for (let n = 0.4; n >= -0.6; n -= 0.005) {
    const err = Math.abs(at(n)[1] - D.S.tuft)
    if (err < best.err) best = { n, err }
  }
  const p = at(best.n)
  return { neck: best.n, nod: total - best.n, tuft: [p[0] + 0.02, Math.max(D.S.tuft, p[1] + 0.02)] }
}

export function buildRinoceronte(flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Rinoceronte {
  const D = design()
  const pal = PALETTE
  const { core, ears } = bodyParts(D)
  const legs = LEGS.map((k) => legPart(D, k))
  const legParts = legs.map((l) => l.leg)
  const nails = legs.flatMap((l) => l.nails)
  const plain = rinoField(D, core, legParts)
  const F = face(D, plain)
  const f = F.carve(plain)
  const b = bounds([...core, ...legParts], 0.06)
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  const weights = skinner(D, core, legParts, F.jawShare)
  const pos = body.attributes.position as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  for (let i = 0; i < pos.count; i++) ink[i] = F.inkAt([pos.getX(i), pos.getY(i), pos.getZ(i)])
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  const base = fieldOf(core)
  const shade = new Float32Array(pos.count)
  for (let i = 0; i < pos.count; i++) shade[i] = rimShade(D, base, [pos.getX(i), pos.getY(i), pos.getZ(i)])
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  const { idx, wt } = skinOf(pos, weights)
  body.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4))
  body.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wt, 4))
  // pinned: only the lips' rim (the slit's edges step with the mesher's cells)
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) lock[i] = F.lipRim([pos.getX(i), pos.getY(i), pos.getZ(i)]) ? 1 : 0
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]! + 0.2) / VOX) + 1) as V3
  const pmin: V3 = [b.min[0] - 0.1, b.min[1], b.min[2] - 0.1]
  const h0 = D.S.horns[0]!
  const painter: Painter = {
    D,
    pal,
    ears,
    headParts: headParts(D),
    tip: hornTip(D, h0),
    root: D.hat(h0.root),
    neckAxis: { a: [D.S.neck[0]![0], D.S.neck[0]![1], 0], b: D.HC },
  }
  const tiles = paint(painter, f, [...core, ...legParts, ...nails], pmin, dims)
  const boneAt = (p: V3) => {
    const w = weights(p)
    const bb = dominant(w)
    return { b: bb, w: w[bb]! }
  }
  const out = simplify ? simplifyMesh(body, simplify, lock) : body
  const flaps = bodyFlaps(D, out, tiles, flapSettings, boneAt, pal.colors)
  const T = D.S.tail
  const pivots: V3[] = [
    [0, 0, 0],
    NECK_PIVOT(D),
    POLL(D),
    D.hat([D.S.mouth.back + 0.04, D.slitY(D.S.mouth.back) + 0.04, 0]),
    ears[0].base,
    ears[1].base,
    [T[0]![0], T[0]![1], 0],
    [T[1]![0], T[1]![1], 0],
    ...LEGS.map((k) => legPts(D, k)[0]!),
    ...LEGS.map((k) => legPts(D, k)[1]!),
  ]
  // the jaw's rest: slid up along the head's up by the slit's whole gap, so the lips press shut
  const jawRest = add(sub(pivots[JAW_BONE]!, pivots[HEAD_BONE]!), D.hdir([0, 1, 0]), 2 * SLIT_H)
  return {
    body: out,
    tiles,
    paper: paperOf(pal),
    colors: pal.colors,
    eyes: F.eyes,
    eyeScale: F.scale,
    flaps,
    pivots,
    jawRest,
    graze: solveGraze(D, pivots, F.bite, jawRest),
    bite: F.bite,
  }
}

/** The build's inner pieces, for numeric checks (clearances, reach) run on the builder in Node. */
export function rinoParts() {
  const D = design()
  const { core, ears } = bodyParts(D)
  const legs = LEGS.map((k) => legPart(D, k).leg)
  const plain = rinoField(D, core, legs)
  return { D, core, ears, legs, plain, face: face(D, plain) }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface RinoPose {
  /** whole-body bob (world units) and breath (a tiny swell about the ground) */
  bob: number
  breath: number
  /** the body's roll (rad, + = leaning to its left) and pitch about the hind hips (rad, + = the front up) */
  roll: number
  rear: number
  /** neck raise and head nod (rad, + = up), head turn (+ = toward its left) */
  neck: number
  nod: number
  headYaw: number
  /** per ear [left, right]: the swivel about its length (rad, + = the cup turned out and back) and the splay (+ = out) */
  ears: [number, number]
  earTilt: [number, number]
  /** the jaw: open (rad, + = the lower lip drops) and a sideways grind */
  jaw: number
  jawSide: number
  /** the tail's swing (rad): sideways and fore-aft, and the tassel's lag */
  tail: number
  tailBack: number
  tassel: number
  /** per leg FL, FR, BL, BR: swing at the shoulder / hip (+ = forward) and fold at the wrist / hock (+ = foot back) */
  hip: [number, number, number, number]
  knee: [number, number, number, number]
}

export const FROZEN: RinoPose = {
  bob: 0,
  breath: 1,
  roll: 0,
  rear: 0,
  neck: 0,
  nod: 0,
  headYaw: 0,
  ears: [0, 0],
  earTilt: [0, 0],
  jaw: 0,
  jawSide: 0,
  tail: 0,
  tailBack: 0,
  tassel: 0,
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
}

/** How much of each motion (1 = as designed) and the rate (× the clip's). */
export interface RinoAmount {
  legs: number
  head: number
  ears: number
  tail: number
  bob: number
  rate: number
}
export const RINO_AMOUNT: RinoAmount = { legs: 1, head: 1, ears: 1, tail: 1, bob: 1, rate: 1 }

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

/** one stride (s): slow and heavy */
export const STRIDE = 1.5
/** leg phases (FL, FR, BL, BR) as fractions of the stride: diagonal pairs (the left fore with the right hind), the
 * hind a touch ahead of its pair */
const LEG_PHASE = [0, 0.5, 0.45, 0.95]

/** The walk on the spot: diagonal pairs swinging from shoulder and hip, the wrist folding back as the fore foot lifts
 * (the hock less), a heavy bob and roll, the head low and swinging side to side, the ears swivelling, the tail swaying. */
export function walkPose(t: number, headYaw = 0, a: RinoAmount = RINO_AMOUNT): RinoPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const hip = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.24 : 0.2) * Math.sin(ph - 2 * Math.PI * o)) as RinoPose['hip']
  const knee = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.7 : 0.45) * Math.max(0, Math.cos(ph - 2 * Math.PI * o)) ** 1.5) as RinoPose['knee']
  const breath = Math.sin((2 * Math.PI * t) / 3.6)
  return {
    ...FROZEN,
    bob: -a.bob * 0.016 * (1 - Math.cos(2 * ph)),
    breath: 1 + 0.006 * breath,
    roll: -a.bob * 0.025 * Math.sin(ph + 0.6),
    neck: a.head * (-0.04 + 0.025 * Math.sin(2 * ph + 1.2)),
    nod: a.head * (-0.03 + 0.04 * Math.sin(2 * ph + 0.5)),
    headYaw: headYaw + a.head * 0.1 * Math.sin(ph + 0.5),
    ears: [a.ears * 0.35 * Math.sin(ph * 0.5 + 0.4), a.ears * 0.35 * Math.sin(ph * 0.5 + 2.4)],
    earTilt: [a.ears * 0.08 * Math.sin(ph), a.ears * -0.08 * Math.sin(ph)],
    tail: a.tail * 0.2 * Math.sin(ph + 0.6),
    tailBack: a.tail * 0.06,
    tassel: a.tail * 0.3 * Math.sin(ph - 0.3),
    hip,
    knee,
  }
}

/** Standing about (10 s, repeating): breathing, the weight shifting, ear flicks, a tail swish, and a snort: the head
 * tossed up with a puff of the chest and a shake (blinks: blinkAt). */
export const IDLE = 10
export function idlePose(t: number, headYaw = 0, a: RinoAmount = RINO_AMOUNT): RinoPose {
  const u = ((t % IDLE) + IDLE) % IDLE
  const breath = Math.sin((2 * Math.PI * t) / 3.8)
  const shift = Math.sin((2 * Math.PI * t) / 5)
  // ear flicks: quick swivels back and out
  const flickL = keyed(
    [
      [1.2, 0],
      [1.35, 0.9],
      [1.7, 0],
      [7.6, 0],
      [7.75, 0.8],
      [8.1, 0],
    ],
    u,
  )
  const flickR = keyed(
    [
      [2.6, 0],
      [2.75, 0.85],
      [3.1, 0],
      [8.3, 0],
      [8.45, 0.7],
      [8.8, 0],
    ],
    u,
  )
  // the snort (4.6–6.2 s): the head tossed up, a puff, a shake
  const toss = keyed(
    [
      [4.4, 0],
      [4.75, 1],
      [5.1, 0.6],
      [6.2, 0],
    ],
    u,
  )
  const puff = keyed(
    [
      [4.6, 0],
      [4.8, 1],
      [5.2, 0],
    ],
    u,
  )
  const shake = keyed(
    [
      [5.0, 0],
      [5.2, 1],
      [5.9, 0],
    ],
    u,
  )
  const swish = keyed(
    [
      [2.0, 0],
      [2.3, 1],
      [2.6, -1],
      [2.9, 0.6],
      [3.3, 0],
    ],
    u,
  )
  return {
    ...FROZEN,
    bob: a.bob * -0.005 * (1 - breath),
    breath: 1 + a.bob * (0.01 * breath + 0.02 * puff),
    roll: a.bob * 0.015 * shift,
    neck: a.head * (0.015 * breath + 0.08 * toss),
    nod: a.head * (0.03 * Math.sin((2 * Math.PI * t) / 6.1) + 0.22 * toss),
    headYaw: headYaw + a.head * (0.07 * Math.sin((2 * Math.PI * t) / 7.3) + 0.12 * shake * Math.sin(2 * Math.PI * 4 * u)),
    ears: [a.ears * (0.1 + flickL + 0.3 * toss), a.ears * (0.1 + flickR + 0.3 * toss)],
    earTilt: [a.ears * 0.3 * flickL, a.ears * 0.3 * flickR],
    tail: a.tail * (0.06 * Math.sin((2 * Math.PI * t) / 2.7) + 0.45 * swish),
    tassel: a.tail * (0.15 * Math.sin((2 * Math.PI * t) / 2.7 - 0.8) + 0.4 * swish),
    hip: [a.legs * 0.02 * shift, a.legs * -0.02 * shift, a.legs * 0.02 * shift, a.legs * -0.02 * shift],
  }
}

/** one graze (s): down, three bites, up a little to chew, back up */
export const EAT = 7
/** the eat clip's key times (s): down to the tuft; the bites (each [open, shut]); up to chew; chewing ends; up */
export const EAT_T = { down: 1.0, bites: [1.25, 1.75, 2.25] as const, up: 3.2, chewTo: 5.9 }
/** how wide the jaw opens (rad): cropping, chewing */
export const JAW_OPEN = { bite: 0.42, chew: 0.12 }

/** Grazing (the white rhino's lawnmower lip): the head drops until the square lip meets the tuft with the face nearly
 * upright and the horn running nearly level forward (–1.0 s), three bites (the jaw opens wide, snaps shut with a small
 * tug back; –2.7 s), up a little to chew with a sideways grind (–5.9 s), back up. `graze` from the build. */
export function eatPose(t: number, headYaw = 0, a: RinoAmount = RINO_AMOUNT, graze = { neck: -0.3, nod: -0.4 }): RinoPose {
  const u = (t * a.rate) % EAT
  const T = EAT_T
  const down = keyed(
    [
      [0, 0],
      [T.down, 1],
      [T.up, 1],
      [T.up + 0.6, 0.72],
      [T.chewTo, 0.72],
      [EAT - 0.3, 0],
    ],
    u,
  )
  let open = 0
  let tug = 0
  for (const b of T.bites) {
    open = Math.max(
      open,
      keyed(
        [
          [b - 0.05, 0],
          [b + 0.15, 1],
          [b + 0.3, 1],
          [b + 0.4, 0],
        ],
        u,
      ),
    )
    tug = Math.max(
      tug,
      keyed(
        [
          [b + 0.3, 0],
          [b + 0.4, 1],
          [b + 0.55, 0],
        ],
        u,
      ),
    )
  }
  const chewOn = smooth(T.up + 0.4, T.up + 0.7, u) * (1 - smooth(T.chewTo - 0.3, T.chewTo, u))
  const cp = 2 * Math.PI * 1.7 * (u - T.up - 0.4)
  const chew = chewOn * (0.5 - 0.5 * Math.cos(cp))
  const grind = chewOn * Math.sin(cp - 0.8)
  const breath = Math.sin((2 * Math.PI * t) / 3.9)
  return {
    ...FROZEN,
    bob: a.bob * -0.005 * (1 - breath),
    breath: 1 + a.bob * 0.008 * breath,
    neck: a.head * (graze.neck * down + 0.04 * tug),
    nod: a.head * (graze.nod * down + 0.05 * tug),
    headYaw: headYaw * (1 - down) + a.head * 0.04 * tug,
    ears: [a.ears * (0.25 * down + 0.15 * chew), a.ears * (0.25 * down - 0.1 * chew)],
    jaw: a.head * (JAW_OPEN.bite * open + JAW_OPEN.chew * chew),
    jawSide: a.head * 0.05 * grind,
    tail: a.tail * 0.12 * Math.sin((2 * Math.PI * t) / 2.4),
    tassel: a.tail * 0.2 * Math.sin((2 * Math.PI * t) / 2.4 - 0.8),
    hip: [a.legs * 0.05 * down, a.legs * 0.03 * down, 0, 0],
  }
}

/** one charge (s) */
export const CHARGE = 5.4
/** the charge's key times (s): head down; the run; slowing; the toss; the snort */
const CHARGE_T = { down: 0.6, run: [0.7, 3.3] as const, toss: 3.9, snort: 4.4 }
/** the run's stride (s): a thundering trot-gallop */
const RUN_STRIDE = 0.55

/** The charge: the head lowers with the horn forward and the ears pinned (–0.6 s), a thundering trot-gallop for a few
 * strides (the diagonal pairs swinging wide, the wrists folding high, the body rocking and bounding; –3.3 s), slowing,
 * an upward horn toss (–3.9 s) and a snort with a shake, then back to standing. */
export function chargePose(t: number, headYaw = 0, a: RinoAmount = RINO_AMOUNT): RinoPose {
  const u = (t * a.rate) % CHARGE
  const T = CHARGE_T
  const low = keyed(
    [
      [0, 0],
      [T.down, 1],
      [T.run[1] + 0.2, 1],
      [T.toss - 0.25, 0.5],
      [T.toss, 0],
    ],
    u,
  )
  const run = keyed(
    [
      [T.run[0] - 0.1, 0],
      [T.run[0] + 0.3, 1],
      [T.run[1] - 0.3, 1],
      [T.run[1] + 0.3, 0],
    ],
    u,
  )
  const toss = keyed(
    [
      [T.toss - 0.35, 0],
      [T.toss, 1],
      [T.toss + 0.5, 0.4],
      [CHARGE - 0.3, 0],
    ],
    u,
  )
  const snort = keyed(
    [
      [T.snort - 0.1, 0],
      [T.snort + 0.1, 1],
      [T.snort + 0.6, 0],
    ],
    u,
  )
  const ph = (2 * Math.PI * (u - T.run[0])) / RUN_STRIDE
  // the trot-gallop: diagonal pairs, the hind a little ahead (a canter's lead), big swings and high folds
  const phase = [0, 0.5, 0.4, 0.9]
  const hip = phase.map((o, i) => a.legs * run * (i < 2 ? 0.48 : 0.42) * Math.sin(ph - 2 * Math.PI * o)) as RinoPose['hip']
  const knee = phase.map((o, i) => a.legs * run * (i < 2 ? 1.1 : 0.8) * Math.max(0, Math.cos(ph - 2 * Math.PI * o)) ** 1.2) as RinoPose['knee']
  const shake = snort * Math.sin(2 * Math.PI * 5 * u)
  return {
    ...FROZEN,
    bob: a.bob * run * (0.05 * Math.abs(Math.sin(ph)) - 0.03),
    breath: 1 + 0.025 * snort,
    roll: a.bob * run * 0.03 * Math.sin(ph),
    rear: a.bob * (run * 0.035 * Math.sin(ph + 0.6) + 0.025 * toss),
    neck: a.head * (-0.16 * low + 0.12 * toss),
    nod: a.head * (-0.42 * low + 0.6 * toss + 0.04 * run * Math.sin(ph)),
    headYaw: headYaw * (1 - low) + a.head * 0.1 * shake,
    ears: [a.ears * (0.7 * low - 0.2 * toss), a.ears * (0.7 * low - 0.2 * toss)],
    earTilt: [a.ears * -0.25 * low, a.ears * -0.25 * low],
    jaw: a.head * 0.12 * snort,
    tail: a.tail * (0.3 * run * Math.sin(ph) + 0.3 * shake),
    tailBack: a.tail * (0.5 * run + 0.2 * toss),
    tassel: a.tail * 0.4 * run * Math.sin(ph - 0.8),
    hip,
    knee,
  }
}

/** The blinks: every 3–4 s at uneven gaps with the odd double blink, over one BLINK_PERIOD (s, repeating); each closes
 * fast, holds a moment and opens more slowly. */
const BLINKS = [1.1, 4.4, 7.7, 8.02, 11.3]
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

/** Sets the rig's bones (in BONES order) to a pose; `rig` is the model's pivots and the jaw's rest. */
export function applyPose(bones: THREE.Bone[], pose: RinoPose, rig: { pivots: V3[]; jawRest: V3 }) {
  const [root, neck, head] = bones as [THREE.Bone, THREE.Bone, THREE.Bone]
  // pitching turns the body about the hind hips (the hind legs turn back by as much, so their feet stay put)
  const hp = rig.pivots[UP_BONE + 2]!
  const c = Math.cos(pose.rear)
  const s = Math.sin(pose.rear)
  root.position.set(hp[0] - (hp[0] * c - hp[1] * s), hp[1] - (hp[0] * s + hp[1] * c) + pose.bob, 0)
  root.rotation.set(pose.roll, 0, pose.rear)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  neck.rotation.set(0, 0, pose.neck)
  head.rotation.set(0, -pose.headYaw, pose.nod, 'YZX')
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? 1 : -1
    bones[EAR_BONES[i]!]!.rotation.set(pose.earTilt[i]! * side, -pose.ears[i]! * side, 0)
  }
  bones[TAIL_BONE]!.rotation.set(pose.tail, 0, -pose.tailBack)
  bones[TAIL_BONE + 1]!.rotation.set(pose.tassel, 0, 0)
  for (let i = 0; i < 4; i++) {
    bones[UP_BONE + i]!.rotation.set(0, 0, pose.hip[i]! - (i >= 2 ? pose.rear : 0))
    bones[LOW_BONE + i]!.rotation.set(0, 0, -pose.knee[i]!)
  }
  bones[JAW_BONE]!.position.set(...rig.jawRest)
  bones[JAW_BONE]!.rotation.set(0, pose.jawSide, -pose.jaw, 'YZX')
}
