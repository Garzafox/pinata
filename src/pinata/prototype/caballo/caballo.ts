// PROTOTYPE — el caballo, the piñata horse: a spirited young horse, built procedurally once, standing, then posed by bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a trim barrel with a rounded croup and a deep chest, a
//             long arched neck held high on a broad base (a gullet filling its underside, so the underline runs as one
//             curve from the jaw to the chest), a long narrow head held fairly upright (round cheeks at the back of the
//             jaw, a firm jaw line from them to a small chin, a gently tapering face, a soft muzzle no wider than the
//             face), small pointed cupped ears close on the poll, four long slim legs with a knee (a hock behind), a
//             fetlock swelling and a neat flared hoof (unioned with each other with a tiny blend before they meet the
//             body, so no web grows between them), a flowing MANE (one continuous mass from the withers to the poll: the
//             neck's surface lifted and cut to the mane's outline, falling down the horse's right side in locks with
//             deep grooves between them, slanting back to rounded wavy ends, alternately long and short, so the hem is
//             scalloped), a FORELOCK (three round locks springing from a tuft between the ears and falling clear of
//             the brow), a high-set TAIL (a dock into three wavy locks that part from about half-way down and fan back
//             to staggered ends at the hocks) and a SARAPE (a thin blanket draped over the barrel, its hem standing
//             just proud of the coat), all blended with smooth-min. Eye sockets, the mouth (a closed smile running
//             nearly level along the lower lip from a lifted corner, under a small upper lip, with a thin ink line
//             along it) and two comma nostrils on the muzzle's front are carved into it.
//             Caballo space: +x forward (muzzle), +y up (the ground is y = 0), +z the horse's left.
//             The mesher's even grid is then thinned (../paper/simplify.ts) to about a third of its triangles, with
//             the mouth's and nostrils' ink and shading pinned at full resolution.
//   regions — a 3D grid of band regions painted per part (a chestnut coat, a cream blaze down the face into a cream
//             muzzle and lips (the jaw and cheeks stay chestnut), cream socks with a pink cuff above dark bare hooves,
//             pink ear cups, the mane's, forelock's and tail's locks one colour each (hot pink / yellow / turquoise),
//             and the sarape's red / white / orange / green stripes stepping down the flanks on whole tile rows, with a
//             stepped diamond on the back); ../paper/tileMaterial.ts lays paper tiles over it, one region per tile, so
//             band edges step like cut paper.
//   skin    — body vertices are weighted to 16 bones (root, neck, head, both ears, two tail bones, the mane, and an
//             upper and a lower bone per leg) by how near they are to each group of parts, so joints bend smoothly;
//             the mane's locks hand over to their own bone toward their tips, so they can lift and stream.
//   flaps   — tile-sized paper sheets at the body's silhouette only, sparse (../paper/flaps.ts outline mode: the back,
//             rump, flanks' and belly's edge, neck and upper legs; none on the face, hair, stripes, cream or hooves),
//             plus fixed short curled paper cards only at free edges: the mane's lock ends, the forelock's and the tail
//             locks' tips, and a fringe hanging from the sarape's hem.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps, seeded } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (the caballo is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size. */
const MESH_H = 0.012
/**
 * The body's simplification: the surface moves at most 0.0026 (about a fifth of a mesher cell). The normals' weight is
 * what the tiles need: lower, the paper along a band's edge picks up notches of the neighbouring plane's tiles.
 */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0026, weights: { normal: 8, planeBias: 4 } }
/** Vertices this close to an ink feature (nostril ink, the mouth's ink line) keep the fine mesh's spacing. */
const INK_KEEP = 0.03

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
/** |p − c| (Math.hypot is several times slower, and these run for every field sample) */
const dist3 = (x: number, y: number, z: number, c: V3) => {
  const dx = x - c[0]
  const dy = y - c[1]
  const dz = z - c[2]
  return Math.sqrt(dx * dx + dy * dy + dz * dz)
}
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
const polyLen = (pts: V3[]) => {
  let s = 0
  for (let i = 1; i < pts.length; i++) s += Math.hypot(...sub(pts[i]!, pts[i - 1]!))
  return s
}
/** the point and unit direction at arc-length fraction u (0 … 1) along a polyline */
function polyAt(pts: V3[], u: number): { c: V3; a: V3 } {
  const total = polyLen(pts)
  let s = Math.min(1, Math.max(0, u)) * total
  for (let i = 1; i < pts.length; i++) {
    const seg = sub(pts[i]!, pts[i - 1]!)
    const l = Math.hypot(...seg)
    if (s <= l || i === pts.length - 1) return { c: add(pts[i - 1]!, seg, Math.min(1, s / (l || 1))), a: norm(seg) }
    s -= l
  }
  return { c: pts[0]!, a: [1, 0, 0] }
}
/** a Catmull-Rom curve through control points, sampled evenly per span */
function spline(ctrl: V3[], perSpan: number): V3[] {
  const out: V3[] = []
  const P = (i: number) => ctrl[Math.min(ctrl.length - 1, Math.max(0, i))]!
  for (let i = 0; i < ctrl.length - 1; i++)
    for (let s = 0; s < perSpan; s++) {
      const t = s / perSpan
      const [p0, p1, p2, p3] = [P(i - 1), P(i), P(i + 1), P(i + 2)]
      const t2 = t * t
      const t3 = t2 * t
      out.push([0, 1, 2].map(
        (k) => 0.5 * (2 * p1[k]! + (-p0[k]! + p2[k]!) * t + (2 * p0[k]! - 5 * p1[k]! + 4 * p2[k]! - p3[k]!) * t2 + (-p0[k]! + 3 * p1[k]! - 3 * p2[k]! + p3[k]!) * t3),
      ) as V3)
    }
  out.push(ctrl[ctrl.length - 1]!)
  return out
}

/**
 * A ribbon: a flat lock of hair along a polyline, lying on a surface. Per sample a half-width `w` (across the lock,
 * along the surface) and the surface normal `n` there; its thickness (along `n`) is `flat` × the width. In section it
 * is an ellipse, in plan its ends are round, so a lock's tip is a soft rounded (or, with `w` tapering to nearly 0,
 * pointed) lobe rather than a sausage end. info: `t` along it (0 … 1), `r` the distance off its middle.
 */
function ribbon(name: string, pts: V3[], w: number[], ns: V3[], flat: number, k = 0): Part {
  const n = pts.length - 1
  // per segment: its start, direction and squared length, its normals, and a bounding sphere (to skip far segments)
  const segs = pts.slice(0, n).map((a, i) => {
    const b = pts[i + 1]!
    const ab = sub(b, a)
    const len = Math.hypot(...ab)
    return { a, ab, len, l2: len * len || 1, n0: ns[i]!, n1: ns[i + 1]!, w0: w[i]!, w1: w[i + 1]!, mid: add(a, ab, 0.5), rad: len / 2 + Math.max(w[i]!, w[i + 1]!) }
  })
  const cum: number[] = [0]
  for (let i = 0; i < n; i++) cum.push(cum[i]! + segs[i]!.len)
  const total = cum[n]! || 1
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  pts.forEach((p, i) => {
    for (let j = 0; j < 3; j++) {
      lo[j] = Math.min(lo[j]!, p[j]! - w[i]!)
      hi[j] = Math.max(hi[j]!, p[j]! + w[i]!)
    }
  })
  const bc: V3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]
  const br = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2
  let raw = 0
  /** the distance to segment i's ellipse (its unclamped position along it left in `raw`) */
  const seg = (i: number, x: number, y: number, z: number) => {
    const g = segs[i]!
    const px = x - g.a[0]
    const py = y - g.a[1]
    const pz = z - g.a[2]
    raw = (px * g.ab[0] + py * g.ab[1] + pz * g.ab[2]) / g.l2
    const u = raw < 0 ? 0 : raw > 1 ? 1 : raw
    let nx = g.n0[0] + (g.n1[0] - g.n0[0]) * u
    let ny = g.n0[1] + (g.n1[1] - g.n0[1]) * u
    let nz = g.n0[2] + (g.n1[2] - g.n0[2]) * u
    const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
    nx /= nl
    ny /= nl
    nz /= nl
    const wa = g.w0 + (g.w1 - g.w0) * u
    const wb = wa * flat
    const dx = px - g.ab[0] * u
    const dy = py - g.ab[1] * u
    const dz = pz - g.ab[2] * u
    const dn = dx * nx + dy * ny + dz * nz
    const ex = dx - nx * dn
    const ey = dy - ny * dn
    const ez = dz - nz * dn
    const q = Math.sqrt(ex * ex + ey * ey + ez * ez)
    // the ellipse's distance, approximated (exact on the surface)
    const qa = q / wa
    const nb = dn / wb
    const k0 = Math.sqrt(qa * qa + nb * nb)
    const qa2 = qa / wa
    const nb2 = nb / wb
    const k1 = Math.sqrt(qa2 * qa2 + nb2 * nb2)
    return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -wb
  }
  const near = (i: number, x: number, y: number, z: number, m: number) => {
    const g = segs[i]!
    const dx = x - g.mid[0]
    const dy = y - g.mid[1]
    const dz = z - g.mid[2]
    const r = m + g.rad
    return r > 0 && dx * dx + dy * dy + dz * dz < r * r
  }
  return {
    name,
    k,
    bc,
    br,
    dist(x, y, z) {
      let m = Infinity
      for (let i = 0; i < n; i++) if (m === Infinity || near(i, x, y, z, m)) m = Math.min(m, seg(i, x, y, z))
      return m
    },
    info(x, y, z, out) {
      let m = Infinity
      for (let i = 0; i < n; i++) {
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

/** Locks of hair (the forelock's, the tail's): pieces blended with each other by `k` into one part (blended
 * onto what came before by `kBody`); `at` says which lock a point is on and how far along it (0 root … 1 tip). Pieces
 * past the locks (`extra`) are part of the shape but no lock of their own. */
interface Locks {
  part: Part
  paths: V3[][]
  lens: number[]
  at(p: V3): { i: number; t: number }
  /** how far along the first lock a point lies (0 root … 1 tip), wherever it is: bands that line up across locks */
  along(p: V3): number
}
function lockPart(name: string, paths: V3[][], locks: Part[], k: number, kBody: number, extra: Part[] = []): Locks {
  const pieces = [...locks, ...extra]
  const lens = paths.map(polyLen)
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const q of pieces)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i]!, q.bc[i]! - q.br)
      hi[i] = Math.max(hi[i]!, q.bc[i]! + q.br)
    }
  const bc: V3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]
  const br = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2
  /** the nearest lock (not an extra piece) */
  const nearest = (x: number, y: number, z: number) => {
    let best = 0
    let bd = Infinity
    locks.forEach((q, i) => {
      if (dist3(x, y, z, q.bc) - q.br > bd) return
      const d = q.dist(x, y, z)
      if (d < bd) {
        bd = d
        best = i
      }
    })
    return best
  }
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  return {
    part: {
      name,
      k: kBody,
      bc,
      br,
      dist(x, y, z) {
        let d = 1e9
        for (const q of pieces) {
          const dx = x - q.bc[0]
          const dy = y - q.bc[1]
          const dz = z - q.bc[2]
          const r = d + k + q.br
          if (dx * dx + dy * dy + dz * dz > r * r) continue
          d = smin(d, q.dist(x, y, z), k)
        }
        return d
      },
      info(x, y, z, out) {
        locks[nearest(x, y, z)]!.info(x, y, z, out)
      },
    },
    paths,
    lens,
    at(p) {
      const i = nearest(...p)
      locks[i]!.info(...p, info)
      return { i, t: info.t }
    },
    along: (p) => polyNearest(paths[0]!, p),
  }
}

