// PROTOTYPE — la tortuga, the piñata Bolsón tortoise, built procedurally once, standing, then posed by bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a high, slightly egg-shaped carapace dome (its highest point
//             a little behind the middle, wider at the back) whose lower edge is a crisp overhanging rim, flared a
//             little over the fore legs and the tail and arched up over the neck like a hood; under it, pulled well in
//             so the rim's underside is a deep shadowed step, a soft body with a flat plastron; a thick neck coming out
//             from under the hood into a big blunt head; four stumpy legs (the fore legs broad flattened paddles bowed
//             out at the elbow, the hind legs round columns on flat round feet) with small bare toenail bumps; a short
//             pointed tail under the back rim. The soft parts blend into the body UNDER the shell with small blends and
//             the dome joins them with a smaller one still, so the rim stays a crisp lip. The scutes are sculpted into
//             the dome (laid out as on a real carapace: 5 vertebrals, 4 costals a side, a ring of marginals), each
//             plate bulging a little round its centre, the seams shallow grooves.
//             The eyes' sockets, the mouth (a short smooth groove from under each eye round the blunt snout, a beak
//             bead over it) and two round nostrils are carved in.
//             Tortuga space: +x forward (snout), +y up (the ground is y = 0), +z the tortoise's left.
//             The mesher's even grid is then thinned (../paper/simplify.ts), the ink pinned or weighed.
//   jaw     — the lower beak (with the chin and the throat's front) cut off the head along the mouth line and meshed
//             as a solid of its own, riding the jaw bone: closed it fits the head exactly (the cut's fillet is the
//             mouth's groove); open, the cut faces are the dark palate and the mouth's floor with a pink tongue, and
//             two dark membranes stretched between the head and the jaw close the mouth's sides (`cheeks`).
//   regions — a 3D grid of band regions: the scutes as a bright centre (areola) in a ring of the plate's colour, the
//             rim's marginal scutes as alternating coloured blocks, a cream plastron with an orange band, green skin
//             with a cream throat and lower beak; ../paper/tileMaterial.ts lays paper tiles over it, one region per
//             tile. The seams between the scutes are per-fragment ink (smooth even lines, SEAM_INK) and each scute keeps
//             its tiles on one plane, so the planes change under the seams' ink, not across a plate. Toenails stay bare.
//   skin    — body vertices are weighted to 13 bones (root, neck, head, jaw, tail, an upper and a lower bone per leg)
//             by how near they are to each group of parts; the shell is the root's alone.
//   flaps   — tile-sized paper sheets at the silhouette only (../paper/flaps.ts outline mode): sparse and flat on the
//             dome, a little livelier round the rim, on the tail; none on the face, the cream parts, legs or nails.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type V3, ellipsoid, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (the tortuga is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.0125
/** Mesher cell size: fine enough to hold the mouth's groove and the scutes' seams. */
const MESH_H = 0.009
/** The body's simplification: the surface moves at most 0.006, the normals weigh 8, and the seams' ink 1.2 (its
 * clamped distance keeps its edge within about a tenth of the line's width). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.006, weights: { normal: 8, planeBias: 4, ink: 1.2 } }
/** Vertices this close to a face ink feature (nostrils, the mouth) keep the fine mesh's spacing. */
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
/** a with its component along unit n removed */
const tangent = (a: V3, n: V3) => sub(a, mul(n, dot(a, n)))
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const clamp1 = (x: number) => Math.min(1, Math.max(-1, x))

// ── the shell ───────────────────────────────────────────────────────────────
/**
 * The carapace: an ellipsoid dome whose equator sits just under the rim. Its front half is longer than its back half
 * (so the top, over the join, is a little behind the middle), and it widens toward the back by `egg` (an egg seen from
 * above). Top at y = c + ry ≈ 0.72; length rxF + rxB ≈ 1.1; width 2 rz ≈ 0.9.
 */
const SHELL = { c: [-0.05, 0.24, 0] as V3, rxF: 0.6, rxB: 0.52, ry: 0.48, rz: 0.45, egg: 0.07 }
/**
 * The rim: the dome is cut flat underneath at `y` (a crisp lip with a flat underside, rounded by `round`), arched up
 * by `front` over the neck (a round hood, `frontW` rad of azimuth wide, its underside rising steeply from `frontIn[0]` to
 * `frontIn[1]` of the way out, so its lip stays as thick and square as the sides' instead of thinning to a blade) and
 * by `back` over the tail, and dipping by `flank` along the flanks between the legs (`flankW` rad either side of
 * straight out: the carapace comes down low there, over the bridge). The hood's lip is rounded `hoodRound` more than
 * the rest (a thick bullnose over the neck, not a thin sheet's edge). Its lowest band flares out (the marginals' skirt)
 * by `flare[0]` on the sides and `flare[1]` at the front and back (over the fore legs and the tail), over `flareH` of
 * height; over the hood the flare fades out (by `flareHood`: a flared hood curled up like a paper brim).
 */
const RIM = {
  y: 0.27,
  front: 0.11,
  frontW: 0.75,
  frontIn: [0.55, 0.8] as [number, number],
  hoodRound: 0.024,
  back: 0.04,
  backW: 0.45,
  flank: 0.085,
  flankW: 0.47,
  round: 0.012,
  flare: [0.025, 0.065] as [number, number],
  flareHood: 0.9,
  flareH: 0.15,
}
/** the dome joins the soft body under it with this blend (small: the rim's undercut stays a crisp shadowed step) */
const SHELL_K = 0.02

/** shell-local coordinates: each axis over the dome's radius there (|q| = 1 on the plain dome), and the radii used */
function shellLocal(x: number, y: number, z: number): { q: V3; rx: number; rz: number } {
  const dx = x - SHELL.c[0]
  const rx = dx > 0 ? SHELL.rxF : SHELL.rxB
  const rz = SHELL.rz * (1 - (SHELL.egg * dx) / 0.56)
  return { q: [dx / rx, (y - SHELL.c[1]) / SHELL.ry, z / rz], rx, rz }
}
/** the rim's height at azimuth φ (0 = straight ahead, ±π = straight back); `hq` is how far out from the dome's axis
 * the point is (1 = the dome's edge): the arches only rise near the edge, so deep under the dome the cut stays low
 * (under the body's top) */
/** the hood's share at azimuth φ: a broad, flat-topped arch (a narrow one peaked into a point over the neck) */
const hoodAt = (phi: number) => Math.exp(-((phi / RIM.frontW) ** 4))
/** the flanks' share at azimuth φ: flat-bottomed, so along the middle of each flank the rim (and the ring's top seam)
 * runs level along a row of tiles, not a sloping edge stepping across the rows */
const flankAt = (phi: number) => Math.exp(-(((Math.abs(phi) - Math.PI / 2) / RIM.flankW) ** 6))
const rimY = (phi: number, hq: number) =>
  RIM.y +
  RIM.front * hoodAt(phi) * smooth(RIM.frontIn[0], RIM.frontIn[1], hq) +
  (RIM.back * Math.exp(-(((Math.PI - Math.abs(phi)) / RIM.backW) ** 2)) - RIM.flank * flankAt(phi)) * smooth(0.45, 0.85, hq)

/**
 * The scute layout on the dome, as on a real carapace seen from above (by direction u from the dome's centre, in
 * shell-local coordinates, so a unit sphere): the marginal ring below `thM` (polar angle from the top), `nm` scutes round
 * it (24 even cells centred on the front: the nuchal, eleven a side, the one over the tail; their seams fall between the
 * costals', not in line with them); above it the vertebral row where |u.z| < `vz`, split across the spine by the planes
 * u.x = `vb` (5 scutes; each a hexagon, `vz[0]` wide at its ends and `vz[1]` at its middle, where a costal seam meets it),
 * and the costals either side of it, split by u.x = `cb` (4 a side, their seams staggered against the vertebrals'). The
 * seams are small circles on the sphere, so the angle to each is exact; `R` turns angles into rough surface lengths.
 * thM puts the marginals' top seam at y = 0.4 all round, a tile-row boundary (rows are TILE_H tall from y = 0): the
 * marginals' tiles end under the seam's ink instead of a row straddling it.
 */
const SCUTE = { thM: Math.acos((0.4 - 0.24) / 0.48), vz: [0.22, 0.37] as [number, number], vb: [-0.7, -0.25, 0.25, 0.66], cb: [-0.48, 0, 0.48], nm: 24, R: 0.5 }
/** the seams' inked half-width, and the bright centre (areola): a round disc of radius `r` (measured straight through
 * space, so it's round on the curved plate, not stretched by the dome's radii) round the scute's middle, the same on
 * every vertebral and costal */
const SEAM_HALF = 0.0085
const AREOLA = { r: 0.075 }
/**
 * A growth ring round each vertebral's and costal's centre (a real scute's concentric rings round its areola): a thin
 * line of the seams' ink, `r` from the plate's middle (measured like the areola), but no nearer than `margin` to the
 * plate's own seams (smaller plates, a smaller ring). Inside it the tiles keep the centre's plane; outside it each
 * point's own (see shellPlane): the plane change that ran across the tall costals as a curved step now runs under the
 * ring's ink (like the seams'), save a tile or so from the ring out to the side seams.
 */
const GROWTH = { r: 0.112, min: AREOLA.r + 0.024, margin: 0.024, half: 0.0045 }
const growthR = (mid: { d: number }) => Math.max(GROWTH.min, Math.min(GROWTH.r, mid.d - GROWTH.margin))
/** the seams' ink distance is clamped to this (only the line's edge matters: see MESH_SIMPLIFY) */
const SEAM_CLAMP = 0.012
/** the sculpted plates: seams sunk `depth` (a Gaussian `w` wide), each plate raised `bump` toward its centre */
const PLATE = { depth: 0.006, w: 0.011, bump: 0.01, bumpIn: [0.015, 0.1] as [number, number] }

interface Scute {
  kind: 'v' | 'c' | 'm'
  /** vertebral 0 (back) … 4 (front); costal 0…3 back to front (+4 on the right); marginal |cell| 0 (front) … 12 */
  i: number
  /** distance to the nearest seam of this scute (model units, roughly) */
  d: number
  /** a marginal's distance to its side seams alone (Infinity for the others) */
  side: number
}

const TH_M_X = Math.asin(Math.sin(SCUTE.thM))

/** the marginals' top seam's height: `RING_Y` round the sides (see SCUTE.thM), rising by `RING_RISE` over the hood (so
 * the ring runs on round the front, over the neck, as narrower blocks) and dropping by `RING_DIP` along the flanks
 * (where the rim comes down over the bridge) */
const RING_Y = 0.4
const RING_RISE = 0.045
const RING_DIP = 0.05
const ringY = (phi: number) => RING_Y + RING_RISE * hoodAt(phi) - RING_DIP * flankAt(phi)
/** the ring's top seam as a polar angle from the dome's top, at azimuth φ */
const thMAt = (phi: number) => Math.acos(clamp1((ringY(phi) - SHELL.c[1]) / SHELL.ry))

/** which slot of `bounds` (plane positions along u.x) the point is in, and the angle to its nearer bound */
function slot(bounds: number[], ux: number, bx: number) {
  let i = 0
  while (i < bounds.length && ux > bounds[i]!) i++
  const lo = i > 0 ? bx - Math.asin(bounds[i - 1]!) : Infinity
  const hi = i < bounds.length ? Math.asin(bounds[i]!) - bx : Infinity
  const a = i > 0 ? Math.asin(bounds[i - 1]!) : -TH_M_X
  const b = i < bounds.length ? Math.asin(bounds[i]!) : TH_M_X
  return { i, d: Math.min(lo, hi), mid: (a + b) / 2, half: (b - a) / 2 }
}

/** the scute at direction q; `ring` false: no marginal ring (the plates above it run on down) */
function scuteAt(q: V3, ring = true): Scute {
  const l = Math.hypot(...q) || 1
  const u: V3 = [q[0] / l, q[1] / l, q[2] / l]
  const th = Math.acos(clamp1(u[1]))
  const R = SCUTE.R
  const phi = Math.atan2(u[2], u[0])
  const thM = thMAt(phi)
  if (ring && th > thM) {
    const step = (2 * Math.PI) / SCUTE.nm
    const k = Math.round(phi / step)
    const dPhi = (step / 2 - Math.abs(phi - k * step)) * Math.sin(th) * R
    return { kind: 'm', i: Math.abs(k), d: Math.min(dPhi, (th - thM) * R), side: dPhi }
  }
  const bx = Math.asin(clamp1(u[0]))
  const bz = Math.asin(clamp1(u[2]))
  const dTop = ring ? (thM - th) * R : Infinity
  const side = u[2] >= 0 ? 1 : -1
  // the vertebral row's half-width (an angle across) at this point along it: widest at each vertebral's middle
  const v = slot(SCUTE.vb, u[0], bx)
  const va = [Math.asin(SCUTE.vz[0]), Math.asin(SCUTE.vz[1])]
  const hex = 1 - Math.min(1, Math.abs(bx - v.mid) / v.half)
  const vz = va[0]! + (va[1]! - va[0]!) * hex
  // the side seam's slope (angle across per angle along), so its distance is taken square to it
  const slope = Math.hypot(1, (va[1]! - va[0]!) / v.half)
  if (Math.abs(bz) < vz) return { kind: 'v', i: v.i, d: Math.min(((vz - Math.abs(bz)) * R) / slope, v.d * R, dTop), side: Infinity }
  const s = slot(SCUTE.cb, u[0], bx)
  return { kind: 'c', i: s.i + (side > 0 ? 0 : 4), d: Math.min(((Math.abs(bz) - vz) * R) / slope, s.d * R, dTop), side: Infinity }
}

/** a marginal whose rim (at its middle) rises within `thin` of the ring's top seam would be a sliver of a row, its
 * seams' ink torn into streaks: there'd be none there, the plates above running down to the rim's edge (the ring
 * rises over the hood, so as built every marginal is whole) */
const RING_THIN = 0.03
const thinCell = (k: number) => {
  const phi = (k * 2 * Math.PI) / SCUTE.nm
  return rimY(phi, 1) > ringY(phi) - RING_THIN
}
/** the scute on the dome at l (see domeAt) */
function scuteOn(l: V3): Scute {
  const step = (2 * Math.PI) / SCUTE.nm
  const phi = Math.atan2(l[2], l[0])
  const k = Math.round(phi / step)
  if (!thinCell(k)) return scuteAt(l)
  const sc = scuteAt(l, false)
  // beside the last whole marginal, its side seam runs on down to the rim
  const u = norm(l)
  const th = Math.acos(clamp1(u[1]))
  if (th > thMAt(phi))
    for (const j of [k - 1, k + 1])
      if (!thinCell(j)) sc.d = Math.min(sc.d, Math.abs(phi - ((k + j) / 2) * step) * Math.sin(th) * SCUTE.R)
  return sc
}

/** the dome's surface (no flare, no plates) in direction u (shell-local unit), in tortuga space */
function domePoint(u: V3): V3 {
  const rx = u[0] > 0 ? SHELL.rxF : SHELL.rxB
  const dx = u[0] * rx
  return [SHELL.c[0] + dx, SHELL.c[1] + u[1] * SHELL.ry, u[2] * SHELL.rz * (1 - (SHELL.egg * dx) / 0.56)]
}

