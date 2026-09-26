// PROTOTYPE — el caballo, the piñata horse: a spirited young horse, built procedurally once, standing, then posed by bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a real horse's build (body about as long as the withers are
//             high, big round hindquarters as high as the withers, raised withers, a back long enough for a rider), a
//             long arched flat-sided neck leaning forward off the withers (deep at its base, a gullet filling its lower
//             underside, slimming to a throat latch behind the round jowl, the head carried out and up so the neck's
//             underside runs a real length), a long narrow head (round cheeks at the back of the
//             jaw, a firm jaw line from them to a small chin, a gently tapering face, a soft muzzle no wider than the
//             face), narrow pointed ears close on the poll (chestnut, with a pink hollow carved into each front), four
//             long legs (the fore legs with a muscled forearm tapering to the knee, out of a muscled arm and shoulder;
//             a knee, a hock behind), a
//             fetlock swelling and a neat flared hoof (unioned with each other with a tiny blend before they meet the
//             body, so no web grows between them; a slot between the hind legs up to the stifle, so light shows between
//             them from behind), a MANE (a curtain of heavy locks falling down the neck's right side, its hem
//             hanging free of the neck), a FORELOCK of locks springing off the poll and lifting off the brow, their
//             points sweeping aside in commas, and a TAIL set into the croup's slope
//             (a core with tiers of fringe tongues, like a piñata's tassel), and a SARAPE (a
//             thin blanket draped over the barrel, its hem standing just proud of the coat), all blended with
//             smooth-min. Eye sockets, the mouth (a small closed smile on the cream muzzle only, under a small upper lip,
//             with a thin ink line along it, over a slit and a pocket so the jaw can open it) and two comma nostrils on
//             the muzzle's front, a band of cream over the smile, are carved into it.
//             Caballo space: +x forward (muzzle), +y up (the ground is y = 0), +z the horse's left.
//             The mesher's even grid is split finer round the lips (so opened they have a smooth rim), then thinned
//             (../paper/simplify.ts) to about a third of its triangles, the ink's band edges and the shading pinned.
//   regions — a 3D grid of band regions painted per part (a chestnut coat, a cream blaze down the face into a cream
//             muzzle and lips (the jaw and cheeks stay chestnut), cream socks with a pink cuff above dark bare hooves,
//             pink ear cups, the hair's locks or tiers each its own colour, banded along it (hot pink roots, turquoise,
//             yellow, white), and the sarape's red / white / orange / green stripes stepping down the flanks on whole tile rows, red over
//             the back); ../paper/tileMaterial.ts lays paper tiles over it, one region per tile, so
//             band edges step like cut paper.
//   skin    — body vertices are weighted to 17 bones (root, neck, head, both ears, two tail bones, the mane, an
//             upper and a lower bone per leg, and the jaw) by how near they are to each group of parts, so joints bend
//             smoothly; the mane hands over to its own bone where it stands off the neck, so it can lift and stream;
//             the jaw takes what lies under the mouth's slit, so the lips part along it (the eat clip).
//   flaps   — tile-sized paper sheets at the silhouette only, sparse (../paper/flaps.ts outline mode: a few along the
//             neck's upper side; none on the body, legs, face, hair, stripes, cream or hooves), plus fixed short curled
//             paper cards only at one free edge: a fringe hanging from the sarape's hem.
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
 * The body's simplification: the surface moves at most 0.0036 (under a third of a mesher cell; 0.003 before the mane
 * stood off the neck, whose hollow under the locks costs triangles, 0.0026 before the lips were meshed finer, see
 * LIP_REFINE). The normals' weight is what the tiles need: lower, the paper along a band's edge picks up notches of the
 * neighbouring plane's tiles.
 */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0036, weights: { normal: 8, planeBias: 4 } }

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
 * is an ellipse (or, `slab`, a flat band with round edges: a flat top and a steep edge, so where one lock lies over
 * another the step casts a shadow), in plan its ends are round, so a lock's tip is a soft rounded (or, with `w`
 * tapering to nearly 0, pointed) lobe rather than a sausage end. info: `t` along it (0 … 1), `r` the distance off its
 * middle.
 */
function ribbon(name: string, pts: V3[], w: number[], ns: V3[], flat: number, k = 0, slab = false): Part {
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
    if (slab) {
      // a rounded rectangle (its edges' radius nearly the half-thickness)
      const rr = wb * 0.9
      const qx = q - (wa - rr)
      const qy = Math.abs(dn) - (wb - rr)
      const ox = qx > 0 ? qx : 0
      const oy = qy > 0 ? qy : 0
      return Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0) - rr
    }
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
/** the head carried a little further forward and up than the lean alone puts it (the neck's upper points follow by
 * `neckUp`), so the underside of the neck runs a real length from the throat latch down to the chest instead of the
 * jowl sitting on the breast */
const HEAD_MOVE: V3 = [0.05, 0.11, 0]
const HEAD_SHIFT = add(sub(lean(POLL_UPRIGHT), POLL_UPRIGHT), HEAD_MOVE)
const onHead = (p: V3): V3 => add(p, HEAD_SHIFT)
/** a neck point leaned, then carried `k` (0 at the withers … 1 at the poll) of the way with the head's extra move */
const neckUp = (p: V3, k: number): V3 => add(lean(p), HEAD_MOVE, k)
/**
 * The barrel: a long capsule, chest → loin, held off the ground by legs about as long as the body is deep. A real
 * horse's proportions (H = the height at the withers, ≈ 1.13): the body from the point of the shoulder (x ≈ 0.49) to the
 * point of the buttock (x ≈ −0.77) is about 1.1 H, most of it behind the saddle: raised withers, a back that dips a
 * little where a rider sits just behind them, the loin rising to the point of the hip, then big round hindquarters (the
 * croup as high as the withers, sloping down to the tail; two round QUARTERs reaching down to the stifle in front and
 * the gaskin behind, about 40% of the body's length, the widest part of the horse). Underneath, the belly is deepest
 * just behind the elbow and tucks up toward the flank.
 */
const CHEST: V3 = [0.26, 0.82, 0]
const RUMP: V3 = [-0.4, 0.86, 0]
const BARREL_R: [number, number] = [0.2, 0.19]
/** the belly: deepest at the girth just behind the elbows, rising toward the flank (its back end tucks up in front of
 * the stifle) */
const BELLY = { c: [0.06, 0.8, 0] as V3, r: [0.36, 0.235, 0.225] as V3 }
/** the top of the withers (the rider's ruler: see saddleOf): a long low swell, blended wide, so the top line runs in
 * one smooth line from the end of the crest over the withers into the back (a short tall ridge read as a knob behind
 * the mane) */
const WITHERS = { c: [0.05, 1.035, 0] as V3, r: [0.22, 0.11, 0.085] as V3, k: 0.09 }
/** the back and loin: a long low ellipsoid, so the top line runs from the withers in one soft dip (the seat) up to the
 * croup, with no hollow or bump between them */
const BACK = { c: [-0.18, 0.955, 0] as V3, r: [0.3, 0.125, 0.19] as V3 }
/** the croup: its top as high as the withers just behind the points of the hip, sloping down to the tail's root and
 * rounding back to the points of the buttocks */
const CROUP = { c: [-0.45, 0.975, 0] as V3, r: [0.25, 0.19, 0.2] as V3 }
/** the points of the hip (per side): a soft knob at the front corner of each quarter, under the top line */
const HIP_POINT = { c: [-0.34, 0.965, 0.165] as V3, r: [0.06, 0.05, 0.05] as V3 }
/** the shadowed crease between the quarters behind (baked shade): behind x, within w of the middle, between heights y */
const RUMP_CREASE = { x: -0.62, w: 0.13, y: [0.45, 1.04] as [number, number], dark: 0.6 }
/** the hindquarters' two round masses (per side, z mirrored): from the croup down to the stifle in front and the
 * gaskin behind, the widest part of the horse from behind (well wider than the chest), blended softly into the croup
 * (so no ridge shows along their tops beside the spine); the crease down the middle between them under the tail is
 * carved (CROTCH) */
const QUARTER = { c: [-0.51, 0.8, 0.165] as V3, r: [0.25, 0.25, 0.15] as V3, k: 0.075 }
/** the arched neck: rising in front of the withers (its base low and forward, so the withers stand clear behind it),
 * bending forward under the head (a crest curving up) */
const NECK_PTS: V3[] = [neckUp([0.28, 0.85, 0], 0), neckUp([0.285, 1.12, 0], 0.3), neckUp([0.36, 1.34, 0], 0.75), neckUp([0.49, 1.46, 0], 1)]
/** deep where it meets the withers and the chest (≈ 0.45 H with the gullet), slimming to about 0.25 H at the throat
 * latch behind the round jowl */
const NECK_R = [0.2, 0.15, 0.116, 0.094]
/** the neck is flat-sided (a real neck is about half as wide as it is deep): head-on it is well inside the chest, with
 * the points of the shoulders and the chest's muscles standing out either side of it */
const NECK_SQUASH = 0.78
/** the underside of the neck (the gullet): from the breast up the lower neck, fading out before the throat, so the
 * underline curves in to a throat latch behind the round jowl (the head sits on a slimmer neck, not one wedge) */
const GULLET_PTS: V3[] = [neckUp([0.33, 0.95, 0], 0), neckUp([0.39, 1.1, 0], 0.25), neckUp([0.43, 1.22, 0], 0.5)]
const GULLET_R = [0.1, 0.068, 0.045]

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
// (tucked back and up under the muzzle's front and smaller, so head-on the lower lip is a small soft roll under the
// smile, not a round cup as big as the upper lip)
const CHIN: V3 = [0.357, -0.14, 0]

/** The head's shape (head-local): the cranium's radii and how far its centre drops (a lower dome, a flatter forehead:
 * the user asked for a flatter head), the face's top line (the muzzle tube's start: x, y, radius; higher = a straighter
 * line from the forehead down the nose), and how much longer the muzzle is than the first build's (the muzzle's end,
 * the chin and the mouth move forward by it). */
interface HeadSpec {
  cranium: V3
  drop: number
  face: [number, number, number]
  long: number
}
const HEAD: HeadSpec = { cranium: [0.165, 0.118, 0.13], drop: 0.016, face: [0.07, -0.004, 0.098], long: 0.035 }
const muzzleEndOf = (h: HeadSpec): V3 => [MUZZLE_END[0] + h.long, MUZZLE_END[1], 0]
const chinOf = (h: HeadSpec): V3 => [CHIN[0] + h.long, CHIN[1], 0]
/** the jaw's hinge (head-local, before the head's longer muzzle): just behind the mouth's corners, a little above
 * the slit, so the lower lip swings down and a touch back, and the mouth opens wide at the front and hardly at the
 * corners */
const JAW_HINGE: V3 = [0.338, -0.148, 0]
/** how far (world y) the mouth sits under where it was first drawn: low on the muzzle's front, just above where it
 * turns under into the lower lip (the user: it sat just under the nostrils; lower still, on the turn, the lips met
 * with the lower one tucked behind the upper and its dark inner wall showed as a ragged band). The hinge stays where it
 * was, a little further over the lips. */
const MOUTH_LOWER = 0.007
/** the jaw's hinge in caballo space */
const jawHinge = (h: HeadSpec): V3 => hat([JAW_HINGE[0] + h.long, JAW_HINGE[1], 0])

/** leg keys, and each leg's hip → knee (hock) → fetlock (left legs at +z) */
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const LEG_X: Record<LegKey, number> = { FL: 0.26, FR: 0.26, BL: -0.53, BR: -0.53 }
/** how far out each pair stands (the fores a little wider, under the broad chest) */
const LEG_Z = { F: 0.165, B: 0.145 }
export const HIP_Y = 0.7
/** the knee's height (the hind legs' hock sits a little higher, and back) */
const kneeY = (k: LegKey) => (k[0] === 'B' ? 0.37 : 0.34)
/** the hoof: a short, slightly flared cone under each leg, its sole cut flat on the ground and its toe a little
 * forward; its top edge (3 tile rows) is where the bare hoof starts */
const HOOF = { top: 0.075, rTop: 0.044, rSole: 0.058, toe: 0.014 }
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
/** where the knee (hock) is in legPts: the lower leg's bone turns there */
const KNEE_I = 3
/**
 * Hip → forearm (gaskin) → knee (hock) → cannon → fetlock → pastern, with each point's radius: a full forearm
 * narrowing to a slim cannon, a soft swell at the fetlock joint and a narrower pastern over the flared hoof. The hind
 * leg angles back to the hock and forward again down the cannon.
 */