/** the arc-length fraction (0 … 1) of the point of a polyline nearest p */
function polyNearest(pts: V3[], p: V3) {
  let best = Infinity
  let at = 0
  let acc = 0
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!
    const ab = sub(pts[i]!, a)
    const l = Math.hypot(...ab)
    const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (l * l || 1)))
    const d = Math.hypot(...sub(p, add(a, ab, k)))
    if (d < best) {
      best = d
      at = acc + k * l
    }
    acc += l
  }
  return at / (acc || 1)
}

// ── shape ───────────────────────────────────────────────────────────────────
/**
 * The neck leans forward off the withers like a real horse's (about 45°, not straight up): its points (and the mane's
 * and the gullet's) are authored upright and swung forward by NECK_LEAN about NECK_BASE; the head rides along with the
 * poll without turning (its own pitch stays HEAD_PITCH), so it carries out in front of the chest.
 */
const NECK_BASE: V3 = [0.2, 0.9, 0]
const NECK_LEAN = 0.3
const lean = (p: V3): V3 => {
  const c = Math.cos(NECK_LEAN)
  const sn = Math.sin(NECK_LEAN)
  const [dx, dy] = [p[0] - NECK_BASE[0], p[1] - NECK_BASE[1]]
  return [NECK_BASE[0] + dx * c + dy * sn, NECK_BASE[1] - dx * sn + dy * c, p[2]]
}
/** the poll as authored (upright), and where the lean takes it: everything on the head moves by that */
const POLL_UPRIGHT: V3 = [0.52, 1.47, 0]
const HEAD_SHIFT = sub(lean(POLL_UPRIGHT), POLL_UPRIGHT)
const onHead = (p: V3): V3 => add(p, HEAD_SHIFT)
/** the barrel: a trim capsule, chest → rump, held well off the ground by the long legs */
const CHEST: V3 = [0.24, 0.8, 0]
const RUMP: V3 = [-0.25, 0.82, 0]
const BARREL_R: [number, number] = [0.205, 0.2]
/** the arched neck: rising steeply off the withers, bending forward under the head (a crest curving up) */
const NECK_PTS: V3[] = (
  [
    [0.2, 0.9, 0],
    [0.25, 1.13, 0],
    [0.355, 1.345, 0],
    [0.49, 1.46, 0],
  ] as V3[]
).map(lean)
/** broad where it meets the withers and the chest, slimming toward the throat latch */
const NECK_R = [0.2, 0.158, 0.13, 0.116]
/** the underside of the neck (the gullet): from the breast up to under the jaw, so the underline runs as one gentle
 * curve from the jaw to the chest instead of curving in under the head */
const GULLET_PTS: V3[] = [lean([0.33, 0.95, 0]), lean([0.42, 1.14, 0]), onHead([0.5, 1.28, 0])]
const GULLET_R = [0.115, 0.085, 0.066]

/** The head's frame: its centre (the cranium) and pitch (+ = muzzle up); the face runs down and forward, fairly upright. */
export const HEAD_C: V3 = onHead([0.6, 1.5, 0])
const HEAD_PITCH = -0.88
/** the whole head is drawn this much bigger than its head-local numbers (1: a little over a real horse's head for the
 * body, so it stays a toy without the head swamping the chest head-on) */
const HEAD_K = 1.0
const HC = Math.cos(HEAD_PITCH)
const HS = Math.sin(HEAD_PITCH)
/** head-local (x forward along the face, y up off the forehead, z left) → caballo space */
const hdir = (l: V3): V3 => [l[0] * HC - l[1] * HS, l[0] * HS + l[1] * HC, l[2]]
const hat = (l: V3): V3 => add(HEAD_C, hdir(l), HEAD_K)
const hr = (r: V3): V3 => mul(r, HEAD_K)
/** caballo space → head-local */
const hlocal = (p: V3): V3 => {
  const q = mul(sub(p, HEAD_C), 1 / HEAD_K)
  return [q[0] * HC + q[1] * HS, -q[0] * HS + q[1] * HC, q[2]]
}
const HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
/** the muzzle's end bulb (head-local) */
const MUZZLE_END: V3 = [0.39, -0.07, 0]
/** the round cheek at the back of the jaw, and the chin under the upper lip (head-local) */
const JOWL: V3 = [0.0, -0.15, 0]
const CHIN: V3 = [0.37, -0.15, 0]

/** leg keys, and each leg's hip → knee (hock) → fetlock (left legs at +z) */
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const LEG_X: Record<LegKey, number> = { FL: 0.3, FR: 0.3, BL: -0.24, BR: -0.24 }
/** how far out each pair stands (the fores a little wider, under the broad chest) */
const LEG_Z = { F: 0.155, B: 0.115 }
export const HIP_Y = 0.7
/** the knee's height (the hind legs' hock sits a little higher, and back) */
const kneeY = (k: LegKey) => (k[0] === 'B' ? 0.37 : 0.34)
/** the hoof: a short, slightly flared cone under each leg, its sole cut flat on the ground and its toe a little
 * forward; its top edge (3 tile rows) is where the bare hoof starts */
const HOOF = { top: 0.075, rTop: 0.044, rSole: 0.058, toe: 0.014 }
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
/** where the knee (hock) is in legPts: the lower leg's bone turns there */
const KNEE_I = 2
/**
 * Hip → forearm (gaskin) → knee (hock) → cannon → fetlock → pastern, with each point's radius: a full forearm
 * narrowing to a slim cannon, a soft swell at the fetlock joint and a narrower pastern over the flared hoof. The hind
 * leg angles back to the hock and forward again down the cannon.
 */
const LEG_SHAPE: Record<'F' | 'B', [number, number, number][]> = {
  // [x offset, y, radius]
  F: [
    [0, HIP_Y, 0.085],
    [0.012, 0.5, 0.072],
    [0.012, 0.34, 0.052],
    [0.008, 0.2, 0.042],
    [0.01, 0.118, 0.047],
    [0.018, 0.085, 0.04],
  ],
  B: [
    [0, HIP_Y, 0.1],
    [-0.045, 0.52, 0.078],
    [-0.09, 0.37, 0.054],
    [-0.075, 0.22, 0.042],
    [-0.066, 0.118, 0.047],
    [-0.056, 0.085, 0.04],
  ],
}
const legPts = (k: LegKey): V3[] => LEG_SHAPE[k[0] as 'F' | 'B'].map(([dx, y]): V3 => [LEG_X[k] + dx, y, LEG_Z[k[0] as 'F' | 'B'] * legSide(k)])
const legR = (k: LegKey) => LEG_SHAPE[k[0] as 'F' | 'B'].map(([, , r]) => r)
/** the joints' swellings (offsets from the knee/hock point, radii): the front knee's round cap in front, the point
 * of the hock behind; and the fetlock joint's */
const JOINT: Record<'F' | 'B', { at: V3; r: V3 }> = {
  F: { at: [0.012, 0.004, 0], r: [0.052, 0.058, 0.054] },
  B: { at: [-0.022, 0.012, 0], r: [0.05, 0.062, 0.05] },
}
const FETLOCK = { r: [0.05, 0.034, 0.05] as V3, back: -0.008 }
/** the hind leg's thigh (offset from its hip point, radii): the hindquarters' mass, carrying the body's outline down
 * behind to the gaskin and in front to the stifle, so the hind leg isn't a stick under a round barrel */
const THIGH = { at: [-0.035, -0.07, 0] as V3, r: [0.165, 0.16, 0.09] as V3, k: 0.06 }
/** legs are unioned with each other this softly (the fox's: enough to close slivers, far too little to grow a web),
 * and that union is blended onto the body by LEG_K */
const LEG_UNION_K = 0.008
const LEG_K = 0.07

/** the ears: small upright pointed cones, fullest low, with a fine tip */
const EAR_LEN = 0.17
const EAR_R: [number, number][] = [
  [0, 0.054],
  [0.25, 0.061],
  [0.5, 0.054],
  [0.72, 0.039],
  [0.88, 0.021],
  [1, 0.005],
]
/** front-to-back thickness as a fraction of the width: rounded, only a little flattened */
const EAR_FLAT = 0.76
/** the front face's cup: a tube running up the ear just in front of it, sunk in. Its radius and depth are fractions of
 * the ear's radius there, so it is narrower than the face and leaves a raised rim all round (a real hollow, not a dent) */
const EAR_CUP = { r: 0.66, depth: 0.85 }
/** how much darker the cup's deepest point is (baked into the body's `shade`) */
const EAR_CUP_SHADE = { dark: 0.58, depth: 0.03 }
/** how far the cupped face turns outward from straight ahead (rad) */
const EAR_FACE = 0.3

/** the tail: a short high-set dock off the top of the rump, then a plume of wavy locks down to the hocks */
export const TAIL_ROOT: V3 = [-0.38, 0.98, 0]
const DOCK_PTS: V3[] = [
  [-0.36, 0.97, 0],
  [-0.45, 0.985, 0],
  [-0.51, 0.94, 0],
]
const DOCK_R = [0.062, 0.057, 0.052]
/** the plume's locks (control points): the middle one, one in front of it (a little to the left) and one behind it (a
 * little to the right), together off the dock, then parting from about half-way down, each in its own soft S, so from
 * the side the plume is three wavy strands fanning back, ending at different heights (a spray of ends, not a blunt
 * cut) */
const TAIL_CTRL: V3[][] = [
  [
    [-0.49, 0.96, 0],
    [-0.555, 0.88, 0],
    [-0.595, 0.77, 0],
    [-0.615, 0.66, 0],
    [-0.64, 0.55, 0],
    [-0.665, 0.45, 0],
    [-0.69, 0.36, 0],
  ],
  [
    [-0.49, 0.96, 0.012],
    [-0.55, 0.87, 0.022],
    [-0.58, 0.76, 0.028],
    [-0.585, 0.65, 0.034],
    [-0.58, 0.55, 0.04],
    [-0.595, 0.46, 0.044],
    [-0.62, 0.39, 0.048],
  ],
  [
    [-0.49, 0.96, -0.012],
    [-0.56, 0.89, -0.022],
    [-0.615, 0.79, -0.028],
    [-0.65, 0.68, -0.034],
    [-0.69, 0.58, -0.04],
    [-0.73, 0.5, -0.044],
    [-0.76, 0.43, -0.048],
  ],
]
/** a lock's half-width along it (it lies flat, facing sideways, TAIL_FLAT as thick): slim at the dock, slimmer still
 * where the locks part, flaring a little near the end, then rounding off (its paper cards carry on past it) */
const TAIL_LOCK_W: [number, number][] = [
  [0, 0.044],
  [0.2, 0.046],
  [0.5, 0.042],
  [0.8, 0.054],
  [0.93, 0.042],
  [1, 0.018],
]
/** the tail's locks' colours (middle, front, back): each lock one colour its whole length */
const TAIL_COLORS: Region[] = ['hotpink', 'yellow', 'turquoise']
const TAIL_FLAT = 0.7
/** the tail's second bone starts this far down the plume */
const TAIL2_T = 0.42