/**
 * Each vertebral's and costal's middle, found once by sampling the dome: among its points nearly as far from its seams
 * as any (its inradius `d`), the one nearest their mean: the areola's centre, whatever the plate's shape (a tall
 * costal's middle halfway down it, an end costal's toward the dome's middle where it's widest). Found on the left side
 * and mirrored (the vertebrals' on the spine), so the two sides match exactly.
 */
const SCUTE_MID = (() => {
  const dirs: { u: V3; sc: Scute }[] = []
  for (let th = 0.004; th < 1.6; th += 0.008)
    for (let ph = 0; ph < Math.PI; ph += 0.008 / Math.max(0.05, Math.sin(th))) {
      const u: V3 = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)]
      const sc = scuteAt(u)
      if (sc.kind !== 'm') dirs.push({ u, sc })
    }
  const key = (sc: Scute) => `${sc.kind}${sc.i}`
  const inr = new Map<string, number>()
  for (const { sc } of dirs) inr.set(key(sc), Math.max(inr.get(key(sc)) ?? 0, sc.d))
  const plateau = dirs.filter(({ sc }) => sc.d > 0.92 * inr.get(key(sc))!)
  const sum = new Map<string, V3>()
  for (const { u, sc } of plateau) sum.set(key(sc), add(sum.get(key(sc)) ?? [0, 0, 0], sc.kind === 'v' ? [u[0], u[1], 0] : u))
  // (the plateau's own point nearest its mean: an end costal's plateau is a crescent, its mean off it near a seam)
  const out = new Map<string, { u: V3; c: V3; d: number }>()
  for (const { u, sc } of plateau) {
    const k = key(sc)
    const mean = norm(sum.get(k)!)
    const cur = out.get(k)
    const v: V3 = sc.kind === 'v' ? mean : u
    if (!cur || dot(v, mean) > dot(cur.u, mean)) out.set(k, { u: v, c: domePoint(v), d: inr.get(k)! })
  }
  // the right costals (4…7) mirror the left's (0…3)
  for (let i = 0; i < 4; i++) {
    const m = out.get(`c${i}`)
    if (m) out.set(`c${i + 4}`, { u: [m.u[0], m.u[1], -m.u[2]], c: [m.c[0], m.c[1], -m.c[2]], d: m.d })
  }
  return out
})()
/** the scute's middle (unit direction, and its point on the dome); null for the marginals */
function scuteMid(sc: Scute): { u: V3; c: V3; d: number } | null {
  return SCUTE_MID.get(`${sc.kind}${sc.i}`) ?? null
}
/** the straight distance from p (tortuga space) to the scute's middle on the dome */
const midDist = (p: V3, mid: { c: V3 }) => Math.hypot(...sub(p, mid.c))

/** The dome's coordinates at a point: shell-local (see shellLocal) with the rim's flare taken out (the flare widens the
 * dome's lowest band: the point is pulled in toward the axis), its radii there, its azimuth and the rim's height there. */
function domeAt(x: number, y: number, z: number) {
  const { q, rx, rz } = shellLocal(x, y, z)
  const phi = Math.atan2(q[2], q[0])
  const ry0 = rimY(phi, Math.hypot(q[0], q[2]))
  const flare = (RIM.flare[0] + (RIM.flare[1] - RIM.flare[0]) * Math.cos(phi) ** 2) * (1 - RIM.flareHood * hoodAt(phi)) * smooth(ry0 + RIM.flareH, ry0, y)
  const s = 1 / (1 + flare)
  return { l: [q[0] * s, q[1], q[2] * s] as V3, rx, rz, phi, ry0 }
}

/** The carapace: the flared dome with its plates sculpted in, cut flat under the rim. */
function shellPart(): Part {
  const dist = (x: number, y: number, z: number) => {
    const { l, rx, rz, ry0, phi } = domeAt(x, y, z)
    const k0 = Math.hypot(...l)
    const k1 = Math.hypot(l[0] / rx, l[1] / SHELL.ry, l[2] / rz)
    let d = k1 < 1e-9 ? -0.3 : (k0 * (k0 - 1)) / k1
    // the plates: only near the dome's own surface
    if (Math.abs(d) < 0.05) {
      const sc = scuteOn(l)
      d += PLATE.depth * Math.exp(-((sc.d / PLATE.w) ** 2))
      if (sc.kind !== 'm') d -= PLATE.bump * smooth(PLATE.bumpIn[0], PLATE.bumpIn[1], sc.d)
    }
    return -smin(-d, y - ry0, RIM.round + RIM.hoodRound * hoodAt(phi))
  }
  const bc: V3 = [SHELL.c[0] + 0.04, 0.45, 0]
  return {
    name: 'shell',
    k: 0,
    bc,
    br: 0.7,
    dist,
    info(x, y, z, out) {
      const { q } = shellLocal(x, y, z)
      out.t = (q[0] + 1) / 2
      out.a = Math.atan2(q[2], q[0])
      out.r = Math.hypot(q[0], q[2])
    },
  }
}

// ── the soft parts ──────────────────────────────────────────────────────────
/**
 * The body under the shell: a flat-bottomed slab, its underside the plastron at y = PLASTRON (a hard plate, about a
 * tenth of the shell's length off the ground), an oval `a` (x, z radii) there, narrower toward the front (the gular end,
 * under the neck); its sides lean out by `lean` per unit up into the dome, and along the flanks between the legs by
 * `bridge` more up to `bridgeH` (the bridge: the hard shell joining the plastron to the carapace, curving up and out under the low
 * flank rim, so there's shell from the rim down to the plastron there and skin only in the leg openings); its bottom
 * edge rounded by `round`, its top hidden inside the dome.
 */
const BODY = { cx: -0.07, a: [0.4, 0.3] as [number, number], front: 0.12, lean: 0.9, bridge: 1.7, bridgeH: 0.065, top: 0.42, round: 0.028 }
const PLASTRON = 0.12
/** the neck: its own soft tube, from inside the body under the front rim's hood (above the plastron: a notch under it
 * where the plastron's front ends) out and up into the back of the head; short and thick, and a little flattened
 * (`NECK_FLAT` of its height, about y = `NECK_FLAT_Y`), so its top stays well clear of the hood's underside (skin
 * stretched between the hood's fillet and a lowered neck tore into a fin) */
const NECK_PTS: V3[] = [
  [0.2, 0.235, 0],
  [0.45, 0.24, 0],
  [0.58, 0.262, 0],
  [0.665, 0.325, 0],
]
const NECK_R = [0.1, 0.1, 0.108, 0.14]
const NECK_FLAT = 0.72
const NECK_FLAT_Y = 0.26

/** The head's frame: its centre (the cranium) and pitch (+ = snout up). */
export const HEAD_C: V3 = [0.785, 0.385, 0]
const HEAD_PITCH = -0.1
/** the cranium's tip forward (rad, head-local): see bodyParts */
const CRANIUM_TIP = 0.2
/** the whole head is drawn this much bigger than its head-local numbers: cute, not realistic */
const HEAD_K = 1.25
const HC = Math.cos(HEAD_PITCH)
const HS = Math.sin(HEAD_PITCH)
/** head-local (x forward along the snout, y up, z left) → tortuga space */
const hdir = (l: V3): V3 => [l[0] * HC - l[1] * HS, l[0] * HS + l[1] * HC, l[2]]
const hat = (l: V3): V3 => add(HEAD_C, hdir(l), HEAD_K)
const hr = (r: V3): V3 => mul(r, HEAD_K)
/** tortuga space → head-local */
const hlocal = (p: V3): V3 => {
  const q = mul(sub(p, HEAD_C), 1 / HEAD_K)
  return [q[0] * HC + q[1] * HS, -q[0] * HS + q[1] * HC, q[2]]
}
const HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]

/** leg keys (left legs at +z) */
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
/** each leg's shoulder/hip → elbow/knee → wrist/ankle: the fore legs come out from under the front rim beside the
 * neck, bow out to the elbow (at the shell's edge) and come back down and in to the foot; the hind legs are short
 * columns, a little splayed */
const legPts = (k: LegKey): V3[] => {
  const s = legSide(k)
  return k[0] === 'F'
    ? [
        [0.27, 0.215, 0.15 * s],
        [0.375, 0.2, 0.345 * s],
        [0.43, 0.045, 0.245 * s],
      ]
    : [
        [-0.34, 0.17, 0.19 * s],
        [-0.37, 0.11, 0.27 * s],
        [-0.375, 0.045, 0.28 * s],
      ]
}
const legR = (k: LegKey) => (k[0] === 'F' ? [0.056, 0.056, 0.06] : [0.082, 0.082, 0.082])
/** the fore legs' upper arms are flattened (their face turned forward and out) to this */
const FORE_FLAT = 0.6
/** the fore legs' forearms: broad flat paddles (shields of big scales, their face turned forward and out by `out`), from
 * just under the elbow (`top` back up the forearm: below it, so its round top stays under the rim) down to the wrist, `r` wide at each end (broad at the elbow,
 * narrowing to the wrist), flattened to `flat` of that front to back and curved a little round the body (`cup`: the
 * front face convex); blended onto the upper arm by `k` */
const PADDLE = { r: [0.095, 0.06] as [number, number], top: -0.03, flat: 0.3, cup: 0.8, out: 0.35, k: 0.015 }
/** the feet: flat pads under each leg, their toes turned in (fore) or straight ahead (hind); the nails are small
 * separate bumps round the pad's front, `spread` rad of it */
const FOOT = {
  F: { r: [0.064, 0.03, 0.078] as V3, turn: 0.65, nails: 5, spread: 1.75 },
  B: { r: [0.085, 0.03, 0.085] as V3, turn: 0.05, nails: 4, spread: 1.4 },
}
const NAIL_R: V3 = [0.016, 0.012, 0.0085]
/** legs are unioned with each other with this tiny blend first (no webs), then blended onto the body */
const LEG_UNION_K = 0.008

/** the tail: a short pointed cone, just peeking out under the back rim, angled down */
export const TAIL_ROOT: V3 = [-0.45, 0.195, 0]
const TAIL_PTS: V3[] = [
  [-0.43, 0.19, 0],
  [-0.505, 0.155, 0],
  [-0.56, 0.09, 0],
]
const TAIL_R = [0.052, 0.038, 0.017]

/** bone pivots */
export const NECK_PIVOT: V3 = [0.32, 0.265, 0]
export const POLL: V3 = [0.635, 0.325, 0]

interface LegParts {
  leg: Part
  foot: Part
  nails: Part[]
}

/** A fore leg: the flattened upper arm with a broad flat paddle for a forearm, bowed out at the elbow (see PADDLE). */
function paddleLeg(k: LegKey, arm: Part, pts: V3[]): Part {
  const s = legSide(k)
  const [elbow, wrist] = [pts[1]!, pts[2]!]
  const along = norm(sub(wrist, elbow))
  const face = norm(tangent([1, 0, PADDLE.out * s], along))
  const across = cross(along, face)
  const c = mul(add(elbow, wrist), 0.5)
  const blade = tube(`leg${k}`, [add(elbow, along, -PADDLE.top), wrist], PADDLE.r, 0)
  // (squashed along the back of the face, so it's the back that's cupped and the front bulges)
  const paddle = squashed(blade, c, mul(face, -1), PADDLE.flat, { lateral: across, amount: PADDLE.cup })
  return {
    ...arm,
    bc: mul(add(arm.bc, c), 0.5),
    br: Math.max(arm.br, paddle.br) + Math.hypot(...sub(arm.bc, c)) / 2 + 0.02,
    dist: (x, y, z) => smin(arm.dist(x, y, z), paddle.dist(x, y, z), PADDLE.k),
  }
}

function legParts(k: LegKey): LegParts {
  const pts = legPts(k)
  const s = legSide(k)
  const fore = k[0] === 'F'
  const raw = tube(`leg${k}`, fore ? pts.slice(0, 2) : pts, legR(k), 0)
  const leg = fore ? paddleLeg(k, squashed(raw, pts[1]!, [1, 0, 0.35 * s], FORE_FLAT), pts) : raw
  const F = fore ? FOOT.F : FOOT.B
  const last = pts[2]!
  const toe = norm([1, 0, -F.turn * s])
  const side = norm(cross([0, 1, 0], toe))
  const fc: V3 = [last[0] + toe[0] * 0.012, 0.03, last[2] + toe[2] * 0.012]
  const pad = ellipsoid(`foot${k}`, fc, F.r, 0, [toe, [0, 1, 0], side])
  const flat = (part: Part): Part => ({ ...part, dist: (x, y, z) => -smin(-part.dist(x, y, z), y, 0.008) })
  const nails: Part[] = []
  for (let i = 0; i < F.nails; i++) {
    const a = ((i + 0.5) / F.nails - 0.5) * F.spread
    const dir = norm(add(mul(toe, Math.cos(a)), side, Math.sin(a) * (F.r[2] / F.r[0])))
    const c: V3 = [fc[0] + dir[0] * F.r[0] * 1.0, 0.014, fc[2] + dir[2] * F.r[0] * 1.0]
    nails.push(flat(ellipsoid(`nail${k}`, c, NAIL_R, 0, [dir, [0, 1, 0], norm(cross([0, 1, 0], dir))])))
  }
  return { leg, foot: flat(pad), nails }
}

export const LEG_PARTS = LEGS.map(legParts)

/** The body's slab (see BODY): an oval in plan, leaning out going up, flat underneath and capped inside the dome. */
function bodyPart(): Part {
  const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)
  const dist = (x: number, y: number, z: number) => {
    const dx = x - BODY.cx
    const h = Math.max(0, y - PLASTRON)
    const grow = 1 + BODY.lean * h
    const ax = BODY.a[0] * grow
    const mid = Math.max(0, 1 - (dx / BODY.a[0]) ** 2)
    // (the bridge's flare stops at the flank rim's height and fades out above it, inside the dome)
    const bridge = BODY.bridge * Math.min(h, BODY.bridgeH) * mid * (1 - smooth(BODY.bridgeH + 0.02, BODY.bridgeH + 0.14, h))
    const az = BODY.a[1] * (grow + bridge) * (1 - BODY.front * Math.max(0, dx) / BODY.a[0])
    const k0 = Math.hypot(dx / ax, z / az)
    const k1 = Math.hypot(dx / (ax * ax), z / (az * az))
    const e = k1 < 1e-9 ? -Math.min(ax, az) : (k0 * (k0 - 1)) / k1
    return smax(smax(e, PLASTRON - y, BODY.round), y - BODY.top, 0.04)
  }
  return {
    name: 'body',
    k: 0,
    bc: [BODY.cx, 0.3, 0],
    br: 0.62,
    dist,
    info(x, y, z, out) {
      out.t = (x - BODY.cx) / BODY.a[0]
      out.a = Math.atan2(z, -(y - 0.3))
      out.r = Math.hypot(x - BODY.cx, z)
    },
  }
}