const LEG_SHAPE: Record<'F' | 'B', [number, number, number][]> = {
  // [x offset, y, radius]
  F: [
    [0, HIP_Y, 0.1],
    [0.012, 0.57, 0.09],
    [0.014, 0.45, 0.07],
    [0.012, 0.34, 0.052],
    [0.008, 0.22, 0.038],
    [0.01, 0.118, 0.046],
    [0.018, 0.085, 0.039],
  ],
  B: [
    [0, HIP_Y, 0.1],
    [-0.06, 0.53, 0.085],
    [-0.1, 0.44, 0.066],
    [-0.128, 0.37, 0.055],
    [-0.122, 0.22, 0.04],
    [-0.116, 0.118, 0.046],
    [-0.106, 0.085, 0.039],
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
/** the hind leg's thigh (offset from its hip point, z outward, radii): the hindquarters' mass, carrying the body's
 * outline down behind to the gaskin and in front to the stifle, so the hind leg isn't a stick under a round barrel;
 * set a little outward, so from behind the two thighs part below the buttocks (not one mass down to the hocks) */
const THIGH = { at: [-0.025, -0.1, 0.03] as V3, r: [0.17, 0.17, 0.1] as V3, k: 0.06 }
/** the fore leg's forearm muscle (offset from its elbow point, z outward, radii): the thickest part of the fore leg,
 * broad at the top where it meets the arm and tapering to the knee (the tube's radii carry the taper on down), about
 * as thick as the hind leg's gaskin from the side, and full from the front too (set a little outward, so head-on the
 * two forearms bulge out past the chest's sides and daylight still shows between them) */
const FOREARM = { at: [0.028, -0.14, 0.014] as V3, r: [0.112, 0.15, 0.09] as V3, k: 0.05 }
/** the upper arm and point of the shoulder (per side, z mirrored; a body part): a muscular mass over the top of each
 * fore leg, blending it into the chest and the shoulder instead of a thin leg stuck under the barrel */
const ARM = { c: [0.3, 0.77, 0.158] as V3, r: [0.14, 0.16, 0.098] as V3, k: 0.065 }
/** the stifle (offset from the hip point, per side outward, radii): the round front of the thigh at the bottom of the
 * quarter, bulging forward under the flank in profile */
const STIFLE = { at: [0.15, -0.075, 0.055] as V3, r: [0.085, 0.095, 0.085] as V3, k: 0.06 }
/** legs are unioned with each other this softly (the fox's: enough to close slivers, far too little to grow a web),
 * and that union is blended onto the body by LEG_K */
const LEG_UNION_K = 0.008
const LEG_K = 0.07

/** the ears: a real horse's, short (about a third of the head's length), narrow, fullest in their lower third and
 * tapering steadily from there to a clear point that curls a little inward (a paddle that stays wide and pinches, or a
 * rounded oval tip, reads as a rabbit's or a mule's); the point is just thick enough for the mesher (a finer one breaks
 * into a ragged spike) */
const EAR_LEN = 0.17
const EAR_R: [number, number][] = [
  [0, 0.038],
  [0.18, 0.041],
  [0.32, 0.04],
  [0.5, 0.033],
  [0.68, 0.024],
  [0.84, 0.015],
  [0.94, 0.0105],
  [1, 0.008],
]
/** front-to-back thickness as a fraction of the width: rounded, only a little flattened (a narrow ear keeps its volume,
 * and a thick rim stands round the cup) */
const EAR_FLAT = 0.92
/** the front face's cup: a tube running up the ear just in front of it, sunk in. Its radius and depth are fractions of
 * the ear's radius there, so it is narrower than the face and leaves a raised rim all round (a real hollow, not a dent) */
const EAR_CUP = { r: 0.7, depth: 0.95 }
/** the pink: only the carved cup (within `open` × the ear's radius of its middle, across it, and in front of `back` ×
 * its radius, so the back's tiles never look it up), from `from` to `to` along the ear; the rim round it, the back, the sides, the base and the point
 * stay chestnut like the poll, so from the side an ear is a chestnut ear with a pink hollow, not a pink horn */
const EAR_PINK = { from: 0.1, to: 0.76, open: 0.64, back: -0.6 }
/** how much darker the cup's deepest point is (baked into the body's `shade`) */
const EAR_CUP_SHADE = { dark: 0.62, depth: 0.016 }
/** how far the cupped face turns outward from straight ahead (rad) */
const EAR_FACE = 0.12
/** where the ears stand on the poll (head-local z of their roots), which way they point (up, a little forward, splayed a
 * little), and how far their tips curve in toward each other */
const EAR_ROOT_Z = 0.062
const EAR_DIR: V3 = [0.1, 1, 0.34]
const EAR_CURL = 0.055

/** the tail: a short high-set dock off the top of the rump, then a plume of wavy locks down to the hocks */
export const TAIL_ROOT: V3 = [-0.62, 1.035, 0]
/** (set into the croup's slope near its end, arching a little off it and turning down behind the buttocks) */
const DOCK_PTS: V3[] = [
  [-0.6, 1.035, 0],
  [-0.675, 1.025, 0],
  [-0.745, 0.965, 0],
]
const DOCK_R = [0.052, 0.052, 0.048]
/** the plume's locks (control points): the middle one, one in front of it (a little to the left) and one behind it (a
 * little to the right), together off the dock, then parting from about half-way down, each in its own soft S, so from
 * the side the plume is three wavy strands fanning back, ending at different heights (a spray of ends, not a blunt
 * cut) */
/** (authored for the old, shorter body: moved back onto the new croup, and the plume's sweep back eased so it hangs
 * close behind the round quarters) */
const tailAt = ([x, y, z]: V3): V3 => [-0.765 + (x + 0.49) * 0.75, y - 0.01 + 0.02 * smooth(0.7, 0.96, y), z * 0.55]
const TAIL_CTRL: V3[][] = (
  [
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
] as V3[][]).map((c) => c.map(tailAt))
/** the tail's second bone starts this far down the plume */
const TAIL2_T = 0.42

/** the side the mane falls on (−z: the horse's right; head-on it hangs on the viewer's right) */
const MANE_Z = -1
/** The mane's spine: a line through the neck's core from the withers to the poll; the locks are laid round it. */
const MANE_AXIS: V3[] = [neckUp([0.2, 0.86, 0], 0), neckUp([0.235, 1.1, 0], 0.3), neckUp([0.305, 1.335, 0], 0.75), neckUp([0.46, 1.48, 0], 1), onHead([0.56, 1.54, 0])]
/** bone pivots */
export const NECK_PIVOT: V3 = [0.22, 0.95, 0]
export const POLL: V3 = onHead(POLL_UPRIGHT)

/** the cup's depth along the ear (0 root … 1 tip): none at the root and the tip */
const earCupEnv = (u: number) => smooth(0.05, 0.3, u) * (1 - smooth(0.7, 0.93, u))

interface Ear {
  part: Part
  /** the ear before its cup is carved (how deep a point sits in the cup), and the cup itself */
  solid: Part
  cup: Part
  base: V3
  /** its first direction (up the ear) */
  dir: V3
  /** which way its cupped face looks */
  face: V3
  /** is p over the cup's hollow or its rim's inner slope (on the ear's front), wherever the paint grid samples it */
  inCup(p: V3): boolean
}

/** One ear: a round cone chain, flattened front to back, face cupped, standing up off the poll. */
function earPart(side: 1 | -1): Ear {
  // rooted on top of the poll, close together
  // (a little lower than a round cranium's top: the flatter dome still holds the ear's root)
  const base = hat([-0.075, 0.1, EAR_ROOT_Z * side])
  const d = norm([EAR_DIR[0], EAR_DIR[1], EAR_DIR[2] * side])
  // the cupped face looks forward and a little outward
  const fv = norm(tangent(norm([Math.cos(EAR_FACE), 0, Math.sin(EAR_FACE) * side]), d))
  const n = 16
  const pts: V3[] = []
  const radii: number[] = []
  for (let s = 0; s <= n; s++) {
    const u = s / n
    // curling inward toward the pointed tip, like an alert horse's
    pts.push(add(add(base, d, EAR_LEN * u), [0, 0, -side], EAR_CURL * u ** 2))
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
    const u = s / n
    if (u < EAR_PINK.from || u > EAR_PINK.to) return false
    // (by how far across the ear it lies, whatever its depth: a column through the hollow, in front of the ear's
    // back, as wide as the cup's opening. A tile's colour is looked up where its centre falls on the tangent plane of
    // each of its pixels, which on the cup's curved walls lands in front of or behind the surface: by depth, a tile
    // came out pink with chestnut flecks)
    const o = sub(p, pts[s]!)
    const along = norm(sub(pts[Math.min(n, s + 1)]!, pts[Math.max(0, s - 1)]!))
    const f = dot(o, fv)
    const lat = sub(sub(o, mul(fv, f)), mul(along, dot(o, along)))
    return f > EAR_PINK.back * radii[s]! && Math.hypot(...lat) < EAR_PINK.open * radii[s]!
  }
  return { part: { ...solid, dist: (x, y, z) => -smin(-solid.dist(x, y, z), cup.dist(x, y, z), 0.01) }, solid, cup, base, dir: d, face: fv, inCup }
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
  const thigh = k[0] === 'B' ? ellipsoid('thigh', add(pts[0]!, [THIGH.at[0], THIGH.at[1], THIGH.at[2] * legSide(k)]), THIGH.r, 0) : null
  const stifle = k[0] === 'B' ? ellipsoid('stifle', add(pts[0]!, [STIFLE.at[0], STIFLE.at[1], STIFLE.at[2] * legSide(k)]), STIFLE.r, 0) : null
  const forearm = k[0] === 'F' ? ellipsoid('forearm', add(pts[0]!, [FOREARM.at[0], FOREARM.at[1], FOREARM.at[2] * legSide(k)]), FOREARM.r, 0) : null
  const [x, , z] = pts[pts.length - 1]!
  const hoof = tube('hoof', [[x + HOOF.toe, 0.03, z], [x, HOOF.top, z]], [HOOF.rSole, HOOF.rTop], 0)
  return {
    ...leg,
    br: leg.br + 0.1,
    dist: (px, py, pz) => {
      let d = smin(leg.dist(px, py, pz), knee.dist(px, py, pz), 0.035)
      if (thigh) d = smin(d, thigh.dist(px, py, pz), THIGH.k)
      if (stifle) d = smin(d, stifle.dist(px, py, pz), STIFLE.k)
      if (forearm) d = smin(d, forearm.dist(px, py, pz), FOREARM.k)
      d = smin(d, fetlock.dist(px, py, pz), 0.025)
      d = smin(d, hoof.dist(px, py, pz), 0.022)
      return -smin(-d, py, 0.01)
    },
  }
}

/** Everything but the mane (which is laid on this) and the legs. */
function bodyParts(h: HeadSpec): Part[] {
  const MUZZLE_END = muzzleEndOf(h)
  const CHIN = chinOf(h)
  const parts: Part[] = []
  parts.push(tube('torso', [CHEST, RUMP], BARREL_R, 0))
  parts.push(ellipsoid('belly', BELLY.c, BELLY.r, 0.08))
  // a deep rounded chest
  parts.push(ellipsoid('breast', [0.3, 0.83, 0], [0.14, 0.18, 0.17], 0.08))
  // the chest's two rounded muscles in front, over the fore legs: from the front, a broad chest with a soft V where the
  // neck comes down between them
  for (const side of [1, -1]) parts.push(ellipsoid('breast', [0.37, 0.8, 0.135 * side], [0.1, 0.14, 0.108], 0.045))
  // the upper arms over the fore legs, so the muscled forearms grow out of a muscled shoulder and chest
  for (const side of [1, -1]) parts.push(ellipsoid('arm', [ARM.c[0], ARM.c[1], ARM.c[2] * side], ARM.r, ARM.k))
  // the back, then the withers standing a little proud of it in front
  parts.push(ellipsoid('back', BACK.c, BACK.r, 0.08))
  parts.push(ellipsoid('withers', WITHERS.c, WITHERS.r, WITHERS.k))
  // the croup, the points of the hip, and the two round quarters under it (blended little with each other, so the rump
  // is two round masses with a crease down the middle behind)
  parts.push(ellipsoid('croup', CROUP.c, CROUP.r, 0.08))
  for (const side of [1, -1]) parts.push(ellipsoid('hip', [HIP_POINT.c[0], HIP_POINT.c[1], HIP_POINT.c[2] * side], HIP_POINT.r, 0.06))
  for (const side of [1, -1]) parts.push(ellipsoid('quarter', [QUARTER.c[0], QUARTER.c[1], QUARTER.c[2] * side], QUARTER.r, QUARTER.k))
  parts.push(squashed(tube('neck', NECK_PTS, NECK_R, 0.07), [0, 0, 0], [0, 0, 1], NECK_SQUASH))
  parts.push(squashed(tube('gullet', GULLET_PTS, GULLET_R, 0.08), [0, 0, 0], [0, 0, 1], 0.8))
  // (blended wide into the neck, so the throat latch and the poll are soft, not a pinched crease)
  // (lower and flatter than a round dome: the forehead runs on into the face in a nearly straight line)
  parts.push(ellipsoid('cranium', hat([0, -h.drop, 0]), hr(h.cranium), 0.12, HEAD_AXES))
  // round cheeks at the back of the jaw: the jaw line runs from under them forward to the chin
  // (blended less than the cranium, so its round back edge still reads against the throat)
  parts.push(ellipsoid('jowl', hat(JOWL), hr([0.15, 0.125, 0.135]), 0.05, HEAD_AXES))
  // the face tapers from the cheeks into the muzzle, which is no wider than the face above it
  parts.push(tube('muzzle', [hat([h.face[0], h.face[1], 0]), hat([MUZZLE_END[0] - 0.05, MUZZLE_END[1], 0])], [h.face[2] * HEAD_K, 0.076 * HEAD_K], 0.08, hdir([0, 1, 0])))
  parts.push(ellipsoid('muzzleEnd', hat(MUZZLE_END), hr([0.08, 0.078, 0.08]), 0.07, HEAD_AXES))
  // the lower jaw: its underside a straight firm line from the chin back up to the round cheek (blended little, so the
  // line reads), and the chin a soft swell under the upper lip, blended wide into the jaw and the muzzle (blended
  // less, it was a knob with a crease round it: head-on a separate cup stuck under the muzzle)
  parts.push(tube('jaw', [hat(CHIN), hat([JOWL[0] + 0.06, JOWL[1] - 0.075, 0])], [0.05 * HEAD_K, 0.07 * HEAD_K], 0.035))
  parts.push(ellipsoid('chin', hat(CHIN), hr([0.051, 0.034, 0.047]), 0.06, HEAD_AXES))
  for (const e of EARS) parts.push(e.part)
  parts.push(tube('dock', DOCK_PTS, DOCK_R, 0.05))
  // last, and blended on only a little, so its edge stays a crisp cloth edge
  parts.push(sarapePart(parts.filter((q) => BARREL.has(q.name))))
  return parts
}

const BARREL = new Set(['torso', 'belly', 'breast', 'back', 'croup', 'hip', 'quarter', 'withers'])
/** what the mane lies on */
const UNDER_MANE = new Set(['torso', 'belly', 'breast', 'arm', 'back', 'withers', 'neck', 'gullet', 'cranium', 'jowl', 'jaw'])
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
      // (thinning to nothing at its front and back ends, so the cloth's ends lie flat on the back instead of standing
      // up as a step where the back curves up into the croup and the withers; the hem along the flanks keeps its edge)
      const th = SARAPE.th * smooth(0, SARAPE.taper, Math.min(x - SARAPE.x0, SARAPE.x1 - x))
      return -smin(-(f(x, y, z) - th), -rect, 0.008)
    },
    info(_x, _y, _z, out) {
      out.t = 0
      out.a = 0
      out.r = 0
    },
  }
}