/** the side the mane falls on (−z: the horse's right; head-on it hangs on the viewer's right) */
const MANE_Z = -1
/** The mane's spine: a line through the neck's core from the withers to the poll; the locks are laid round it. */
const MANE_AXIS: V3[] = [lean([0.12, 0.88, 0]), lean([0.195, 1.11, 0]), lean([0.305, 1.335, 0]), lean([0.46, 1.48, 0]), onHead([0.56, 1.54, 0])]
/**
 * The mane, as one continuous mass: the neck's surface lifted by a thickness and cut to the mane's outline, in
 * coordinates round the spine (u along it, withers 0 … poll 1; θ round the neck from the crest's top, + toward the
 * right side). From `from` to `to` along the spine, from `start` (a little over the crest onto the left side, so the
 * crest is full from both sides) down to the hem: `hem` between the locks' tips, and `tip` further (long and short in
 * turn) at each lock's pointed tip, so the lower edge is scalloped. `locks` locks, slanting back `shear` locks per
 * radian as they fall, in a soft S (`wave`); `th` thick, the grooves between locks `groove` of that, a little fuller
 * along the crest (`crest`), thinning toward the tips (`thin`); edges rounded by `edge`.
 */
const MANE = {
  from: 0.08,
  to: 0.985,
  start: -0.34,
  hem: 1.4,
  tip: [0.72, 0.44],
  locks: 7,
  shear: 0.42,
  wave: 0.12,
  th: 0.06,
  groove: 0.75,
  crest: 0.015,
  thin: 0.2,
  edge: 0.014,
}
/** only what stands this far off the neck is painted as mane */
const MANE_OFF = 0.012

/** bone pivots */
export const NECK_PIVOT: V3 = [0.22, 0.95, 0]
export const POLL: V3 = onHead(POLL_UPRIGHT)

/** the cup's depth along the ear (0 root … 1 tip): none at the root and the tip */
const earCupEnv = (u: number) => smooth(0.05, 0.3, u) * (1 - smooth(0.68, 0.92, u))

interface Ear {
  part: Part
  /** the ear before its cup is carved (how deep a point sits in the cup), and the cup itself */
  solid: Part
  cup: Part
  base: V3
  /** its first direction (up the ear) */
  dir: V3
  /** is p over the cup's hollow (inside its rim, on the ear's front), wherever the paint grid samples it */
  inCup(p: V3): boolean
}

/** One ear: a round cone chain, flattened front to back, face cupped, standing up off the poll. */
function earPart(side: 1 | -1): Ear {
  // rooted on top of the poll, close together
  const base = hat([-0.075, 0.125, 0.082 * side])
  const d = norm([0.06, 1, 0.2 * side])
  // the cupped face looks forward and a little outward
  const fv = norm(tangent(norm([Math.cos(EAR_FACE), 0, Math.sin(EAR_FACE) * side]), d))
  const n = 10
  const pts: V3[] = []
  const radii: number[] = []
  for (let s = 0; s <= n; s++) {
    const u = s / n
    // curling inward toward the pointed tip, like an alert horse's
    pts.push(add(add(base, d, EAR_LEN * u), [0, 0, -side], 0.05 * u ** 2.5))
    radii.push(lerpTable(EAR_R, u))
  }
  const solid = squashed(tube(side === 1 ? 'earL' : 'earR', pts, radii, 0.035, fv), base, fv, EAR_FLAT)
  // the cup: a tube a little narrower than the ear, just in front of its face and sunk into it
  const cupR = radii.map((R) => R * EAR_CUP.r)
  const cupPts = pts.map((p, s): V3 => add(p, fv, radii[s]! * EAR_FLAT + cupR[s]! - radii[s]! * EAR_CUP.depth * earCupEnv(s / n)))
  const cup = tube('cup', cupPts, cupR, 0)
  // (by where p lies across the ear, not by how deep: the paint grid's cells are coarse next to the cup, and a cell
  // centred in the ear's wall behind the hollow must still paint the hollow's tiles)
  const inCup = (p: V3) => {
    let s = 0
    let best = Infinity
    pts.forEach((q, i) => {
      const e = dist3(...p, q)
      if (e < best) {
        best = e
        s = i
      }
    })
    const o = sub(p, pts[s]!)
    const front = dot(o, fv)
    const lat = Math.hypot(...sub(tangent(o, d), mul(fv, front)))
    return front > -0.4 * radii[s]! && lat < cupR[s]! * 0.92 && earCupEnv(s / n) > 0.2
  }
  return { part: { ...solid, dist: (x, y, z) => -smin(-solid.dist(x, y, z), cup.dist(x, y, z), 0.01) }, solid, cup, base, dir: d, inCup }
}

export const EARS = [earPart(1), earPart(-1)] as const

/** A leg: the tapered tube with its knee (hock) and fetlock swellings and its hoof blended on, and its sole cut flat
 * (one part, so the union between legs stays tiny). */
function legPart(k: LegKey): Part {
  const pts = legPts(k)
  const leg = tube(`leg${k}`, pts, legR(k), LEG_K)
  const j = JOINT[k[0] as 'F' | 'B']
  const knee = ellipsoid('knee', add(pts[KNEE_I]!, j.at), j.r, 0)
  const fet = pts[pts.length - 2]!
  const fetlock = ellipsoid('fetlock', add(fet, [FETLOCK.back, 0, 0]), FETLOCK.r, 0)
  const thigh = k[0] === 'B' ? ellipsoid('thigh', add(pts[0]!, THIGH.at), THIGH.r, 0) : null
  const [x, , z] = pts[pts.length - 1]!
  const hoof = tube('hoof', [[x + HOOF.toe, 0.03, z], [x, HOOF.top, z]], [HOOF.rSole, HOOF.rTop], 0)
  return {
    ...leg,
    br: leg.br + 0.1,
    dist: (px, py, pz) => {
      let d = smin(leg.dist(px, py, pz), knee.dist(px, py, pz), 0.035)
      if (thigh) d = smin(d, thigh.dist(px, py, pz), THIGH.k)
      d = smin(d, fetlock.dist(px, py, pz), 0.025)
      d = smin(d, hoof.dist(px, py, pz), 0.022)
      return -smin(-d, py, 0.01)
    },
  }
}

/** Everything but the mane (which is laid on this) and the legs. */
function bodyParts(): Part[] {
  const parts: Part[] = []
  parts.push(tube('torso', [CHEST, RUMP], BARREL_R, 0))
  parts.push(ellipsoid('belly', [-0.01, 0.78, 0], [0.33, 0.19, 0.2], 0.08))
  // a deep rounded chest, and a round croup a little higher than the withers' back
  parts.push(ellipsoid('breast', [0.28, 0.82, 0], [0.14, 0.18, 0.18], 0.08))
  // the chest's two rounded muscles in front, over the fore legs: from the front, a broad chest with a soft V where the
  // neck comes down between them
  for (const side of [1, -1]) parts.push(ellipsoid('breast', [0.35, 0.79, 0.13 * side], [0.095, 0.13, 0.105], 0.045))
  parts.push(ellipsoid('croup', [-0.27, 0.86, 0], [0.2, 0.18, 0.19], 0.08))
  parts.push(ellipsoid('withers', [0.13, 0.98, 0], [0.13, 0.08, 0.1], 0.08))
  parts.push(tube('neck', NECK_PTS, NECK_R, 0.1))
  parts.push(tube('gullet', GULLET_PTS, GULLET_R, 0.1))
  // (blended wide into the neck, so the throat latch and the poll are soft, not a pinched crease)
  parts.push(ellipsoid('cranium', HEAD_C, hr([0.16, 0.15, 0.135]), 0.12, HEAD_AXES))
  // round cheeks at the back of the jaw: the jaw line runs from under them forward to the chin
  // (blended less than the cranium, so its round back edge still reads against the throat)
  parts.push(ellipsoid('jowl', hat(JOWL), hr([0.15, 0.125, 0.135]), 0.05, HEAD_AXES))
  // the face tapers from the cheeks into the muzzle, which is no wider than the face above it
  parts.push(tube('muzzle', [hat([0.06, -0.025, 0]), hat([MUZZLE_END[0] - 0.05, MUZZLE_END[1], 0])], [0.1 * HEAD_K, 0.076 * HEAD_K], 0.08, hdir([0, 1, 0])))
  parts.push(ellipsoid('muzzleEnd', hat(MUZZLE_END), hr([0.08, 0.078, 0.08]), 0.07, HEAD_AXES))
  // the lower jaw: its underside a straight firm line from the chin back up to the round cheek (blended little, so the
  // line reads), and the chin a soft knob under the upper lip
  parts.push(tube('jaw', [hat(CHIN), hat([JOWL[0] + 0.06, JOWL[1] - 0.075, 0])], [0.05 * HEAD_K, 0.07 * HEAD_K], 0.035))
  parts.push(ellipsoid('chin', hat(CHIN), hr([0.058, 0.046, 0.056]), 0.03, HEAD_AXES))
  for (const e of EARS) parts.push(e.part)
  parts.push(tube('dock', DOCK_PTS, DOCK_R, 0.05))
  // last, and blended on only a little, so its edge stays a crisp cloth edge
  parts.push(sarapePart(parts.filter((q) => BARREL.has(q.name))))
  return parts
}

const BARREL = new Set(['torso', 'belly', 'breast', 'croup', 'withers'])
/** what the mane lies on */
const UNDER_MANE = new Set(['torso', 'breast', 'withers', 'neck', 'gullet', 'cranium', 'jowl', 'jaw'])
/** The sarape as a thin slab over the barrel: the barrel's surface lifted SARAPE.th, cut to the blanket's rectangle
 * (from x0 to x1, down to its lower edge) with softly rounded edges. */
function sarapePart(barrel: Part[]): Part {
  const f = fieldOf(barrel)
  return {
    name: 'sarape',
    k: 0.005,
    bc: [(SARAPE.x0 + SARAPE.x1) / 2, 0.84, 0],
    br: 0.36,
    dist(x, y, z) {
      const rect = Math.max(SARAPE.x0 - x, x - SARAPE.x1, SARAPE.edge - y)
      return -smin(-(f(x, y, z) - SARAPE.th), -rect, 0.008)
    },
    info(_x, _y, _z, out) {
      out.t = 0
      out.a = 0
      out.r = 0
    },
  }
}

/** The plume's locks, sampled smooth: flat, facing sideways (so from the side the plume is broad), blended into one. */
function tailLocks(): Locks {
  const paths = TAIL_CTRL.map((c) => spline(c, 5))
  const locks = paths.map((pts, i) => ribbon(`tail${i}`, pts, widths(pts, TAIL_LOCK_W, i ? 0.9 : 1), pts.map((): V3 => [0, 0, 1]), TAIL_FLAT))
  return lockPart('tail', paths, locks, 0.02, 0.04)
}

/** The body's field: everything but the legs blended in order, the legs unioned with each other (LEG_UNION_K), then
 * that union blended onto the body (LEG_K). */