/** The named parts (the dome first). The field blends them in its own order (see tortugaField). */
function bodyParts() {
  const shell = shellPart()
  const body = bodyPart()
  const neck = squashed(tube('neck', NECK_PTS, NECK_R, 0, [0, -1, 0]), [0, NECK_FLAT_Y, 0], [0, 1, 0], NECK_FLAT)
  // (tipped forward by CRANIUM_TIP: its top is highest over the eyes and slopes gently down behind them to the neck, a
  // flat-topped blunt wedge, not a dome bulging up behind the eyes)
  const ct = CRANIUM_TIP
  const craniumAxes: [V3, V3, V3] = [hdir([Math.cos(ct), Math.sin(ct), 0]), hdir([-Math.sin(ct), Math.cos(ct), 0]), [0, 0, 1]]
  const cranium = ellipsoid('cranium', hat([-0.004, 0.008, 0]), hr([0.138, 0.11, 0.116]), 0, craniumAxes)
  // the blunt round snout, a little lower than the cranium: a flat-topped wedge in profile
  const snout = ellipsoid('snout', hat([0.085, -0.008, 0]), hr([0.1, 0.091, 0.094]), 0, HEAD_AXES)
  // the lower jaw under the snout (the lower beak and chin), and the throat behind it
  const jaw = ellipsoid('jaw', hat([0.055, -0.07, 0]), hr([0.115, 0.052, 0.088]), 0, HEAD_AXES)
  const throat = ellipsoid('throat', hat([-0.055, -0.075, 0]), hr([0.1, 0.066, 0.09]), 0, HEAD_AXES)
  const tail = tube('tail', TAIL_PTS, TAIL_R, 0)
  return { shell, body, neck, cranium, snout, jaw, throat, tail, legs: LEG_PARTS }
}
type Parts = ReturnType<typeof bodyParts>

const listParts = (P: Parts): Part[] => [P.shell, P.body, P.neck, P.cranium, P.snout, P.jaw, P.throat, P.tail, ...P.legs.flatMap((l) => [l.leg, l.foot, ...l.nails])]

/**
 * The whole field: the soft body, then the legs (each leg with its pad and nails, the legs unioned with a tiny blend)
 * blended on, the tail and the neck, the head (its parts blended among themselves) onto the neck; and last the dome,
 * joined to all of it with a small blend so the rim stays a crisp lip over the soft parts. `soft` is all but the dome.
 */