/**
 * Between the hind legs, seen from behind: a narrow slot (half-width `w`) cut up between the thighs and gaskins to
 * `top` (about the stifle), all the way through from behind the belly (`front`), so light shows between the hind
 * legs; above it, only a shallow crease (half-width `crease`, `depth` into the rump's back from `back`) runs up the
 * middle between the two round quarters under the tail, to `up`. Carved softly (`k`); the tail hangs over it.
 */
const CROTCH = { w: 0.05, top: 0.67, front: -0.3, crease: 0.012, back: -0.7, up: 0.95, k: 0.03 }
/** the slot/crease's field (negative inside it) */
function crotch(x: number, y: number, z: number) {
  const up = smooth(CROTCH.top - 0.08, CROTCH.top + 0.06, y)
  const w = CROTCH.w + (CROTCH.crease - CROTCH.w) * up
  const xmax = CROTCH.front + (CROTCH.back - CROTCH.front) * up
  return Math.max(Math.abs(z) - w, x - xmax, y - CROTCH.up)
}

/** The body's field: everything but the legs and the tail blended in order, the legs unioned with each other
 * (LEG_UNION_K), then that union blended onto the body (LEG_K); the slot between the hind legs carved (CROTCH); then the
 * tail's plume blended on over it. */
function horseField(parts: Part[]): Field {
  const legs = parts.filter((p) => p.name.startsWith('leg'))
  const tail = parts.find((p) => p.name === 'tail')
  const body = fieldOf(parts.filter((p) => !p.name.startsWith('leg') && p !== tail))
  return (x, y, z) => {
    const b = body(x, y, z)
    let l = Infinity
    for (const p of legs) {
      if (dist3(x, y, z, p.bc) - p.br > Math.min(l, b + LEG_K)) continue
      l = smin(l, p.dist(x, y, z), LEG_UNION_K)
    }
    let d = smin(b, l, LEG_K)
    if (x < CROTCH.front + CROTCH.k && y < CROTCH.up + CROTCH.k && Math.abs(z) < CROTCH.w + CROTCH.k) d = -smin(-d, crotch(x, y, z), CROTCH.k)
    if (tail && dist3(x, y, z, tail.bc) - tail.br < d + tail.k) d = smin(d, tail.dist(x, y, z), tail.k)
    return d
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

/** One lock of hair: a ribbon (see ribbon) along `pts`, with half-widths `w`, thickness directions `ns` (its flat face
 * looks along them) and `flat`; its colour along it (0 root … 1 tip). */
interface Lock {
  pts: V3[]
  w: number[]
  ns: V3[]
  flat: number
  color: (t: number) => Region
}
/** A piece of a mass of hair that is no lock of its own (a crest, a tail's core, a pompom's knot), with its colour. */
interface HairPiece {
  part: Part
  color: Region
}
/** A mass of hair (the mane, the forelock, the tail): its locks and pieces blended with each other into one part. */
interface Hair {
  part: Part
  /** which lock (or piece, numbered after the locks) p is on, and how far along it (0 root … 1 tip; 0 on a piece) */
  at(p: V3): { i: number; t: number }
  color(p: V3): Region
  /** the direction its tiles' plane faces at p: the flat face of the lock there (so a lock's rounded edges never flip
   * tiles between planes) */
  plane(p: V3): V3
  /** how much nearer p is to its own lock or piece than to the next one (small in the groove or the shadow between two) */
  gap(p: V3): number
}

/** Locks and pieces blended with each other by `k` into one part (blended onto the body by `kBody`). */
function hairOf(name: string, locks: Lock[], k: number, kBody: number, pieces: HairPiece[] = []): Hair {
  const ribbons = locks.map((l, i) => ribbon(`${name}${i}`, l.pts, l.w, l.ns, l.flat))
  const all: Part[] = [...ribbons, ...pieces.map((q) => q.part)]
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const q of all)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i]!, q.bc[i]! - q.br)
      hi[i] = Math.max(hi[i]!, q.bc[i]! + q.br)
    }
  const bc: V3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]
  const br = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2
  /** the nearest lock or piece */
  const nearest = (x: number, y: number, z: number) => {
    let best = 0
    let bd = Infinity
    all.forEach((q, i) => {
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
  const at = (p: V3) => {
    const i = nearest(...p)
    if (i >= ribbons.length) return { i, t: 0 }
    ribbons[i]!.info(...p, info)
    return { i, t: info.t }
  }
  return {
    part: {
      name,
      k: kBody,
      bc,
      br,
      dist(x, y, z) {
        let d = 1e9
        for (const q of all) {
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
        all[nearest(x, y, z)]!.info(x, y, z, out)
      },
    },
    at,
    color(p) {
      const { i, t } = at(p)
      return i < locks.length ? locks[i]!.color(t) : pieces[i - locks.length]!.color
    },
    plane(p) {
      const i = nearest(...p)
      if (i >= locks.length) return gradient(all[i]!.dist, ...p)
      const l = locks[i]!
      let bi = 0
      let bd = Infinity
      l.pts.forEach((q, j) => {
        const d = dist3(...p, q)
        if (d < bd) {
          bd = d
          bi = j
        }
      })
      return l.ns[bi]!
    },
    gap(p) {
      let d1 = Infinity
      let d2 = Infinity
      for (const q of all) {
        if (dist3(...p, q.bc) - q.br > d2) continue
        const d = q.dist(...p)
        if (d < d1) [d1, d2] = [d, d1]
        else if (d < d2) d2 = d
      }
      return d2 - d1
    },
  }
}

/** the neck's surface round the mane's spine at u (0 withers … 1 poll) and θ (rad round from the crest's top toward the
 * side the mane falls on): the point, its normal, the crest's outward direction there and the spine's direction */
type NeckCast = (u: number, th: number) => { p: V3; n: V3; T: V3; a: V3 }
function neckCaster(neck: Field): NeckCast {
  return (u, th) => {
    const { c, a } = polyAt(MANE_AXIS, u)
    const T: V3 = [-a[1], a[0], 0]
    return { ...hitSurface(neck, c, norm(add(mul(T, Math.cos(th)), [0, 0, MANE_Z * Math.sin(th)])), 0.6), T, a }
  }
}

/** a lock's colour: `root` up to `at` of its length, then `tip` */
const banded2 =
  (root: Region, at: number, tip: Region) =>
  (t: number): Region =>
    t < at ? root : tip

// ── the mane ────────────────────────────────────────────────────────────────
/**
 * A lock of the mane that hangs: rooted at `u0` along the spine, `th0` rad round the neck, `root` off the neck's surface
 * (+ over it, − sunk in); running round the neck to `eq` rad (about the widest point of its side), standing `lift` off it
 * there; then falling straight down `fall` (drifting `drift` back), swinging `hang` out, kept at least `clear` off the
 * neck and shoulder under it (so its hem hangs free, a gap and a shadow under it); and, with `curl`, its tip turning
 * out and back up in a hook of radius `curl` (daylight under it). Its flat face lies along the neck, then faces out.
 */
interface HangSpec {
  u0: number
  th0: number
  root: number
  eq: number
  lift: number
  fall: number
  drift: number
  hang: number
  clear: number
  curl: number
  w: number
  flat: number
}
function hangingLock(cast: NeckCast, neck: Field, h: HangSpec, prof: [number, number][], color: (t: number) => Region): Lock {
  const pts: V3[] = []
  const ns: V3[] = []
  // round the neck to its side
  const n1 = 7
  for (let s = 0; s <= n1; s++) {
    const t = s / n1
    const hit = cast(h.u0 - 0.02 * t, h.th0 + (h.eq - h.th0) * t)
    pts.push(add(hit.p, hit.n, h.root + (h.lift - h.root) * smooth(0, 0.8, t)))
    ns.push(hit.n)
  }
  // then straight down, swinging out a little, kept clear of the neck and shoulder under it
  const top = pts[n1]!
  const nTop = ns[n1]!
  const out: V3 = [0, 0, MANE_Z]
  const n2 = 8
  for (let s = 1; s <= n2; s++) {
    const t = s / n2
    const x = top[0] - h.drift * t
    const y = top[1] - h.fall * t
    let z = top[2] + MANE_Z * h.hang * t ** 1.3
    if (neck(x, y, 0) < 0) {
      const zs = hitSurface(neck, [x, y, 0], out, 0.6).p[2]
      const need = zs + MANE_Z * (h.clear + h.w * h.flat)
      if (MANE_Z * z < MANE_Z * need) z = need
    }
    pts.push([x, y, z])
    ns.push(norm(add(mul(nTop, 1 - smooth(0, 0.5, t)), out, smooth(0, 0.5, t))))
  }
  // the tip's hook: turning out, then back up
  if (h.curl > 0) {
    const end = pts[pts.length - 1]!
    for (let s = 1; s <= 5; s++) {
      const psi = (2.3 * s) / 5
      pts.push(add(end, [0, -h.curl * Math.sin(psi), MANE_Z * h.curl * (1 - Math.cos(psi))]))
      ns.push([0, Math.sin(psi), MANE_Z * Math.cos(psi)])
    }
  }
  return { pts, w: widths(pts, prof, h.w), ns, flat: h.flat, color }
}

/**
 * The mane: long heavy hair falling down the neck's right side like a curtain (the user, twice: it stuck to the body;
 * it must have its own volume): `locks` locks springing from inside a raised crest `ridge` (one smooth roll of hair
 * `ridgeUp` + `ridge` over the neck's top line, fuller toward the poll, tapering into the withers; the locks' roots are
 * buried in it, `root` off the neck at `th0` under its top: rooted over its top, each lock's end stood on it as a bulb,
 * a row of vertebrae from behind), arching over the neck `root` …
 * `lift` off it to the widest point of its side (a hood with a hollow under it), then hanging straight down (long and
 * short in turn), swinging `hang` out and held at least `clear` off the neck and shoulder, so their lower halves hang
 * free with daylight and a shadow between them and the neck (see HangSpec); the short locks lie a `layer` over the
 * long ones. Pink over the crest, the locks turquoise and yellow in turn.
 */
const FLOWING = { from: 0.2, to: 0.97, locks: 8, th0: 0.1, eq: 1.35, root: 0.03, lift: 0.058, fall: [0.3, 0.23] as [number, number], drift: 0.012, hang: 0.07, clear: 0.06, w: 0.06, flat: 0.47, ridge: 0.052, ridgeUp: 0.036, ridgeEnds: 0.35, layer: 0.014 }
const FLOWING_LOCK_W: [number, number][] = [
  [0, 0.72],
  [0.15, 1],
  [0.65, 1],
  [0.88, 0.78],
  [1, 0.34],
]
/** where along the mane's spine (0 withers … 1 poll) lock i is rooted */
const maneLockU = (i: number) => FLOWING.from + ((FLOWING.to - FLOWING.from) * (i + 0.5)) / FLOWING.locks
/** the mane: its hair, and where along each lock (0 root … 1 tip) it bends over the neck's side to hang */
interface ManeHair extends Hair {
  bend: number[]
  /** each lock's bend's x (they run from the withers to the poll) */
  bendX: number[]
}
/** the mane, laid on the neck's field */
function maneHair(neck: Field): ManeHair {
  const cast = neckCaster(neck)
  const F = FLOWING
  const locks: Lock[] = []
  for (let i = 0; i < F.locks; i++) {
    const u0 = maneLockU(i)
    const long = i % 2 === 0
    const layer = long ? 0 : F.layer
    const spec: HangSpec = { u0, th0: F.th0, root: F.root + layer * 0.5, eq: F.eq, lift: F.lift + layer, fall: F.fall[long ? 0 : 1]! * (i === 0 ? 0.55 : i === F.locks - 1 ? 0.8 : 1), drift: F.drift, hang: F.hang, clear: F.clear + layer, curl: 0, w: F.w, flat: F.flat }
    locks.push(hangingLock(cast, neck, spec, FLOWING_LOCK_W, banded2('hotpink', 0.14, long ? 'turquoise' : 'yellow')))
  }
  // the raised ridge along the crest's top, joining the locks' roots into one mass standing over the neck (fuller at
  // both ends)
  const ridgePts: V3[] = []
  const ridgeR: number[] = []
  for (let s = 0; s <= 16; s++) {
    const hit = cast(F.from + 0.02 + ((F.to - F.from - 0.04) * s) / 16, 0.1)
    ridgePts.push(add(hit.p, hit.n, F.ridgeUp * (0.3 + 0.7 * smooth(0, 6, s))))
    // (fuller toward the poll; at the withers it tapers away under the last lock, or it stood on the withers as a
    // pink knob of its own)
    ridgeR.push(F.ridge * (0.85 + F.ridgeEnds * Math.max(0, (2 * s) / 16 - 1) ** 2) * (0.25 + 0.75 * smooth(0, 7, s)) * (0.75 + 0.25 * smooth(16, 13, s)))
  }
  const ridge = tube('ridge', ridgePts, ridgeR, 0)
  // (hangingLock's first 8 points run round the neck to the bend)
  const bend = locks.map((l) => polyLen(l.pts.slice(0, 8)) / polyLen(l.pts))
  return { ...hairOf('mane', locks, 0.01, 0.014, [{ part: ridge, color: 'hotpink' }]), bend, bendX: locks.map((l) => l.pts[7]![0]) }
}

// ── the tail ────────────────────────────────────────────────────────────────
/** The tail (the user: a little fluffier): a core down the plume's middle lock (TAIL_MID) and tiers of fringe tongues
 * hanging off it at `at` along it, like a real Mexican horse piñata's tassel (the burro's language): each tier `n`
 * tongues spread `spread` rad round its back and sides (not toward the rump), leaning `out` off the core, `len` long,
 * one colour a tier, so the tiers stack in tidy scalloped bands. */
const TAIL_FRINGE = { at: [0.04, 0.22, 0.4, 0.58, 0.76], colors: ['hotpink', 'yellow', 'turquoise', 'white', 'hotpink'] as Region[], n: 7, spread: 2.5, out: 0.85, len: 0.16, flat: 0.45 }
const TONGUE_W: [number, number][] = [
  [0, 0.02],
  [0.4, 0.031],
  [0.8, 0.029],
  [1, 0.014],
]

function tailHair(): Hair {
  const mid = TAIL_MID
  const core: Lock = { pts: mid, w: widths(mid, [[0, 0.04], [0.8, 0.034], [1, 0.02]]), ns: mid.map((): V3 => [0, 0, 1]), flat: 0.9, color: () => 'hotpink' }
  const tongues: Lock[] = []
  TAIL_FRINGE.at.forEach((at, j) => {
    const { c, a } = polyAt(mid, at)
    const b = norm(tangent([-1, 0, 0], a))
    const zz = norm(cross(a, b))
    for (let k = 0; k < TAIL_FRINGE.n; k++) {
      const phi = TAIL_FRINGE.spread * ((2 * k) / (TAIL_FRINGE.n - 1) - 1)
      const radial = add(mul(b, Math.cos(phi)), zz, Math.sin(phi))
      const dir = norm(add(a, radial, TAIL_FRINGE.out))
      const len = TAIL_FRINGE.len * (j === TAIL_FRINGE.at.length - 1 ? 1.1 : 1)
      const root = add(c, radial, 0.012)
      const pts = [0, 0.33, 0.66, 1].map((s): V3 => add(add(root, dir, len * s), [0, -0.03 * s * s, 0]))
      tongues.push({ pts, w: widths(pts, TONGUE_W), ns: pts.map(() => norm(tangent(radial, dir))), flat: TAIL_FRINGE.flat, color: () => TAIL_FRINGE.colors[j]! })
    }
  })
  return hairOf('tail', [core, ...tongues], 0.012, 0.04)
}

// ── the forelock ────────────────────────────────────────────────────────────
/**
 * A forelock lock, as rays from the skull's centre over the forehead (head-local; `from` → `to`: 0 straight up off the
 * forehead, + down the face), drifting sideways `z` (head-local z per unit of fall: + the horse's left) from its root to
 * its tip, `w` × FORELOCK.w wide, springing off the poll and standing `lift` off the brow (its middle, over the head's
 * surface), its point sweeping round sideways (toward `side`: + the horse's left) in a comma of radius `curl`, lifting a
 * little more off the face (daylight and a shadow under it).
 */
interface ForelockSpec {
  from: number
  to: number
  z: [number, number]
  w: number
  lift: number
  curl: number
  side: number
  color: Region
}
/** Locks springing from between the ears and falling onto the brow (the user: more hair in front; round 2's locks lay
 * flat on it and read as a painted stripe): a long middle one to between the eyes, one either side of it parting toward
 * the eyes (clear of their rims), and a short one over their roots, each its own colour. */
const FORELOCK_LOCKS: ForelockSpec[] = [
  { from: -0.5, to: 0.86, z: [0.0, 0.03], w: 1, lift: 0.05, curl: 0.045, side: 1, color: 'hotpink' },
  { from: -0.44, to: 0.6, z: [0.07, 0.26], w: 0.85, lift: 0.04, curl: 0.034, side: 1, color: 'yellow' },
  { from: -0.44, to: 0.62, z: [-0.07, -0.24], w: 0.85, lift: 0.04, curl: 0.034, side: -1, color: 'turquoise' },
  { from: -0.56, to: 0.3, z: [-0.02, -0.1], w: 0.8, lift: 0.05, curl: 0.035, side: -1, color: 'yellow' },
]
/** the locks' section (`flat` × width thick: round enough to have volume), their half-width, and how soon past the
 * root they lift off the head (0 root … 1 tip) */
const FORELOCK = { flat: 0.68, w: 0.042, root: 0.006, rise: 0.4, hook: 1.7 }
/** the forelock's locks' half-width along them (0 root … 1 tip, the hook included): narrow at the root between the ears
 * (no knot there), fullest over the brow, then tapering to the point of its comma */
const FORELOCK_W: [number, number][] = [
  [0, 0.45],
  [0.25, 0.85],
  [0.5, 1],
  [0.7, 0.85],
  [0.9, 0.45],
  [1, 0.14],
]

function forelockHair(f: Field): Hair {
  const locks = FORELOCK_LOCKS.map((l): Lock => {
    const pts: V3[] = []
    const ns: V3[] = []
    const n = 16
    for (let s = 0; s <= n; s++) {
      const t = s / n
      const psi = l.from + (l.to - l.from) * t
      // rays from the skull's centre over the forehead (head-local); the drift sideways eases in (a parting)
      const zz = l.z[0] + (l.z[1] - l.z[0]) * smooth(0, 1, t)
      const hit = hitSurface(f, HEAD_C, hdir(norm([Math.sin(psi), Math.cos(psi), zz])), 0.5)
      pts.push(add(hit.p, hit.n, FORELOCK.root + (l.lift - FORELOCK.root) * smooth(0, FORELOCK.rise, t)))
      ns.push(hit.n)
    }
    // the point: on along the lock, sweeping round sideways across the face (in the face's plane: a point turned out
    // off the face read as a peg sticking out) and lifting a little more off it
    const end = pts[n]!
    const d = norm(sub(end, pts[n - 1]!))
    const o = ns[n]!
    let across = norm(cross(o, d))
    if (across[2] * l.side < 0) across = mul(across, -1)
    for (let s = 1; s <= 5; s++) {
      const a = (FORELOCK.hook * s) / 5
      const q = add(add(end, d, l.curl * Math.sin(a)), across, l.curl * (1 - Math.cos(a)))
      pts.push(add(q, o, 0.012 * (s / 5) ** 2))
      ns.push(o)
    }
    return { pts, w: widths(pts, FORELOCK_W, FORELOCK.w * l.w), ns, flat: FORELOCK.flat, color: () => l.color }
  })
  // (blended with each other only a little, so a groove shows between the locks where they part)
  return hairOf('forelock', locks, 0.004, 0.014)
}
/** How much darker the hair gets in the groove or the shadow between two of its locks (and how near the other must be),
 * and the coat under and beside it (and how far the shadow reaches: lifted locks cast theirs on the neck) */
const HAIR_SHADE = { groove: 0.62, gap: 0.022, coat: 0.5, reach: 0.075 }
/** the hair's tiles keep the plane of their lock's flat face this firmly */
const HAIR_PLANE_BIAS = 1.2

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
 * and all are two rows. Its tiles lie on the same planes as the coat's round it (forcing the top's onto the back's plane
 * stood them up as a ledge at the blanket's ends); the red top band reaches well below the back's plane seam, so no
 * other colour flips there. Above `seam` (the back) its ends take no pad. Its thickness fades over `taper` at the front
 * and back ends, so they lie flat on the back.
 */
const SARAPE = { x0: -0.35, x1: 0.0, edge: 0.7, th: 0.012, seam: 0.95, taper: 0.09 }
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
/** fringe strips per side */
const SARAPE_FRINGE_N = 20
/** the sarape's fringe colours */
const SARAPE_FRINGE: Region[] = ['red', 'orange', 'green', 'white']

/** the cream muzzle's edge (head-local x where it crosses the muzzle's middle, and how far back it slants per unit up
 * the face; under the muzzle's middle it slants forward `under` per unit down, so the cream takes the lower lip and the
 * chin's front but not the jaw's underside behind it: head-on that underside, seen past the chin, read as a big cream
 * cup under the smile) */
const MUZZLE_CREAM = { at: 0.315, slant: 0.45, under: 2.4 }
/** the coat this close to the forelock stays chestnut */
const FORELOCK_COAT = 0.012
/** a paint cell over the head takes the forelock's colour where the forelock covers the head's surface under it, to
 * this much past its edge */
const FORELOCK_PAINT_PAD = 0.003
/** a paint cell this far off the head (in the air) and this near the forelock takes the forelock's colour */
const FORELOCK_AIR = { over: 0.004, near: 0.012 }
const HEAD_PARTS = new Set(['cranium', 'jowl', 'muzzle', 'muzzleEnd', 'jaw', 'chin'])
const BODY_PARTS = new Set(['torso', 'belly', 'breast', 'back', 'croup', 'hip', 'quarter', 'withers', 'sarape'])

interface PaintCtx {
  mane: Hair
  forelock: Hair
  tail: Hair
  /** the body without its hair (to drop a paint cell onto the head under the forelock) */
  bare: Field
  head: HeadSpec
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
  // the hair: each lock (or tier) its own colour, banded along it (no jitter: the lock's own edges)
  if (name === 'mane') return c.mane.color(p)
  if (name === 'forelock') return c.forelock.color(p)
  if (name === 'tail') return c.tail.color(p)
  if (name === 'earL' || name === 'earR') {
    // the cup's hollow and the rim's inner slope are pink, out to the rim's crest; the ear's sides and back stay
    // chestnut (see EAR_CUP, EAR_PINK)
    const ear = EARS[name === 'earL' ? 0 : 1]
    return ear.inCup(p) ? 'pink' : 'chestnut'
  }
  if (HEAD_PARTS.has(name)) {
    const l = hlocal(p)
    // the coat between and round the forelock's locks is chestnut (no cream blaze tiles poking through the hair)
    if (c.forelock.part.dist(...p) < FORELOCK_COAT) return 'chestnut'
    // a cream muzzle and lips only: in front of one clean edge across the muzzle, reaching back a little further on
    // the front of the face (where the blaze flows into it) than underneath, so the jaw and the round cheek stay
    // chestnut (calm edges: little jitter, so no stray chips of one colour in the other)
    const up = l[1] - MUZZLE_END[1]
    if (l[0] + (up > 0 ? MUZZLE_CREAM.slant : MUZZLE_CREAM.under) * up + jit * 0.2 > MUZZLE_CREAM.at + c.head.long) return 'cream'
    // the blaze: a cream stripe down the middle of the face from a star between the eyes to the muzzle, widening as
    // it goes and flaring into the muzzle (no jitter: its edges step only with the tiles, no chips)
    const lx = l[0] - c.head.long * smooth(0.1, 0.3, l[0])
    const w = 0.03 + 0.024 * smooth(0.02, 0.3, lx) + 0.035 * smooth(0.25, 0.34, lx)
    if (l[0] > -0.03 && (l[1] > 0 || (lx > 0.22 && l[1] > MUZZLE_END[1])) && Math.abs(l[2]) < w) return 'cream'
    return 'chestnut'
  }
  // the blanket (the slab itself, and what the coat under its rim shows); the tops of the hind legs, inside the
  // barrel's flank, take it too
  // (a little past its ends, so the coat's tiles at the foot of its edge take its colour too, not a chestnut notch)
  // (on the back, above the seam, the tiles' rows run across the spine and are not jittered: no pad there, so the
  // top's ends line up with the flanks')
  const pad = y > SARAPE.seam ? 0 : SARAPE_PAD
  if (name === 'sarape' || ((BODY_PARTS.has(name) || name.startsWith('leg')) && x > SARAPE.x0 - pad && x < SARAPE.x1 + pad && y > SARAPE.edge)) {
    // (no medallion on the back: seen from the side, the near half of any pattern on the top of the back shows
    // foreshortened at the top line, and a diamond's rings read as a V notched into it)
    for (const [from, r] of SARAPE_BANDS) if (y >= from) return r
  }
  return 'chestnut'
}

/** The colour a hair shows at p seen from outside: the lock that the outward direction `out` through p leaves last.
 * (The paint cells are coarser than a lock is thick, and the lock nearest a cell's centre was often one lying under the
 * lock that shows: its colour came through as chips, cyan in the forelock's pink and yellow, specks in the tail's white
 * tier.) */
function outerColor(h: Hair, p: V3, out: V3): Region {
  let last = p
  for (let s = 1; s <= 12; s++) {
    const q = add(p, out, s * 0.004)
    if (h.part.dist(...q) < 0.0015) last = q
  }
  return h.color(last)
}

/** Each cell near the surface takes its nearest part's region; the mane also takes everything inside its outline over
 * the parts it lies on (so no tile along its grooves or edges reaches down to a chestnut cell under it). */
function paint(parts: Part[], min: V3, dims: V3, c: PaintCtx, body: Field): Tiles {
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
          const d = q.dist(...p)
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part) continue
        // (the forelock's locks' footprint on the head takes their colour, however thin they stand off it)
        // (and so does the air under and just round a lifted lock: the lock is thinner than a cell, and its own tiles'
        // lookups landed in cells there, chestnut, as specks along its roots and edges)
        if (HEAD_PARTS.has(part.name) && c.forelock.part.dist(...p) < 0.03) {
          const g = gradient(c.bare, ...p)
          const air = c.bare(...p)
          if (c.forelock.part.dist(...add(p, g, -air)) < FORELOCK_PAINT_PAD || (air > FORELOCK_AIR.over && c.forelock.part.dist(...p) < FORELOCK_AIR.near)) part = c.forelock.part
        }
        part.info(...p, info)
        const jit = (hash(i, j, k, 1) - 0.5) * TILE_H
        // (the forelock's, the mane's and the tail's locks overlap: the colour that shows from outside, off the head or
        // the neck / the tail's middle)
        const region =
          part === c.forelock.part || part === c.mane.part
            ? part === c.mane.part
              ? outerColor(c.mane, p, norm(gradient(c.mane.part.dist, ...p)))
              : outerColor(c.forelock, p, norm(gradient(c.forelock.part.dist, ...p)))
            : part === c.tail.part
              ? outerColor(c.tail, p, norm(sub(p, polyAt(TAIL_MID, polyNearest(TAIL_MID, p)).c)))
              : regionOf(part.name, info, jit, p, c)
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(region)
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
/** root · neck · head · ears · tail (dock, plume) · mane (its first lock) · upper legs (at the hips) · lower legs (at
 * the knees) · jaw · the mane's other locks (withers → poll) */
export const BONES = ['root', 'neck', 'head', 'earL', 'earR', 'tail', 'tail2', 'mane', 'upFL', 'upFR', 'upBL', 'upBR', 'lowFL', 'lowFR', 'lowBL', 'lowBR', 'jaw', 'mane2', 'mane3', 'mane4', 'mane5', 'mane6', 'mane7', 'mane8'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 2, 0, 5, 1, 0, 0, 0, 0, 8, 9, 10, 11, 2, 1, 1, 1, 1, 1, 1, 1]
export const JAW_BONE = 16
export const HEAD_BONE = 2
export const TAIL_BONE = 5
const UP_BONE = 8
const LOW_BONE = 12
/**
 * The mane's hanging hair rides its own bones, one per lock, each turning where its lock bends over the neck's side to
 * hang (under the crest, `bend` round from the spine toward the crest): about the crest line to lift the lock off the
 * neck, and about z to keep it hanging toward the ground as the neck lowers (maneGravity of the neck's turn: least at the
 * poll, where the locks would swing onto the face; with one bone for several locks their bends sat off the pivot and
 * the locks slid along the neck). Turning about z keeps each vertex's z, and the hanging locks stand further out than
 * the neck is wide, so they never pass through it.
 */
export const MANE_BONES = [7, 17, 18, 19, 20, 21, 22, 23]
const MANE_BEND = 0.03
const maneGravity = (u: number) => 0.95 - 0.5 * smooth(0.7, 0.95, u)
const MANE_PIVOTS: V3[] = MANE_BONES.map((_, i) => {
  const { c, a } = polyAt(MANE_AXIS, maneLockU(i) - 0.02)
  return add(c, [-a[1], a[0], 0], MANE_BEND)
})
export const MANE_CREST_DIR: V3 = norm(sub(lean([0.42, 1, 0]), lean([0, 0, 0])))
/** the hanging hair hands over from the neck to its lock's bone from a little before the lock's bend to this far past
 * it (fractions of the lock's length): none on the crest's ridge or the hood arching over the neck, all of it once it
 * hangs */
const MANE_HANG: [number, number] = [-0.02, 0.1]
/** the two locks whose bends (x along the neck, `bx`) straddle x, and how far x lies from the first to the second */
function maneStrand(bx: number[], x: number): [number, number, number] {
  const last = bx.length - 1
  if (x <= bx[0]!) return [0, 0, 0]
  if (x >= bx[last]!) return [last, last, 0]
  let i = 0
  while (i < last - 1 && x > bx[i + 1]!) i++
  return [i, i + 1, Math.min(1, Math.max(0, (x - bx[i]!) / (bx[i + 1]! - bx[i]!)))]
}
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
  MANE_PIVOTS[0]!,
  ...LEGS.map((k) => legPts(k)[0]!),
  ...LEGS.map((k) => legPts(k)[KNEE_I]!),
  jawHinge(HEAD),
  ...MANE_PIVOTS.slice(1),
]

/** skinning groups: parts that move together (the mane is left out: it takes whatever it sits on) */
const GROUP_OF: Record<string, number> = {
  torso: 0,
  belly: 0,
  breast: 0,
  back: 0,
  croup: 0,
  hip: 0,
  quarter: 0,
  withers: 0,
  arm: 0,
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

/** the tail's middle path: its second bone takes what lies past TAIL2_T along it */
const TAIL_MID = spline(TAIL_CTRL[0]!, 5)

/** Bone weights (all of BONES) for a rest-pose point on the body; `neck` is the field the mane stands off (its parts that
 * stand off it ride the mane's bone), `jawShare` how much of the head's weight the jaw takes there (see face). */
function skinner(parts: Part[], mane: ManeHair, tail: Hair, neck: Field, jawShare: (p: V3) => number) {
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
      const past = tail.part.dist(...p) < d[5]! + 0.002 ? smooth(TAIL2_T - 0.08, TAIL2_T + 0.08, polyNearest(TAIL_MID, p)) : 0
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
    // the mane's hanging hair hands over to its lock's bone where it stands off the neck and hangs (not the crest's ridge
    // or the hood over the neck, and not where it lies on the head)
    if (onMane) {
      const { i, t } = mane.at(p)
      if (i < MANE_BONES.length) {
        const k = smooth(0.012, 0.04, neck(...p)) * smooth(mane.bend[i]! + MANE_HANG[0], mane.bend[i]! + MANE_HANG[1], t) * (1 - w[HEAD_BONE]!)
        for (let b = 0; b < w.length; b++) w[b] = w[b]! * (1 - k)
        // (shared by the two locks whose bends straddle it along the neck, by x: a strand hangs from the bend above it,
        // so the curtain turns as one sheet, each strand about its own point of the bend line. One bone per lock, all
        // or nothing, slid each lock ≈ 0.08 against its neighbours when grazing, the grooves between them stretched
        // into shards and slivers of the neighbour's colour.)
        const [a, b, f] = maneStrand(mane.bendX, p[0])
        w[MANE_BONES[a]!] = k * (1 - f)
        w[MANE_BONES[b]!] = w[MANE_BONES[b]!]! + k * f
      }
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
 * The mouth: a small closed smile on the cream muzzle only (the user: it must not reach the cheek). Per side, in
 * caballo space relative to the front arc's centre (MOUTH_FRONT), [dx, dy, groove radius] from the corner, a little
 * lifted at the back of the muzzle's end, well inside the cream (never on the chestnut), forward nearly level along the
 * lower lip into the front arc. Each is cast sideways onto the muzzle.
 */
const MOUTH_CTRL: [number, number, number][] = [
  [-0.043, 0.012, 0.0042],
  [-0.028, 0.006, 0.0052],
  [-0.013, 0.002, 0.0058],
]
/** the front arc: rays from a point inside the muzzle (head-local x, y, then `lower` down in world y), turning `th`
 * each way from straight ahead, a little down (`drop`, world up) in the middle and rising up to `smile` at the front's
 * corners, so head-on the line is a smile across the front of the muzzle where the camera sees it. (The user: it sat
 * just under the nostrils; `lower` puts it at the foot of the muzzle's front, where it turns under into the lower lip,
 * with a band of cream as tall as a nostril between them.) */
const MOUTH_FRONT = { at: [0.419, -0.075, 0] as V3, lower: MOUTH_LOWER, th: 1.35, drop: -0.13, smile: 0.3, steps: 14, r: 0.006 }
/**
 * The mouth opens (the eat clip): the burro's slit (see SLIT in ../burro/burro.ts, with the llama's narrower corners),
 * a thin slab cut in along the mouth line into a pocket under the muzzle's skin, its mid-surface the line's own
 * head-local height, so the lips part exactly along it. Its half-height at the lips is `shut` × what the jaw's rest
 * turn (JAW_SHUT) closes there (at least `corner` × `h`; the lips are meshed finer, see LIP_REFINE), easing shut over
 * half of `taper` at the corners, growing by `grow` per unit in, up to `hMax`;
 * going in it rises `rise` per unit (the muzzle's inward direction at the line points up, so its floor stays clear of
 * the jaw's skin); it reaches `depth` in from the line (only `depthMid` down the middle, head-local |z| < `core`, so a
 * solid core stays between the sides and nothing shows through from the side), and ends just behind the corners
 * (`back` past the line's rearmost point), its edges rounded by `k`.
 */
const SLIT = { h: 0.008, corner: 0.25, shut: 0.97, taper: 0.08, grow: 0.3, hMax: 0.03, rise: 0.2, depth: 0.08, depthMid: 0.03, core: [0.03, 0.06] as [number, number], back: 0.004, k: 0.01 }
/** The slit's ink (see MOUTH_INK): the lips' band (`lip`) on the rim, easing out to no ink over `rim` off the slit (the
 * rolled lips; narrower, the lower lip's rim showed as white tile chips under the closed smile); inside, from `from` to
 * `to` under the plain surface, a thin rose rim and then the mouth's dark red-brown (`throat`), turning the pocket's
 * near-black (`dark`) over `deep` further in, so opened it reads as a cavity, darkest at the back (one flat black read
 * as a cut-out polygon). Each is one even value over a wide stretch of wall, so the opened pocket's long triangles
 * interpolate few band edges (a finely graded wall drew dark-red streaks and spikes, a torn edge). */
const SLIT_INK = { lip: 0.005, rim: [0.008, 0.016] as [number, number], from: 0.014, to: 0.022, throat: -0.012, deep: [0.022, 0.036] as [number, number], dark: -0.03 }
/** the pocket's inside (past `depth` under the plain surface) is lit as if it all faced this way (head-local: out of the
 * mouth, forward and down), so opened it reads as one even dark rather than a curtain of streaks */
const POCKET = { normal: [1, -0.4, 0] as V3, depth: [0.004, 0.009] as [number, number] }
/** the jaw's share of the head's weight: a step across the slit's mid-surface (head-local half-width `ramp` at the
 * slit, widening to `rampBack` behind the corners, where the cheek stretches instead of splitting), fading out
 * behind the corners from `fade[1]` in front of the rearmost corner to `fade[0]` behind it (taking the jowls too swings a
 * flap of throat) */
const JAW = { ramp: 0.004, rampBack: 0.05, fade: [-0.04, 0.025] as [number, number] }
/** The jaw's rest: turned up this far (rad), so the lower lip presses up against the upper one and the slit's gap is
 * shut (about 2 × SLIT.h over the hinge's distance to the front of the lips); the eat clip opens it from here. */
const JAW_SHUT = 0.155
/** samples along the finished line (smoothed and dropped back onto the surface) */
const MOUTH_STEPS = 72
/** The mouth's ink line (see tileMaterial's `line`): the dark line's half-width across the front and along the
 * sides, less `fade` at the corners (so it ends in a point). Its offsets are scaled by `sharp`, so the bands beside it
 * in MOUTH_INK (the lips' cream, the rose) are hairlines along its edge and it reads as one thin ink line (unscaled,
 * the rose band ran under it as a second line: a grimace, a moustache). */
const MOUTH_LINE = { side: 0.0016, front: 0.0024, fade: 0.0045, sharp: 5 }
/** the upper lip's bead radius */
const LIP = 0.0055
/** The mouth's and nostrils' ink: a dark crease along the groove's floor and the nostrils' insides, deeper where they
 * are sunk furthest. */
export const MOUTH_INK: Ink = [
  // the lips: a smooth warm cream (no tiles) round the slit's rim and just inside it, so the opened lips end in a clean
  // round edge rather than paper tiles standing edge-on round a tight curve (a stair-stepped, torn rim: the vaca's
  // lesson); closed, it is only a soft lip either side of the ink line
  { below: 0.008, color: [0xf2, 0xda, 0xc0] },
  { below: 0.0028, color: [0x6a, 0x2a, 0x1e] },
  { below: -0.0045, color: [0x2a, 0x10, 0x0c] },
  // the open mouth's back wall, deepest of all: near black, or the stretched sheet catches the light and reads as a
  // lump in the mouth rather than a hollow (the burro's lesson)
  { below: -0.022, color: [0x0c, 0x05, 0x04] },
]
/**
 * The nostrils: soft teardrops carved into the front corners of the muzzle, the tail up and a little outward:
 * [direction from the muzzle's end (head-local, z per side)].
 */
const NOSTRIL_AT: V3 = [0.6, 0.66, 0.85]
/** how far up the muzzle (head-local) the nostrils sit over where NOSTRIL_AT lands (a band of cream between them and
 * the smile, a full nostril tall: round 2's nostrils sat on the mouth line and read as fangs, and the user found the
 * mouth just under them), `apart` each side of the middle (cast from higher up, where the muzzle is narrower, they
 * met in the middle); the teardrop, a chain of round cones (one
 * smooth outline: round 3's head and tail ellipsoids met in corners, a faceted kite with a hook at its point): the round
 * head's radius, the tail's `len` and end radius, curling `curl` outward at its end (a comma), seen head-on leaning
 * `slant` outward per unit up (nearly upright: slanted more, the pair read as scowling eyes), its centre line `lift` out of the surface at the
 * head, mid and tail (sinking toward the tail, so the thin tail still carves a groove) */
const NOSTRIL = { up: 0.078, apart: 0.02, head: 0.0145, mid: 0.0095, tail: 0.0042, len: 0.026, curl: 0.005, slant: 0.2, lift: [0.002, 0.0005, -0.001] }
/** how much darker the nostrils' insides get (baked `shade`) */
const NOSTRIL_SHADE = { dark: 0.45, depth: 0.014 }

/** Eyes, nostrils and mouth, placed on the plain body field `f`; `carve` cuts them in, `inkAt` and `shadeAt` colour them. */
function face(f: Field, eyeScale: number, h: HeadSpec) {
  const S = eyeScale
  const MUZZLE_END = muzzleEndOf(h)
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    // on the sides of the head, turned forward enough that both show from the front (and look ahead from it)
    const { p, n } = hitSurface(f, hat([0.03, 0.0, 0]), hdir([0.47, 0.34, 0.8 * side]))
    return { p: add(p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: norm([1, -0.12, 0]) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * S), r: 0.078 * S }))

  // nostrils: on the muzzle's front corners, the tail running up and a touch outward
  const nostrils: Part[] = []
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, hat([MUZZLE_END[0], MUZZLE_END[1] + NOSTRIL.up, side * NOSTRIL.apart]), hdir(norm([NOSTRIL_AT[0], NOSTRIL_AT[1], NOSTRIL_AT[2] * side])))
    // (set by how it looks head-on: up, leaning `slant` outward per unit up; on the muzzle's curved corner a direction
    // built from the head's own up leaned inward, the pair a scowl)
    const along = norm([-(n[1] - n[2] * side * NOSTRIL.slant) / n[0], 1, -side * NOSTRIL.slant])
    const out = norm(tangent(tangent([0, 0, side], n), along))
    // (each point of the centre line dropped onto the curved muzzle, so the tail is as deep as the head is)
    const onSkin = (q: V3, i: number): V3 => {
      const h = hitSurface(f, add(q, n, 0.04), mul(n, -1), 0.08)
      return add(h.p, h.n, NOSTRIL.lift[i]!)
    }
    const pts = [p, add(add(p, along, NOSTRIL.len * 0.5), out, NOSTRIL.curl * 0.25), add(add(p, along, NOSTRIL.len), out, NOSTRIL.curl)].map(onSkin)
    nostrils.push(tube('nostril', pts, [NOSTRIL.head, NOSTRIL.mid, NOSTRIL.tail], 0))
  }

  // mouth: one narrow groove from a small lifted corner at the back of the muzzle on one side, forward nearly level
  // along the lower lip, round the muzzle's lower front and back to the other corner, the upper lip swelling over it
  const rough: { p: V3; r: number }[] = []
  const front = add(hat([MOUTH_FRONT.at[0] + h.long, MOUTH_FRONT.at[1], 0]), [0, -MOUTH_FRONT.lower, 0])
  const sideLine = (side: number) => MOUTH_CTRL.map(([x, y, r]) => ({ p: hitSurface(f, [front[0] + x, front[1] + y, 0], [0, 0, side], 0.6).p, r }))
  rough.push(...sideLine(1))
  for (let i = 1; i < MOUTH_FRONT.steps; i++) {
    const th = MOUTH_FRONT.th * (1 - (2 * i) / MOUTH_FRONT.steps)
    // (the smile's upturn is in the front's visible corners, ±0.35…1 rad, and settles back toward the sides, where
    // the side lines take over: rising all the way to ±th only lifted the hidden ends, and head-on the line was straight)
    const a = Math.abs(th)
    const rise = MOUTH_FRONT.smile * smooth(0.35, 1, a) * (1 - 0.35 * smooth(1.05, MOUTH_FRONT.th, a))
    const { p } = hitSurface(f, front, norm([Math.cos(th), MOUTH_FRONT.drop + rise, Math.sin(th)]), 0.6)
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
  const ups: V3[] = []
  const normals = line.map((p) => gradient(f, ...p))
  line.forEach((p, i) => {
    const n = normals[i]!
    const r = radii[i]!
    // (the lip swells above the level groove: world up)
    const u = norm(tangent([0, 1, 0], n))
    ups.push(u)
    const P = add(p, n, -r * 0.3)
    pts.push(P)
    upper.push(add(add(P, u, r * 0.95), n, r * 0.25 - LIP * 0.3))
    // the ink runs a little under the groove's middle, on its lower wall, which still shows from above past the lip
    line[i] = add(p, u, -r * 0.15)
  })
  const grooves: Part[] = [tube('groove', pts, radii, 0)]
  const lips: Part[] = [tube('lip', upper, radii.map((r) => Math.max(LIP, r * 0.8)), 0)]
  /** how much finer the mouth's ink line is along it (0 one corner … 1 the other): boldest across the front (the
   * smile head-on), finer along the sides, fading out at the corners (so head-on its ends never climb to the
   * nostrils) */
  const lineTaper = (t: number) => {
    const mid = Math.abs(t - 0.5) * 2
    const half = MOUTH_LINE.side + (MOUTH_LINE.front - MOUTH_LINE.side) * (1 - smooth(0.3, 0.6, mid)) - MOUTH_LINE.fade * smooth(0.85, 1, mid)
    // (the dark band's edge, MOUTH_INK's third, lands `half` off the line)
    return MOUTH_INK[2]!.below - MOUTH_LINE.sharp * half
  }
  const mouthC: V3 = mul(line.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / line.length)
  const mouthR = Math.max(...line.map((q) => Math.hypot(...sub(q, mouthC)))) + 0.06
  // the slit's mid-surface: the line's height, blended by nearness across (x, z). (In the head's rest frame, unturned:
  // the horse's mouth runs nearly level along the lower lip, so its slit is a level slab, while in the pitched head's
  // own frame the line climbs steeply toward the front and a slab laid in it broke out of the muzzle's side)
  const mloc = (p: V3): V3 => sub(p, HEAD_C)
  const lineLocal = line.map(mloc)
  const rearmost = Math.min(...lineLocal.map((q) => q[0]))
  const slitY = (x: number, z: number) => {
    let sw = 0
    let sy = 0
    for (const q of lineLocal) {
      const w = 1 / ((q[0] - x) ** 2 + (q[2] - z) ** 2 + 1e-4) ** 1.5
      sw += w
      sy += w * q[1]
    }
    return sy / sw
  }
  /** how far in from the mouth line p (see mloc) is, across the slab */
  const inwardAt = (l: V3) => {
    let inward = Infinity
    for (let i = 0; i < lineLocal.length - 1; i++) {
      const a = lineLocal[i]!
      const b = lineLocal[i + 1]!
      const ex = b[0] - a[0]
      const ez = b[2] - a[2]
      const k = Math.min(1, Math.max(0, ((l[0] - a[0]) * ex + (l[2] - a[2]) * ez) / (ex * ex + ez * ez || 1)))
      inward = Math.min(inward, Math.hypot(l[0] - a[0] - ex * k, l[2] - a[2] - ez * k))
    }
    return inward * HEAD_K
  }
  const back = rearmost - SLIT.back
  const hingeX = mloc(jawHinge(h))[0]
  /** the slit's half-height at the lips, at head rest-frame x (see mloc) */
  const lipGap = (x: number) => Math.max(SLIT.h * SLIT.corner, 0.5 * JAW_SHUT * Math.max(0, x - hingeX) * SLIT.shut) * smooth(back - 0.01, back + SLIT.taper * 0.5, x)
  // the ink line where the lips meet once the jaw rests shut: the lower lip rises the slit's whole gap to the upper
  // lip's edge, half a gap over the slit's middle (drawn on the middle, the ink sat that far down the lower lip, under
  // the lips' own dark seam: a doubled line)
  const inkPts = line.map((q, i) => add(q, ups[i]!, lipGap(mloc(q)[0])))
  /** the slit and its pocket: negative inside */
  const slit = (p: V3) => {
    if (dist3(...p, mouthC) > mouthR) return 1
    const l = mloc(p)
    const inward = inwardAt(l)
    // narrower toward the corners, where the jaw hardly moves (so the shut pose closes it all along, see JAW_SHUT)
    // (at the lips, just what the jaw's rest turn shuts there: JAW_SHUT × how far in front of the hinge, so the lips
    // meet all along with no overlap; a uniform gap shut exactly at one place only, and where the lower lip pushed up
    // past the upper, its dark inner wall poked through as a fringe along the smile)
    const hh = Math.min(SLIT.hMax, lipGap(l[0]) + SLIT.grow * inward)
    const dy = Math.abs((l[1] - slitY(l[0], l[2])) * HEAD_K - SLIT.rise * inward) - hh
    // (shallow toward the corners, where the muzzle's skin turns into the cheek: a deep pocket there broke out behind
    // the corner as a dark notch)
    const reach = (SLIT.depthMid + (SLIT.depth - SLIT.depthMid) * smooth(SLIT.core[0], SLIT.core[1], Math.abs(l[2]))) * (0.2 + 0.8 * smooth(back, back + SLIT.taper, l[0]))
    // the largest of the three (a smooth max): inside only where all say inside
    // (in front of `back`: round 2 had this sign flipped, so the slit was never carved and the opened mouth was the
    // mesh torn apart along the jaw's weight step, a stair-stepped rip)
    return -smin(smin(-dy, reach - inward, SLIT.k), (l[0] - back) * HEAD_K, SLIT.k)
  }
  /** how much of the head's weight at p the jaw takes: all of it under the slit (and its rising pocket), none over it */
  const jawShare = (p: V3) => {
    const l = mloc(p)
    const ramp = JAW.ramp + (JAW.rampBack - JAW.ramp) * (1 - smooth(back - 0.03, back + 0.02, l[0]))
    const mid = slitY(l[0], l[2]) + (SLIT.rise * Math.min(inwardAt(l), SLIT.depth)) / HEAD_K
    return smooth(-ramp, ramp, mid - l[1]) * smooth(rearmost + JAW.fade[0], rearmost + JAW.fade[1], l[0])
  }
  /** The mouth's ink line at p (see tileMaterial's `line`): the offset to the nearest point of the line along the
   * surface, and the taper there. */
  const lineAt = (p: V3): [number, number, number, number] => {
    if (dist3(...p, mouthC) > mouthR) return [0.1, 0, 0, 0]
    let best: [number, number, number, number] = [0.1, 0, 0, 0]
    let bd = Infinity
    for (let i = 0; i < inkPts.length - 1; i++) {
      const a = inkPts[i]!
      const ab = sub(inkPts[i + 1]!, a)
      const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
      const c = add(a, ab, k)
      const off = sub(c, p)
      const d = dot(off, off)
      if (d >= bd) continue
      bd = d
      const n = norm(add(mul(normals[i]!, 1 - k), normals[i + 1]!, k))
      const t = tangent(off, n)
      const K = MOUTH_LINE.sharp
      best = [t[0] * K, t[1] * K, t[2] * K, lineTaper((i + k) / (inkPts.length - 1))]
    }
    // (none on the slit's walls past its rim: there the line's bands, interpolated along the opened pocket's long
    // triangles, stepped into the black as a jagged tear; the walls have their own ink, see inkAt)
    const into = slitInto(p)
    if (into > 0) best[3] += 0.03 * smooth(0.014, 0.02, into)
    return best
  }
  /** how far into the mouth p is, on the slit's walls (0 elsewhere): under the plain surface, or in from the mouth
   * line across the slab, whichever is more (the lower lip's inner face runs in nearly parallel to the chin's skin,
   * shallow under it all the way) */
  const slitInto = (p: V3) => (slit(p) < 0.004 ? Math.max(0, -f(...p), inwardAt(mloc(p))) : 0)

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
      // (rounded enough that the lips' edges don't step along the mesher's grid)
      d = -smin(-d, slit(p), 0.008)
      for (const o of nostrils) if (near(o, p, 0.03)) d = -smin(-d, o.dist(x, y, z), 0.008)
      return d
    }
  /** The nostrils' ink: only past a little depth, so the rim still reads by shading, and darkest deepest in. */
  const inkAt = (p: V3) => {
    const depth = Math.max(0, -f(...p))
    const o = nearest(nostrils, p, 0.03)
    // (steep across the rim, so the lips' cream band (MOUTH_INK) is a hairline there, not a smooth ring round each
    // nostril)
    const nose = o < 0.003 ? 0.0026 + 6 * o - 1.5 * depth : 1
    // the slit: a smooth lip round its rim, then a thin rose rim and one near-black pocket inside (closed, a dark line;
    // open, a dark mouth behind clean lips)
    const sd = slit(p)
    if (sd >= SLIT_INK.rim[1] + 0.004) return nose
    const lip = SLIT_INK.lip + 0.012 * smooth(SLIT_INK.rim[0], SLIT_INK.rim[1], Math.max(0, sd))
    // (by depth alone the lower lip's inner face stayed a wide rose band stepping into the black)
    const into = sd < 0.004 ? slitInto(p) : depth
    return Math.min(nose, lip + (SLIT_INK.throat - lip) * smooth(SLIT_INK.from, SLIT_INK.to, into) + (SLIT_INK.dark - SLIT_INK.throat) * smooth(SLIT_INK.deep[0], SLIT_INK.deep[1], into))
  }
  /** how much of the pocket's inside p is (0 … 1): its shading is flattened there (see POCKET) */
  const pocketAt = (p: V3) => (slit(p) < 0.006 ? smooth(POCKET.depth[0], POCKET.depth[1], -f(...p)) : 0)
  /** a baked darkening deep in the nostrils */
  const shadeAt = (p: V3) => {
    if (nearest(nostrils, p, 0.03) > 0.01) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / NOSTRIL_SHADE.depth))
    return 1 - NOSTRIL_SHADE.dark * k * k * (3 - 2 * k)
  }
  const nose = hitSurface(f, hat(MUZZLE_END), hdir([1, 0.2, 0])).p
  /** in the mouth: on the slit's walls or in its pocket */
  const inMouth = (p: V3) => slit(p) < 0.01
  /** on the lips or inside the mouth: where the mesh is refined (see refineMesh) */
  const nearLips = (p: V3) =>
    (slit(p) < LIP_REFINE.reach && Math.max(0, -f(...p), inwardAt(mloc(p))) < LIP_REFINE.depth) ||
    // (and the nostrils: at the mesher's cells their small teardrops came out as faceted kites)
    nearest(nostrils, p, 0.02) < LIP_REFINE.nostril
  return { eyes, nose, mouth: line, carve, inkAt, lineAt, shadeAt, jawShare, inMouth, pocketAt, nearLips, slit, slitInto }
}