function horseField(parts: Part[]): Field {
  const legs = parts.filter((p) => p.name.startsWith('leg'))
  const body = fieldOf(parts.filter((p) => !p.name.startsWith('leg')))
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

/** a ribbon's half-width along it from a profile (0 root … 1 tip) */
const widths = (pts: V3[], prof: [number, number][], k = 1) => {
  const l = polyLen(pts)
  let acc = 0
  return pts.map((p, i) => {
    if (i) acc += Math.hypot(...sub(p, pts[i - 1]!))
    return lerpTable(prof, acc / l) * k
  })
}

/** The mane's spine as segments (start, direction, length, where it starts along the whole), for maneFrame. */
const MANE_SEGS = (() => {
  const total = polyLen(MANE_AXIS)
  let acc = 0
  return MANE_AXIS.slice(0, -1).map((a, i) => {
    const ab = sub(MANE_AXIS[i + 1]!, a)
    const len = Math.hypot(...ab)
    const seg = { a, dir: mul(ab, 1 / len), len, u0: acc / total, du: len / total }
    acc += len
    return seg
  })
})()
const MANE_LEN = polyLen(MANE_AXIS)

/** A point in the mane's coordinates: u along the spine, θ round it from the crest's top (+ toward the mane's side),
 * r off it. */
function maneFrame(x: number, y: number, z: number): { u: number; th: number; r: number } {
  let best = Infinity
  let u = 0
  let th = 0
  let r = 0
  for (const g of MANE_SEGS) {
    const px = x - g.a[0]
    const py = y - g.a[1]
    const pz = z - g.a[2]
    const s = Math.min(g.len, Math.max(0, px * g.dir[0] + py * g.dir[1] + pz * g.dir[2]))
    const dx = px - g.dir[0] * s
    const dy = py - g.dir[1] * s
    const dz = pz - g.dir[2] * s
    const d2 = dx * dx + dy * dy + dz * dz
    if (d2 >= best) continue
    best = d2
    u = g.u0 + (g.du * s) / g.len
    // the crest's side of the spine: the spine's direction turned back a quarter turn (the spine lies in z = 0)
    th = Math.atan2(MANE_Z * dz, -g.dir[1] * dx + g.dir[0] * dy)
    r = Math.sqrt(d2)
  }
  return { u, th, r }
}

/** How much of the mane's length and thickness it has at u: none past its ends, easing in over the withers and the
 * poll. */
const maneEnds = (u: number) => smooth(MANE.from, MANE.from + 0.14, u) * (0.45 + 0.55 * smooth(MANE.to, MANE.to - 0.12, u))

/** Which lock a point of the mane is on (w: its index plus how far across it, 0 … 1), from u and θ: the locks slant
 * back as they fall, in a soft S. */
const maneLock = (u: number, th: number) => (MANE.locks * (u - MANE.from)) / (MANE.to - MANE.from) + MANE.shear * Math.max(0, th) + MANE.wave * Math.sin(2.4 * Math.max(0, th))

/** A lock's end (s across it, 0 … 1): 1 at its middle, 0 at its edges, rounded (a soft wavy end, not a point), with
 * a sharp notch between two locks. */
const maneTip = (s: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, s))) ** 0.6

/** The hem's angle at u on lock w (long and short locks in turn). */
function maneHem(u: number, w: number) {
  const i = Math.floor(w)
  const s = w - i
  return MANE.start + (MANE.hem - MANE.start + MANE.tip[((i % 2) + 2) % 2]! * maneTip(s)) * maneEnds(u)
}

interface Mane {
  part: Part
  /** where a point is on the mane: which lock (i) and how far down it (t, 0 crest … 1 hem); θ itself */
  at(p: V3): { i: number; t: number; th: number }
  /** each lock's tip (for the cards hanging off it) */
  tips: { p: V3; n: V3; long: boolean; i: number }[]
  /** how deep in a groove between two locks a point is (0 … 1), for the baked shade */
  groove(p: V3): number
}
/** how much darker the grooves between the mane's locks get (baked `shade`), so each lock reads */
const MANE_GROOVE_SHADE = 0.45

/**
 * The mane: the neck's surface (`neck`, the field of the parts under it) lifted by the mane's thickness and cut to its
 * outline (see MANE), so it is one continuous mass from the withers to the poll, lying on the neck with no gaps. Its
 * locks are shallow ridges on it with grooves between, slanting back as they fall, each tapering to a pointed tip at
 * the scalloped hem.
 */
function manePart(neck: Field, f: Field): Mane {
  /** the grooves between locks, from just past the crest down to the notches between the locks' ends (so each
   * lock reads as its own strand of hair) */
  const grooveAt = (u: number, th: number, w: number) =>
    smooth(0.05, 0.45, th) * (1 - Math.sin(Math.PI * (w - Math.floor(w)))) ** 2 * (1 - 0.3 * smooth(-0.3, 0, th - maneHem(u, w)))
  const thick = (u: number, th: number, w: number) => {
    const groove = MANE.groove * grooveAt(u, th, w)
    const hem = maneHem(u, w)
    const toTip = smooth(-0.55, 0, th - hem)
    return (MANE.th * (1 - groove) * (1 - MANE.thin * toTip) + MANE.crest * (1 - smooth(-0.1, 0.6, th))) * (0.35 + 0.65 * maneEnds(u))
  }
  const dist = (x: number, y: number, z: number) => {
    const { u, th, r } = maneFrame(x, y, z)
    const w = maneLock(u, th)
    const hem = maneHem(u, w)
    // how steeply the hem's angle changes across a lock (so its distance stays about a distance at the pointed tips)
    const s = w - Math.floor(w)
    const slope = Math.min(4, MANE.tip[0]! * 1.6 * (MANE.locks / ((MANE.to - MANE.from) * MANE_LEN)) * r * Math.max(0.05, 1 - Math.abs(2 * s - 1)) ** -0.2)
    const out = Math.max(((th - hem) * r) / Math.sqrt(1 + slope * slope), (MANE.start - th) * r, (MANE.from - u) * MANE_LEN, (u - MANE.to) * MANE_LEN, r - 0.34)
    const layer = neck(x, y, z) - thick(u, th, w)
    return -smin(-layer, -out, MANE.edge)
  }
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of MANE_AXIS)
    for (let j = 0; j < 3; j++) {
      lo[j] = Math.min(lo[j]!, p[j]! - 0.3)
      hi[j] = Math.max(hi[j]!, p[j]! + 0.3)
    }
  const bc: V3 = mul(add(lo, hi), 0.5)
  const br = Math.hypot(...sub(hi, lo)) / 2
  const at = (p: V3) => {
    const { u, th } = maneFrame(...p)
    const w = maneLock(u, th)
    const hem = maneHem(u, w)
    return { i: Math.floor(w), t: Math.min(1, Math.max(0, (th - MANE.start) / (hem - MANE.start))), th }
  }
  // each lock's end: where the lock's middle meets the hem (found by stepping down it), just inside its rounded edge
  const tips: Mane['tips'] = []
  for (let i = 0; i < MANE.locks; i++) {
    let u = MANE.from + ((MANE.to - MANE.from) * (i + 0.5)) / MANE.locks
    let th = MANE.hem
    for (let it = 0; it < 4; it++) {
      th = maneHem(u, i + 0.5) - 0.06
      u = MANE.from + ((MANE.to - MANE.from) * (i + 0.5 - MANE.shear * th - MANE.wave * Math.sin(2.4 * th))) / MANE.locks
    }
    if (u < MANE.from + 0.12 || u > MANE.to - 0.06) continue
    const { c, a } = polyAt(MANE_AXIS, u)
    const T: V3 = [-a[1], a[0], 0]
    const hit = hitSurface(f, c, add(mul(T, Math.cos(th)), [0, 0, MANE_Z * Math.sin(th)]), 0.6)
    tips.push({ ...hit, long: i % 2 === 0, i })
  }
  const info = (x: number, y: number, z: number, o: PartInfo) => {
    o.t = at([x, y, z]).t
    o.a = 0
    o.r = 0
  }
  const groove = (p: V3) => {
    const { u, th } = maneFrame(...p)
    return grooveAt(u, th, maneLock(u, th))
  }
  return { part: { name: 'mane', k: 0.012, bc, br, dist, info }, at, tips, groove }
}

/**
 * The forelock's locks, each [where its root sits over the poll, how far down the brow it falls, its drift sideways
 * (head-local z per unit of fall: + the horse's left) at its root and its tip, its width]: a long one falling a little
 * off-centre to about eye level, a shorter one to each side, parting from it, so the coat shows between them.
 */
const FORELOCK: { from: number; to: number; z: [number, number]; w: number }[] = [
  { from: -0.34, to: 1.16, z: [0, -0.12], w: 1 },
  { from: -0.26, to: 0.8, z: [0.13, 0.36], w: 0.86 },
  { from: -0.22, to: 0.68, z: [-0.14, -0.4], w: 0.8 },
]
/** how far the locks stand off the brow: already off it at the root (they spring from a tuft at the poll), further at
 * the tips (a shadow line under them) */
const FORELOCK_LIFT = { root: 0.022, tip: 0.05 }
/** the locks' thickness as a fraction of their width: round, not flat strips */
const FORELOCK_FLAT = 0.85

/** The forelock: a small tuft from between the ears falling forward over the brow, three separate flat locks (see
 * FORELOCK), each tapering to a point that lifts a little off the brow, so it overhangs. */
function forelockPart(f: Field): Locks {
  const paths: V3[][] = []
  const locks: Part[] = []
  for (const l of FORELOCK) {
    const pts: V3[] = []
    const ns: V3[] = []
    const ws: number[] = []
    const n = 16
    for (let s = 0; s <= n; s++) {
      const t = s / n
      const psi = l.from + (l.to - l.from) * t
      // rays from the skull's centre over the forehead (head-local)
      const zz = l.z[0] + (l.z[1] - l.z[0]) * t ** 1.3
      const hit = hitSurface(f, HEAD_C, hdir(norm([Math.sin(psi), Math.cos(psi), zz])), 0.5)
      const w = FORELOCK_W(t) * l.w
      // (arching up off the poll, then falling clear of the brow)
      const lift = FORELOCK_LIFT.root * Math.sin(Math.PI * Math.min(1, t * 1.6)) + FORELOCK_LIFT.tip * smooth(0.25, 1, t) ** 1.3
      pts.push(add(hit.p, hit.n, w * FORELOCK_FLAT * 0.8 + lift))
      ns.push(hit.n)
      ws.push(w)
    }
    paths.push(pts)
    locks.push(ribbon(`forelock${paths.length}`, pts, ws, ns, FORELOCK_FLAT))
  }
  // the tuft they spring from, between the ears
  const tuft = ellipsoid('tuft', hat([-0.05, 0.155, 0]), hr([0.05, 0.04, 0.05]), 0, HEAD_AXES)
  return lockPart('forelock', paths, locks, 0.012, 0.018, [tuft])
}
/** the forelock's locks' half-width: full at the root, tapering to a point */
const FORELOCK_W = (t: number) =>
  lerpTable(
    [
      [0, 0.03],
      [0.35, 0.036],
      [0.75, 0.024],
      [1, 0.006],
    ],
    t,
  )

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['chestnut', 'red', 'cream', 'pink', 'hotpink', 'orange', 'yellow', 'turquoise', 'white', 'green', 'hoof'] as const
export type Region = (typeof REGIONS)[number]
export const PALETTE: Record<Region, Rgb> = {
  // a warm cinnamon chestnut
  chestnut: [0xc8, 0x70, 0x36],
  cream: [0xfa, 0xec, 0xd2],
  pink: [0xf4, 0x9a, 0xae],
  // the mane's and tail's stripes
  hotpink: [0xee, 0x2a, 0x8a],
  yellow: [0xfb, 0xcc, 0x1e],
  turquoise: [0x1c, 0xbd, 0xbd],
  white: [0xfb, 0xf8, 0xf2],
  // the sarape's (a Saltillo blanket's deep red, orange and green, with white)
  red: [0xc8, 0x1c, 0x2c],
  orange: [0xf6, 0x7a, 0x14],
  green: [0x1f, 0x8a, 0x4c],
  hoof: [0x3a, 0x27, 0x22],
}
/** regions without paper (plain colour) */
export const BARE_REGIONS: Region[] = ['hoof']
export const CABALLO_PAPER = (tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTE[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})
/** the mane's locks' colours, withers to poll: one colour per lock, each running the lock's whole length (hair, not
 * stripes across it) */