function tortugaField(P: Parts): { all: Field; soft: Field } {
  const legField = (l: LegParts): Field => (x, y, z) => {
    let d = smin(l.leg.dist(x, y, z), l.foot.dist(x, y, z), 0.03)
    for (const n of l.nails) d = smin(d, n.dist(x, y, z), 0.005)
    // flat on the ground
    return -smin(-d, y, 0.008)
  }
  const legs = P.legs.map((l) => ({ f: legField(l), bc: l.leg.bc, br: l.leg.br + 0.12 }))
  const near = (bc: V3, br: number, x: number, y: number, z: number, m: number) => Math.hypot(x - bc[0], y - bc[1], z - bc[2]) - br < m
  const soft: Field = (x, y, z) => {
    let d = P.body.dist(x, y, z)
    let lu = 1
    for (const l of legs) if (near(l.bc, l.br, x, y, z, 0.1)) lu = smin(lu, l.f(x, y, z), LEG_UNION_K)
    d = smin(d, lu, 0.045)
    if (near(P.tail.bc, P.tail.br, x, y, z, 0.05)) d = smin(d, P.tail.dist(x, y, z), 0.035)
    d = smin(d, P.neck.dist(x, y, z), 0.04)
    if (near(HEAD_C, 0.38, x, y, z, 0.1)) {
      let h = smin(P.cranium.dist(x, y, z), P.snout.dist(x, y, z), 0.06)
      h = smin(h, P.jaw.dist(x, y, z), 0.04)
      h = smin(h, P.throat.dist(x, y, z), 0.06)
      d = smin(d, h, 0.055)
    }
    return d
  }
  return { all: (x, y, z) => smin(P.shell.dist(x, y, z), soft(x, y, z), SHELL_K), soft }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['skin', 'cream', 'seam', 'hotpink', 'orange', 'yellow', 'turquoise', 'nail', 'under', 'belly'] as const
export type Region = (typeof REGIONS)[number]
export const PALETTE: Record<Region, Rgb> = {
  skin: [0x86, 0xc4, 0x5a],
  cream: [0xf7, 0xeb, 0xb4],
  seam: [0x1f, 0x6b, 0x5a],
  hotpink: [0xee, 0x2a, 0x8a],
  orange: [0xfa, 0x84, 0x1c],
  yellow: [0xfb, 0xcc, 0x1e],
  turquoise: [0x1c, 0xbd, 0xbd],
  nail: [0x3a, 0x2a, 0x22],
  under: [0x1a, 0x58, 0x4b],
  belly: [0xf7, 0xeb, 0xb4],
}
/** regions without paper (plain colour): the nails, the rim's underside (a plain shadowed band: seen at a slant
 * under the hood's arch, tiles there streaked and tore into shards) and the plastron's underside (the plastron's cream,
 * plain: its tiles, turning under the rounded edge, showed along the side's lower edge as a dark sawtooth) */
export const BARE_REGIONS: Region[] = ['nail', 'under', 'belly']
/** the toenails' plain charcoal (sRGB) */
export const NAIL_RGB: Rgb = PALETTE.nail
export const TORTUGA_PAPER = (tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTE[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})
/** the vertebral scutes: all hot pink plates, their centres yellow and orange in turn back to front (symmetric) */
const V_CENTRE: Region[] = ['yellow', 'orange', 'yellow', 'orange', 'yellow']
const V_RING: Region = 'hotpink'
/** the marginal scutes' blocks, from the front one round each side */
const MARGINALS: Region[] = ['hotpink', 'yellow', 'turquoise', 'orange']
/** the plastron's orange band across (x range), only on its flat underside (not up its edge) */
const PLASTRON_BAND: [number, number] = [-0.12, -0.02]

/** The seams' ink (see tileMaterial's Ink): the deep teal-green, where the seam distance is below 0; and the rim's lip
 * (see lipInk): the seams' teal down its rounded edge (a line under the marginals like every other seam), the dark
 * underside's colour past `LIP_INK_UNDER` under the lip's top. */
const LIP_INK_UNDER = -0.018
export const SEAM_INK: Ink = [
  { below: 0, color: PALETTE.seam },
  { below: LIP_INK_UNDER, color: PALETTE.under },
]
/** The shadow in the openings (see deepInk): the rim's dark underside colour, drawn by the body's own fourth material
 * group so it's one plain band (through SEAM_INK its edge ran through the seams' and the underside's teals as bright
 * collars); exactly the underside's colour, so where the group's triangles take in the rim's underside (its lip ink) no
 * triangle-edged teeth show along the hood. */
export const DEEP_INK: Ink = [{ below: 0, color: PALETTE.under }]

/** the rim's rounded lower corner and its underside: its tiles' plane is the one it faces (see shellPlane) */
const LIP = RIM.round
/** the region grid's dark underside stops just over the flat cut: the lip's rounded edge above it is drawn over by the
 * lip's ink (per fragment, so its edge is a smooth line along the rim, not tile steps: see lipInk) */
const underTop = (ry0: number) => ry0 + 0.002
/** the lip's ink starts this far over the cut (most of the lip's round, more over the hood's thicker bullnose) */
const lipTop = (ry0: number, phi: number) => ry0 + 0.8 * (RIM.round + RIM.hoodRound * hoodAt(phi)) + 0.003
/** the lip's ink value at p (< 0 under the lip's top, down to LIP_INK_UNDER and past it on the underside) */
function lipInk(p: V3): number {
  const { ry0, phi } = domeAt(...p)
  return Math.max(-0.03, p[1] - lipTop(ry0, phi))
}
/** the marginals' tiles this near a side seam (by their region cell's middle) are the seam's dark: a tile straddling the
 * seam took the colour of whichever side its middle was on and showed it past the ink as a tile-wide spill */
const MARGINAL_SEAM_TILE = 0.008

/** the tile plane a vertebral or costal keeps at direction q (see shellPlane): a vertebral x or y and a costal y or z,
 * by the plain dome's normal there */
function platePlane(sc: Scute, q: V3): number {
  const { rz } = shellLocal(...domePoint(norm(q)))
  const nx = Math.abs(q[0] / (q[0] > 0 ? SHELL.rxF : SHELL.rxB))
  const ny = Math.abs(q[1] / SHELL.ry)
  const nz = Math.abs(q[2] / rz)
  return sc.kind === 'v' ? (nx > ny ? 0 : 1) : ny > nz ? 1 : 2
}
/** p moved along axis `a` onto the plain dome (a few Newton steps on its shell-local radius) */
function alongPlane(p: V3, a: number): V3 {
  const q: V3 = [...p]
  for (let it = 0; it < 4; it++) {
    const { q: l, rx, rz } = shellLocal(...q)
    const k = Math.hypot(...l)
    const r = a === 0 ? rx : a === 1 ? SHELL.ry : rz
    const dk = l[a]! / (k * r)
    if (Math.abs(dk) < 1e-3) break
    q[a] = q[a]! - (k - 1) / dk
  }
  return q
}

/** The shell's region at p: the scute there (its centre or its ring) or, under the rim, its plain dark underside. */
function shellRegion(p: V3): Region {
  const { l, ry0 } = domeAt(...p)
  if (p[1] < underTop(ry0)) return 'under'
  const sc = scuteOn(l)
  if (sc.kind === 'm') return sc.side < MARGINAL_SEAM_TILE ? 'seam' : MARGINALS[sc.i % 4]!
  const mid = scuteMid(sc)
  // (measured from the point on the dome with the same coordinates in the areola's tile plane: the shader looks each
  // tile's region up at its centre lifted onto the surface, which wanders a little along the plane's axis over the
  // tile, so a tile whose centre fell on the disc's edge flipped colour part-way across itself, into specks)
  const areola = mid !== null && midDist(alongPlane(p, platePlane(sc, mid.u)), mid) < AREOLA.r
  if (sc.kind === 'v') return areola ? V_CENTRE[sc.i]! : V_RING
  return areola ? 'yellow' : 'turquoise'
}

/** the plastron's underside, plain (see BARE_REGIONS), up round its edge to this over the plastron */
const BELLY_Y = 0.008
/** the plastron's pale edge runs up to here all round (a tile row's boundary: rows are TILE_H tall from y = 0) */
const PLATE_EDGE = 0.15
/** how much of the body's side at p is the bridge: the flanks between the legs (`w` rad either side of straight out,
 * wider than the rim's dip, RIM.flank: it runs on from leg to leg), 0…1; `w` at the lip, widening by `foot` down to the
 * plastron's edge, so each leg's opening is an arch under the rim (a window with straight upright sides read as a
 * hanging curtain, and head-on its top corners showed through the fore legs' openings as pale scraps) */
const BRIDGE = { w: 0.46, foot: 0.4 }
const bridgeAt = (p: V3) => {
  const w = BRIDGE.w + BRIDGE.foot * smooth(0.2, PLATE_EDGE, p[1])
  return Math.exp(-(((Math.abs(domeAt(...p).phi) - Math.PI / 2) / w) ** 6) * Math.LN2)
}

/** how far in under the rim p is (0 at the rim's edge, in rough model units; < 0 outside it) */
const deepIn = (p: V3) => {
  const { l } = domeAt(...p)
  return (1 - Math.hypot(l[0], l[2])) * SCUTE.R
}
/** Deep in the openings (the neck's, the legs' and the body's skin more than `at` in under the rim, above the plastron's
 * edge and off the bridge) the soft parts are inked a plain dark shadow (DEEP_INK, the body's fourth group): per
 * fragment, so a leg's top runs into its opening along a smooth edge in its shadow (a region there stepped tile by tile
 * into torn scraps), and tucked in to hide, the skin that bunches and stretches there is plain dark, not streaked
 * tiles. The neck's only from `neck` in (it reaches out from under the hood to eat: its base, inked, came out as a
 * black collar); the legs' from `leg` in (so tucked in to hide, their whole tops can go dark: see DEEP_HIDE). `k` scales the
 * distance past the edge; on the plastron's own rounded edge (under `plate`) none (its pale rim). */
const DEEP = { at: 0.07, neck: 0.16, leg: 0.03, k: 1.5, bridge: 0.12, plate: PLASTRON + 0.012, band: 0.032, bandHood: 0.02, bandK: 0.6 }
/** …and only in a band `band` under the lip (the lip's height out at the rim) along the sides, so a leg's opening is a
 * shadow under the lip over the leg's and the body's own skin, shaded darker deeper in (see rimShade), not a flat black
 * curtain; under the hood (`bandHood` more, by hoodAt²) the neck's cave stays dark all the way down. Below the band the
 * value keeps growing (`bandK` per unit, up to DEEP_RANGE) so a stage can lower the shadow's edge down the openings by
 * raising the ink's threshold (see DEEP_HIDE: tucked in, the skin bunched there goes dark, not streaked tiles). Returns
 * the ink value and whether p is in an opening at all (the deep group). */
const DEEP_RANGE = 0.06
function deepInk(p: V3, at: number): { ink: number; open: boolean } {
  const phi = domeAt(...p).phi
  const band = rimY(phi, 1) - (DEEP.band + DEEP.bandHood * hoodAt(phi) ** 2) - p[1]
  const t = Math.max((at - deepIn(p)) * DEEP.k, (bridgeAt(p) - 0.5) * DEEP.bridge, (DEEP.plate - p[1]) * DEEP.k)
  const ink = Math.max(t, band * DEEP.bandK)
  return { ink: Math.max(-SEAM_CLAMP, Math.min(t < SEAM_CLAMP ? DEEP_RANGE : SEAM_CLAMP, ink)), open: t < SEAM_CLAMP }
}
/** the openings' ink threshold that turns them all dark (the stage raises DEEP_INK's threshold to this, fully tucked) */
export const DEEP_HIDE = DEEP_RANGE * 0.9
const HEAD_PARTS = ['cranium', 'snout', 'jaw', 'throat']

/** the neck's cream underside stops this far back (tortuga x): behind it, under the hood, the neck is plain skin */
const NECK_CREAM_X = 0.47

/**
 * The cream of the chin, the throat and the neck's underside (see regionOf): one edge, measured from the mouth's line
 * (its surface, level behind the corners, see face): a band `side` deep under it along the sides (the green
 * lower beak), `front` deep round the chin's front (parabolic across, `halfW` wide, fading in over head-local x
 * `frontX`: head-on the chin's front is the beak's green, the cream an arc rising round its sides), and behind the
 * corners sinking `neck` per unit back, so the edge runs on down the throat and fades out along the neck's underside
 * (following the form: it's the jaw's own depth, so it rides the jaw open, with no plane-cut step or level band).
 */
const JAW_CREAM = { side: 0.028, front: 0.045, frontX: [-0.01, 0.15] as [number, number], halfW: 0.12, neck: 0.3 }

/** how far out on the plastron's oval p is (1 = its edge) */
const plateK = (p: V3) => Math.hypot((p[0] - BODY.cx) / BODY.a[0], p[2] / (BODY.a[1] * (1 - (BODY.front * Math.max(0, p[0] - BODY.cx)) / BODY.a[0])))

/** Band layout of the soft parts, by part (see paint); `jawUnder` is the depth under the mouth's surface (see face). */
function regionOf(name: string, p: V3, jawUnder: (p: V3) => { under: number; thr: number } | null): Region {
  // the nails are drawn in their own plain charcoal (the body's third group): their tiles stay the foot's green, so no
  // tile-sized dark patch merges them into one cap
  if (name.startsWith('nail')) return 'skin'
  if (name === 'body') {
    // the plastron: its flat underside cream, with one orange band across (stopping short of the edge, so it never
    // shows in the side's outline), its rounded edge a pale plate edge all round (up to PLATE_EDGE, a tile row's
    // boundary); along the flanks the bridge above it is pale shell too, right up under the lip (its shadow is baked:
    // see bridgeShade), as on a real tortoise seen from the side; deep in the leg, neck and tail openings the body is
    // the limbs' green skin, shaded dark (so a leg's top runs into its opening with no colour edge, only shadow)
    // (how far out on the plastron's oval)
    const k0 = plateK(p)
    if (p[1] < PLASTRON + 0.01 && k0 < 0.9) return k0 < 0.82 && p[0] > PLASTRON_BAND[0] && p[0] < PLASTRON_BAND[1] ? 'orange' : 'belly'
    if (p[1] < PLASTRON + BELLY_Y) return 'belly'
    if (p[1] < PLATE_EDGE || bridgeAt(p) > 0.5) return 'cream'
    return 'skin'
  }
  if (HEAD_PARTS.includes(name)) {
    // the chin and throat are cream under a green lower beak, by their depth under the slit (see JAW_CREAM)
    const j = jawUnder(p)
    return j && j.under > j.thr ? 'cream' : 'skin'
  }
  if (name === 'neck') {
    // the neck's underside carries the throat's cream straight on (the same edge), but none deep under the hood:
    // tucked in to hide, the neck's base bunches up there, seen through the openings
    const j = jawUnder(p)
    return j && j.under > j.thr && p[0] > NECK_CREAM_X ? 'cream' : 'skin'
  }
  return 'skin'
}

function paint(parts: Part[], min: V3, dims: V3, jawUnder: (p: V3) => { under: number; thr: number } | null): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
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
        let r: Region
        r = part.name === 'shell' ? shellRegion(p) : regionOf(part.name, p, jawUnder)
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(r)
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

/**
 * Which tile plane each point of the shell keeps (0 x, 1 y, 2 z), so the planes change where they do least harm: a
 * vertebral takes x or y and a costal y or z by the plain dome's normal (a smooth curve, not the sculpted plates' bumps),
 * except round its centre, which keeps the centre's own plane well past the areola's edge (AREOLA_PLANE: a plane seam through the
 * bright disc tore it into a jagged crown); each marginal x or z by its centre's azimuth; where the rim's flared skirt
 * faces down, and on the rim's underside, the plane its true normal `n` faces most.
 */
function shellPlane(p: V3, n: V3): number {
  const { l, rx, rz, ry0 } = domeAt(...p)
  const a = n.map(Math.abs)
  const facing = a[0]! > a[1]! ? (a[0]! > a[2]! ? 0 : 2) : a[1]! > a[2]! ? 1 : 2
  if (p[1] < ry0 + LIP + 0.006) return facing
  // low in the rim's flared skirt, above all round the hood, the flare turns the plates to face down as much as out:
  // side planes seen there at a slant streaked
  if (n[1] < -0.3) return facing
  const sc = scuteOn(l)
  if (sc.kind === 'm') {
    const a = (sc.i * 2 * Math.PI) / SCUTE.nm
    return Math.abs(Math.cos(a)) / rx > Math.abs(Math.sin(a)) / rz ? 0 : 2
  }
  const mid = scuteMid(sc)
  const q = mid && midDist(p, mid) < growthR(mid) ? mid.u : l
  // (the plain dome's normal, ∝ q over each radius)
  return platePlane(sc, q)
}

/** the soft parts under the rim are in its shadow (baked, so the undercut reads with no cast shadows): at most `dark`,
 * over `in` in from the rim's edge, down to the plastron's pale edge (lit from `lit[0]` above the plastron, shaded from
 * `lit[1]`): a dark band set back under the lip over a thin light plate. Strong: the paper's light is bright enough that
 * a shade under about half washes out. */
const RIM_SHADE = { dark: 0.62, lip: [0.72, 0.07] as [number, number], in: 0.08, lit: [0.035, 0.07] as [number, number], deep: [0.04, 0.12] as [number, number] }
function rimShade(p: V3): number {
  const { l, ry0 } = domeAt(...p)
  if (ry0 - p[1] < -0.004) return 1
  const inset = (1 - Math.hypot(l[0], l[2])) * SCUTE.R
  // (deep in under the shell, `deep` in from the rim's edge, it's dark down to the plastron too: the legs' roots in
  // their openings, which also hides their skin folding in as they tuck)
  const low = Math.max(smooth(PLASTRON + RIM_SHADE.lit[0], PLASTRON + RIM_SHADE.lit[1], p[1]), smooth(RIM_SHADE.deep[0], RIM_SHADE.deep[1], inset))
  // (none on the plastron's own rounded edge, in from the openings: shaded, it showed along the side's lower edge as a
  // dark sawtooth across the thinned mesh's triangles)
  const deep = RIM_SHADE.dark * smooth(-0.01, RIM_SHADE.in, inset) * low * smooth(PLASTRON + 0.005, PLATE_EDGE, p[1])
  // (and a soft shadow right under the lip, fading `lip[1]` below it: the undercut's shadow line, over skin that's lit
  // further down)
  const lip = RIM_SHADE.lip[0] * smooth(ry0 - RIM_SHADE.lip[1], ry0 - 0.004, p[1]) * smooth(-0.01, 0.02, inset)
  return 1 - Math.max(deep, lip)
}

/** the body's own side (see regionOf): along the flanks, the pale bridge, in the lip's shadow only in a narrow band
 * right under it (`dark` at the lip, lit `fall` below: a shadow line, not a dark tray under the marginals); in the
 * openings, dark deep in (see rimShade), so the legs' tops run into shadow */
const BRIDGE_SHADE = { dark: 0.7, fall: 0.045 }
function bridgeShade(p: V3): number {
  // (the lip's own height out at the rim: the rim's dips and arches are fainter this far in under it)
  const ry0 = rimY(domeAt(...p).phi, 1)
  const lip = 1 - BRIDGE_SHADE.dark * smooth(ry0 - BRIDGE_SHADE.fall, ry0 - 0.004, p[1])
  const b = bridgeAt(p)
  return b * lip + (1 - b) * Math.min(lip, rimShade(p))
}
/** the legs are shaded dark only deep in their openings (`deep` in from the rim's edge: the roots, and the skin that
 * folds in as they tuck), and a little (`top`) just under the lip, fading out `fall` below it: a soft shadow, where a
 * strong baked shade with a plane change at its edge read as a stain */
const LEG_SHADE = { dark: 0.85, deep: [0.035, 0.1] as [number, number], top: 0.72, fall: 0.11 }
function legShade(p: V3): number {
  const { l, ry0 } = domeAt(...p)
  if (ry0 - p[1] < -0.004) return 1
  const inset = (1 - Math.hypot(l[0], l[2])) * SCUTE.R
  const under = LEG_SHADE.top * smooth(ry0 - LEG_SHADE.fall, ry0 - 0.005, p[1]) * smooth(-0.01, 0.02, inset)
  return 1 - Math.max(LEG_SHADE.dark * smooth(LEG_SHADE.deep[0], LEG_SHADE.deep[1], inset), under)
}

/** the seams' edges wander this much (a slow ripple along them, so they read as cut paper, not smooth straps) */
const SEAM_WOBBLE = 0.0016
/** The seam ink's distance at p on the shell (< 0 on a seam, clamped), or SEAM_CLAMP off it and under the rim. */
function seamInk(p: V3): number {
  const { l, ry0 } = domeAt(...p)
  const lip = lipInk(p)
  if (p[1] < underTop(ry0)) return lip
  const sc = scuteOn(l)
  const wob = SEAM_WOBBLE * Math.sin(p[0] * 83 + p[2] * 31 + 1.3) * Math.sin(p[1] * 71 - p[2] * 47 + p[0] * 19)
  return Math.min(lip, Math.max(-SEAM_CLAMP, Math.min(SEAM_CLAMP, sc.d - SEAM_HALF + wob)))
}

/** The growth ring's ink line at p on the shell (see tileMaterial's `line`): the offset from p to the nearest point of
 * its plate's ring (a circle `growthR` round the plate's middle, straight through space like the areola), which
 * interpolates exactly across the mesh's triangles where a scalar distance, thinner than them, broke into dashes; and
 * its half-width (as a negative taper). Far off any ring: an offset that never inks. */
function growthLine(p: V3): [number, number, number, number] {
  const { l, ry0 } = domeAt(...p)
  const far: [number, number, number, number] = [0.1, 0, 0, 0]
  if (p[1] < underTop(ry0)) return far
  const mid = scuteMid(scuteOn(l))
  if (!mid) return far
  const v = sub(p, mid.c)
  const d = Math.hypot(...v) || 1
  const o = mul(v, growthR(mid) / d - 1)
  return Math.hypot(...o) > 0.05 ? far : [o[0], o[1], o[2], -GROWTH.half]
}

// ── bones ───────────────────────────────────────────────────────────────────
/** root · neck · head · jaw · tail · upper legs (shoulders, hips) · lower legs (elbows, knees) */
export const BONES = ['root', 'neck', 'head', 'jaw', 'tail', 'upFL', 'upFR', 'upBL', 'upBR', 'lowFL', 'lowFR', 'lowBL', 'lowBR'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 0, 0, 0, 0, 0, 5, 6, 7, 8]
export const NECK_BONE = 1
export const HEAD_BONE = 2
export const JAW_BONE = 3
export const TAIL_BONE = 4

/** skinning groups: the shell and body (root), neck, head, tail, each leg */
const GROUPS = 8
const groupOf = (name: string): number => {
  if (name === 'shell' || name === 'body') return 0
  if (name === 'neck') return 1
  if (name === 'tail') return 3
  for (let i = 0; i < 4; i++) if (name.endsWith(LEGS[i]!) && (name.startsWith('leg') || name.startsWith('foot') || name.startsWith('nail'))) return 4 + i
  return 2
}
/** the plastron's edge this far up keeps to the root (see skinner) */
const PLATE_RIGID = 0.06
/** …where the body's own surface is this near */
const PLATE_NEAR = 0.012
/** how quickly a vertex's weight falls off with its distance to a group, past the nearest one */
const SKIN_TAU = 0.03
const NECK_TAU = 0.06
/** the legs hand over to the body quickly: tucked (scaled down into the hips), a wide mixed band of skin round each
 * hip was dragged halfway in and showed in the openings as a crumpled sheet */
const LEG_TAU = 0.016
/** the elbows' and knees' heights: the lower leg bones take what's below */
const JOINT_Y = [0.14, 0.14, 0.11, 0.11]

/** Bone weights (all 13) for a rest-pose point on the body (the jaw is a solid of its own: no body vertex takes it). */
function skinner(parts: Part[]) {
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const shell = parts.find((q) => q.name === 'shell')!
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      if (q.name === 'shell') continue
      const g = groupOf(q.name)
      if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    // the plastron is a hard plate: its edge stays the root's even beside the legs (tucked, they pinched it in)
    // (only on the plate itself: on the legs' skin beside it, it held a wide band of each hip to the root, which
    // stretched into a crumpled sheet when the legs tucked)
    if (p[1] < PLASTRON + PLATE_RIGID && d[0]! < PLATE_NEAR) d[0] = d[0]! - 0.06 * smooth(PLASTRON + PLATE_RIGID, PLASTRON + 0.02, p[1])
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    // only the nearest leg counts (no webs between legs)
    let bestLeg = -1
    for (let g = 4; g < 8; g++) if (bestLeg < 0 || d[g]! < d[bestLeg]!) bestLeg = g
    for (let g = 4; g < 8; g++) if (g !== bestLeg) d[g] = Infinity
    let sum = 0
    // (the neck hands over to the body more gently: its skin stretches over a longer stretch as it reaches and tucks)
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / (g === 1 ? NECK_TAU : g >= 4 ? LEG_TAU : SKIN_TAU))
    for (let g = 0; g < GROUPS; g++) e[g] = e[g]! / sum
    // the shell is the root's alone: where the dome is clearly nearer than any soft part, its weight all goes there
    const sd = shell.dist(...p)
    // (and so is the dome's own fillet onto the neck and legs under the rim: moved with them it would tear a blade of
    // rim-coloured paper off the hood)
    const shellness = Math.max(smooth(0, 0.03, m - sd), smooth(0.022, 0.008, sd))
    for (let g = 1; g < GROUPS; g++) {
      e[0] = e[0]! + e[g]! * shellness
      e[g] = e[g]! * (1 - shellness)
    }
    w.fill(0)
    w[0] = e[0]!
    w[NECK_BONE] = e[1]!
    w[HEAD_BONE] = e[2]!
    w[TAIL_BONE] = e[3]!
    for (let i = 0; i < 4; i++) {
      const lw = e[4 + i]!
      const low = smooth(JOINT_Y[i]! + 0.035, JOINT_Y[i]! - 0.035, p[1])
      w[5 + i] = lw * (1 - low)
      w[9 + i] = lw * low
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
/** how deep the eye sits (its centre under the surface, along its own facing, × eye scale) */
const EYE_SINK = 0.027
/**
 * The eye's seat, in the eye's frame (× eye scale): the eye faces out ahead, not along the skull's normal, so the plain
 * head rises over its rim at the front and below (the snout's bulge) and falls away above and behind it. Round the eye,
 * out to `r` (the rim's outer edge and a hair), the head is levelled to the rim's plane (`floor`, the rim tube's middle
 * sunk a touch): cut down where it stood over the rim, filled up where it fell away, each with a soft blend (`k`), so the
 * slim rim shows whole all round, seated flush; inside the rim a deeper well (`well` under the floor, out to `inner`)
 * holds the eyeball, so no ring of head shows between the white and the rim.
 */
const EYE_SEAT = { r: 0.071, floor: 0.0115, k: 0.014, well: 0.012, inner: 0.057, fillDepth: 0.05 }
/** where the eyes are found (head-local, from the cranium's centre, z per side): high on the sides of the head, turned
 * forward enough that both show head-on */
const EYE_FROM: V3 = [-0.012, 0.028, 0]
const EYE_DIR: V3 = [0.8, 0.12, 0.6]
/** the eyes face partway between the skull's normal there (out to the side and up) and `EYE_FACE` (head-local, z per
 * side: forward and out), so both look out ahead and show whole from the front */
const EYE_FACE: V3 = [0.8, 0, 0.6]
const EYE_TURN = 0.3
/** how much of the skull's upward tilt the eyes keep: the lids stay level (the eye's frame keeps world up), and an eye
 * turned to face level sank its rim's lower half into the cheek (its seat has less to level, see EYE_SEAT) */
const EYE_KEEP_Y = 1
/**
 * The mouth, head-local: from the corner (x `corner` behind the eye's centre: under the eye, not past it, so head-on the
 * mouth stays inside the eyes; `cornerY` a little raised: the faint smile's upturn) forward along the side at `sideY`, round the blunt snout's front from x `frontX` at
 * `frontY`, where the upper beak hooks down over the lower by `hook` at the middle (`hookW` rad wide).
 */
const MOUTH = { corner: -0.018, cornerY: -0.04, sideY: -0.047, frontX: 0.1, frontY: -0.05, hook: 0.017, hookW: 0.24, sideSteps: 12, frontSteps: 16 }
/** samples along the finished line, and its smoothing passes */
const MOUTH_STEPS = 72
const MOUTH_SMOOTH = 14
/** the mouth's ink line: the amount added to the distance from it (see tileMaterial's `line`) */
const MOUTH_LINE = { side: -0.004, front: -0.0036 }
/** the beak's bead: a soft swell along the upper edge of the groove (a Gaussian profile, `lift` over the line, `w`
 * across, `h` high), fading out toward the corners */
const BEAD = { lift: 0.012, w: 0.011, h: 0.009 }
/** the groove itself: a smooth Gaussian cross-profile sunk along the line (the llama's mouthCarve), `depth` deep and `w`
 * wide, fading out at the corners */
const GROOVE = { depth: 0.005, w: 0.008 }
/**
 * The lower jaw: everything of the head under the mouth's surface (the slit: the line's head-local height, and behind
 * each corner a straight run down and back to the hinge, blended from their samples by nearness across (x, z)) and in
 * front of its back face, cut off with a `fillet` along the mouth (the closed mouth's groove), none behind the corners
 * nor down the back face (closed, the jaw and the head meet there flush, no crack: the line ends at the corner). The
 * hinge is `behind` the corners and `below` them (head-local: behind and under the eye, as on a real skull), so the
 * whole lower beak, the chin and the throat's front swing down as one long lever and the gape is a wide wedge from
 * the hinge to the snout, not a notch at its tip; the back face is a plane through the hinge's axis, `back` rad down
 * from straight ahead (a little past straight down): as the jaw turns open its back edge swings back up into the
 * throat, inside the head's, with no chin corner hanging out below it.
 */
const JAW = { back: 1.68, fillet: 0.006, filletBack: 0, behind: 0.025, below: 0.006, bend: 0.06, rearSteps: 8 }
/** The jaw bone's share of a lower-jaw point: none at the back face, all of it `JAW.bend` in front of it (tortuga
 * units). The jaw's back bends open rather than turning as a rigid block: the throat's skin stretches into it with no
 * cut face or step at the back, and the mouth closes to its corners like a real mouth. */
const jawShare = (front: number) => smooth(0, JAW.bend, front)
/**
 * The throat stretches with the opening jaw: under the mouth's surface, the jaw bone's share fades from all of it at
 * the jaw's back face to none `len` behind it, and from none at the mouth's surface to all of it `depth` under it
 * (tortuga units). Without it the chin swung down off a throat that stayed put: a step under the jaw and the chin's
 * underside turned to face forward, like the toe of a boot. Both the body and the jaw's back take it, so their seam
 * at the back face stays closed.
 */
const THROAT = { len: 0.16, depth: 0.04 }
/** the mouth's side walls when open: dark membranes along the line, `side` in from the lips along the sides and
 * `front` in behind the front lips (so the tongue's tip shows in front of them), stretched from the palate to the jaw */
const MEMBRANE = { side: 0.01, front: 0.024, frontW: 0.14 }
/** the tongue: a soft lump on the mouth's floor behind the front lips (head-local centre and radii) */
const TONGUE = { c: [0.1, -0.058, 0] as V3, r: [0.05, 0.017, 0.042] as V3 }
/** ink values: the mouth's inside (the palate, the jaw's floor) and the tongue (see MOUTH_INK) */
const MOUTH_INSIDE = -0.5
/** behind the corners the slit's cut faces keep their paper this deep in from the surface (see inkAt) */
const REAR_LIP = 0.012
const MOUTH_TONGUE = -2
/** sRGB: the mouth's inside, and the membranes (a shade darker, but still the mouth's dark red: seen from the side, the
 * open mouth reads as a red pocket, not a black hole) */
export const MOUTH_INSIDE_RGB: Rgb = [0x5a, 0x1a, 0x24]
export const MEMBRANE_RGB: Rgb = [0x4a, 0x12, 0x1e]
/** the membranes' shading, sRGB: the mouth's red just behind the front lips, darkening back toward the corners and
 * nearly black down the runs to the hinge, and `top` of the way to that under the beak, so the open mouth reads as a
 * pocket going back into the head (one flat colour read, from the side, as a cardboard wedge) */
const MEMBRANE_SHADE: { front: Rgb; corner: Rgb; hinge: Rgb; top: number } = { front: [0x7a, 0x22, 0x30], corner: MEMBRANE_RGB, hinge: [0x22, 0x06, 0x0c], top: 0.7 }
/** sRGB bytes → linear 0–1 (a vertex colour) */
const linear = (c: number) => {
  const v = c / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}
/** The face's ink: the mouth's line (dark red, a deeper core) and the nostrils; the mouth's inside dark red with a
 * darker rim at the lips; the tongue pink. */
export const MOUTH_INK: Ink = [
  { below: 0.0028, color: [0x5a, 0x1a, 0x24] },
  { below: -0.0045, color: [0x2a, 0x0c, 0x12] },
  { below: -0.3, color: MOUTH_INSIDE_RGB },
  { below: -1.2, color: [0xe8, 0x78, 0x8a] },
]
/** the nostrils: small round pits on the snout's top front, a little apart ([direction from the snout (head-local, z
 * per side)], radii across / deep) */
const NOSTRIL = { at: [0.78, 0.45, 0.27] as V3, r: [0.012, 0.012, 0.012] as V3 }
const NOSTRIL_SHADE = { dark: 0.6, depth: 0.008 }

/** Eyes, nostrils and mouth, placed on the plain body field `f`; `whole` carves them in (sockets, bead, groove,
 * nostrils), `head` cuts the lower jaw off that and `jaw` is the lower jaw alone (with the tongue); `inkAt`, `lineAt`
 * and `shadeAt` colour them; `cheeks` the membranes. */
function face(f: Field, eyeScale: number) {
  const S = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const hit = hitSurface(f, hat(EYE_FROM), hdir([EYE_DIR[0], EYE_DIR[1], EYE_DIR[2] * side]))
    // the eye faces out ahead, level (it doesn't gaze at the sky)
    const turned = add(mul(hit.n, 1 - EYE_TURN), hdir([EYE_FACE[0], EYE_FACE[1], EYE_FACE[2] * side]), EYE_TURN)
    const n = norm([turned[0], turned[1] * EYE_KEEP_Y, turned[2]])
    return { p: add(hit.p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: hdir([1, 0, 0]) }
  })
  /** each eye's seat (see EYE_SEAT) carved and filled into the field value d at p */
  const seat = (d: number, x: number, y: number, z: number) => {
    for (const e of eyes) {
      const v: V3 = [x - e.p[0], y - e.p[1], z - e.p[2]]
      const a = dot(v, e.n)
      if (a < -0.08 || a > 0.1) continue
      const r = Math.hypot(...sub(v, mul(e.n, a)))
      if (r > (EYE_SEAT.r + 0.05) * S) continue
      const floor = EYE_SEAT.floor * S
      const R = EYE_SEAT.r * S
      // filled up to the floor where the head falls away, cut down to it where it stands over the rim
      d = smin(d, Math.max(r - R, a - floor, floor - EYE_SEAT.fillDepth * S - a), EYE_SEAT.k * S)
      d = -smin(-d, Math.max(r - R, floor - a), EYE_SEAT.k * S)
      // the well the eyeball sits in (under the rim's tube: a sharp edge)
      d = -smin(-d, Math.max(r - EYE_SEAT.inner * S, floor - EYE_SEAT.well * S - a), 0.003)
    }
    return d
  }
  const eyeX = hlocal(eyes[0]!.p)[0]

  // nostrils: small round pits on the snout's top front
  const snoutC = hat([0.085, -0.008, 0])
  const up = hdir([0, 1, 0])
  const nostrils: Part[] = []
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, snoutC, hdir(norm([NOSTRIL.at[0], NOSTRIL.at[1], NOSTRIL.at[2] * side])))
    const along = norm(tangent(up, n))
    nostrils.push(ellipsoid('nostril', add(p, n, 0.002), NOSTRIL.r, 0, [along, cross(n, along), n]))
  }

  // mouth: one line from the corner under the left eye forward along the side, round the snout's front and back to
  // the right corner
  const M = MOUTH
  const corner = eyeX + M.corner
  const rough: V3[] = []
  const sideLine = (side: number) => {
    const out: V3[] = []
    for (let i = 0; i <= M.sideSteps; i++) {
      const t = i / M.sideSteps
      const x = corner + (M.frontX - corner) * t
      const y = M.sideY + (M.cornerY - M.sideY) * (1 - smooth(0, 0.45, t)) + (M.frontY - M.sideY) * smooth(0.5, 1, t)
      out.push(hitSurface(f, hat([x, y, 0]), hdir([0, 0, side]), 0.4).p)
    }
    return out
  }
  rough.push(...sideLine(1))
  for (let j = 1; j < M.frontSteps; j++) {
    const th = (Math.PI / 2) * (1 - (2 * j) / M.frontSteps)
    const y = M.frontY - M.hook * Math.exp(-((th / M.hookW) ** 2))
    rough.push(hitSurface(f, hat([M.frontX, y, 0]), hdir([Math.cos(th), 0, Math.sin(th)]), 0.4).p)
  }
  rough.push(...sideLine(-1).reverse())
  // resampled evenly by length, smoothed and dropped back onto the surface
  const cum = [0]
  for (let i = 1; i < rough.length; i++) cum.push(cum[i - 1]! + Math.hypot(...sub(rough[i]!, rough[i - 1]!)))
  const total = cum[cum.length - 1]!
  let line: V3[] = []
  for (let i = 0, j = 0; i <= MOUTH_STEPS; i++) {
    const s = (i / MOUTH_STEPS) * total
    while (j < rough.length - 2 && cum[j + 1]! < s) j++
    const k = (s - cum[j]!) / (cum[j + 1]! - cum[j]! || 1)
    line.push(add(mul(rough[j]!, 1 - k), rough[j + 1]!, k))
  }
  const snap = (p: V3): V3 => {
    let q = p
    for (let it = 0; it < 6; it++) q = add(q, gradient(f, ...q), -f(...q))
    return q
  }
  for (let pass = 0; pass < MOUTH_SMOOTH; pass++)
    line = line.map((p, i) => (i === 0 || i === line.length - 1 ? p : snap(add(mul(p, 0.5), add(line[i - 1]!, line[i + 1]!), 0.25))))
  // the hinge (head-local x, y), behind and below the corners, and the slit: the line, and a straight run from each
  // corner down and back to the hinge along the head's side (its samples on the surface)
  const lineLocal = line.map(hlocal)
  const cornerL = lineLocal[0]!
  const hingeL: [number, number] = [cornerL[0] - JAW.behind, cornerL[1] - JAW.below]
  const rear = (side: number) => {
    const out: V3[] = []
    for (let i = 0; i < JAW.rearSteps; i++) {
      const t = i / JAW.rearSteps
      const x = hingeL[0] + (cornerL[0] - hingeL[0]) * t
      const y = hingeL[1] + (cornerL[1] - hingeL[1]) * t
      out.push(hlocal(hitSurface(f, hat([x, y, 0]), hdir([0, 0, side]), 0.4).p))
    }
    return out
  }
  const rearL = rear(1)
  const rearR = rear(-1)
  const slitLocal = [...rearL, ...lineLocal, ...rearR.reverse()]
  /** a height blended from samples' head-local heights by nearness across (x, z) */
  const blendY = (pts: V3[], x: number, z: number) => {
    let sw = 0
    let sy = 0
    for (const q of pts) {
      const w = 1 / ((q[0] - x) ** 2 + (q[2] - z) ** 2 + 1e-4) ** 1.5
      sw += w
      sy += w * q[1]
    }
    return sy / sw
  }
  // the mouth's surface: the slit's height
  const slitY = (x: number, z: number) => blendY(slitLocal, x, z)
  const normals = line.map((p) => gradient(f, ...p))
  const upper: V3[] = line.map((p, i) => snap(add(p, norm(tangent(up, normals[i]!)), BEAD.lift)))
  const mouthC: V3 = mul(line.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / line.length)
  const mouthR = Math.max(...line.map((q) => Math.hypot(...sub(q, mouthC)))) + 0.06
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
    return [bd, bt / (P.length - 1)]
  }
  /** the mouth's carve at p: the groove's smooth cross-profile sunk along the line, the beak's bead swelling over it
   * (both fading out at the corners); + deepens */
  const mouthCarve = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 0
    const [dg, tg] = nearestOn(line, p)
    const env = smooth(0, 0.06, tg) * smooth(1, 0.94, tg)
    let d = GROOVE.depth * env * Math.exp(-((dg / GROOVE.w) ** 2))
    const [db, tb] = nearestOn(upper, p)
    d -= BEAD.h * smooth(0, 0.14, tb) * smooth(1, 0.86, tb) * Math.exp(-((db / BEAD.w) ** 2))
    return d
  }
  // the back face's normal (pointing forward, out of the jaw's back)
  const backN: [number, number] = [Math.sin(JAW.back), Math.cos(JAW.back)]
  /** how far (head-local) under the mouth's surface, and in front of the back face */
  const jawDepths = (p: V3): [number, number] => {
    const l = hlocal(p)
    return [slitY(l[0], l[2]) - l[1], (l[0] - hingeL[0]) * backN[0] + (l[1] - hingeL[1]) * backN[1]]
  }
  /** the lower jaw's region (signed, < 0 inside): under the mouth's surface and in front of its back face */
  const jawRegion = (p: V3) => {
    const [under, front] = jawDepths(p)
    return Math.max(-under, -front) * HEAD_K
  }
  /** the cut's fillet: the mouth's groove along the line, none behind the corners nor down the back face */
  const filletAt = (p: V3) => {
    const [under, front] = jawDepths(p)
    const back = Math.max(smooth(-0.004, 0.004, (under - front) * HEAD_K), smooth(cornerL[0] + 0.004, cornerL[0] - 0.012, hlocal(p)[0]))
    return JAW.fillet + (JAW.filletBack - JAW.fillet) * back
  }
  const tongue = ellipsoid('tongue', hat(TONGUE.c), hr(TONGUE.r), 0, HEAD_AXES)
  /** a clean line down the sides, a touch finer round the front, fading out at the corners */
  const lineTaper = (t: number) => {
    const mid = Math.abs(t - 0.5) * 2
    return MOUTH_LINE.side + (MOUTH_LINE.front - MOUTH_LINE.side) * (1 - smooth(0.12, 0.34, mid)) + 0.004 * smooth(0.92, 1, mid)
  }
  /** The mouth's ink line at p (see tileMaterial's `line`): the offset to the nearest point of the line along the
   * surface, and the taper there. */
  const lineAt = (p: V3): [number, number, number, number] => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return [0.1, 0, 0, 0]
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
      const n = norm(add(mul(normals[i]!, 1 - k), normals[i + 1]!, k))
      const t = tangent(off, n)
      best = [t[0], t[1], t[2], lineTaper((i + k) / (line.length - 1))]
    }
    return best
  }

  const near = (g: Part, p: V3, m: number) => Math.hypot(p[0] - g.bc[0], p[1] - g.bc[1], p[2] - g.bc[2]) - g.br < m
  const nearest = (list: Part[], p: V3, m: number) => {
    let d = 1
    for (const g of list) if (near(g, p, m)) d = Math.min(d, g.dist(...p))
    return d
  }

  /** the face carved into a field, the jaw still on: sockets, the groove and the beak's bead, the nostrils */
  const whole =
    (base: Field): Field =>
    (x, y, z) => {
      const p: V3 = [x, y, z]
      let d = base(x, y, z)
      if (Math.hypot(x - HEAD_C[0], y - HEAD_C[1], z - HEAD_C[2]) > 0.4) return d
      d = seat(d, x, y, z)
      d += mouthCarve(p)
      for (const o of nostrils) if (near(o, p, 0.03)) d = -smin(-d, o.dist(x, y, z), 0.005)
      return d
    }
  /** the head and body: the carved field with the lower jaw cut away (its cut face is the palate), filleted */
  const head = (base: Field): Field => {
    const w = whole(base)
    return (x, y, z) => {
      const d = w(x, y, z)
      if (Math.hypot(x - HEAD_C[0], y - HEAD_C[1], z - HEAD_C[2]) > 0.4) return d
      const p: V3 = [x, y, z]
      return -smin(-d, jawRegion(p), filletAt(p))
    }
  }
  /** the lower jaw alone: the carved field inside the jaw's region, with the tongue on its floor (kept inside the lips) */
  const jaw = (base: Field): Field => {
    const w = whole(base)
    return (x, y, z) => {
      const d = w(x, y, z)
      const p: V3 = [x, y, z]
      const j = -smin(-d, -jawRegion(p), filletAt(p))
      return Math.min(j, Math.max(tongue.dist(x, y, z), d + 0.012))
    }
  }
  const wholeF = whole(f)
  /** The face's ink: on the cut faces (inside the carved head: the palate, the jaw's top) the mouth's inside, and the
   * tongue; the nostrils (past a little depth, darkest deepest in). */
  const inkAt = (p: V3) => {
    if (Math.hypot(p[0] - HEAD_C[0], p[1] - HEAD_C[1], p[2] - HEAD_C[2]) > 0.4) return 1
    const w = wholeF(...p)
    // the cut faces along the mouth's surface only (the back face under the corner keeps its paper); behind the corners
    // only deeper in than the mesher's crease at the closed cut (so closed, there's no dark crack running on back from
    // the line: open, a lip's width of paper, then the mouth's inside)
    const l = hlocal(p)
    const onMouth = Math.abs(slitY(l[0], l[2]) - l[1]) * HEAD_K < 0.01
    const lip = -0.0025 - REAR_LIP * smooth(cornerL[0] + 0.004, cornerL[0] - 0.012, l[0])
    if (w < lip && onMouth && Math.abs(jawRegion(p)) < 0.012) return w < -0.008 && Math.abs(tongue.dist(...p)) < 0.004 ? MOUTH_TONGUE : MOUTH_INSIDE
    if (w < -0.008 && Math.abs(tongue.dist(...p)) < 0.004) return MOUTH_TONGUE
    const o = nearest(nostrils, p, 0.03)
    const depth = Math.max(0, -f(...p))
    // (a thin red edge, then dark as soon as the pit deepens: a hole, not a ringed rivet)
    return o < 0.05 ? o + 0.003 - 2.5 * depth : 1
  }
  /** a baked darkening deep in the nostrils */
  const shadeAt = (p: V3) => {
    if (nearest(nostrils, p, 0.03) > 0.01) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / NOSTRIL_SHADE.depth))
    return 1 - NOSTRIL_SHADE.dark * k * k * (3 - 2 * k)
  }
  /** how near p is to the mouth or a nostril (for the tile planes round them) */
  const mouthDist = (p: V3) => Math.min(Math.hypot(...sub(p, mouthC)) > mouthR ? 1 : nearestOn(line, p)[0], nearest(nostrils, p, 0.05) + 0.004)

  // the membranes: the slit (the line and the runs back to the hinge) offset inward in the head's plan (head-local x,
  // z), onto the mouth's surface; closed they have no height (top and bottom rows together), open the top row stays on
  // the head and the bottom goes with the jaw (at the hinge they close to nothing)
  const cx = lineLocal.reduce((a, q) => a + q[0], 0) / lineLocal.length
  const cheek = { pts: [] as V3[], tris: [] as number[], colors: [] as number[] }
  for (let i = 0; i < slitLocal.length; i++) {
    const q = slitLocal[i]!
    const a = slitLocal[Math.max(0, i - 1)]!
    const b = slitLocal[Math.min(slitLocal.length - 1, i + 1)]!
    let nx = -(b[2] - a[2])
    let nz = b[0] - a[0]
    const l = Math.hypot(nx, nz) || 1
    nx /= l
    nz /= l
    if (nx * (cx - q[0]) + nz * -q[2] < 0) {
      nx = -nx
      nz = -nz
    }
    const t = (i - rearL.length) / (lineLocal.length - 1)
    const inset = (MEMBRANE.side + (MEMBRANE.front - MEMBRANE.side) * Math.exp(-(((t - 0.5) / MEMBRANE.frontW) ** 2))) / HEAD_K
    const x = q[0] + nx * inset
    const z = q[2] + nz * inset
    const p = hat([x, slitY(x, z), z])
    cheek.pts.push(p, p)
    // its shade: from the front (t 0.5) back to the corners (t 0, 1), then on down the runs to the hinge
    const S = MEMBRANE_SHADE
    const rearT = t < 0 ? -t * (lineLocal.length - 1) / rearL.length : t > 1 ? (t - 1) * (lineLocal.length - 1) / rearL.length : 0
    const k = t < 0 || t > 1 ? 0 : 1 - smooth(0.04, 0.4, Math.abs(t - 0.5))
    const c = [0, 1, 2].map((i) => {
      const toCorner = S.corner[i]! + (S.front[i]! - S.corner[i]!) * k
      return toCorner + (S.hinge[i]! - toCorner) * smooth(0, 0.8, rearT)
    })
    // and darker up under the beak (the top row, on the head) than down by the tongue (the bottom row, on the jaw)
    cheek.colors.push(...c.map((v, i) => linear(v + (S.hinge[i]! - v) * S.top)), ...c.map(linear))
  }
  for (let j = 0; j < slitLocal.length - 1; j++) {
    const [a0, a1, b0, b1] = [2 * j, 2 * j + 1, 2 * j + 2, 2 * j + 3]
    cheek.tris.push(a0, b0, a1, a1, b0, b1)
  }
  const hinge = hat([hingeL[0], hingeL[1], 0])
  const nose = hitSurface(f, snoutC, hdir([1, 0.2, 0])).p
  /** the jaw bone's share at a rest-pose point of the body's throat (see THROAT): none above the mouth's surface */
  const throatWeight = (p: V3) => {
    if (Math.hypot(p[0] - HEAD_C[0], p[1] - HEAD_C[1], p[2] - HEAD_C[2]) > 0.5) return 0
    const [under, front] = jawDepths(p)
    return smooth(-THROAT.len, 0, front * HEAD_K) * smooth(0, THROAT.depth, under * HEAD_K)
  }
  /** the jaw bone's share at a rest-pose point of the lower jaw: all of it past `JAW.bend` in front of the back face
   * (see jawShare), and toward the back face as much as the throat's there, so the two meet */
  const jawWeight = (p: V3) => {
    const [under, front] = jawDepths(p)
    return Math.max(jawShare(front * HEAD_K), smooth(0, THROAT.depth, under * HEAD_K))
  }
  /** how deep p is under the slit (model units), and how deep the cream starts there (see JAW_CREAM); null off the
   * head and neck */
  const jawUnder = (p: V3) => {
    if (Math.hypot(p[0] - HEAD_C[0], p[1] - HEAD_C[1], p[2] - HEAD_C[2]) > 0.4) return null
    const l = hlocal(p)
    const C = JAW_CREAM
    const front = smooth(C.frontX[0], C.frontX[1], l[0]) * Math.max(0, 1 - (l[2] / C.halfW) ** 2)
    const thr = C.side + (C.front - C.side) * front + C.neck * Math.max(0, cornerL[0] - l[0]) * HEAD_K
    // (measured from the line alone, level behind the corners: from the slit's run down to the hinge it stepped down
    // two tile rows at once)
    return { under: (blendY(lineLocal, l[0], l[2]) - l[1]) * HEAD_K, thr }
  }
  return { eyes, nose, mouth: line, head, jaw, inkAt, lineAt, shadeAt, mouthDist, cheek, hinge, corner, jawWeight, throatWeight, jawUnder }
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept, per bone (BONES order): a sparse fringe on the shell (more round the rim, see
 * RIM_KEEP) and the tail; none on the legs (at their tops, going into the openings, they stood off as torn scraps),
 * the feet, neck, head and jaw */