// ── flaps ───────────────────────────────────────────────────────────────────
const tint = (rgb: Rgb, k: number): Rgb => [rgb[0] * k, rgb[1] * k, rgb[2] * k]
/** the share of sampled flaps kept, per bone (BONES order): a few along the neck's crest side only; none on the body
 * (along the croup's top line a lone flap read as a stray tile or a stub), the face, the ears, the mane, the tail or the
 * legs (on a slim leg's edge a flap reads as a spike, not fluff) */
const FLAP_KEEP = [0, 0.04, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
/** the chest's front (head-on, both edges of the neck and chest) keeps this share of the body's */
const FLAP_CHEST = 0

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
      const keep = FLAP_KEEP[b]! * (b === 0 && p[0] > 0.15 ? FLAP_CHEST : 1)
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < keep ? PALETTE[r] : null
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
    // the body's only along its top line (the back, loin and croup; FLAP_KEEP has none there now): on the flanks, the
    // rump's sides, the chest and under the belly a loose flap reads as a stray tile, not fluff (and not where the top
    // line turns down the rump's or the barrel's sides: seen from behind or the front those stick out sideways); the
    // neck's only on its upper side (none on the throat, or the chest's front where it runs into the neck)
    if (b === 0 && (f.n[1] < 0.4 || Math.abs(f.n[2]) > 0.45)) continue
    // (and on the crest only: on the neck's side, seen head-on, a flap stood out of the outline beside the muzzle)
    if (b === 1 && (f.n[1] < 0.2 || Math.abs(f.n[2]) > 0.5)) continue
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
 * Fixed paper cards (../paper/flaps.ts surface mode), only at a free edge: a fringe along the sarape's lower edge on
 * both sides (the hair's locks end in their own sculpted points). Grouped by kind, then by bone.
 */
function paperCards(f: Field): Record<CardKind, Flap[][]> {
  const out: Record<CardKind, Flap[][]> = { hair: BONES.map(() => []), tail: BONES.map(() => []), sarape: BONES.map(() => []) }
  const rand = seeded(29)
  // (none off the mane, the forelock or the tail: at this tile size a strip off a lock's point reads as a loose shard or
  // a straw, and the locks' own sculpted points already end them)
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
  /** where a rider sits (the ?rider=1 scale reference, see ./Rider.tsx): the seat on the back, the barrel's half-width
   * where the rider's knees grip it, and the height of the withers */
  saddle: Saddle
}

export interface Saddle {
  seat: V3
  flank: number
  withers: number
}

/** The seat: the top of the back over the sarape's middle (the low point of the back, a stretch behind the withers),
 * the barrel's half-width a thigh's length below it, and the withers' height (their top, straight above the withers'
 * part). */
function saddleOf(f: Field): Saddle {
  const x = SARAPE.x0 + (SARAPE.x1 - SARAPE.x0) * 0.5
  const seat = hitSurface(f, [x, 2.2, 0], [0, -1, 0], 2.2).p
  const flank = hitSurface(f, [x + 0.08, seat[1] - 0.2, 0.8], [0, 0, -1], 0.8).p[2]
  const withers = hitSurface(f, [WITHERS.c[0] - 0.02, 2.2, 0], [0, -1, 0], 2.2).p[1]
  return { seat, flank, withers }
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
/** the chest's lower front keeps its tiles on the forward plane (x) round under it, from x `from` (fully by `full`) below
 * `top`: the front and under planes met in a crumpled seam across the chest at elbow height, in plain view head-on; now
 * it lies under the chest, between the fore legs */
const CHEST_BIAS = { k: 0.45, from: 0.3, full: 0.4, top: [0.82, 0.72] as [number, number] }
/** the neck's sides keep their tiles on the side plane (z) up to the crest */
const NECK_BIAS = 0.25
const EAR_BIAS = 0.6
/** past this much of an ear's length its tiles all keep its face's plane */
const EAR_TIP = 0.72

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

/** Pins (`lock`) every vertex of a triangle that a band edge of the ink (MOUTH_INK: the nostrils, the mouth's line, lips
 * and pocket) crosses, so the simplifier keeps the fine mesh there and the edges stay smooth; inside one band (the lips'
 * even cream, the pocket's even dark) the mesh may thin out (pinning everything near the ink cost ~8k triangles once
 * the lips were meshed finer). */
function inkEdges(body: THREE.BufferGeometry, ink: Float32Array, inkLine: Float32Array, lock: Uint8Array) {
  const band = new Uint8Array(ink.length)
  for (let i = 0; i < ink.length; i++) {
    const v = Math.min(ink[i]!, Math.hypot(inkLine[i * 4]!, inkLine[i * 4 + 1]!, inkLine[i * 4 + 2]!) + inkLine[i * 4 + 3]!)
    for (const b of MOUTH_INK) if (v < b.below + 0.002) band[i]!++
  }
  const index = body.index!.array
  const edge = new Uint8Array(ink.length)
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t]!
    const b = index[t + 1]!
    const c = index[t + 2]!
    if (band[a] !== band[b] || band[b] !== band[c]) edge[a] = edge[b] = edge[c] = 1
  }
  // (and one ring round them: pinned alone, the thin bands between two edges, the lips' cream between the line and the
  // lower lip's rose, lost their middle vertices and broke into specks)
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t]!
    const b = index[t + 1]!
    const c = index[t + 2]!
    if (edge[a] || edge[b] || edge[c]) lock[a] = lock[b] = lock[c] = 1
  }
}