const MANE_COLORS: Region[] = ['turquoise', 'hotpink', 'yellow', 'turquoise', 'hotpink', 'yellow', 'hotpink']
const maneColor = (i: number) => MANE_COLORS[Math.min(MANE_COLORS.length - 1, Math.max(0, i))]!
/** the forelock's locks' colours */
const FORELOCK_COLORS: Region[] = ['hotpink', 'yellow', 'turquoise']
/** every stripe colour used anywhere (no outline flaps on them) */
const BANDS = new Set<Region>(['hotpink', 'orange', 'yellow', 'turquoise', 'white', 'red', 'green'])

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** the socks' tops, per leg (FL, FR, BL, BR): whole tile rows (rows are TILE_H tall from y = 0), all different, each
 * with one row of pink cuff above it */
const SOCK: Record<LegKey, number> = { FL: 0.225, FR: 0.2, BL: 0.275, BR: 0.15 }
/**
 * The sarape: a blanket draped over the barrel behind the withers, from x0 to x1, standing only `th` proud of the coat
 * (thin cloth: a hem you can see, with no step on top), its lower edge at height `edge` on each flank. Its stripes step
 * down the flanks by height, on whole tile rows (rows are TILE_H tall from y = 0) with no jitter, so every band is clean
 * and all are two rows. Above `seam` the back's tiles lie flat on the back (see SARAPE_BIAS), below it the flanks'.
 */
const SARAPE = { x0: -0.3, x1: 0.05, edge: 0.7, th: 0.012, seam: 0.95 }
/** every band two tile rows (so none reads wider than the rest at the ends): red over the back and down to two rows
 * below the seam (so the tiles either side of the plane change are all one colour), white, orange, green, and red
 * again along the hem */
const SARAPE_BANDS: [number, Region][] = [
  [0.9, 'red'],
  [0.85, 'white'],
  [0.8, 'orange'],
  [0.75, 'green'],
  [-1, 'red'],
]
const SARAPE_PAD = 0.01
/** the diamond on the back (half-lengths along and across the spine, and its rings from the centre out) */
const SARAPE_DIAMOND: { a: number; b: number; rings: [number, Region][] } = {
  a: 0.15,
  b: 0.16,
  rings: [
    [0.3, 'green'],
    [0.62, 'white'],
    [0.92, 'orange'],
  ],
}
/** fringe strips per side */
const SARAPE_FRINGE_N = 20
/** the sarape's fringe colours */
const SARAPE_FRINGE: Region[] = ['red', 'orange', 'green', 'white']

/** the cream muzzle's edge (head-local x where it crosses the muzzle's middle, and how far back it slants per unit up
 * the face) */
const MUZZLE_CREAM = { at: 0.315, slant: 0.45 }
const HEAD_PARTS = new Set(['cranium', 'jowl', 'muzzle', 'muzzleEnd', 'jaw', 'chin'])
const BODY_PARTS = new Set(['torso', 'belly', 'breast', 'croup', 'withers', 'sarape'])

interface PaintCtx {
  mane: Mane
  forelock: Locks
  tail: Locks
}

/**
 * Band layout. `jit` is ±half a tile (model units) per region cell, so every boundary steps.
 * Body, neck and head are painted by position; ears, mane, tail and legs by their own coordinates.
 */
function regionOf(name: string, info: PartInfo, jit: number, p: V3, c: PaintCtx): Region {
  const [x, y] = p
  if (name.startsWith('leg')) {
    // dark bare hooves, then a cream sock up to a whole tile row, then one row of pink cuff: no jitter, so each ring
    // is whole
    const k = name.slice(3) as LegKey
    if (y < HOOF.top) return 'hoof'
    if (y < SOCK[k]) return 'cream'
    if (y < SOCK[k] + TILE_H) return 'hotpink'
    if (y < HIP_Y - 0.1) return 'chestnut'
  }
  // one colour per mane lock (no jitter: the lock's own edges)
  if (name === 'mane') return maneColor(c.mane.at(p).i)
  if (name === 'forelock') return FORELOCK_COLORS[c.forelock.at(p).i]!
  // each tail lock its own colour down its whole length (strands, not rings round one tube)
  if (name === 'tail') return TAIL_COLORS[c.tail.at(p).i]!
  if (name === 'earL' || name === 'earR') {
    // the cup's hollow (what the cup carved away from the ear) is pink; the raised rim round it stays chestnut (see
    // EAR_CUP)
    const ear = EARS[name === 'earL' ? 0 : 1]
    return ear.inCup(p) ? 'pink' : 'chestnut'
  }
  if (HEAD_PARTS.has(name)) {
    const l = hlocal(p)
    // a cream muzzle and lips only: in front of one clean edge across the muzzle, reaching back a little further on
    // the front of the face (where the blaze flows into it) than underneath, so the jaw and the round cheek stay
    // chestnut (calm edges: little jitter, so no stray chips of one colour in the other)
    if (l[0] + MUZZLE_CREAM.slant * (l[1] - MUZZLE_END[1]) + jit * 0.2 > MUZZLE_CREAM.at) return 'cream'
    // the blaze: a cream stripe down the middle of the face from a star between the eyes to the muzzle, widening as
    // it goes and flaring into the muzzle (no jitter: its edges step only with the tiles, no chips)
    const w = 0.03 + 0.024 * smooth(0.02, 0.3, l[0]) + 0.035 * smooth(0.25, 0.34, l[0])
    if (l[0] > -0.03 && (l[1] > 0 || (l[0] > 0.22 && l[1] > MUZZLE_END[1])) && Math.abs(l[2]) < w) return 'cream'
    return 'chestnut'
  }
  // the blanket (the slab itself, and what the coat under its rim shows); the tops of the hind legs, inside the
  // barrel's flank, take it too
  // (a little past its ends, so the coat's tiles at the foot of its edge take its colour too, not a chestnut notch)
  // (on the back, above the seam, the tiles' rows run across the spine and are not jittered: no pad there, so the
  // top's ends line up with the flanks')
  const pad = y > SARAPE.seam ? 0 : SARAPE_PAD
  if (name === 'sarape' || ((BODY_PARTS.has(name) || name.startsWith('leg')) && x > SARAPE.x0 - pad && x < SARAPE.x1 + pad && y > SARAPE.edge)) {
    // the woven diamond in the middle of the back, stepped tile by tile (a Saltillo sarape's medallion)
    if (y > SARAPE.seam) {
      const d = Math.abs(x - (SARAPE.x0 + SARAPE.x1) / 2) / SARAPE_DIAMOND.a + Math.abs(p[2]) / SARAPE_DIAMOND.b
      for (const [below, r] of SARAPE_DIAMOND.rings) if (d < below) return r
    }
    for (const [from, r] of SARAPE_BANDS) if (y >= from) return r
  }
  return 'chestnut'
}

/** `core` is the body's field without the mane: only what stands off it is the mane's. */
function paint(parts: Part[], min: V3, dims: V3, c: PaintCtx, core: Field, body: Field): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        // (only cells near the surface are ever looked up)
        if (Math.abs(body(...p)) > VOX * 4) continue
        let best = VOX * 3
        let part: Part | null = null
        for (const q of parts) {
          if (dist3(...p, q.bc) - q.br > best) continue
          if ((q.name === 'mane' || q.name === 'forelock') && core(...p) < MANE_OFF) continue
          const d = q.dist(...p)
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part) continue
        part.info(...p, info)
        const jit = (hash(i, j, k, 1) - 0.5) * TILE_H
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(part.name, info, jit, p, c))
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
/** root · neck · head · ears · tail (dock, plume) · mane · upper legs (at the hips) · lower legs (at the knees) */
export const BONES = ['root', 'neck', 'head', 'earL', 'earR', 'tail', 'tail2', 'mane', 'upFL', 'upFR', 'upBL', 'upBR', 'lowFL', 'lowFR', 'lowBL', 'lowBR'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 2, 0, 5, 1, 0, 0, 0, 0, 8, 9, 10, 11]
export const HEAD_BONE = 2
export const TAIL_BONE = 5
export const MANE_BONE = 7
const UP_BONE = 8
const LOW_BONE = 12
/** the mane bone turns about the crest (this line, through its pivot) */
export const MANE_PIVOT: V3 = lean([0.2, 1.24, 0])
export const MANE_CREST_DIR: V3 = norm(sub(lean([0.42, 1, 0]), lean([0, 0, 0])))
/** the plume's bone starts TAIL2_T down its middle lock */
const TAIL2_PIVOT: V3 = polyAt(spline(TAIL_CTRL[0]!, 5), TAIL2_T).c
/** each bone's pivot, in rest-pose caballo space */
export const BONE_PIVOT: V3[] = [
  [0, 0, 0],
  NECK_PIVOT,
  POLL,
  EARS[0].base,
  EARS[1].base,
  TAIL_ROOT,
  TAIL2_PIVOT,
  MANE_PIVOT,
  ...LEGS.map((k) => legPts(k)[0]!),
  ...LEGS.map((k) => legPts(k)[KNEE_I]!),
]

/** skinning groups: parts that move together (the mane is left out: it takes whatever it sits on) */
const GROUP_OF: Record<string, number> = {
  torso: 0,
  belly: 0,
  breast: 0,
  croup: 0,
  withers: 0,
  sarape: 0,
  neck: 1,
  gullet: 1,
  cranium: 2,
  jowl: 2,
  muzzle: 2,
  muzzleEnd: 2,
  jaw: 2,
  chin: 2,
  forelock: 2,
  earL: 3,
  earR: 4,
  dock: 5,
  tail: 5,
  ...Object.fromEntries(LEGS.map((k, i) => [`leg${k}`, 6 + i] as const)),
}
const GROUPS = 10
/** how quickly a vertex's weight falls off with its distance to a group, past the nearest one */
const SKIN_TAU = 0.03