const FLAP_KEEP = [0.04, 0.0, 0.0, 0.0, 0.5, 0.0, 0.0, 0, 0, 0, 0, 0, 0]
const RIM_KEEP = 0.07
/** the tail's flaps only behind this (tortuga x) */
const TAIL_FLAP_X = -0.5
/** rim flaps only along the flanks: none over the hood and its corners (a flap at its apex stuck out over the neck like
 * a spike; at its corners they stood off the lip's lower edge as shards), over the legs (scraps over their tops) nor at
 * the back */
const RIM_FLAP_PHI: [number, number] = [1.1, 2.15]

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/**
 * Silhouette flaps over the body, grouped by the bone they ride on, thinned per bone (FLAP_KEEP). None on the face,
 * eyes, mouth, the cream parts, the plastron, the nails or the rim's dark underside. The dome's lie down its slope
 * (small and flat), the rim's hang off its edge, the legs' and tail's hang down.
 */
function bodyFlaps(body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[]): Flap[][] {
  const onRim = (p: V3) => p[1] < domeAt(...p).ry0 + 0.07
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => Math.hypot(p[0] - a.p[0], p[1] - a.p[1], p[2] - a.p[2]) < a.r)) return null
      const r = regionAt(tiles, p)
      if (r === 'nail' || r === 'cream' || r === 'belly' || r === 'seam') return null
      const b = dominant(weights(p))
      // (the root's flaps are the shell's: none on the body's own skin, the bridge or the rim's dark underside)
      if (b === 0 && (r === 'under' || r === 'skin')) return null
      // the soft body under the rim (it takes the root too): no fringe in the undercut
      if (b === 0 && p[1] < domeAt(...p).ry0 - 0.004) return null
      let keep = FLAP_KEEP[b]!
      // (the tail's only toward its tip: at its root, tucked in to hide, they stood out under the rim)
      if (b === TAIL_BONE && p[0] > TAIL_FLAP_X) keep = 0
      if (b === 0 && onRim(p)) {
        const phi = Math.abs(domeAt(...p).phi)
        keep = phi > RIM_FLAP_PHI[0] && phi < RIM_FLAP_PHI[1] ? RIM_KEEP : 0
      }
      const h = hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7)
      if (h >= keep) return null
      // the tail's tip in the rim's colours (a little piñata tassel)
      return b === TAIL_BONE ? PALETTE[MARGINALS[Math.floor((h / keep) * 4) % 4]!] : PALETTE[r]
    },
    (p, n) => {
      const b = dominant(weights(p))
      if (b === TAIL_BONE) return norm([-1, -0.6, 0])
      if (b >= 5) return [0, -1, 0]
      // down the dome's slope
      return norm(tangent([0, -1, 0], n))
    },
    23,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    // the plastron: no fringe under the shell
    if (b === 0 && f.n[1] < -0.3) continue
    if (b === 0 && !onRim(f.p)) {
      // the dome's top and slopes: small and nearly flat, so the outline stays a smooth dome
      f.scale *= f.n[1] > 0.5 ? 0.5 : 0.55
      f.lift *= f.n[1] > 0.5 ? 0.25 : 0.4
    } else if (b === 0) {
      // the rim's: small and hanging close along the lip (standing off it, head-on they read as loose chips)
      f.scale *= 0.6
      f.lift *= 0.5
    }
    out[b]!.push(f)
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Tortuga {
  /** the whole body but the lower jaw, skinned to BONES, in four material groups: 0 the shell and the rest
   * (tileMaterial with SEAM_INK: its `ink` is the seams' and the rim lip's distance), 1 the face (MOUTH_INK: its `ink` is
   * the nostrils' and the mouth's inside), 2 the toenails (plain charcoal, NAIL_RGB), 3 the soft parts round the
   * openings (DEEP_INK: its `ink` is the distance into their shadow, see deepInk); it also carries `inkLine` (the mouth), `shade`
   * (the nostrils' and the undercut's baked shadow) and `planeBias` */
  body: THREE.BufferGeometry
  /** the lower jaw, a solid of its own on the jaw bone, its back skinned partly to the head (see jawShare; rest pose; the
   * face's paper and ink) */
  jaw: THREE.BufferGeometry
  /** the mouth's side walls: membranes skinned between the head and the jaw (no height closed) */
  cheeks: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  /** silhouette flaps per bone */
  flaps: Flap[][]
  /** the jaw bone's pivot (rest pose) */
  hinge: V3
}