/** p turned up about the jaw's hinge by `share` of JAW_SHUT (the jaw bone turns about the head's z, see applyPose) */
function jawRest(p: V3, share: number): V3 {
  if (share <= 0) return p
  const c = BONE_PIVOT[JAW_BONE]!
  const a = JAW_SHUT * share
  const dx = p[0] - c[0]
  const dy = p[1] - c[1]
  return [c[0] + dx * Math.cos(a) - dy * Math.sin(a), c[1] + dx * Math.sin(a) + dy * Math.cos(a), p[2]]
}

/** The lips' rim is finer than the mesher's cells (the slit's gap is two of them): opened, it came out stair-stepped, a
 * torn edge. The mesh is split `levels` times (each triangle into four, its new vertices dropped onto the surface)
 * within `reach` of the slit and `depth` of its rim (not the pocket's even dark inside), so the rounded lips and the
 * ink's edges along them are smooth; and within `nostril` of the nostrils. */
const LIP_REFINE = { levels: 2, reach: 0.012, depth: 0.022, nostril: 0.005 }

/** `geo` with every triangle whose middle is `sel` split into four (and the triangles beside them into two or three,
 * so no crack opens), the new vertices dropped onto `f`'s surface with their normals from it. */
function refineMesh(geo: THREE.BufferGeometry, f: Field, sel: (p: V3) => boolean): THREE.BufferGeometry {
  const src = geo.attributes.position as THREE.BufferAttribute
  const index = geo.index!.array
  const pos: number[] = Array.from(src.array as Float32Array)
  const nrm: number[] = Array.from((geo.attributes.normal as THREE.BufferAttribute).array as Float32Array)
  const P = (v: number): V3 => [pos[v * 3]!, pos[v * 3 + 1]!, pos[v * 3 + 2]!]
  const mids = new Map<number, number>()
  const key = (a: number, b: number) => (a < b ? a * 67108864 + b : b * 67108864 + a)
  const split = (a: number, b: number) => {
    const k = key(a, b)
    if (mids.has(k)) return
    let q = mul(add(P(a), P(b)), 0.5)
    for (let it = 0; it < 4; it++) {
      const d = f(...q)
      q = add(q, norm(gradient(f, ...q, 0.002)), -Math.max(-0.006, Math.min(0.006, d)))
    }
    const n = norm(gradient(f, ...q, 0.002))
    mids.set(k, pos.length / 3)
    pos.push(...q)
    nrm.push(...n)
  }
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t]!, index[t + 1]!, index[t + 2]!]
    const m = mul(add(add(P(a), P(b)), P(c)), 1 / 3)
    if (!sel(m)) continue
    split(a, b)
    split(b, c)
    split(c, a)
  }
  const out: number[] = []
  for (let t = 0; t < index.length; t += 3) {
    const v = [index[t]!, index[t + 1]!, index[t + 2]!]
    const e = [0, 1, 2].map((i) => mids.get(key(v[i]!, v[(i + 1) % 3]!)))
    const n = e.filter((x) => x !== undefined).length
    if (n === 0) {
      out.push(...v)
      continue
    }
    if (n === 3) {
      const [ab, bc, ca] = e as [number, number, number]
      out.push(v[0]!, ab, ca, ab, v[1]!, bc, ca, bc, v[2]!, ab, bc, ca)
      continue
    }
    // turned (keeping the winding) so that the one split edge is the first, or the one whole edge the last
    let r = 0
    while (n === 1 ? e[r] === undefined : e[(r + 2) % 3] !== undefined) r++
    const [A, B, C] = [v[r]!, v[(r + 1) % 3]!, v[(r + 2) % 3]!]
    const ab = e[r]!
    if (n === 1) out.push(A, ab, C, ab, B, C)
    else {
      const bc = e[(r + 1) % 3]!
      out.push(A, ab, C, ab, B, bc, ab, bc, C)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nrm), 3))
  g.setIndex(out)
  g.computeBoundingSphere()
  return g
}