/** Bone weights (all 16) for a rest-pose point on the body. */
function skinner(parts: Part[], mane: Mane, tail: Locks) {
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (dist3(...p, q.bc) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    // only the nearest leg counts, so no vertex between two legs is pulled by both (no web when they swing apart)
    let leg = 6
    for (let g = 7; g < 10; g++) if (d[g]! < d[leg]!) leg = g
    for (let g = 6; g < 10; g++) if (g !== leg) d[g] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    // the mane rides the neck and head under it, never the ears beside it
    const onMane = mane.part.dist(...p) < m
    if (onMane) {
      d[3] = d[4] = Infinity
      m = Infinity
      for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    }
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    for (let g = 0; g < 5; g++) w[g] = e[g]! / sum
    // the tail: the dock and the plume's top ride the first bone, the rest of the plume the second
    const tw = e[5]! / sum
    if (tw > 1e-6) {
      const past = tail.part.dist(...p) < d[5]! + 0.002 ? smooth(TAIL2_T - 0.08, TAIL2_T + 0.08, tail.at(p).t) : 0
      w[TAIL_BONE] = tw * (1 - past)
      w[TAIL_BONE + 1] = tw * past
    }
    // each leg splits between its upper and lower bone at the knee
    for (let i = 0; i < 4; i++) {
      const lw = e[6 + i]! / sum
      const ky = kneeY(LEGS[i]!)
      const low = smooth(ky + 0.05, ky - 0.05, p[1])
      w[UP_BONE + i] = lw * (1 - low)
      w[LOW_BONE + i] = lw * low
    }
    // the mane's locks hand over to the mane bone toward their tips (not where they lie on the head)
    if (onMane) {
      const k = smooth(0.25, 0.9, mane.at(p).t) * (1 - w[HEAD_BONE]!)
      for (let b = 0; b < w.length; b++) w[b] = w[b]! * (1 - k)
      w[MANE_BONE] = k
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
/**
 * The mouth, per side, in caballo space (the side view's plane): [x, y, groove radius] from the corner, lifted at the
 * back of the muzzle, running forward nearly level along the lower lip (so in profile it reads as a closed smile, not
 * a line down the face). Each is cast sideways onto the muzzle.
 */
const MOUTH_CTRL: [number, number, number][] = [
  [0.712, 1.112, 0.0042],
  [0.73, 1.094, 0.005],
  [0.755, 1.08, 0.0058],
  [0.78, 1.072, 0.006],
  [0.8, 1.068, 0.006],
]
/** the front arc: rays level from a point inside the muzzle (x, y), turning `th` each way from straight ahead (a
 * little down, `drop`) */
const MOUTH_FRONT = { at: [0.419, -0.11, 0] as V3, th: 1.35, drop: -0.08, steps: 12, r: 0.006 }
/** samples along the finished line (smoothed and dropped back onto the surface) */
const MOUTH_STEPS = 72
/** the mouth's ink line: the amount added to the distance from it (see tileMaterial's `line`) */
const MOUTH_LINE = { side: -0.0056, front: -0.005 }
/** the upper lip's bead radius */
const LIP = 0.0075
/** The mouth's and nostrils' ink: a dark crease along the groove's floor and the nostrils' insides, deeper where they
 * are sunk furthest. */
export const MOUTH_INK: Ink = [
  { below: 0.0028, color: [0x6a, 0x2a, 0x1e] },
  { below: -0.0045, color: [0x2a, 0x10, 0x0c] },
]
/**
 * The nostrils: big commas carved into the front corners of the muzzle, splayed outward: [direction from the muzzle's
 * end (head-local, z per side), radii along / across / deep].
 */
const NOSTRIL_AT: V3 = [0.6, 0.4, 0.78]
const NOSTRIL_HEAD: V3 = [0.021, 0.016, 0.02]
const NOSTRIL_TAIL: V3 = [0.029, 0.01, 0.017]
/** how much darker the nostrils' insides get (baked `shade`) */
const NOSTRIL_SHADE = { dark: 0.45, depth: 0.014 }

/** Eyes, nostrils and mouth, placed on the plain body field `f`; `carve` cuts them in, `inkAt` and `shadeAt` colour them. */
function face(f: Field, eyeScale: number) {
  const S = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    // on the sides of the head, turned forward enough that both show from the front (and look ahead from it)
    const { p, n } = hitSurface(f, hat([0.03, 0.0, 0]), hdir([0.47, 0.34, 0.8 * side]))
    return { p: add(p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: norm([1, -0.12, 0]) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * S), r: 0.078 * S }))

  // nostrils: on the muzzle's front corners, the tail slanting up and outward (so from the front the pair splay)
  const up = hdir([0, 1, 0])
  const nostrils: Part[] = []
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, hat(MUZZLE_END), hdir(norm([NOSTRIL_AT[0], NOSTRIL_AT[1], NOSTRIL_AT[2] * side])))
    const along = norm(tangent(add(up, [0, 0, side], 0.7), n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.004), NOSTRIL_HEAD, 0, [along, across, n]))
    nostrils.push(ellipsoid('nostril', add(add(p, along, 0.026), n, 0.003), NOSTRIL_TAIL, 0, [along, across, n]))
  }

  // mouth: one narrow groove from a small lifted corner at the back of the muzzle on one side, forward nearly level
  // along the lower lip, round the muzzle's lower front and back to the other corner, the upper lip swelling over it
  const rough: { p: V3; r: number }[] = []
  const sideLine = (side: number) =>
    MOUTH_CTRL.map(([x, y, r]) => ({ p: hitSurface(f, [x, y, 0], [0, 0, side], 0.6).p, r }))
  rough.push(...sideLine(1))
  for (let i = 1; i < MOUTH_FRONT.steps; i++) {
    const th = MOUTH_FRONT.th * (1 - (2 * i) / MOUTH_FRONT.steps)
    const { p } = hitSurface(f, hat(MOUTH_FRONT.at), norm([Math.cos(th), MOUTH_FRONT.drop, Math.sin(th)]), 0.6)
    rough.push({ p, r: MOUTH_FRONT.r })
  }
  rough.push(...sideLine(-1).reverse())
  // resampled evenly by length, smoothed (so the sides flow into the front arc) and dropped back onto the surface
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
  const pts: V3[] = []
  const upper: V3[] = []
  const normals = line.map((p) => gradient(f, ...p))
  line.forEach((p, i) => {
    const n = normals[i]!
    const r = radii[i]!
    // (the lip swells above the level groove: world up)
    const u = norm(tangent([0, 1, 0], n))
    const P = add(p, n, -r * 0.3)
    pts.push(P)
    upper.push(add(add(P, u, r * 0.95), n, r * 0.25 - LIP * 0.3))
    // the ink runs a little under the groove's middle, on its lower wall, which still shows from above past the lip
    line[i] = add(p, u, -r * 0.35)
  })
  const grooves: Part[] = [tube('groove', pts, radii, 0)]
  const lips: Part[] = [tube('lip', upper, radii.map((r) => Math.max(LIP, r * 0.8)), 0)]
  /** how much finer the mouth's ink line is along it (0 one corner … 1 the other): finer round the front, fading out
   * at the corners */
  const lineTaper = (t: number) => {
    const mid = Math.abs(t - 0.5) * 2
    return MOUTH_LINE.side + (MOUTH_LINE.front - MOUTH_LINE.side) * (1 - smooth(0.12, 0.34, mid)) + 0.004 * smooth(0.94, 1, mid)
  }
  const mouthC: V3 = mul(line.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / line.length)
  const mouthR = Math.max(...line.map((q) => Math.hypot(...sub(q, mouthC)))) + 0.06
  /** The mouth's ink line at p (see tileMaterial's `line`): the offset to the nearest point of the line along the
   * surface, and the taper there. */
  const lineAt = (p: V3): [number, number, number, number] => {
    if (dist3(...p, mouthC) > mouthR) return [0.1, 0, 0, 0]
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

  const near = (g: Part, p: V3, m: number) => dist3(...p, g.bc) - g.br < m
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
      for (const s of sockets) d = -smin(-d, dist3(x, y, z, s.c) - s.r, 0.02)
      for (const l of lips) if (near(l, p, 0.05)) d = smin(d, l.dist(x, y, z), 0.014)
      for (const g of grooves) if (near(g, p, 0.05)) d = -smin(-d, g.dist(x, y, z), 0.008)
      for (const o of nostrils) if (near(o, p, 0.03)) d = -smin(-d, o.dist(x, y, z), 0.008)
      return d
    }
  /** The nostrils' ink: only past a little depth, so the rim still reads by shading, and darkest deepest in. */
  const inkAt = (p: V3) => {
    const depth = Math.max(0, -f(...p))
    const o = nearest(nostrils, p, 0.03)
    return o < 0.05 ? o + 0.007 - 1.5 * depth : 1
  }
  /** a baked darkening deep in the nostrils */
  const shadeAt = (p: V3) => {
    if (nearest(nostrils, p, 0.03) > 0.01) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / NOSTRIL_SHADE.depth))
    return 1 - NOSTRIL_SHADE.dark * k * k * (3 - 2 * k)
  }
  const nose = hitSurface(f, hat(MUZZLE_END), hdir([1, 0.2, 0])).p
  return { eyes, nose, mouth: line, carve, inkAt, lineAt, shadeAt }
}

// ── flaps ───────────────────────────────────────────────────────────────────
const tint = (rgb: Rgb, k: number): Rgb => [rgb[0] * k, rgb[1] * k, rgb[2] * k]
/** the share of sampled flaps kept, per bone (BONES order): a sparse fringe along the body's outline (the back and
 * rump, the flanks' and belly's edge, the neck, the upper legs); none on the face, the ears, the mane, the tail or the
 * lower legs (the hair's free edges get cards instead) */
const FLAP_KEEP = [0.14, 0.12, 0, 0, 0, 0, 0, 0, 0.1, 0.1, 0.1, 0.1, 0, 0, 0, 0]

/**
 * Silhouette flaps over the body, grouped by the bone they ride on, thinned per bone (FLAP_KEEP). None on the stripes
 * (the mane, tail and sarape keep clean bands with cards at their edges), the hooves, the cream (face, socks), the face
 * or the belly's underside, so those outlines stay calm. The legs' hang down, the rest lie down and back.
 */
function bodyFlaps(body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[], hair: Part[]): Flap[][] {
  const toward = norm([-1, -0.45, 0])
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => Math.hypot(p[0] - a.p[0], p[1] - a.p[1], p[2] - a.p[2]) < a.r)) return null
      // (nor on or right under the hair)
      if (hair.some((h) => h.dist(...p) < 0.03)) return null
      const r = regionAt(tiles, p)
      if (r === 'hoof' || r === 'cream' || BANDS.has(r)) return null
      const b = dominant(weights(p))
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? PALETTE[r] : null
    },
    (p) => {
      const b = dominant(weights(p))
      if (b === 3 || b === 4) return EARS[b - 3]!.dir
      return b >= UP_BONE ? [0, -1, 0] : toward
    },
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    // none right under the belly (seen from below it would be a shag rug), nor on the throat under the jaw
    if (b === 0 && f.n[1] < -0.9) continue
    if (b === 1 && f.n[0] > 0.3 && f.n[1] < -0.2) continue
    if (b === 3 || b === 4 || f.n[1] > 0.6) {
      // the ears and the top of the back: small and nearly flat, so the outline stays smooth
      f.scale *= 0.6
      f.lift *= 0.5
    }
    out[b]!.push(f)
  }
  return out
}

/** The card kinds, so the stage can give each its own look: the mane's and forelock's strips, the tail's, the sarape's. */
export type CardKind = 'hair' | 'tail' | 'sarape'

/**
 * Fixed paper cards (../paper/flaps.ts surface mode), only at free edges: a few short curled strips off each mane
 * lock's end and each forelock lock's tip, raking back and fanning, a few off each tail lock's end, and a fringe
 * along the sarape's lower edge on both sides. Grouped by kind, then by bone.
 */