function bounds(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  // nothing reaches below the ground, above the dome or past the rim's and elbows' spread
  min[1] = Math.max(min[1]!, -0.03)
  max[1] = Math.min(max[1]!, 0.8)
  min[2] = Math.max(min[2]!, -0.56)
  max[2] = Math.min(max[2]!, 0.56)
  min[0] = Math.max(min[0]!, -0.8)
  max[0] = Math.min(max[0]!, 1.06)
  return { min, max }
}

/** how strongly the tiles round the mouth keep to the plane the uncarved snout faces (so they don't flip plane across
 * the groove and the lips) */
const MOUTH_BIAS = 0.9
/** the soft body under the rim: its tiles' bias toward the side planes */
const UNDERCUT_BIAS = 0.3
/** the head's and the neck's top (in front of tortuga x `x`, out from under the hood): where the normal is `up` upward,
 * the front plane is kept off by `bias`, so the forehead and the snout's top keep the top plane (no seam across the
 * crown) while the top and side planes meet where they face equally, high on the sides (a top plane pushed down the
 * sides put its seam across the side of the head as a shelf, and stopped behind the crown ran round it as a ring) */
const SNOUT_TOP = { x: 0.5, bias: 0.25, up: [0.25, 0.5] as [number, number], back: 0.6 }
/** the head's and neck's upper sides: the side planes' bias there (see paperAttributes) */
const CROWN_SIDE = 0.3