/** `simplify`: null keeps the mesher's full grid (for comparison, ?mesh=full). */
export function buildCaballo(eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Caballo {
  const head = HEAD
  const tail = tailHair()
  const core = [...bodyParts(head), tail.part, ...LEGS.map(legPart)]
  const coreField = horseField(core)
  // (the mane lies on the neck and the parts round it only: cheaper to evaluate than the whole body, and it never
  // climbs the ears)
  const neck = fieldOf(core.filter((q) => UNDER_MANE.has(q.name)))
  const mane = maneHair(neck)
  // (cast on the head alone: over the poll a ray would land on an ear)
  const forelock = forelockHair(fieldOf(core.filter((q) => HEAD_PARTS.has(q.name))))
  const hairs = [mane, forelock, tail]
  const parts = [...core, mane.part, forelock.part]
  const plain = horseField(parts)
  const { eyes, nose, mouth, carve, inkAt, lineAt, shadeAt, jawShare, pocketAt, nearLips, slit, slitInto } = face(plain, eyeScale, head)
  const f = carve(plain)
  const b = bounds(parts, 0.04)
  // (the mesher and the painter only need the exact field near the surface: `banded` skips it elsewhere)
  const fast = banded(f, b.min, b.max, BAND.H, BAND.band)
  let body = surfaceNets(fast, b.min, b.max, MESH_H)
  for (let l = 0; l < LIP_REFINE.levels; l++) body = refineMesh(body, f, nearLips)
  const weights = skinner(parts, mane, tail, neck, jawShare)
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
    // (the mouth's ink line where the vertex sits with the jaw at rest, turned up JAW_SHUT to press the lips shut: in
    // the bind pose the lower lip hangs a slit's gap under the line, and its band edge came out ragged once shut)
    inkLine.set(lineAt(jawRest(p, jawShare(p))), i * 4)
    const w = weights(p)
    // the ear cups darken toward their deepest point, and the nostrils inside
    let sh = shadeAt(p)
    for (const [ei, e] of EARS.entries()) {
      // (only the cup's own surface: the head's coat round the ear's root lies inside the ear's buried base)
      if (dist3(...p, e.solid.bc) > e.solid.br || w[3 + ei]! < 0.5 || e.cup.dist(...p) > 0.008) continue
      const k = Math.min(1, Math.max(0, -e.solid.dist(...p) / EAR_CUP_SHADE.depth))
      sh = Math.min(sh, 1 - EAR_CUP_SHADE.dark * k * k * (3 - 2 * k))
    }
    // the hair: dark in the groove or the shadow between two of its locks (tiers), and a soft shadow on the coat under
    // and beside it (lifted locks cast theirs on the neck)
    let hair: Hair | null = null
    let dh = Infinity
    for (const h of hairs) {
      if (dist3(...p, h.part.bc) - h.part.br > Math.min(dh, HAIR_SHADE.reach)) continue
      const d = h.part.dist(...p)
      if (d < dh) {
        dh = d
        hair = h
      }
    }
    if (hair && dh < 0.006) sh *= 1 - HAIR_SHADE.groove * (1 - smooth(0.002, HAIR_SHADE.gap, hair.gap(p)))
    const line = inkLine.subarray(i * 4, i * 4 + 3)
    // (the ink, the ear cups' and nostrils' shade and the hair's grooves are narrow: the simplifier keeps the fine mesh
    // there, or they smear across its big triangles; the coat's soft shadow under the hair needn't)
    // (the ink's band edges are pinned below, see inkEdges)
    lock[i] = sh < 0.95 ? 1 : 0
    if (hair && dh >= 0.006 && dh < HAIR_SHADE.reach) sh *= 1 - HAIR_SHADE.coat * (1 - smooth(0.006, HAIR_SHADE.reach, dh))
    // the crease between the two round quarters, down the back of the rump under the tail
    if (p[0] < RUMP_CREASE.x && Math.abs(p[2]) < RUMP_CREASE.w && p[1] > RUMP_CREASE.y[0] && p[1] < RUMP_CREASE.y[1] && tail.part.dist(...p) > 0.01)
      sh *= 1 - RUMP_CREASE.dark * (1 - smooth(0.02, RUMP_CREASE.w, Math.abs(p[2]))) * smooth(RUMP_CREASE.y[0], RUMP_CREASE.y[0] + 0.1, p[1])
    shade[i] = sh
    const hx = hlocal(p)[0]
    // (not on the hair: on the mane's first locks, lying over the poll and riding the head, the face's pull toward the
    // forward plane fought the lock's own and cut seams of chestnut lookups along them)
    const offHair = hair && dh < 0.014 ? smooth(0.005, 0.014, dh) : 1
    bias[i * 3] = FACE_BIAS * w[HEAD_BONE]! * smooth(FACE_FROM[0], FACE_FROM[1], hx) * offHair + CHEST_BIAS.k * w[0]! * smooth(CHEST_BIAS.from, CHEST_BIAS.full, p[0]) * smooth(CHEST_BIAS.top[0], CHEST_BIAS.top[1], p[1])
    // the belly's sides keep their tiles on the side plane (z) down to where it turns under, and the neck's sides
    bias[i * 3 + 2] = BELLY_BIAS * w[0]! * smooth(0.72, 0.62, p[1]) + (hair === mane && dh < 0.006 ? 0 : NECK_BIAS * w[1]!)
    // the ears' tiles keep the plane of the ear before its cup was carved, and the hair's the plane of its lock's flat
    // face (fading out over the coat just round it), so the cup's rim and the locks' rounded edges never flip tiles
    // between planes (no shards along a colour edge)
    const earW = w[3]! + w[4]!
    // (an ear's whole front, the cup and its rim to past the crest, keeps the plane its face looks along, so the rim's
    // curve never flips tiles between planes inside the pink: the seam lies on the ear's chestnut sides)
    const ear = EARS[w[3]! > w[4]! ? 0 : 1]
    const earN = earW > 0.05 ? gradient(ear.solid.dist, ...p) : null
    // (and its point, past EAR_TIP of its length, all on that one plane: it is all chestnut, and on so thin a cone the
    // three planes meeting cut its tiles into shards)
    const earTip = earN ? dot(sub(p, ear.base), ear.dir) / EAR_LEN > EAR_TIP : false
    const under = earN ? (earTip || dot(earN, ear.face) > -0.35 ? ear.face : earN) : hair && dh < 0.014 ? hair.plane(p) : null
    if (under) {
      const ax = Math.abs(under[0]) >= Math.abs(under[1]) && Math.abs(under[0]) >= Math.abs(under[2]) ? 0 : Math.abs(under[1]) >= Math.abs(under[2]) ? 1 : 2
      // (the hair's only where the surface still faces about the way the lock's flat face does: on a lock's rounded
      // side edges, forcing its face's plane put the tiles on a plane nearly edge-on to the surface there, whose
      // colour lookups landed far off it and streaked the lock with the coat's and the crest's colours)
      const facing = earN ? 1 : smooth(0.35, 0.6, Math.abs(dot(gradient(fast, ...p), under)))
      bias[i * 3 + ax] = bias[i * 3 + ax]! + (earN ? (earTip ? 2 : EAR_BIAS) * Math.min(1, earW * 1.5) : HAIR_PLANE_BIAS * (1 - smooth(0.005, 0.014, dh)) * facing)
    }
  }
  // the pocket's inside is lit as one surface facing out of the mouth (see POCKET)
  const nrm = body.attributes.normal as THREE.BufferAttribute
  const pocketN = norm(hdir(POCKET.normal))
  for (let i = 0; i < pos.count; i++) {
    const pk = pocketAt([pos.getX(i), pos.getY(i), pos.getZ(i)])
    if (pk <= 0) continue
    const n = norm(add(mul([nrm.getX(i), nrm.getY(i), nrm.getZ(i)], 1 - pk), pocketN, pk))
    nrm.setXYZ(i, n[0], n[1], n[2])
  }
  inkEdges(body, ink, inkLine, lock)
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  addSkin(body, weights)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(parts, b.min, dims, { mane, forelock, tail, bare: coreField, head }, fast)
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), { p: nose, r: 0.12 }, ...mouth.map((p) => ({ p, r: 0.04 }))]
  // the flaps are scattered over the full mesh, so they sit the same with or without simplification
  const flaps = bodyFlaps(body, tiles, flapSettings, weights, avoid, [mane.part, forelock.part, tail.part])
  return {
    body: simplify ? simplifyMesh(body, simplify, lock) : body,
    tiles,
    eyes,
    flaps,
    cards: paperCards(f),
    // (on the body without the mane, so the withers' height is the withers', not the mane's over them)
    saddle: saddleOf(coreField),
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
  /** the jaw: open (rad, + = the lower lip drops) and a sideways grind (rad, + = toward the horse's left) */
  jaw: number
  jawSide: number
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
  jaw: 0,
  jawSide: 0,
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
  // (small: the locks lie on the neck; lifted far they flare off the crest as loose sticks)
  maneLift: Math.max(0, Math.min(0.18, p.maneLift)),
  maneBack: Math.max(-0.06, Math.min(0.16, p.maneBack)),
})