function paperCards(f: Field, tiles: Tiles, weights: (p: V3) => Float64Array, mane: Mane, forelock: Locks, tail: Locks): Record<CardKind, Flap[][]> {
  const out: Record<CardKind, Flap[][]> = { hair: BONES.map(() => []), tail: BONES.map(() => []), sarape: BONES.map(() => []) }
  const rand = seeded(29)
  /** `per` cards fanned round the end of a lock (its path's last stretch): rooted on its surface (cast from inside it
   * along `out`) a little before the tip, continuing along it and fanning `spread` rad across it */
  const lockEnd = (kind: CardKind, path: V3[], at: number, per: number, outward: V3, spread: number, color: Region, scale: number) => {
    const j = Math.round(at * (path.length - 1))
    const q = path[j]!
    const along = norm(sub(path[path.length - 1]!, path[Math.max(0, j - 2)]!))
    const o = norm(tangent(outward, along))
    const across = norm(cross(along, o))
    for (let c = 0; c < per; c++) {
      const k = per > 1 ? c / (per - 1) - 0.5 : 0
      const hit = hitSurface(f, add(q, across, k * 0.02), o, 0.2)
      out[kind][dominant(weights(hit.p))]!.push({
        p: add(hit.p, hit.n, -0.003),
        n: hit.n,
        dir: norm(add(add(along, across, k * spread + (rand() - 0.5) * 0.25), [0, -1, 0], 0.3)),
        lift: 0.12 + rand() * 0.12,
        color: tint(PALETTE[color], 0.94 + rand() * 0.12),
        scale: scale * (0.85 + rand() * 0.3),
      })
    }
  }
  // the mane's: two or three short strips off each lock's rounded end, raking back and fanning out (paper hangs,
  // curled), in the lock's colour
  for (const tip of mane.tips) {
    const per = tip.long ? 3 : 2
    // (in an upright sheet facing out to the side, whichever way the hem's surface turns)
    const n = norm([0.35 * tip.n[0], 0, tip.n[2]])
    const side = norm(cross(n, [0, 1, 0]))
    for (let c = 0; c < per; c++) {
      const k = c / (per - 1) - 0.5
      const p = add(tip.p, side, k * 0.024)
      out.hair[dominant(weights(p))]!.push({
        p: add(p, tip.n, -0.004),
        n,
        // (down and back, fanned along the hem, and a little out off the neck)
        dir: norm(add(add([-0.4, -1, 0], side, k * 0.9 + (rand() - 0.5) * 0.2), n, 0.2)),
        lift: 0.14 + rand() * 0.12,
        color: tint(PALETTE[maneColor(tip.i)], 0.94 + rand() * 0.12),
        scale: 0.85 + rand() * 0.3,
      })
    }
  }
  // the forelock's: a pair off the long middle lock's tip, one off each side lock's, all straight on down the lock (never
  // across the eyes)
  forelock.paths.forEach((path, i) => lockEnd('hair', path, 0.88, i ? 1 : 2, sub(path[path.length - 1]!, HEAD_C), 0.25, FORELOCK_COLORS[i]!, i ? 0.6 : 0.75))
  // the tail's: three off each lock's end, alternately on its two faces
  tail.paths.forEach((path, i) => {
    lockEnd('tail', path, 0.9, 2, [0, 0, 1], 0.45, TAIL_COLORS[i]!, 1)
    lockEnd('tail', path, 0.93, 2, [0, 0, -1], 0.45, TAIL_COLORS[i]!, 1)
  })
  // the sarape's fringe: a row of short strips hanging off its lower edge on each side, rooted on the coat just under
  // the cloth's edge
  for (const side of [1, -1])
    // (not quite to the corners, so none hangs loose past the blanket's rounded ends)
    for (let c = 0; c < SARAPE_FRINGE_N; c++) {
      // (evenly along the hem, rooted on the cloth's face just above its lower edge, so each hangs off the hem itself)
      const x = SARAPE.x0 + 0.014 + ((SARAPE.x1 - SARAPE.x0 - 0.028) * c) / (SARAPE_FRINGE_N - 1)
      const hit = hitSurface(f, [x, SARAPE.edge + 0.007, 0], [0, 0, side], 0.5)
      out.sarape[0]!.push({
        p: add(hit.p, hit.n, -0.002),
        n: norm([0, 0, side]),
        dir: [0, -1, 0],
        lift: 0.12 + rand() * 0.03,
        // (the colours in turn, like a woven fringe)
        color: tint(PALETTE[SARAPE_FRINGE[c % SARAPE_FRINGE.length]!], 0.96 + rand() * 0.08),
        scale: 0.95 + rand() * 0.1,
      })
    }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Caballo {
  /** the whole body, skinned to BONES; it carries `ink` (the nostrils), `inkLine` (the mouth), `shade` (the ear cups'
   * and nostrils' baked shadow) and `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  /** silhouette flaps per bone */
  flaps: Flap[][]
  /** free-edge cards per kind, per bone */
  cards: Record<CardKind, Flap[][]>
}

function bounds(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  // nothing reaches below the ground or wider than the ears and flanks
  min[1] = Math.max(min[1]!, -0.04)
  min[2] = Math.max(min[2]!, -0.34)
  max[2] = Math.min(max[2]!, 0.34)
  max[1] = Math.min(max[1]!, 1.92)
  return { min, max }
}

/**
 * The face (the head bone's own skin forward of the brow) lays its tiles on the forward plane (x): the fairly upright
 * face faces forward and up about equally, where the two planes would otherwise tie and shard down its middle.
 */
const FACE_BIAS = 0.34
const FACE_FROM: [number, number] = [-0.1, -0.02]
const BELLY_BIAS = 0.3
/** the neck's sides keep their tiles on the side plane (z) up to the crest */
const NECK_BIAS = 0.25
const HAIR_BIAS = 0.3
const EAR_BIAS = 0.5
const SARAPE_BIAS = 0.45

/**
 * A field that is exact only near its surface: sampled first on a coarse grid (cell `H`); where every coarse corner
 * round a point is further than `band` from the surface (on the same side), it returns the corners' trilinear blend
 * instead, which has the right sign and roughly the right size. The mesher and the painter only need the exact field
 * where the surface is, so this keeps the bake fast however many hair ribbons the body has.
 */
function banded(f: Field, min: V3, max: V3, H: number, band: number): Field {
  const dims = [0, 1, 2].map((i) => Math.ceil((max[i]! - min[i]!) / H) + 2) as V3
  const [ni, nj, nk] = dims
  const v = new Float32Array(ni * nj * nk)
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) v[i + ni * (j + nj * k)] = f(min[0] + i * H, min[1] + j * H, min[2] + k * H)
  return (x, y, z) => {
    const fx = (x - min[0]) / H
    const fy = (y - min[1]) / H
    const fz = (z - min[2]) / H
    const i = Math.floor(fx)
    const j = Math.floor(fy)
    const k = Math.floor(fz)
    if (i < 0 || j < 0 || k < 0 || i >= ni - 1 || j >= nj - 1 || k >= nk - 1) return f(x, y, z)
    const o = i + ni * (j + nj * k)
    const c = [v[o]!, v[o + 1]!, v[o + ni]!, v[o + ni + 1]!, v[o + ni * nj]!, v[o + ni * nj + 1]!, v[o + ni * nj + ni]!, v[o + ni * nj + ni + 1]!]
    const lo = Math.min(...c)
    const hi = Math.max(...c)
    if (lo < band && hi > -band) return f(x, y, z)
    const u = fx - i
    const w = fy - j
    const t = fz - k
    const a = c[0]! + (c[1]! - c[0]!) * u
    const b = c[2]! + (c[3]! - c[2]!) * u
    const d = c[4]! + (c[5]! - c[4]!) * u
    const e = c[6]! + (c[7]! - c[6]!) * u
    const g = a + (b - a) * w
    const h = d + (e - d) * w
    return g + (h - g) * t
  }
}
/** the coarse grid's cell and the band round the surface where the field is exact (a coarse cell's diagonal, and some) */
const BAND = { H: 0.044, band: 0.1 }

/** `simplify`: null keeps the mesher's full grid (for comparison, ?mesh=full). */
export function buildCaballo(eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Caballo {
  const tail = tailLocks()
  const core = [...bodyParts(), tail.part, ...LEGS.map(legPart)]
  const coreField = horseField(core)
  // (the mane lies on the neck and the parts round it only: cheaper to evaluate than the whole body, and it never
  // climbs the ears)
  const mane = manePart(fieldOf(core.filter((q) => UNDER_MANE.has(q.name))), coreField)
  const forelock = forelockPart(coreField)
  const parts = [...core, mane.part, forelock.part]
  const sarape = parts.find((q) => q.name === 'sarape')!
  const plain = horseField(parts)
  const { eyes, nose, mouth, carve, inkAt, lineAt, shadeAt } = face(plain, eyeScale)
  const f = carve(plain)
  const b = bounds(parts, 0.04)
  // (the mesher and the painter only need the exact field near the surface: `banded` skips it elsewhere)
  const fast = banded(f, b.min, b.max, BAND.H, BAND.band)
  const body = surfaceNets(fast, b.min, b.max, MESH_H)
  const weights = skinner(parts, mane, tail)
  const pos = body.attributes.position as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const bias = new Float32Array(pos.count * 3)
  // the ink bands and the baked shade are interpolated between vertices: where they are, the vertices stay put
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    ink[i] = inkAt(p)
    inkLine.set(lineAt(p), i * 4)
    // the ear cups darken toward their deepest point, and the nostrils inside
    let sh = shadeAt(p)
    for (const e of EARS) {
      if (dist3(...p, e.solid.bc) > e.solid.br) continue
      const k = Math.min(1, Math.max(0, -e.solid.dist(...p) / EAR_CUP_SHADE.depth))
      sh = Math.min(sh, 1 - EAR_CUP_SHADE.dark * k * k * (3 - 2 * k))
    }
    const line = inkLine.subarray(i * 4, i * 4 + 3)
    lock[i] = ink[i]! < INK_KEEP || Math.hypot(line[0]!, line[1]!, line[2]!) < INK_KEEP || sh < 0.999 ? 1 : 0
    // (the mane's grooves shade softly over whole locks: no need to keep the fine mesh there)
    if (mane.part.dist(...p) < 0.006) sh *= 1 - MANE_GROOVE_SHADE * mane.groove(p)
    shade[i] = sh
    const w = weights(p)
    const hx = hlocal(p)[0]
    // the ears lay their tiles on the forward plane all over, so the cup's edge doesn't shard between planes
    bias[i * 3] = FACE_BIAS * w[HEAD_BONE]! * smooth(FACE_FROM[0], FACE_FROM[1], hx) + EAR_BIAS * (w[3]! + w[4]!)
    // the belly's sides keep their tiles on the side plane (z) down to where it turns under
    // (the mane's and the tail's locks too: their rounded edges would otherwise flip tiles between planes lock by lock)
    const hair = Math.min(mane.part.dist(...p), tail.part.dist(...p)) < 0.006 ? HAIR_BIAS : 0
    bias[i * 3 + 2] = BELLY_BIAS * w[0]! * smooth(0.72, 0.62, p[1]) + NECK_BIAS * w[1]! + hair
    // the sarape: the flanks' plane up to its seam, the back's above it (its top band), with no noise between
    if (sarape.dist(...p) < 0.008) {
      const top = smooth(SARAPE.seam - 0.012, SARAPE.seam + 0.012, p[1])
      bias[i * 3 + 1] = bias[i * 3 + 1]! + SARAPE_BIAS * top
      bias[i * 3 + 2] = bias[i * 3 + 2]! + SARAPE_BIAS * (1 - top)
    }
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  addSkin(body, weights)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(parts, b.min, dims, { mane, forelock, tail }, coreField, fast)
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), { p: nose, r: 0.12 }, ...mouth.map((p) => ({ p, r: 0.04 }))]
  // the flaps are scattered over the full mesh, so they sit the same with or without simplification
  const flaps = bodyFlaps(body, tiles, flapSettings, weights, avoid, [mane.part, forelock.part, tail.part])
  return {
    body: simplify ? simplifyMesh(body, simplify, lock) : body,
    tiles,
    eyes,
    flaps,
    cards: paperCards(f, tiles, weights, mane, forelock, tail),
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface CaballoPose {
  /** whole-body bob (model units), breath (a tiny vertical swell, about the ground) and pitch (rad, + = front up,
   * about the barrel's middle) */
  bob: number
  breath: number
  pitch: number
  /** neck raise and head nod (rad, + = up), head turn (+ = toward the horse's left) */
  neck: number
  nod: number
  headYaw: number
  /** per ear [left, right]: lean back (rad) and splay outward (rad) */
  earBack: [number, number]
  earOut: [number, number]
  /** per tail bone [dock, plume]: swing to the side and lift back (rad) */
  tailSwing: [number, number]
  tailLift: [number, number]
  /** the mane: lift off the neck (rad, outward only) and stream back (rad) */
  maneLift: number
  maneBack: number
  /** per leg FL, FR, BL, BR: hip swing (+ = forward) and knee bend (+ = hoof back) */
  hip: [number, number, number, number]
  knee: [number, number, number, number]
}

/** A clean standing pose: square on its legs, ears up, the tail hanging just off the rump. */
export const FROZEN: CaballoPose = {
  bob: 0,
  breath: 1,
  pitch: 0,
  neck: 0,
  nod: 0,
  headYaw: 0,
  earBack: [0, 0],
  earOut: [0.02, 0.02],
  tailSwing: [0, 0],
  tailLift: [0.04, 0],
  maneLift: 0,
  maneBack: 0,
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
}

/** one walk stride (s): longer legs, a longer and slower stride than the burro's */
const STRIDE = 1.4
/** the walk's four beats (fraction of a stride each leg lags): left hind, left fore, right hind, right fore */
const WALK_LAG = [0.25, 0.75, 0, 0.5]
/** one canter stride (s), and its beats: the left hind, then the right hind with the left fore, then the leading right fore */
const CANTER = 0.66
const CANTER_LAG = [0.3, 0.52, 0, 0.3]

/** How much of each motion (1 = as designed, 0 = still) and the stride rate (× the clip's). */
export interface CaballoAmount {
  legs: number
  head: number
  ears: number
  tail: number
  mane: number
  bob: number
  rate: number
}

export const CABALLO_AMOUNT: CaballoAmount = { legs: 1, head: 1, ears: 1, tail: 1, mane: 1, bob: 1, rate: 1 }

const clampPose = (p: CaballoPose): CaballoPose => ({
  ...p,
  // secondary motion never swings through the body: the tail only lifts away from the rump and legs, the mane only off
  // the neck
  tailSwing: [Math.max(-0.5, Math.min(0.5, p.tailSwing[0])), Math.max(-0.45, Math.min(0.45, p.tailSwing[1]))],
  tailLift: [Math.max(-0.03, Math.min(0.9, p.tailLift[0])), Math.max(-0.05, Math.min(0.6, p.tailLift[1]))],
  maneLift: Math.max(0, Math.min(0.45, p.maneLift)),
  maneBack: Math.max(-0.08, Math.min(0.32, p.maneBack)),
})

/** The four-beat walk on the spot, with a slow breath under it. */
export function walkPose(t: number, headYaw = 0, a: CaballoAmount = CABALLO_AMOUNT): CaballoPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const legPh = WALK_LAG.map((l) => ph - 2 * Math.PI * l)
  const hip = legPh.map((q, i) => a.legs * (i < 2 ? 0.34 : 0.3) * Math.sin(q)) as CaballoPose['hip']
  // the knee folds while the leg swings forward (hip angle rising), lifting the hoof clear
  const knee = legPh.map((q) => a.legs * 0.9 * Math.max(0, Math.cos(q)) ** 1.4) as CaballoPose['knee']
  const slow = Math.sin(2 * Math.PI * 0.23 * t)
  return clampPose({
    // a small dip on each beat
    bob: -a.bob * 0.008 * (1 - Math.cos(4 * ph)),
    breath: 1 + 0.006 * Math.sin((2 * Math.PI * t) / 3.4),
    pitch: a.bob * 0.012 * Math.sin(2 * ph),
    // the head nods with each front step
    neck: a.head * 0.05 * Math.sin(2 * ph + 1.1),
    nod: a.head * 0.08 * Math.sin(2 * ph + 0.3),
    headYaw,
    earBack: [a.ears * (0.08 * Math.sin(ph - 0.6) + 0.05 * slow), a.ears * (0.08 * Math.sin(ph + 0.9) - 0.05 * slow)],
    earOut: [0.02 + a.ears * 0.05 * Math.sin(ph + 0.4), 0.02 - a.ears * 0.05 * Math.sin(ph + 0.4)],
    tailSwing: [a.tail * 0.14 * Math.sin(ph + 0.9), a.tail * 0.2 * Math.sin(ph + 0.2)],
    tailLift: [0.06 + a.tail * 0.03 * Math.sin(2 * ph), a.tail * 0.04 * Math.sin(2 * ph - 0.6)],
    // the mane's locks bounce off the neck with each step, trailing it
    maneLift: a.mane * (0.07 + 0.07 * Math.sin(2 * ph - 0.8)),
    maneBack: a.mane * (0.03 + 0.05 * Math.sin(2 * ph - 1.2)),
    hip,
    knee,
  })
}