/** the head's, jaw's and neck's lower sides (in front of tortuga x `x`): the top plane's score is lowered by `bias` where
 * the normal faces down (`down[0]` … `down[1]`) */
const HEAD_LOW = { x: 0.3, bias: 0.55, down: [-0.15, 0.15] as [number, number] }

/** the shell's vertices this near the rim's cut (under it, or over the lip's ink) keep the mesher's spacing */
const RIM_LOCK = 0.012
/** …and this near a growth ring's line */
const RING_LOCK = 0.004

/** a soft vertex this much weighted to a leg or the tail (or, behind TUCK_NECK_X, the neck) goes dark tucked in */
const TUCK_MOVED = 0.02
const TUCK_NECK_X = 0.6

/** what a soft (not the shell's, not the face's) body vertex belongs to (see buildTortuga's softOf) */
type Soft = 'bridge' | 'leg' | 'neck' | 'soft'

/** The body's material groups (see Tortuga.body): the shell and the rest, the face, the nails. */
const GROUP = { rest: 0, face: 1, nail: 2, deep: 3 }

/** The paper attributes of a mesh with a face on it: the face's ink, the mouth's line, the nostrils' shade and the
 * shadow under the rim, and the tiles' plane bias round the mouth and over the shell; each vertex's material group (a
 * `group` attribute, carried through the simplification); returns the vertices to pin. */
function paperAttributes(
  geo: THREE.BufferGeometry,
  F: ReturnType<typeof face>,
  plain: Field,
  shellOf: ((p: V3) => boolean) | null,
  nailOf: ((p: V3) => number) | null,
  softOf: ((p: V3) => Soft) | null = null,
  tuckOf: ((p: V3) => boolean) | null = null,
): Uint8Array {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const bias = new Float32Array(pos.count * 3)
  const lock = new Uint8Array(pos.count)
  const group = new Float32Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const fi = F.inkAt(p)
    inkLine.set(F.lineAt(p), i * 4)
    const nostril = F.shadeAt(p)
    const line = inkLine.subarray(i * 4, i * 4 + 3)
    const lineD = Math.hypot(line[0]!, line[1]!, line[2]!)
    const isFace = fi < 0.999 || lineD < INK_KEEP || nostril < 0.999
    // a nail (on it: < 0), or near one (the fine mesh stays round its edge)
    const nail = nailOf ? nailOf(p) : 1
    const shell = !isFace && shellOf?.(p)
    // (the bridge is plain dark shell in the lip's shadow; the legs shaded only deep in their openings)
    const soft = shell || isFace ? null : (softOf?.(p) ?? 'soft')
    const dk = soft ? deepInk(p, soft === 'neck' ? DEEP.neck : soft === 'leg' ? DEEP.leg : DEEP.at) : { ink: SEAM_CLAMP, open: false }
    // (the legs, and any skin that moves as they, the neck or the tail tuck in, are all the openings' group, lit all over
    // standing, all dark tucked in: folded into the openings, the skin dragged after them stretched into streaks of lit
    // paper)
    const tucks = soft !== null && (soft === 'leg' || (tuckOf?.(p) ?? false))
    const deep = tucks ? Math.min(dk.ink, DEEP_HIDE * 0.7) : dk.ink
    group[i] = isFace ? GROUP.face : nail < 0.0015 ? GROUP.nail : dk.open || tucks ? GROUP.deep : GROUP.rest
    // the rim's crisp lip keeps the fine mesh too (thinned, long slivers across its crease streaked the paper's relief)
    const dm = shell ? domeAt(...p) : null
    const lip = dm !== null && p[1] - dm.ry0 > -RIM_LOCK && p[1] < lipTop(dm.ry0, dm.phi) + RIM_LOCK
    // the shell's growth rings (ink lines, and the tile plane's change under them) keep the fine mesh along them
    if (shell) inkLine.set(growthLine(p), i * 4)
    const ring = shell && Math.hypot(inkLine[i * 4]!, inkLine[i * 4 + 1]!, inkLine[i * 4 + 2]!) < RING_LOCK
    lock[i] = isFace || nail < 0.02 || lip || ring ? 1 : 0
    shade[i] = nostril * (soft === 'bridge' ? bridgeShade(p) : soft === 'leg' ? legShade(p) : soft ? rimShade(p) : 1)
    ink[i] = isFace ? fi : shell ? seamInk(p) : deep
    if (shell) bias[i * 3 + shellPlane(p, gradient(plain, ...p))] = 1
    else if ((soft === 'soft' || soft === 'neck') && shade[i]! < 0.97) {
      // the soft body in the undercut: its tiles keep to the plane it faces most (steady up into the fillet under the
      // rim, where a side plane forced on a surface facing down stretched the tiles into streaks)
      const n = gradient(plain, ...p).map(Math.abs)
      bias[i * 3 + (n[0]! > n[1]! ? (n[0]! > n[2]! ? 0 : 2) : n[1]! > n[2]! ? 1 : 2)] = UNDERCUT_BIAS
    } else {
      // the head's and the neck's top keep the top plane's tiles down to the bend at the snout's front and the crown's
      // sides (the seam off its flat top)
      const topGate = soft !== 'leg' && soft !== 'bridge' ? smooth(SNOUT_TOP.x - 0.04, SNOUT_TOP.x + 0.04, p[0]) * smooth(0.23, 0.27, p[1]) : 0
      if (topGate > 0) {
        const n = gradient(plain, ...p)
        const up = n[1]
        // (the back of the crown, facing back and up where it rises from the neck, keeps the top plane too: a back plane
        // there ran down the crown as a crease from the side and across it as a band from above)
        bias[i * 3] = -topGate * (SNOUT_TOP.bias * smooth(SNOUT_TOP.up[0], SNOUT_TOP.up[1], up) + (n[0] < 0 ? SNOUT_TOP.back * smooth(0.15, 0.4, up) : 0))
        // the crown's sides keep the side planes up to near its top: the top plane is a narrow strip along the head's
        // middle (a top plane down to 45° read from above as a round patch with a ring seam, and from the side as a
        // ridge along the head)
        if (up > 0) bias[i * 3 + 2] = topGate * CROWN_SIDE * smooth(0, 0.25, Math.abs(n[2]) - Math.abs(n[0]))
      }
      // round the mouth the tiles keep to the plane the uncarved snout faces
      const md = F.mouthDist(p)
      const w = 1 - Math.min(1, Math.max(0, (md - 0.014) / 0.03))
      if (w > 0) {
        const n = gradient(plain, ...p)
        const a = Math.abs(n[0]) > Math.abs(n[1]) ? (Math.abs(n[0]) > Math.abs(n[2]) ? 0 : 2) : Math.abs(n[1]) > Math.abs(n[2]) ? 1 : 2
        bias[i * 3 + a] = MOUTH_BIAS * w * w * (3 - 2 * w)
      }
    }
    // the head's, the jaw's and the neck's lower sides keep the side planes down past the cream's edge: the top plane
    // only takes over well under the chin and the throat (a plane seam along the cream's edge tore it into steps); so
    // do the bridge and the plastron's rounded edge (the top plane only on its flat underside)
    if (((soft === 'soft' || soft === 'neck') && ((p[0] > HEAD_LOW.x && p[1] > PLATE_EDGE) || p[1] < PLATE_EDGE)) || soft === 'bridge') {
      const n = gradient(plain, ...p)
      bias[i * 3 + 1] = bias[i * 3 + 1]! - HEAD_LOW.bias * smooth(HEAD_LOW.down[0], HEAD_LOW.down[1], -n[1])
    }
  }
  geo.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  geo.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  geo.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  geo.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  geo.setAttribute('group', new THREE.BufferAttribute(group, 1))
  return lock
}

/** Reorders a mesh's triangles into its material groups (by the vertices' `group`: a triangle with a face vertex is the
 * face's, one with two nail vertices the nail's, one with a vertex near the openings' shadow the deep group's) and drops
 * the attribute. */
function materialGroups(geo: THREE.BufferGeometry) {
  const g = geo.attributes.group as THREE.BufferAttribute
  const index = geo.index!.array
  const out: number[][] = [[], [], [], []]
  for (let t = 0; t < index.length; t += 3) {
    const tri = [index[t]!, index[t + 1]!, index[t + 2]!]
    const gs = tri.map((v) => Math.round(g.getX(v)))
    const k = gs.includes(GROUP.face)
      ? GROUP.face
      : gs.filter((x) => x === GROUP.nail).length >= 2
        ? GROUP.nail
        : gs.includes(GROUP.deep)
          ? GROUP.deep
          : GROUP.rest
    out[k]!.push(...tri)
  }
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(out.flat()), 1))
  geo.clearGroups()
  let start = 0
  out.forEach((o, k) => {
    geo.addGroup(start, o.length, k)
    start += o.length
  })
  geo.deleteAttribute('group')
}

/** `simplify`: null keeps the mesher's full grid (for comparison, ?mesh=full). */
export function buildTortuga(eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Tortuga {
  const P = bodyParts()
  const parts = listParts(P)
  const { all: plain, soft } = tortugaField(P)
  const F = face(plain, eyeScale)
  const f = F.head(plain)
  const b = bounds(parts, 0.03)
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  const weights = skinner(parts)
  // the shell: where the dome is the nearer surface
  const shellOf = (p: V3) => P.shell.dist(...p) < soft(...p) - 0.004
  // the nails: how far p is from the nearest (< 0 inside it where it stands out of its pad)
  const nailOf = (p: V3) => {
    let best = 1
    for (const l of P.legs) {
      if (Math.hypot(p[0] - l.foot.bc[0], p[2] - l.foot.bc[2]) > 0.16 || p[1] > 0.06) continue
      let nd = 1
      for (const n of l.nails) nd = Math.min(nd, n.dist(...p))
      // on the nail where it's the nearest surface (it stands out of the pad), else only near one
      const onNail = nd <= l.foot.dist(...p) && nd <= l.leg.dist(...p)
      best = Math.min(best, onNail ? nd - 0.0015 : nd + 0.002)
    }
    return best
  }
  // the soft parts: the bridge (the body's own side, not a leg's, the neck's or the tail's skin), the legs, the rest
  const softOf = (p: V3): Soft => {
    const d = P.body.dist(...p)
    const leg = Math.min(...P.legs.map((l) => Math.min(l.leg.dist(...p), l.foot.dist(...p))))
    const other = Math.min(P.tail.dist(...p), P.neck.dist(...p))
    if (leg < d - 0.004 && leg < other) return 'leg'
    if (p[1] >= PLASTRON + 0.01 && leg > d + 0.004 && other > d + 0.004) return 'bridge'
    return P.neck.dist(...p) < Math.min(d, leg, P.tail.dist(...p)) - 0.004 ? 'neck' : 'soft'
  }
  // the skin that moves when the legs, the tail or the neck's base tuck in under the shell (see paperAttributes)
  const tuckOf = (p: V3) => {
    const w = weights(p)
    let moved = w[TAIL_BONE]!
    for (let i = 5; i < 13; i++) moved += w[i]!
    return moved > TUCK_MOVED || (p[0] < TUCK_NECK_X && w[NECK_BONE]! + w[HEAD_BONE]! > TUCK_MOVED)
  }
  const lock = paperAttributes(body, F, plain, shellOf, nailOf, softOf, tuckOf)
  // (the throat's skin stretches with the jaw: the head's share there goes to the jaw bone, its child)
  addSkin(body, (p) => {
    const w = weights(p)
    const k = F.throatWeight(p)
    if (k > 0) {
      w[JAW_BONE] = w[JAW_BONE]! + k * w[HEAD_BONE]!
      w[HEAD_BONE] = w[HEAD_BONE]! * (1 - k)
    }
    return w
  })
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(parts, b.min, dims, F.jawUnder)
  const avoid = [...F.eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), { p: F.nose, r: 0.1 }, ...F.mouth.map((p) => ({ p, r: 0.045 }))]
  const flaps = bodyFlaps(body, tiles, flapSettings, weights, avoid)
  const final = simplify ? simplifyMesh(body, simplify, lock) : body
  // the face's triangles draw with the face's ink, the nails' in plain charcoal, the rest with the seams' ink
  materialGroups(final)
  if (final !== body) body.deleteAttribute('group')
  // the lower jaw: its own solid, rigid on the jaw bone
  const jawF = F.jaw(plain)
  const corners = [0, 1].flatMap((i) => [0, 1].flatMap((j) => [0, 1].map((l) => hat([i ? 0.24 : F.corner - 0.14, j ? 0.0 : -0.2, l ? 0.14 : -0.14]))))
  // (on the body's own grid: closed, the two meet flush along the back face)
  const jmin = [0, 1, 2].map((a) => b.min[a]! + Math.floor((Math.min(...corners.map((c) => c[a]!)) - b.min[a]!) / MESH_H) * MESH_H) as V3
  const jmax = [0, 1, 2].map((a) => Math.max(...corners.map((c) => c[a]!))) as V3
  const jaw0 = surfaceNets(jawF, jmin, jmax, MESH_H)
  const jl = paperAttributes(jaw0, F, plain, null, null)
  const jaw = simplify ? simplifyMesh(jaw0, simplify, jl) : jaw0
  jaw.deleteAttribute('group')
  if (jaw !== jaw0) jaw0.deleteAttribute('group')
  // skinned between the jaw bone and the head: its back bends open (see jawShare)
  const jp = jaw.attributes.position as THREE.BufferAttribute
  const jw: number[] = []
  for (let i = 0; i < jp.count; i++) jw.push(F.jawWeight([jp.getX(i), jp.getY(i), jp.getZ(i)]))
  jaw.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(jw.flatMap(() => [JAW_BONE, HEAD_BONE, 0, 0]), 4))
  jaw.setAttribute('skinWeight', new THREE.Float32BufferAttribute(jw.flatMap((w) => [w, 1 - w, 0, 0]), 4))
  // the membranes, skinned to the head (top rows) and the jaw (bottom rows, bending with it the same way)
  const cheeks = new THREE.BufferGeometry()
  cheeks.setAttribute('position', new THREE.Float32BufferAttribute(F.cheek.pts.flat(), 3))
  cheeks.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(F.cheek.pts.flatMap(() => [JAW_BONE, HEAD_BONE, 0, 0]), 4))
  cheeks.setAttribute('skinWeight', new THREE.Float32BufferAttribute(F.cheek.pts.flatMap((p, i) => (i % 2 ? [F.jawWeight(p), 1 - F.jawWeight(p), 0, 0] : [0, 1, 0, 0])), 4))
  cheeks.setAttribute('color', new THREE.Float32BufferAttribute(F.cheek.colors, 3))
  cheeks.setIndex(F.cheek.tris)
  cheeks.computeVertexNormals()
  return { body: final, jaw, cheeks, tiles, eyes: F.eyes, flaps, hinge: F.hinge }
}