/** The four-beat walk on the spot, with a slow breath under it. */
export function walkPose(t: number, headYaw = 0, a: CaballoAmount = CABALLO_AMOUNT): CaballoPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const legPh = WALK_LAG.map((l) => ph - 2 * Math.PI * l)
  const hip = legPh.map((q, i) => a.legs * (i < 2 ? 0.34 : 0.3) * Math.sin(q)) as CaballoPose['hip']
  // the knee folds while the leg swings forward (hip angle rising), lifting the hoof clear; the hind leg's hock folds
  // less and earlier (as it leaves the ground behind), so its hoof skims forward low instead of flicking up behind
  const knee = legPh.map((q, i) => a.legs * (i < 2 ? 0.9 * Math.max(0, Math.cos(q)) ** 1.4 : 0.42 * Math.max(0, Math.cos(q + 0.5)) ** 1.6)) as CaballoPose['knee']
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
    maneLift: a.mane * (0.05 + 0.05 * Math.sin(2 * ph - 0.8)),
    maneBack: a.mane * (0.02 + 0.04 * Math.sin(2 * ph - 1.2)),
    hip,
    knee,
    jaw: 0,
    jawSide: 0,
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
  const knee = legPh.map((q, i) => a.legs * (i < 2 ? 1.35 : 0.75) * Math.max(0, Math.cos(q)) ** 1.2) as CaballoPose['knee']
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
    maneLift: a.mane * (0.11 + 0.06 * Math.sin(ph - 1.5)),
    maneBack: a.mane * (0.1 + 0.05 * Math.sin(ph - 1.8)),
    hip,
    knee,
    jaw: 0,
    jawSide: 0,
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