/**
 * A rocking-horse canter (right lead): the three beats, the body pitching fore and aft over them, the neck pumping,
 * the ears pricked, and the mane and tail streaming back.
 */
export function canterPose(t: number, headYaw = 0, a: CaballoAmount = CABALLO_AMOUNT): CaballoPose {
  const ph = (2 * Math.PI * t * a.rate) / CANTER
  const legPh = CANTER_LAG.map((l) => ph - 2 * Math.PI * l)
  // (the fores reach further forward than back, and fold high as they swing through, so the pair never forms an X
  // under the chest)
  const hip = legPh.map((q, i) => a.legs * (i < 2 ? 0.4 * Math.sin(q) + 0.07 : 0.42 * Math.sin(q))) as CaballoPose['hip']
  const knee = legPh.map((q, i) => a.legs * (i < 2 ? 1.35 : 1.1) * Math.max(0, Math.cos(q)) ** 1.2) as CaballoPose['knee']
  // the front rises as the hinds push off, and drops onto the leading fore
  const rock = Math.sin(ph - 2 * Math.PI * 0.12)
  return clampPose({
    bob: a.bob * (0.025 + 0.025 * Math.sin(ph - 2 * Math.PI * 0.3)),
    breath: 1,
    pitch: a.bob * 0.075 * rock,
    neck: a.head * (0.05 - 0.09 * rock),
    nod: a.head * 0.1 * Math.sin(ph - 2 * Math.PI * 0.12 + 0.9),
    headYaw,
    earBack: [-0.04 + a.ears * 0.05 * Math.sin(ph), -0.04 + a.ears * 0.05 * Math.sin(ph + 0.5)],
    earOut: [0.02, 0.02],
    tailSwing: [a.tail * 0.08 * Math.sin(ph + 0.9), a.tail * 0.14 * Math.sin(ph + 0.2)],
    tailLift: [a.tail * (0.55 + 0.12 * Math.sin(ph - 1.2)), a.tail * (0.3 + 0.15 * Math.sin(ph - 2))],
    // (lifting back off the neck at the top of each stride)
    maneLift: a.mane * (0.28 + 0.14 * Math.sin(ph - 1.5)),
    maneBack: a.mane * (0.25 + 0.07 * Math.sin(ph - 1.8)),
    hip,
    knee,
  })
}

/**
 * Standing about, on a 6 s loop where something is always going on: a slow breath; the head looking round (held
 * turns: toward the viewer, down at the ground, the other way, up and alert); an ear flick every 1.5 s, one ear then
 * the other; a tail swish; and a front hoof pawing at the ground (lift, two scrapes, set down).
 */
const IDLE = 6
export function idlePose(t: number, headYaw = 0, a: CaballoAmount = CABALLO_AMOUNT): CaballoPose {
  const c = ((t % IDLE) + IDLE) % IDLE
  // [yaw, nod] held for 1.5 s each, eased over 0.45 s
  const looks: [number, number][] = [
    [0.5, 0.08],
    [0.3, -0.22],
    [-0.45, 0.02],
    [0, 0.16],
  ]
  const hold = IDLE / looks.length
  const li = Math.floor(c / hold)
  const e = smooth(0, 0.45, c - li * hold)
  const from = looks[(li + looks.length - 1) % looks.length]!
  const to = looks[li]!
  const look = [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e]
  // an ear flick: snapped back, settling over half a second
  const flick = (at: number) => {
    const x = c - at
    return x > 0 ? Math.exp(-x * 4.5) * Math.min(1, x * 14) : 0
  }
  const earL = flick(0.5) + flick(3.5)
  const earR = flick(2) + flick(5)
  // the tail swishes (a travelling S down it) from 1.2 s to 3.4 s
  const sw = smooth(1.2, 1.6, c) * (1 - smooth(3, 3.4, c))
  const swish = Math.sin((c - 1.2) * Math.PI * 1.8)
  // the paw, from 3.2 s to 5.4 s: the fore lifts, scrapes forward and back twice, and sets down
  const env = smooth(3.2, 3.55, c) * (1 - smooth(5, 5.4, c))
  const scrape = Math.sin((c - 3.55) * Math.PI * 2 * 1.1)
  const breath = Math.sin((2 * Math.PI * t) / 3.4)
  return clampPose({
    ...FROZEN,
    bob: a.bob * -0.005 * (1 - breath),
    breath: 1 + a.bob * 0.01 * breath,
    // (the head drops a little to watch the pawing hoof)
    neck: a.head * (0.03 * breath + 0.4 * look[1]! - 0.08 * env),
    nod: a.head * (0.6 * look[1]! + 0.12 * env),
    headYaw: headYaw + a.head * look[0]!,
    earBack: [a.ears * (0.75 * earL - 0.05), a.ears * (0.75 * earR - 0.05)],
    earOut: [0.02 + a.ears * (0.25 * earL + 0.05 * Math.sin(t * 0.9)), 0.02 + a.ears * (0.25 * earR + 0.05 * Math.sin(t * 0.7 + 1))],
    tailSwing: [a.tail * 0.32 * sw * swish, a.tail * 0.45 * sw * Math.sin((c - 1.2) * Math.PI * 1.8 - 0.9)],
    tailLift: [0.05 + a.tail * 0.08 * sw, a.tail * 0.05 * sw],
    maneLift: a.mane * (0.02 * (1 + breath) + 0.05 * Math.abs(look[0]! - to[0]!)),
    maneBack: 0,
    hip: [a.legs * env * (0.3 + 0.14 * scrape), 0, 0, 0],
    knee: [a.legs * env * (0.95 + 0.25 * scrape), 0, 0, 0],
  })
}

/** the body pitches about this point (the barrel's middle) */
const PITCH_C: V3 = [0, 0.8, 0]
const maneAxis = new THREE.Vector3(...MANE_CREST_DIR)
const q1 = new THREE.Quaternion()
const q2 = new THREE.Quaternion()
const Z = new THREE.Vector3(0, 0, 1)

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: CaballoPose) {
  const [root, neck, head, earL, earR, tail, tail2, mane] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  const c = Math.cos(pose.pitch)
  const s = Math.sin(pose.pitch)
  // pitch about the barrel's middle, not the ground
  root.position.set(PITCH_C[0] - (PITCH_C[0] * c - PITCH_C[1] * s), PITCH_C[1] - (PITCH_C[0] * s + PITCH_C[1] * c) + pose.bob, 0)
  root.rotation.set(0, 0, pose.pitch)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  neck.rotation.set(0, 0, pose.neck)
  head.rotation.set(0, -pose.headYaw, pose.nod, 'YZX')
  // + about x swings a left (+z) ear outward; + about z leans it back
  earL.rotation.set(pose.earOut[0], 0, pose.earBack[0])
  earR.rotation.set(-pose.earOut[1], 0, pose.earBack[1])
  // the tail hangs below its pivots: − about z lifts it back off the rump
  tail.rotation.set(pose.tailSwing[0], 0, -pose.tailLift[0])
  tail2.rotation.set(pose.tailSwing[1], 0, -pose.tailLift[1])
  // the mane: turning about the crest lifts its locks off the neck (toward its side); − about z streams them back
  mane.quaternion.multiplyQuaternions(q1.setFromAxisAngle(Z, -pose.maneBack), q2.setFromAxisAngle(maneAxis, -MANE_Z * pose.maneLift))
  for (let i = 0; i < 4; i++) {
    bones[UP_BONE + i]!.rotation.set(0, 0, pose.hip[i]!)
    bones[LOW_BONE + i]!.rotation.set(0, 0, -pose.knee[i]!)
  }
}