/** each bone's pivot, in rest-pose tortuga space (the jaw's from the built face: see Tortuga.hinge) */
export const bonePivots = (hinge: V3): V3[] => [
  [0, 0, 0],
  NECK_PIVOT,
  POLL,
  hinge,
  TAIL_ROOT,
  ...LEGS.map((k) => legPts(k)[0]!),
  ...LEGS.map((k) => legPts(k)[1]!),
]

// ── pose ────────────────────────────────────────────────────────────────────
export interface TortugaPose {
  /** the whole body's bob (model units), its roll (rad, + = rolls toward its right) and pitch (+ = nose up) */
  bob: number
  roll: number
  pitch: number
  /** the neck: slides out along itself (+, model units) or back into the shell (−), raise (rad, + = up) */
  reach: number
  neck: number
  /** the head's nod (rad, + = up) and turn (+ = toward the tortoise's left) */
  nod: number
  headYaw: number
  /** the jaw's opening (rad, + = the lower beak drops) */
  jaw: number
  /** tail: swing to the side and lift (rad) */
  tailSwing: number
  tailLift: number
  /** per leg FL, FR, BL, BR: swing (+ = forward), the lower leg's fold (+ lifts the foot) and the elbow out (rad) */
  hip: [number, number, number, number]
  knee: [number, number, number, number]
  out: [number, number, number, number]
  /** how far the legs are pulled in under the rim (0 out … 1 tucked) */
  tuck: number
  /** the head's size (1 = as built; it shrinks a little as it tucks in under the rim's hood) */
  headScale: number
  /** the eyes' blink (0 open … 1 shut) */
  blink: number
}

/** A clean standing pose: square on its legs, the head out, looking ahead. */
export const FROZEN: TortugaPose = {
  bob: 0,
  roll: 0,
  pitch: 0,
  reach: 0,
  neck: 0,
  nod: 0,
  headYaw: 0,
  jaw: 0,
  tailSwing: 0,
  tailLift: 0,
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
  out: [0, 0, 0, 0],
  tuck: 0,
  headScale: 1,
  blink: 0,
}

/** one stride (s): slow */
const STRIDE = 1.7
/** leg phases: diagonal pairs (FL with BR, FR with BL) move together */
const LEG_PHASE = [0, Math.PI, Math.PI, 0]

/** How much of each motion (1 = as designed, 0 = still) and the rate (× the clip's). */
export interface TortugaAmount {
  legs: number
  head: number
  jaw: number
  tail: number
  shell: number
  rate: number
}

export const TORTUGA_AMOUNT: TortugaAmount = { legs: 1, head: 1, jaw: 1, tail: 1, shell: 1, rate: 1 }

/** the walk's legs (rad): each leg's swing either way (fore, hind: short planted steps, the feet staying under the rim),
 * the lower leg's lift as it comes forward, and the fore elbows' swing out */
const WALK = { hip: [0.2, 0.17] as [number, number], knee: 0.42, out: 0.26 }

/** The walk on the spot: slow short steps in diagonal pairs, the fore legs swinging out and round, the shell rocking and
 * bobbing, the head nodding forward and the neck reaching with each step. */
export function walkPose(t: number, headYaw = 0, a: TortugaAmount = TORTUGA_AMOUNT): TortugaPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const hip = LEG_PHASE.map((o, i) => a.legs * WALK.hip[i < 2 ? 0 : 1] * Math.sin(ph + o)) as TortugaPose['hip']
  // the lower leg folds while the leg swings forward, lifting the foot clear
  const knee = LEG_PHASE.map((o) => a.legs * WALK.knee * Math.max(0, Math.cos(ph + o)) ** 1.3) as TortugaPose['knee']
  // the fore legs' elbows swing out and round as they come forward
  const out = LEG_PHASE.map((o, i) => (i < 2 ? a.legs * WALK.out * Math.max(0, Math.cos(ph + o)) : 0)) as TortugaPose['out']
  return {
    ...FROZEN,
    bob: -a.shell * 0.022 * (1 - Math.cos(2 * ph)),
    roll: a.shell * 0.085 * Math.sin(ph),
    pitch: a.shell * 0.015 * Math.sin(2 * ph + 0.6),
    reach: a.head * 0.04 * Math.sin(2 * ph - 0.4),
    neck: a.head * 0.04 * Math.sin(2 * ph + 1),
    nod: a.head * 0.22 * Math.sin(2 * ph + 0.2),
    headYaw,
    tailSwing: a.tail * 0.3 * Math.sin(ph + 0.8),
    tailLift: a.tail * 0.05,
    hip,
    knee,
    out,
  }
}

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

/** a blink: shut in 0.08 s, open in 0.14 s, at `at` into every `period` */
const blinkAt = (t: number, period: number, at: number) => {
  const x = (t % period) - at
  return x < 0 || x > 0.22 ? 0 : x < 0.08 ? smooth(0, 0.08, x) : 1 - smooth(0.08, 0.22, x)
}

/**
 * Standing about: a slow breath (the neck pumping in and out a little), the head looking round in held turns, a slow
 * blink now and then, and a fore foot shuffling every few seconds.
 */
export function idlePose(t: number, headYaw = 0, a: TortugaAmount = TORTUGA_AMOUNT): TortugaPose {
  const looks: [number, number][] = [
    [0, 0],
    [0.4, 0.04],
    [0.4, -0.06],
    [-0.35, 0.02],
    [0, 0.1],
  ]
  const hold = 2.1
  const i = Math.floor(t / hold)
  const k = smooth(0, 0.6, t - i * hold)
  const from = looks[(i + looks.length - 1) % looks.length]!
  const to = looks[i % looks.length]!
  const look = [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k]
  const breath = Math.sin((2 * Math.PI * t) / 3.6)
  const st = (t % 5.2) / 5.2
  const shuffle = Math.exp(-(((st - 0.6) / 0.05) ** 2))
  return {
    ...FROZEN,
    bob: a.shell * 0.003 * breath,
    reach: a.head * 0.016 * breath,
    neck: a.head * (0.02 * breath + 0.3 * look[1]!),
    nod: a.head * look[1]!,
    headYaw: headYaw + a.head * look[0]!,
    tailSwing: a.tail * 0.1 * Math.sin(t * 0.9),
    hip: [a.legs * 0.14 * shuffle, 0, 0, 0],
    knee: [a.legs * 0.4 * shuffle, 0, 0, 0],
    out: [a.legs * 0.08 * shuffle, 0, 0, 0],
    blink: Math.max(blinkAt(t, 4.3, 1.1), blinkAt(t, 9.1, 6.3)),
  }
}

/** one meal (s) */
const EAT = 6.4
/** the reach down: the neck lowered and stretched out, the head tipped back up a little so it meets the tuft snout
 * first, the beak's gap facing forward and down (the head pitched about 25° down at the bite, no more); as the beak
 * opens the head tips up by `bite` more, so the open mouth's side faces out level (from the side the gape reads as a
 * wedge from the corner, not a slit at the snout's tip) */
const GRAZE = { neck: -0.44, reach: 0.06, nod: 0.08, pitch: -0.03, bite: 0.2 }
/** the grass tuft it eats: its centre (x, on the ground) and height */
export const GRASS = { x: 1.1, h: 0.12 }
/** how wide the beak opens at the jaw bone (rad): the bite (about 41°: the hinge sits at the mouth's corners and the
 * jaw's back bends into the stretching throat, so the gape at the lips reads about 30°), and while chewing */
const JAW_OPEN = { bite: 0.72, chew: 0.3 }
/** the time (s into the meal) the beak is wide open: the key pose for close-ups */
export const EAT_OPEN_AT = 1.3

/**
 * Eating: the neck stretches forward and down until the head is nearly on the ground (–0.9 s), the beak opens wide
 * (held a moment, –1.6 s), snaps shut on the tuft and tugs back (–2.0 s); three chews as the head comes halfway up
 * (–4.0 s), then back up to rest and a pause.
 */
export function eatPose(t: number, headYaw = 0, a: TortugaAmount = TORTUGA_AMOUNT): TortugaPose {
  const u = (t * a.rate) % EAT
  const down = keyed(
    [
      [0, 0],
      [0.9, 1],
      [1.75, 1],
      [2.2, 0.75],
      [3.9, 0.6],
      [4.6, 0],
    ],
    u,
  )
  const open = keyed(
    [
      [0.7, 0],
      [1.1, 1],
      [1.5, 1],
      [1.62, 0],
    ],
    u,
  )
  const tug = smooth(1.62, 1.75, u) * (1 - smooth(1.75, 2.1, u))
  // three chews, the jaw opening partly each time
  const cu = (u - 2.2) / 1.7
  const chew = cu > 0 && cu < 1 ? Math.sin(Math.PI * ((cu * 3) % 1)) ** 2 : 0
  const breath = Math.sin((2 * Math.PI * t) / 3.6)
  return {
    ...FROZEN,
    bob: a.shell * 0.003 * breath,
    pitch: a.shell * GRAZE.pitch * down,
    reach: a.head * (GRAZE.reach * down - 0.02 * tug),
    neck: a.head * (GRAZE.neck * down + 0.05 * tug),
    nod: a.head * (GRAZE.nod * down + 0.04 * chew + GRAZE.bite * open),
    headYaw: headYaw * (1 - down),
    jaw: a.jaw * (JAW_OPEN.bite * open + JAW_OPEN.chew * chew),
    tailSwing: a.tail * 0.12 * Math.sin(t * 1.3),
    // the fore legs brace a little apart as it leans down
    hip: [a.legs * 0.06 * down, a.legs * -0.04 * down, 0, 0],
    out: [a.legs * 0.06 * down, a.legs * 0.06 * down, 0, 0],
    blink: blinkAt(u, EAT, 2.6),
  }
}

/** one hide (s) */
const HIDE = 7
/** tucked, the legs fold in flat under the body (rad, their feet swung in toward the middle; hind, fore): shrunk into
 * their hips instead, the skin round each hip stretched into a crumpled sheet in the openings */
const HIND_FOLD = 1.0
const FORE_FOLD = 1.2
/** how far in the head stays while it peeks (1 = all the way in): out far enough that both eyes clear the hood */
const HIDE_PEEK = 0.42
/** the key pose for close-ups: all tucked in */
export const HIDE_IN_AT = 2
/**
 * Hiding: the head and neck pull back under the front rim, the legs draw in under the shell and the shell drops onto
 * its plastron (–0.7 s); a hold; the head peeks out a little (–3.6 s), looks one way, then the other (–5.4 s), and
 * everything comes back out (–6.4 s).
 */
export function hidePose(t: number, headYaw = 0, a: TortugaAmount = TORTUGA_AMOUNT): TortugaPose {
  const u = (t * a.rate) % HIDE
  const tucked = keyed(
    [
      [0, 0],
      [0.7, 1],
      [5.6, 1],
      [6.4, 0],
    ],
    u,
  )
  // the head: all the way in, then a peek (a little out), then out
  const inHead = keyed(
    [
      [0, 0],
      [0.55, 1],
      [3.0, 1],
      [3.6, HIDE_PEEK],
      [5.5, HIDE_PEEK],
      [6.3, 0],
    ],
    u,
  )
  const look = keyed(
    [
      [3.7, 0],
      [4.0, 0.45],
      [4.5, 0.45],
      [4.85, -0.45],
      [5.3, -0.45],
      [5.5, 0],
    ],
    u,
  )
  return {
    ...FROZEN,
    bob: -a.shell * (PLASTRON - 0.004) * tucked,
    reach: -a.head * 0.62 * inHead,
    neck: -a.head * 0.03 * inHead,
    nod: -a.head * 0.1 * inHead,
    headScale: 1 - 0.38 * a.head * inHead,
    headYaw: headYaw * (1 - inHead) + a.head * look,
    tailSwing: 0,
    // the tail curls up and in under the back rim
    tailLift: a.tail * 0.45 * tucked,
    tuck: a.legs * tucked,
    // the legs fold in under the shell: the fore feet back and in, the hind feet forward and in
    hip: [-a.legs * 0.35 * tucked, -a.legs * 0.35 * tucked, 0, 0],
    out: [-a.legs * FORE_FOLD * tucked, -a.legs * FORE_FOLD * tucked, -a.legs * HIND_FOLD * tucked, -a.legs * HIND_FOLD * tucked],
    blink: u < 0.6 ? smooth(0, 0.2, u) * (1 - smooth(0.4, 0.6, u)) : 0,
  }
}

const NECK_DIR = norm(sub(POLL, NECK_PIVOT))
/** the neck slides back into the shell along this (level): pulling back along its own slope would drop the head (and
 * push the neck's underside out under the plastron) */
const NECK_BACK: V3 = [1, 0, 0]

/** how far a tucked shoulder (fore) or hip (hind) draws in under the shell (the z per side) */
const TUCK_IN: [V3, V3] = [
  [-0.12, 0.17, -0.11],
  [0.06, 0.19, -0.09],
]
/** how small a tucked leg gets (its bones' scale): all but gone inside the body, so no crumpled stub shows under the rim */
const TUCK_SCALE = [0.32, 0.22] as [number, number]

/** Sets the rig's bones (in BONES order, pivots from bonePivots) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: TortugaPose) {
  const [root, neck, head, jaw, tail] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  root.position.y = pose.bob
  root.rotation.set(pose.roll, 0, pose.pitch)
  const dir = pose.reach >= 0 ? NECK_DIR : NECK_BACK
  neck.position.set(NECK_PIVOT[0] + dir[0] * pose.reach, NECK_PIVOT[1] + dir[1] * pose.reach, NECK_PIVOT[2])
  neck.rotation.set(0, -pose.headYaw * 0.4, pose.neck, 'YZX')
  head.rotation.set(0, -pose.headYaw * 0.6, pose.nod, 'YZX')
  head.scale.setScalar(pose.headScale)
  // − about z drops the lower beak
  jaw.rotation.set(0, 0, -pose.jaw)
  // the tail points back: − about z lifts it, about y swings it
  tail.rotation.set(0, pose.tailSwing, -pose.tailLift)
  // tucked, the tail draws in under the back rim
  tail.scale.setScalar(1 - 0.95 * pose.tuck)
  for (let i = 0; i < 4; i++) {
    const side = i === 0 || i === 2 ? 1 : -1
    const up = bones[5 + i]!
    // − about x swings a left (+z) leg's foot outward
    up.rotation.set(-pose.out[i]! * side, 0, pose.hip[i]!, 'XZY')
    const s = 1 - (1 - TUCK_SCALE[i < 2 ? 0 : 1]) * pose.tuck
    up.scale.set(s, s, s)
    // tucked, the shoulder or hip itself draws up and in under the shell
    const rest = legPts(LEGS[i]!)[0]!
    const inward = TUCK_IN[i < 2 ? 0 : 1]
    up.position.set(rest[0] + inward[0] * pose.tuck, rest[1] + inward[1] * pose.tuck, rest[2] + inward[2] * side * pose.tuck)
    // the fore legs' forearms lift forward, the hind legs' shins fold back
    bones[9 + i]!.rotation.set(0, 0, i < 2 ? pose.knee[i]! : -pose.knee[i]!)
  }
}