/** one graze (s): down, three bites, back up, chewing, and a moment's pause before the next */
const EAT = 6.6
/** the grazing reach: the neck lowered and the head nodded (rad), the body pitched a little onto the fore legs, the
 * fore legs splayed one ahead of the other (hip swing), so the muzzle meets a tuft of grass ahead of the fore hooves */
const GRAZE = { neck: -1.2, nod: 0.55, pitch: -0.03, hipF: [0.16, -0.1] as [number, number], kneeF: [0.06, 0] as [number, number] }
/** the grass tuft the horse grazes: its centre (x, caballo space, on the ground) and its height (its tips reach into
 * the open mouth) */
export const GRASS = { x: 0.86, h: 0.17 }
/** how wide the jaw opens (rad): for each bite, and while chewing */
const JAW_OPEN = { bite: 0.75, chew: 0.2 }
/** a smooth ramp through key (time, value) pairs */
const keyed = (keys: [number, number][], t: number) => {
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1] = keys[i]!
    const [t0, v0] = keys[i - 1]!
    if (t <= t1) return v0 + (v1 - v0) * smooth(t0, t1, t)
  }
  return keys[keys.length - 1]![1]
}

/**
 * Grazing: the neck lowers and the head noses down into a tuft of grass (–0.9 s), the mouth opening as it arrives;
 * three bites, each a wide open, a snap shut and a tear up (–2.9 s); the head comes up with the mouthful (–3.6 s) and
 * chews with a sideways grind, the jaw opening a little each time (–5.9 s); ears relaxed and turning, a tail swish.
 */
export function eatPose(t: number, headYaw = 0, a: CaballoAmount = CABALLO_AMOUNT): CaballoPose {
  const u = (((t * a.rate) % EAT) + EAT) % EAT
  const down = keyed(
    [
      [0, 0],
      [0.9, 1],
      [2.9, 1],
      [3.6, 0],
    ],
    u,
  )
  // the bites: the jaw opens wide as the muzzle presses in, snaps shut, and the head tears up a little
  let bite = 0
  let tug = 0
  for (const at of [0.7, 1.4, 2.1]) {
    const x = u - at
    if (x < 0 || x > 0.7) continue
    bite = Math.max(bite, x < 0.3 ? smooth(0, 0.3, x) : 1 - smooth(0.3, 0.4, x))
    tug = Math.max(tug, smooth(0.35, 0.45, x) * (1 - smooth(0.45, 0.7, x)))
  }
  // chewing with the head up: the jaw opening a little and grinding sideways, about twice a second
  const chewOn = smooth(3.4, 3.7, u) * (1 - smooth(5.6, 5.9, u))
  const cp = 2 * Math.PI * 2.1 * (u - 3.4)
  const chewOpen = chewOn * (0.5 - 0.5 * Math.cos(cp))
  const grind = chewOn * Math.sin(cp - 0.8)
  const wg = smooth(4.4, 4.6, u) * (1 - smooth(5.3, 5.5, u))
  const breath = Math.sin((2 * Math.PI * t) / 3.4)
  return clampPose({
    ...FROZEN,
    bob: a.bob * -0.005 * (1 - breath),
    breath: 1 + a.bob * 0.01 * breath,
    pitch: GRAZE.pitch * down,
    neck: a.head * (GRAZE.neck * down + 0.08 * tug + 0.02 * chewOpen),
    nod: a.head * (GRAZE.nod * down + 0.1 * tug - 0.03 * chewOpen + 0.04 * chewOn),
    headYaw: headYaw * (1 - down) + a.head * 0.05 * grind,
    // the ears relax back while it grazes, one turning to listen, and twitch forward on each tear
    earBack: [a.ears * (0.25 * down - 0.15 * tug + 0.2 * wg), a.ears * (0.3 * down - 0.15 * tug)],
    earOut: [0.04 + a.ears * (0.16 * down + 0.05 * grind), 0.04 + a.ears * (0.16 * down - 0.05 * grind)],
    tailSwing: [a.tail * 0.3 * wg * Math.sin(2 * Math.PI * 3 * u), a.tail * 0.42 * wg * Math.sin(2 * Math.PI * 3 * u - 0.9)],
    tailLift: [0.06 + a.tail * 0.06 * wg, a.tail * 0.04 * wg],
    maneLift: a.mane * 0.04 * down,
    maneBack: -0.05 * down,
    hip: [a.legs * GRAZE.hipF[0] * down, a.legs * GRAZE.hipF[1] * down, 0, 0],
    knee: [a.legs * GRAZE.kneeF[0] * down, a.legs * GRAZE.kneeF[1] * down, 0, 0],
    jaw: a.head * (JAW_OPEN.bite * bite + JAW_OPEN.chew * chewOpen),
    jawSide: a.head * 0.05 * grind,
  })
}

/** the body pitches about this point (the barrel's middle) */
const PITCH_C: V3 = [-0.12, 0.8, 0]
const maneAxis = new THREE.Vector3(...MANE_CREST_DIR)
const q1 = new THREE.Quaternion()
const q2 = new THREE.Quaternion()
const Z = new THREE.Vector3(0, 0, 1)

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: CaballoPose) {
  const [root, neck, head, earL, earR, tail, tail2] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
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
  // the mane: turning about the crest lifts its locks off the neck (toward its side); − about z streams them back, and
  // + about z turns them back toward the ground as far as the neck (and body) lowers them (see MANE_BONES)
  const lowered = -(pose.neck + pose.pitch)
  MANE_BONES.forEach((b, i) => bones[b]!.quaternion.multiplyQuaternions(q1.setFromAxisAngle(Z, maneGravity(maneLockU(i)) * lowered - pose.maneBack), q2.setFromAxisAngle(maneAxis, -MANE_Z * pose.maneLift)))
  for (let i = 0; i < 4; i++) {
    bones[UP_BONE + i]!.rotation.set(0, 0, pose.hip[i]!)
    bones[LOW_BONE + i]!.rotation.set(0, 0, -pose.knee[i]!)
  }
  // the jaw rests turned up (JAW_SHUT: the lips pressed shut); − about z drops the lower lip
  bones[JAW_BONE]!.rotation.set(0, pose.jawSide, JAW_SHUT - pose.jaw, 'YZX')
}
