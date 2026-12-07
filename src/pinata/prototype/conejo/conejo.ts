// PROTOTYPE — el conejo, the piñata bunny, built procedurally once, crouched on its haunches, then posed by bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a plump egg of a body, high and round at the rump and
//             lower at the chest, big round haunches on its sides, long hind feet flat on the ground, short front legs
//             with round paws, a big round head with chubby cheeks, two whisker pads and a small chin, two tall cupped
//             ears (the right tip flops) and a round pom-pom tail, all blended with smooth-min. Eye sockets, the mouth
//             (a short philtrum under the nose splitting into two small curves under the whisker pads, the bunny's
//             "ω", with a thin ink line along it) and the pocket under the nose piece are carved into it; the mouth
//             opens along the ω's lower edge on a jaw bone (see lipAttribute).
//             Conejo space: +x forward (the nose), +y up (the ground is y = 0), +z the bunny's left.
//             The mesher's even grid is then thinned (../paper/simplify.ts), with the mouth's ink pinned.
//   nose    — a separately meshed pink nose pad (a rounded triangle, point down, nostrils sculpted into it), riding the
//             head; the body is cut back under it.
//   regions — a 3D grid of band regions painted per part (sky-blue coat, cream muzzle, bib, belly, socks and tail, pink
//             inner ears, deep blue ear tips, a striped collar and cuffs); ../paper/tileMaterial.ts lays paper tiles
//             over it, one region per tile, so band edges step like cut paper.
//   skin    — body vertices are weighted to 12 bones (root, head, both ears, tail, both haunches, both hind feet, both
//             front legs, the jaw) by how near they are to each group of parts, so joints bend smoothly; the jaw takes
//             the head's share under the ω.
//   flaps   — tile-sized paper sheets at the silhouette only (../paper/flaps.ts outline mode), plus fixed paper cards:
//             the pom-pom tail's fluff.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps, seeded } from '../paper/flaps'
import { addLods, LODS } from '../paper/lods'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, hypot3, smin, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (the conejo is built in fox units, sitting on y = 0). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell: half the usual, so thin rims (the ear cups' edges) and the muzzle's round lobes resolve */
export const VOX = 0.01
/** Mesher cell size. */
const MESH_H = 0.01
/** The body's simplification (see the burro's MESH_SIMPLIFY): the surface moves at most 0.006 (0.002 kept 35.5k triangles,
 * twice the other animals'; at 0.006 it's 20.3k, and side by side the face, the ω mouth and the open lips look the same),
 * the normals still weigh 8. The mouth's pinned vertices are few (a few hundred), so the error is what sets the count. */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.006, weights: { normal: 8, planeBias: 4 } }
/** Vertices this close to an ink feature keep the fine mesh's spacing. */
const INK_KEEP = 0.03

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

// ── shape ───────────────────────────────────────────────────────────────────
/** the body: an egg, rump (big, high) → chest (smaller, lower), sitting low over its feet; the middle is lower than
 * both, a dip at the nape behind the head (so the collar rings the neck's base without a steep slant) */
const RUMP_C: V3 = [-0.155, 0.36, 0]
const RUMP_R: V3 = [0.22, 0.27, 0.19]
const CHEST_C: V3 = [0.12, 0.34, 0]
const CHEST_R: V3 = [0.17, 0.2, 0.155]
/** the middle between them: narrower than the haunches, so they stand proud */
const MID_C: V3 = [0.0, 0.32, 0]
const MID_R: V3 = [0.2, 0.2, 0.165]
/** the haunches: round thighs on the rump's lower sides, over the hind feet, standing well proud of the rump and
 * clearly smaller than the body from the side (the rump shows round above and behind them, the belly in front), with a
 * small blend, so a crease rings them */
const HAUNCH_C: V3 = [-0.1, 0.215, 0.165]
const HAUNCH_R: V3 = [0.16, 0.152, 0.1]
const HAUNCH_K = 0.018
/** a soft groove round the haunch's front, top and back (where it meets the body), and the baked shadow in it: the
 * thigh reads as a raised disc from the side */
const CREASE = { r: 0.004, k: 0.024, y: 0.12, shade: 0.42, spread: 0.04, lit: 0.06 }
/** the short neck, from the top of the chest up into the back of the head */
const NECK_PTS: V3[] = [
  [0.12, 0.45, 0],
  [0.19, 0.58, 0],
]
const NECK_R = [0.16, 0.14]

/** The head's frame: its centre (the cranium) and pitch (+ = nose up). */
export const HEAD_C: V3 = [0.255, 0.69, 0]
const HEAD_PITCH = -0.12
/** the whole head is drawn this much bigger than its head-local numbers */
const HEAD_K = 1.14
const HC = Math.cos(HEAD_PITCH)
const HS = Math.sin(HEAD_PITCH)
/** head-local (x forward, y up, z left) → conejo space */
const hdir = (l: V3): V3 => [l[0] * HC - l[1] * HS, l[0] * HS + l[1] * HC, l[2]]
const hat = (l: V3): V3 => add(HEAD_C, hdir(l), HEAD_K)
const hr = (r: V3): V3 => mul(r, HEAD_K)
/** conejo space → head-local */
const hlocal = (p: V3): V3 => {
  const q = mul(sub(p, HEAD_C), 1 / HEAD_K)
  return [q[0] * HC + q[1] * HS, -q[0] * HS + q[1] * HC, q[2]]
}
const HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
/** the whisker pads (head-local, z per side) and the nose dome between their tops */
const PAD_C: V3 = [0.205, -0.082, 0.056]
const PAD_R: V3 = [0.06, 0.05, 0.05]
/** the pads barely blend with each other, so a cleft stays between the two lobes */
const PAD_K = 0.018
/** the small round chin under the pads */
const CHIN_C: V3 = [0.15, -0.135, 0]
const CHIN_R: V3 = [0.045, 0.032, 0.042]
const NOSE_DOME_C: V3 = [0.205, -0.035, 0]
const NOSE_DOME_R: V3 = [0.04, 0.035, 0.045]

/** the hind feet: long, low, flat eggs along the ground, heel under the haunch, a long toe sticking out well in front
 * of it (left at +z), a flat sole */
const FOOT = { c: [0.005, 0.038, 0.195] as V3, r: [0.205, 0.04, 0.068] as V3, heel: [-0.17, 0.06, 0.185] as V3 }
/** the front legs: shoulder → wrist, and the round paw on the ground */
const ARM = { top: [0.17, 0.3, 0.075] as V3, wrist: [0.27, 0.08, 0.078] as V3, r: [0.062, 0.046] as [number, number] }
const PAW_C: V3 = [0.292, 0.042, 0.078]
const PAW_R: V3 = [0.06, 0.042, 0.05]
/** legs unioned with each other with only this blend (then blended onto the body), so no web grows between them */
const LEG_UNION_K = 0.008

/** the ears: tall, rounded paddles, widest a little under halfway, with a soft rounded tip */
const EAR_LEN = 0.72
const EAR_R: [number, number][] = [
  [0, 0.05],
  [0.1, 0.058],
  [0.42, 0.096],
  [0.68, 0.09],
  [0.85, 0.074],
  [0.95, 0.054],
  [1, 0.036],
]
/** front-to-back thickness as a fraction of the width: a paddle with real volume */
const EAR_FLAT = 0.8
/** per ear [left, right]: the root's place along the skull (head-local x) and how far the ear leans back, so the two
 * stand apart front to back and both show in profile (the left one up and forward, the right one leaning back) */
const EAR_ROOT_X: [number, number] = [-0.026, -0.036]
const EAR_LEAN: [number, number] = [0.02, 0.36]
/** the two ears are unioned with each other (no web between their roots), then blended into the skull this wide */
const EAR_ROOT_K = 0.07
/** the front face's cup (see the burro's EAR_CUP) */
const EAR_CUP = { r: 0.74, depth: 0.74 }
/** the paddle's edges curl forward this much (× lateral², see paddle): a raised rim round the hollow */
const EAR_CURL = 2.6
const EAR_CUP_SHADE = { dark: 0.3, depth: 0.045 }
/** the pink lining: in front of the paddle's middle (less `back` × its radius: the hollow's floor lies near it), within
 * `w` × the radius of its centre line sideways, from `from` along the ear to `gap` short of the deep blue tip */
const EAR_PINK = { w: 0.6, back: 0.1, from: 0.07, gap: 0.07 }
/** where the deep blue tip starts (along the ear) */
const EAR_TIP = 0.82
/** how far the cupped face turns outward from straight ahead (rad) */
const EAR_FACE = 0.05
/** how much each ear's top bends sideways and down, [left, right]: the right one flops */
const EAR_FLOP: [number, number] = [0.05, 0.52]

/** the pom-pom tail, high on the rump's back */
export const TAIL_ROOT: V3 = [-0.3, 0.54, 0]
const TAIL_C: V3 = [-0.365, 0.55, 0]
const TAIL_R: V3 = [0.085, 0.085, 0.085]

/** bone pivots */
export const NECK_PIVOT: V3 = [0.15, 0.53, 0]
const ROOT_PIVOT: V3 = [0, 0.3, 0]

const earCupEnv = (u: number) => smooth(0.04, 0.3, u) * (1 - smooth(0.72, 0.95, u))

interface Ear {
  part: Part
  solid: Part
  cup: Part
  base: V3
  dir: V3
}

/**
 * A round cone chain flattened front to back (along `fv`) to EAR_FLAT of its thickness, its edges curled forward by
 * EAR_CURL × (sideways offset)² (see sdf's squashed): the offset is measured from the chain's own centre line at that
 * height (up `d`), so a top that swings sideways curls round its own middle, not the root's; the curl fades out over the
 * top third (past the cup, where a flopped tip runs sideways and "height" stops meaning anything).
 */
function paddle(part: Part, pts: V3[], fv: V3, lat: V3, d: V3): Part {
  const base = pts[0]!
  const hs = pts.map((q) => dot(sub(q, base), d))
  const drift = (h: number) => {
    for (let i = 1; i < pts.length; i++)
      if (h <= hs[i]! || i === pts.length - 1) {
        const k = Math.min(1, Math.max(0, (h - hs[i - 1]!) / (hs[i]! - hs[i - 1]! || 1)))
        return dot(sub(pts[i - 1]!, base), lat) * (1 - k) + dot(sub(pts[i]!, base), lat) * k
      }
    return 0
  }
  const map = (x: number, y: number, z: number): V3 => {
    const o: V3 = [x - base[0], y - base[1], z - base[2]]
    const h = dot(o, d)
    const w = dot(o, lat) - drift(h)
    const th = dot(o, fv)
    const curl = EAR_CURL * (1 - smooth(hs[5]!, hs[8]!, h))
    const s = (th - curl * w * w) / EAR_FLAT - th
    return [x + fv[0] * s, y + fv[1] * s, z + fv[2] * s]
  }
  return {
    ...part,
    // scaled back by the flattening: a lower bound on the true distance, exact at the surface
    dist: (x, y, z) => part.dist(...map(x, y, z)) * EAR_FLAT,
    info: (x, y, z, out) => part.info(...map(x, y, z), out),
  }
}

/** One ear: a round cone chain (bent sideways at the top by its flop), flattened front to back, face cupped. */
function earPart(side: 1 | -1): Ear {
  // rooted on the top of the skull, a little apart, rising straight up and a touch back and out
  const i = side === 1 ? 0 : 1
  const base = hat([EAR_ROOT_X[i], 0.14, 0.08 * side])
  const d = norm([-EAR_LEAN[i], 1, 0.2 * side])
  const fv = norm(tangent(norm([Math.cos(EAR_FACE), 0, Math.sin(EAR_FACE) * side]), d))
  let lat = norm(cross(d, fv))
  if (lat[2] * side < 0) lat = mul(lat, -1)
  const bend = norm(tangent(add(lat, [0, -0.5, 0]), fv))
  const flop = EAR_FLOP[i]
  const n = 10
  const pts: V3[] = [base]
  const radii = [lerpTable(EAR_R, 0)]
  let q = base
  for (let s = 1; s <= n; s++) {
    const u = s / n
    const a = flop * smooth(0.4, 1, u)
    q = add(q, norm(add(mul(d, 1 - a), bend, a)), EAR_LEN / n)
    pts.push(q)
    radii.push(lerpTable(EAR_R, u))
  }
  // flattened front to back, the edges curled forward: a raised rim round the cupped face
  const solid = paddle(tube(side === 1 ? 'earL' : 'earR', pts, radii, 0.04, fv), pts, fv, lat, d)
  const cupR = radii.map((R) => R * EAR_CUP.r)
  const cupPts = pts.map((p, s): V3 => add(p, fv, radii[s]! * EAR_FLAT + cupR[s]! - radii[s]! * EAR_CUP.depth * earCupEnv(s / n)))
  const cup = tube('cup', cupPts, cupR, 0)
  return { part: { ...solid, dist: (x, y, z) => -smin(-solid.dist(x, y, z), cup.dist(x, y, z), 0.005) }, solid, cup, base, dir: d }
}

export const EARS = [earPart(1), earPart(-1)] as const

const mirror = (p: V3, side: number): V3 => [p[0], p[1], p[2] * side]

/** the two whisker pads and the small chin under them (also what the cream muzzle is painted round) */
const PADS = [1, -1].map((side) => ellipsoid('pad', hat(mirror(PAD_C, side)), hr(PAD_R), 0, HEAD_AXES))
const CHIN = ellipsoid('chin', hat(CHIN_C), hr(CHIN_R), 0.04, HEAD_AXES)

/** a flat-soled part: cut on the ground, its edge just rounded */
const soled = (q: Part): Part => ({ ...q, dist: (x, y, z) => -smin(-q.dist(x, y, z), y, 0.012) })

/** The four legs, unioned with each other (hardly blended) into one part per leg name, then blended onto the body. */
/** two shallow grooves over each hind foot's toe (across, from the foot's middle line): three toe lobes from the front */
const TOE_GROOVE = { at: [-0.023, 0.023], from: -0.075, to: 0.012, r: 0.0085, k: 0.008 }

/** A hind foot: a flat-soled egg along the ground, splayed a little outward, two grooves over its toe. */
function footPart(side: 1 | -1): Part {
  const axis = norm([1, 0, 0.1 * side])
  const across = norm([-0.1 * side, 0, 1])
  const c = mirror(FOOT.c, side)
  const foot = soled(ellipsoid(`foot${side === 1 ? 'L' : 'R'}`, c, FOOT.r, 0, [axis, [0, 1, 0], across]))
  const tip = add(c, axis, FOOT.r[0])
  const grooves = TOE_GROOVE.at.map((o) =>
    tube('toeGroove', [add(add(add(tip, axis, TOE_GROOVE.from), across, o), [0, 1, 0], FOOT.r[1] * 0.95), add(add(tip, axis, TOE_GROOVE.to), across, o)], [TOE_GROOVE.r, TOE_GROOVE.r], 0),
  )
  return {
    ...foot,
    dist: (x, y, z) => {
      let d = foot.dist(x, y, z)
      for (const g of grooves) d = -smin(-d, g.dist(x, y, z), TOE_GROOVE.k)
      return d
    },
  }
}

function legParts(): Part[] {
  const out: Part[] = []
  for (const side of [1, -1] as const) {
    const s = side === 1 ? 'L' : 'R'
    out.push(footPart(side))
    out.push(tube(`arm${s}`, [mirror(ARM.top, side), mirror(ARM.wrist, side)], ARM.r, 0))
    out.push(soled(ellipsoid(`paw${s}`, mirror(PAW_C, side), PAW_R, 0.03)))
  }
  return out
}

function bodyParts(): Part[] {
  const parts: Part[] = []
  parts.push(ellipsoid('torso', MID_C, MID_R, 0))
  parts.push(ellipsoid('rump', RUMP_C, RUMP_R, 0.1))
  parts.push(ellipsoid('chest', CHEST_C, CHEST_R, 0.1))
  parts.push(tube('neck', NECK_PTS, NECK_R, 0.1))
  // a big round head, a little wider than tall
  parts.push(ellipsoid('cranium', HEAD_C, hr([0.185, 0.175, 0.195]), 0.12, HEAD_AXES))
  // chubby cheeks low on the sides of the face, below and behind the eyes
  for (const side of [1, -1]) parts.push(ellipsoid('cheek', hat([0.07, -0.09, 0.104 * side]), hr([0.115, 0.1, 0.104]), 0.08, HEAD_AXES))
  // the nose bridge, from the brow down to the nose, narrower than the face
  parts.push(ellipsoid('bridge', hat([0.12, -0.02, 0]), hr([0.1, 0.07, 0.075]), 0.08, HEAD_AXES))
  // the chin first, then the two whisker pads over it (hardly blended with each other: two lobes)
  parts.push(CHIN)
  const [pL, pR] = PADS as [Part, Part]
  parts.push({ ...pL, k: 0.03, bc: hat([PAD_C[0], PAD_C[1], 0]), br: 0.14, dist: (x, y, z) => smin(pL.dist(x, y, z), pR.dist(x, y, z), PAD_K) })
  parts.push(ellipsoid('noseDome', hat(NOSE_DOME_C), hr(NOSE_DOME_R), 0.03, HEAD_AXES))
  // the ears: hard-unioned with each other, then blended wide into the top of the skull
  const [eL, eR] = EARS
  parts.push({
    ...eL.part,
    name: 'ears',
    k: EAR_ROOT_K,
    bc: [HEAD_C[0], HEAD_C[1] + 0.35, 0],
    br: 0.6,
    dist: (x, y, z) => Math.min(eL.part.dist(x, y, z), eR.part.dist(x, y, z)),
    info: (x, y, z, out) => (eL.part.dist(x, y, z) < eR.part.dist(x, y, z) ? eL : eR).part.info(x, y, z, out),
  })
  // the round haunches last, so their small blend leaves a crease all round them
  for (const side of [1, -1]) parts.push(ellipsoid(side === 1 ? 'haunchL' : 'haunchR', mirror(HAUNCH_C, side), HAUNCH_R, HAUNCH_K))
  parts.push(ellipsoid('tail', TAIL_C, TAIL_R, 0.04))
  // the legs: one part that is their hard union, blended onto the body
  const legs = legParts()
  const legUnion: Part = {
    name: 'legs',
    k: 0.05,
    bc: [0, 0.15, 0],
    br: 0.5,
    dist: (x, y, z) => {
      let d = 1e9
      for (const l of legs) d = smin(d, l.dist(x, y, z), LEG_UNION_K)
      return d
    },
    info: (x, y, z, out) => nearestOf(legs, [x, y, z]).info(x, y, z, out),
  }
  parts.push(legUnion)
  return parts
}

const nearestOf = (list: Part[], p: V3) => {
  let best = list[0]!
  let bd = Infinity
  for (const q of list) {
    const d = q.dist(...p)
    if (d < bd) {
      bd = d
      best = q
    }
  }
  return best
}

/** How near a point is to the crease round a haunch (where the haunch's surface meets the body's): about the distance
 * to that curve, all round the thigh but its bottom (Infinity there). `rest` is the body field without haunches. */
function creaseDist(rest: number, haunch: number, y: number) {
  if (y < CREASE.y) return Infinity
  const fade = smooth(CREASE.y, CREASE.y + 0.05, y)
  return Math.hypot(rest, haunch) + (1 - fade) * 0.03
}

/** The body's field: every part blended in order, the haunches last with a crease carved along their upper front edge. */
function bodyField(parts: Part[]) {
  const haunches = parts.filter((q) => q.name.startsWith('haunch'))
  const rest = fieldOf(parts.filter((q) => !haunches.includes(q)))
  const crease = (x: number, y: number, z: number) => {
    const r = rest(x, y, z)
    let c = Infinity
    for (const h of haunches) if (Math.abs(z - h.bc[2]) < 0.3) c = Math.min(c, creaseDist(r, h.dist(x, y, z), y))
    return c
  }
  const field: Field = (x, y, z) => {
    const r = rest(x, y, z)
    let d = r
    let c = Infinity
    for (const h of haunches) {
      if (Math.hypot(x - h.bc[0], y - h.bc[1], z - h.bc[2]) - h.br > d + h.k + 0.05) continue
      const hd = h.dist(x, y, z)
      d = smin(d, hd, h.k)
      c = Math.min(c, creaseDist(r, hd, y))
    }
    return c < 0.1 ? -smin(-d, c - CREASE.r, CREASE.k) : d
  }
  return { field, crease }
}

/** The parts as painted and skinned: the legs' union split back into each leg. */
const LEGS = legParts()
const expand = (parts: Part[]) => parts.flatMap((q) => (q.name === 'legs' ? LEGS : q.name === 'ears' ? EARS.map((e) => e.part) : [q]))

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['sky', 'deep', 'cream', 'pink', 'hotpink', 'yellow', 'orange'] as const
export type Region = (typeof REGIONS)[number]
export const PALETTE: Record<Region, Rgb> = {
  // a soft sky blue, and a deeper blue for the ear tips
  sky: [0x8e, 0xcc, 0xf0],
  deep: [0x4a, 0x86, 0xd8],
  cream: [0xfb, 0xf1, 0xde],
  pink: [0xf6, 0x9e, 0xc4],
  hotpink: [0xee, 0x2a, 0x8a],
  yellow: [0xfb, 0xcc, 0x1e],
  orange: [0xfa, 0x84, 0x1c],
}
/** regions without paper: none (the nose is its own piece, the mouth is ink) */
export const BARE_REGIONS: Region[] = []
export const CONEJO_PAPER = (tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTE[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})
/** the stripe colours (the collar's and the cuffs'): no fringe on them */
const STRIPES: Region[] = ['hotpink', 'yellow', 'orange']

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** the collar: bands across this direction (up the neck), from `from`, each `band` wide, no further back than `back`:
 * a narrow ring round the neck's base, from the nape (the dip behind the head) down to the top of the chest, all three
 * stripes on the chest's forward face below the chin (so they show from the front) */
const COLLAR = { dir: norm([0.496, 0.868, 0]), from: 0.472, band: 0.026, back: -0.06 }
/** its stripes, bottom up */
const COLLAR_STRIPES: Region[] = ['hotpink', 'yellow', 'orange']
/** the cream bib down the chest's front, seen from the front (y, z): an oval centred at `y`, `ry` tall and `rz` wide,
 * narrowing toward its top (by `taper`) into the collar; only on the chest's front (x > `x`) */
const BIB = { y: 0.28, ry: 0.2, rz: 0.09, taper: 0.45, x: 0.17 }
const bibFront = (y: number, z: number) => {
  const rz = BIB.rz * (1 - BIB.taper * smooth(BIB.y, BIB.y + BIB.ry, y))
  return ((y - BIB.y) / BIB.ry) ** 2 + (z / rz) ** 2
}
/** the belly underneath, between the legs, out of sight from the side: an ellipsoid (centre, radii) */
const BELLY = { c: [0.08, 0.0, 0] as V3, r: [0.16, 0.1, 0.1] as V3 }
const inside = (p: V3, e: { c: V3; r: V3 }, jit: number) =>
  ((p[0] - e.c[0]) / e.r[0]) ** 2 + ((p[1] - e.c[1]) / e.r[1]) ** 2 + ((p[2] - e.c[2]) / e.r[2]) ** 2 + jit * 2 < 1
/** the socks: the front paws' cream tops end on a tile row's edge, then a hot pink cuff row */
const SOCK = { paw: 0.125, cuff: 0.15 }
/** the hind feet: blue fur on top, cream only on the sole (below `sole`, out of sight from the side: side tiles look
 * their colour up at a row's middle, y 0.0125) and on the toes (forward of `toe` along the foot, a whole tile column's
 * edge from the side). No cuff: seen from the side a ring round a flat foot is a stepped upright band */
const FOOT_SOCK = { sole: 0.009, toe: FOOT.c[0] + FOOT.r[0] - 0.068 }

/** the cream muzzle patch, drawn as seen from the front (conejo y, z, see muzzleFront) on the face's front (head-local
 * x > `x`): a round lobe on each whisker pad, a round fill between them under the nose's point and a round chin; and the
 * throat under the jaw (head-local: behind x, below y, within w either side), out of sight from the front. In conejo
 * space, not the head's: the face's tiles lie on the x plane in rows TILE_H tall from y = 0, each coloured by the region
 * at its row's middle, so the mask is laid out on those rows: the lobes' tops take one short row either side of the
 * nose (two tiles, not a flat-topped band, no lone tile), the fill and lobes the next rows full across, the chin two
 * narrower rows under them */
const MUZZLE = { x: 0.1, y: hat(PAD_C)[1] + 0.006, ry: 0.045, rz: 0.05, across: 0.058, fill: [-0.015, 0.04], chin: [-0.06, 0.04] }
const THROAT = { x: 0.1, y: -0.15, w: 0.065 }
/** the cream patch seen from the front (conejo y, z): < 0 inside */
const muzzleFront = (p: V3) =>
  Math.min(
    (Math.hypot((p[1] - MUZZLE.y) / MUZZLE.ry, (Math.abs(p[2]) - MUZZLE.across) / MUZZLE.rz) - 1) * MUZZLE.ry,
    Math.hypot(p[1] - MUZZLE.y - MUZZLE.fill[0]!, p[2]) - MUZZLE.fill[1]!,
    Math.hypot(p[1] - MUZZLE.y - MUZZLE.chin[0]!, p[2]) - MUZZLE.chin[1]!,
  )

// ── paper planes ────────────────────────────────────────────────────────────
/**
 * Which plane each vertex lays its tiles on (tileMaterial's planeBias): the plane the UNCARVED surface faces most, after
 * these preferences, is then held by PLANE_HOLD, beyond the tiles' own jitter, so two planes never mix along a seam
 * (torn and sliver tiles): each seam is one clean line, placed where these preferences put it.
 * - the head's front (in front of the ear roots) prefers the forward plane by FACE_FWD: the forehead is one field of
 *   rows running straight across, up to about 65° up (the seam onto the crown's up-facing tiles runs over the top, just
 *   in front of the ears) and round to behind the eyes;
 * - the cream muzzle and a little round it, the forward plane by MUZZLE_FWD (its tops ≈65° up and its underside too);
 * - the ears, the forward plane by EAR_FWD (no seam folds across the cup);
 * - the haunches and a little round them, the side plane by HAUNCH_SIDE (no seam crosses the thigh or its crease).
 * Held only on the head, the ears, the haunches and the hind feet; elsewhere the tiles' jitter steps the seams.
 */
const FACE_FWD = 0.42
const MUZZLE_FWD = 0.9
const EAR_FWD = 0.3
const HAUNCH_SIDE = 0.4
const PLANE_HOLD = 0.3

/** How far a point is inside a haunch's ellipsoid, as a fraction of its radii (1 = on it). */
const haunchK = (p: V3) =>
  Math.hypot((p[0] - HAUNCH_C[0]) / HAUNCH_R[0], (p[1] - HAUNCH_C[1]) / HAUNCH_R[1], (Math.abs(p[2]) - HAUNCH_C[2]) / HAUNCH_R[2])

/** The plane preferences at a vertex (x, y, z), from its uncarved normal `g` and bone weights `w`. */
function planeBias(p: V3, g: V3, w: Float64Array): V3 {
  const l = hlocal(p)
  const head = w[HEAD_BONE]!
  const ears = w[2]! + w[3]!
  const haunch = (1 - smooth(1.05, 1.35, haunchK(p))) * (1 - w[HEAD_BONE]! - ears)
  const muzzle = head * smooth(MUZZLE.x - 0.04, MUZZLE.x, l[0]) * (1 - smooth(0, 0.025, muzzleFront(p)))
  const pref: V3 = [FACE_FWD * head * smooth(-0.05, 0.03, l[0]) + MUZZLE_FWD * muzzle + EAR_FWD * ears, 0, HAUNCH_SIDE * haunch]
  const held = Math.min(1, head + ears + haunch + w[7]! + w[8]!)
  const sc = [Math.abs(g[0]) + pref[0], Math.abs(g[1]) + pref[1], Math.abs(g[2]) + pref[2]]
  const top = sc[0]! >= sc[1]! && sc[0]! >= sc[2]! ? 0 : sc[1]! >= sc[2]! ? 1 : 2
  pref[top] += PLANE_HOLD * held
  return pref
}

const HEAD_PARTS = new Set(['cranium', 'cheek', 'bridge', 'pad', 'noseDome', 'chin'])

/** Band layout. `jit` is ±half a tile (model units) per region cell, so every boundary steps. */
function regionOf(name: string, info: PartInfo, jit: number, p: V3): Region {
  const [x, y] = p
  if (name.startsWith('paw') || name.startsWith('arm')) {
    // whole tile rows, no jitter: clean rings
    if (y < SOCK.paw) return 'cream'
    if (y < SOCK.cuff) return 'hotpink'
    return name.startsWith('paw') ? 'cream' : 'sky'
  }
  if (name.startsWith('foot')) return y < FOOT_SOCK.sole || x > FOOT_SOCK.toe ? 'cream' : 'sky'
  // the pom-pom's ball only (not the rump round its root)
  if (name === 'tail') return len(sub(p, TAIL_C)) < TAIL_R[0] + 0.012 ? 'cream' : 'sky'
  if (name === 'earL' || name === 'earR') {
    // no jitter: a clean tip, no flecks
    if (info.t > EAR_TIP) return 'deep'
    // pink in the cup: in front of the paddle's middle and within EAR_PINK.w of its centre line sideways (by the
    // paddle's own frame: its angle round the axis, 0 = the cup, and distance from it), so a blue rim rings it. Not by
    // depth: the tiles look their region up at the tile's centre lifted onto the fragment's tangent plane, which over
    // the curled rim lands in front of or behind the surface, and a depth test there tore the pink's edge into shards
    const R = lerpTable(EAR_R, info.t)
    const lateral = Math.abs(Math.sin(info.a)) * info.r
    const front = info.r * Math.cos(info.a)
    if (info.t > EAR_PINK.from && info.t < EAR_TIP - EAR_PINK.gap && front > -EAR_PINK.back * R && lateral < R * EAR_PINK.w) return 'pink'
    return 'sky'
  }
  // the collar: three bands round the neck's base, slanting down to the chest (under the jaw too, so the ring closes)
  // (no jitter: a clean ring, each stripe whole tile rows)
  const s = dot(p, COLLAR.dir)
  const collar = x > COLLAR.back && y > 0.3 && s > COLLAR.from && s < COLLAR.from + COLLAR_STRIPES.length * COLLAR.band
  if (HEAD_PARTS.has(name)) {
    const hl = hlocal(p)
    if (collar && (hl[1] < -0.13 || hl[0] < 0.02)) return COLLAR_STRIPES[Math.floor((s - COLLAR.from) / COLLAR.band)]!
    // the muzzle: round lobes over the whisker pads and a small round chin (no jitter: the tiles' own steps round it)
    const l = hl
    // (on the pads, a little further back: their outer sides, seen from three-quarter)
    if (l[0] > MUZZLE.x - (name === 'pad' ? 0.05 : 0) && muzzleFront(p) < 0) return 'cream'
    // and the throat under the jaw, running down into the bib
    return l[0] < THROAT.x && l[1] + jit * 0.3 < THROAT.y && Math.abs(l[2]) < THROAT.w ? 'cream' : 'sky'
  }
  if (collar) return COLLAR_STRIPES[Math.floor((s - COLLAR.from) / COLLAR.band)]!
  if (name === 'torso' || name === 'chest' || name === 'rump' || name === 'neck') {
    if ((x > BIB.x && bibFront(y, p[2]) + jit * 0.5 < 1) || inside(p, BELLY, jit)) return 'cream'
  }
  return 'sky'
}

/** how far from its nearest part a region cell is still painted */
const PAINT_REACH = 0.07

const PAINT_BLOCK_CELLS = 8

function partsNearBlocks(parts: Part[], min: V3, dims: V3): Part[][] {
  const side = PAINT_BLOCK_CELLS * VOX
  const [bi, bj, bk] = dims.map((n) => Math.ceil(n / PAINT_BLOCK_CELLS))
  const near: Part[][] = Array.from({ length: bi! * bj! * bk! }, () => [])
  for (let c = 0; c < bk!; c++)
    for (let b = 0; b < bj!; b++)
      for (let a = 0; a < bi!; a++) {
        const lo = [min[0] + a * side, min[1] + b * side, min[2] + c * side]
        const list = near[a + bi! * (b + bj! * c)]!
        for (const q of parts) {
          let gap2 = 0
          for (let m = 0; m < 3; m++) {
            const e = Math.max(lo[m]! - q.bc[m]!, q.bc[m]! - (lo[m]! + side), 0)
            gap2 += e * e
          }
          const reach = PAINT_REACH + q.br + 1e-6
          if (gap2 <= reach * reach) list.push(q)
        }
      }
  return near
}

function paint(parts: Part[], min: V3, dims: V3): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  const [bi, bj] = dims.map((n) => Math.ceil(n / PAINT_BLOCK_CELLS))
  const near = partsNearBlocks(parts, min, dims)
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const cand = near[Math.floor(i / PAINT_BLOCK_CELLS) + bi! * (Math.floor(j / PAINT_BLOCK_CELLS) + bj! * Math.floor(k / PAINT_BLOCK_CELLS))]!
        if (cand.length === 0) continue
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        // (a fixed reach, not a few cells: wide blends (the neck) put the surface well outside every part)
        let best = PAINT_REACH
        let part: Part | null = null
        for (const q of cand) {
          if (hypot3(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > best) continue
          const d = q.dist(...p)
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part) continue
        part.info(...p, info)
        const jit = (hash(i, j, k, 1) - 0.5) * TILE_H
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(part.name, info, jit, p))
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

// ── mouth ───────────────────────────────────────────────────────────────────
/**
 * The mouth opens along the ω's lower edge, with nothing cut: the jaw takes whatever of the head lies under that line
 * (the lower halves of the whisker pads and the chin) in a hard step, so opening it stretches the one row of triangles
 * across the line, and that row is inked flat dark while it's open (the `lip` attribute, see LIP). Shut, the face is
 * exactly the carved face with its ω. (A slab cut under the pads, over the chin, opened as a second mouth under the
 * shut ω; cut along the ω instead, the muzzle's few mesher cells tore its lips into shards and stepped rims.)
 * The mouth's region: an ellipse in head-local (x, z), centre `x`, radii `ax` back and `az` across (its corners, a
 * little past the ω's lobes); the line runs `gap` under the ω's ink (nearer, the jaw took the stroke's lower half and
 * chewing nicked the ω).
 */
const MOUTH = { gap: 0.004, x: 0.3, ax: 0.17, az: 0.056 }
/** the jaw's hinge (head-local): behind the mouth's corners, level with the line, so opened the lower lip drops
 * straight down and back rather than swinging forward */
const JAW_HINGE: V3 = [0.06, -0.08, 0]
/** which way the grass blade it chews hangs out of the mouth (forward, a little down and to its left, so it shows from
 * the front too), in the rest pose; it comes out of the mouth at Conejo.bladeRoot */
export const BLADE_DIR: V3 = norm(hdir([1, -0.12, 0.3]))
/** The mouth's line (head-local y) across the mouth (by head-local |z|): from the face's ω. */
type LipTop = (z: number) => number
/**
 * The ω's lower edge: the lowest point of the mouth's lines (head-local) near each |z|, smoothed (the lobes' cusp in
 * the middle rounded), MOUTH.gap under them; held level past the lobes' ends.
 */
function lipTop(mouth: V3[]): LipTop {
  const pts = mouth.map(hlocal)
  const step = 0.002
  const n = Math.ceil(0.08 / step)
  let ys: number[] = []
  for (let i = 0; i <= n; i++) {
    const z = i * step
    let lo = Infinity
    for (const q of pts) if (Math.abs(Math.abs(q[2]) - z) < 0.006) lo = Math.min(lo, q[1])
    ys.push(lo)
  }
  // past the lobes: level with their last point
  for (let i = 1; i <= n; i++) if (!Number.isFinite(ys[i]!)) ys[i] = ys[i - 1]!
  for (let pass = 0; pass < 3; pass++) ys = ys.map((y, i) => (y + ys[Math.max(0, i - 1)]! + ys[Math.min(n, i + 1)]!) / 3)
  return (z: number) => {
    const f = Math.min(n, Math.abs(z) / step)
    const i = Math.min(n - 1, Math.floor(f))
    return ys[i]! + (ys[i + 1]! - ys[i]!) * (f - i) - MOUTH.gap
  }
}
/** the jaw's share of the head's weight: a step across the mouth's line (half-width `ramp`: the one row of triangles
 * across it stretches), from the hinge forward over `fade`, and only within `width` either side (the pads' outer sides
 * and the cheeks stay on the head: the corners stretch softly) */
const JAW = { ramp: 0.0005, fade: 0.07, width: [0.03, 0.065] as [number, number] }
const jawSide = (l: V3) => smooth(JAW_HINGE[0], JAW_HINGE[0] + JAW.fade, l[0]) * (1 - smooth(JAW.width[0], JAW.width[1], Math.abs(l[2])))
function jawShare(p: V3, top: LipTop) {
  const l = hlocal(p)
  const y = top(l[2])
  return smooth(y + JAW.ramp, y - JAW.ramp, l[1]) * jawSide(l)
}
/**
 * The open mouth's ink: per vertex, 0 on the triangles that cross the mouth's line (they're what stretches open) where
 * the jaw takes at least `side` of the head's weight, else the distance to the line (conejo units, capped at 1); the
 * stage draws it flat dark where it's under a threshold that rises as the jaw opens (lipInk).
 */
const LIP = { side: 0.5, reach: 0.05, snap: 0.0008 }

/** The vertices of the triangles across the mouth's line, with each one's signed distance to it (conejo units). */
function acrossLine(geo: THREE.BufferGeometry, top: LipTop) {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const index = geo.index!.array
  const d = new Float32Array(pos.count)
  const inside = new Uint8Array(pos.count)
  const near = hat([MOUTH.x - MOUTH.ax / 2, top(0), 0])
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    if (len(sub(p, near)) > 0.25) continue
    const l = hlocal(p)
    if (Math.hypot((l[0] - MOUTH.x) / MOUTH.ax, l[2] / MOUTH.az) > 1 || jawSide(l) < LIP.side) continue
    d[i] = (l[1] - top(l[2])) * HEAD_K
    inside[i] = 1
  }
  const across = new Set<number>()
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t]!, index[t + 1]!, index[t + 2]!]
    if (!inside[a] || !inside[b] || !inside[c]) continue
    const lo = Math.min(d[a]!, d[b]!, d[c]!)
    const hi = Math.max(d[a]!, d[b]!, d[c]!)
    if (lo < 0 && hi >= 0) across.add(a).add(b).add(c)
  }
  return { d, inside, across }
}

/**
 * The lips' edges: the mesher leaves the vertices either side of the mouth's line up to a cell off it, stepped, and
 * opened the gape's rims zig-zagged. Each one is slid up or down the face to LIP.snap off the line and back onto the
 * surface `f`, so the lips part along the ω's own smooth curve.
 */
function snapLips(geo: THREE.BufferGeometry, top: LipTop, f: Field) {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const nrm = geo.attributes.normal as THREE.BufferAttribute
  const { d, across } = acrossLine(geo, top)
  const up = hdir([0, 1, 0])
  for (const i of across) {
    let p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const want = d[i]! < 0 ? -LIP.snap : LIP.snap
    for (let it = 0; it < 3; it++) {
      const l = hlocal(p)
      p = add(p, up, want - (l[1] - top(l[2])) * HEAD_K)
      for (let k = 0; k < 3; k++) p = add(p, gradient(f, ...p), -f(...p))
    }
    pos.setXYZ(i, ...p)
    nrm.setXYZ(i, ...norm(gradient(f, ...p)))
  }
}

function lipAttribute(geo: THREE.BufferGeometry, top: LipTop): Float32Array {
  const lip = new Float32Array(geo.attributes.position!.count).fill(1)
  const { d, inside, across } = acrossLine(geo, top)
  for (let i = 0; i < lip.length; i++) if (inside[i]) lip[i] = Math.min(1, Math.abs(d[i]!))
  for (const i of across) lip[i] = 0
  return lip
}

// ── bones ───────────────────────────────────────────────────────────────────
/** root · head · ears · tail · haunches (at the hips) · hind feet (at the heels) · front legs (at the shoulders) · jaw */
export const BONES = ['root', 'head', 'earL', 'earR', 'tail', 'haunchL', 'haunchR', 'footL', 'footR', 'armL', 'armR', 'jaw'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 1, 0, 0, 0, 5, 6, 0, 0, 1]
const HIP: V3 = [-0.1, 0.27, 0.13]
export const BONE_PIVOT: V3[] = [
  ROOT_PIVOT,
  NECK_PIVOT,
  EARS[0].base,
  EARS[1].base,
  TAIL_ROOT,
  HIP,
  mirror(HIP, -1),
  FOOT.heel,
  mirror(FOOT.heel, -1),
  ARM.top,
  mirror(ARM.top, -1),
  hat(JAW_HINGE),
]
export const HEAD_BONE = 1
export const TAIL_BONE = 4
export const JAW_BONE = 11

/** skinning groups, one per bone */
const GROUP_OF: Record<string, number> = {
  torso: 0,
  rump: 0,
  chest: 0,
  neck: 0,
  cranium: 1,
  cheek: 1,
  bridge: 1,
  pad: 1,
  noseDome: 1,
  chin: 1,
  earL: 2,
  earR: 3,
  tail: 4,
  haunchL: 5,
  haunchR: 6,
  footL: 7,
  footR: 8,
  armL: 9,
  pawL: 9,
  armR: 10,
  pawR: 10,
}
const GROUPS = BONES.length
const SKIN_TAU = 0.03
/** pairs of which only the nearer counts (so a leg never drags its twin) */
const TWINS: [number, number][] = [
  [5, 6],
  [7, 8],
  [9, 10],
]

/** Bone weights for a rest-pose point on the body. */
function skinner(parts: Part[], top: LipTop) {
  const d = new Float64Array(GROUPS)
  const w = new Float64Array(GROUPS)
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    for (const [a, b] of TWINS) {
      if (d[a]! < d[b]!) d[b] = Infinity
      else d[a] = Infinity
    }
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += w[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    for (let g = 0; g < GROUPS; g++) w[g]! /= sum
    // the jaw: whatever of the head lies under the mouth's line, in front of the hinge
    const j = w[HEAD_BONE]! * jawShare(p, top)
    w[JAW_BONE] = j
    w[HEAD_BONE]! -= j
    return w
  }
}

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
const EYE_SINK = 0.036
const SOCKET_OUT = 0.03
/** where the eyes sit: a ray out from inside the head (head-local, z per side) */
const EYE_FROM: V3 = [0.02, 0.035, 0]
const EYE_DIR: V3 = [0.6, 0.2, 0.78]

/** The nose pad: a rounded triangle (point down) across NOSE_AXIS, on the nose dome: corners (across, up), rounding. */
const NOSE_AXIS = norm(hdir([1, 0.35, 0]))
const NOSE_TRI: [number, number][] = [
  [-0.028, 0.009],
  [0.028, 0.009],
  [0, -0.017],
]
const NOSE_ROUND = 0.01
const NOSE_PROUD = 0.003
const NOSE_DOME = 0.006
const NOSE_DOME_W = 0.02
const NOSE_TUCK = 0.006
const NOSE_POCKET = 0.016
const NOSE_DEPTH = 0.025
const NOSE_H = 0.0026
/** The nose piece's simplification: its grid is finer (NOSE_H), so the error is too (about a seventh of a cell); the
 * normals weigh heavily (it's glossy: a bent normal shows as a wobble in the highlight) and so do the nostrils'
 * vertex colours, so their dark edge stays where it was. */
const NOSE_SIMPLIFY: SimplifySettings = { error: 0.0004, weights: { normal: 8, color: 4 } }
/** The nose's mid and far levels (see paper/lods.ts): at a fraction of LODS' errors: the piece is small, and its nostrils' dark edge is vertex colour. */
const NOSE_LODS: readonly SimplifySettings[] = [
  { error: 0.002, weights: { normal: 4, color: 4 } },
  { error: 0.005, weights: { normal: 2, color: 2 } },
]
/** sRGB: the nose (a warm pink), and the inside of its nostrils */
const NOSE_RGB: Rgb = [0xf0, 0x6e, 0x9a]
const NOSTRIL_RGB: Rgb = [0x7a, 0x1c, 0x3c]
const NOSTRIL_AT: [number, number] = [0.013, -0.004]
const NOSTRIL_R: V3 = [0.011, 0.0055, 0.0068]

/**
 * The mouth: the bunny's "ω" — a short philtrum straight down from under the nose's point, splitting into two small
 * curves that dip under each whisker pad and turn up at the corners. Points are [across, down from the nose's point]
 * in the face's plane (head-local z, y), dropped onto the surface along the head's forward.
 */
const PHILTRUM: [number, number][] = [
  [0, 0.004],
  [0, 0.017],
]
const LOBE: [number, number][] = [
  [0, 0.017],
  [0.006, 0.028],
  [0.016, 0.036],
  [0.029, 0.037],
  [0.04, 0.03],
  [0.047, 0.02],
]
/** a shallow groove under the ink, barely below the surface */
const MOUTH_R = 0.0042
/** the ink line's width (added to the distance: more negative = wider) and how it fades at the lobes' ends */
const MOUTH_LINE = { w: -0.0012, fade: 0.0025, reach: 0.014 }
export const MOUTH_INK: Ink = [
  { below: 0.0019, color: [0x5a, 0x24, 0x3c] },
  { below: 0.0002, color: [0x2c, 0x10, 0x1a] },
]

/** A 2D triangle's signed distance (iq). */
function sdTri(p: [number, number], v: [number, number][]): number {
  let d = Infinity
  let s = 1
  for (let i = 0, j = 2; i < 3; j = i, i++) {
    const [ax, ay] = v[i]!
    const [bx, by] = v[j]!
    const ex = bx - ax
    const ey = by - ay
    const wx = p[0] - ax
    const wy = p[1] - ay
    const h = Math.min(1, Math.max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey)))
    d = Math.min(d, Math.hypot(wx - ex * h, wy - ey * h))
    const c1 = p[1] >= ay
    const c2 = p[1] < by
    const c3 = ex * wy > ey * wx
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s
  }
  return s * d
}

/** The separately meshed, vertex-coloured nose pad riding the head. */
export interface Nose {
  p: V3
  geometry: THREE.BufferGeometry
}

const srgb = ([r, g, b]: Rgb) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace)

/** `src` resampled to n + 1 points evenly spaced along it */
function resample(src: V3[], n: number) {
  const cum = [0]
  for (let i = 1; i < src.length; i++) cum.push(cum[i - 1]! + len(sub(src[i]!, src[i - 1]!)))
  const total = cum[cum.length - 1]!
  const out: V3[] = []
  for (let i = 0, j = 0; i <= n; i++) {
    const s = (i / n) * total
    while (j < src.length - 2 && cum[j + 1]! < s) j++
    const k = (s - cum[j]!) / (cum[j + 1]! - cum[j]! || 1)
    out.push(add(mul(src[j]!, 1 - k), src[j + 1]!, k))
  }
  return out
}

/** Eyes, nose and mouth, placed on the plain body field `f`; `carve` cuts them in, `lineAt` inks the mouth. */
function face(f: Field, eyeScale: number) {
  const S = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, hat(EYE_FROM), hdir(norm([EYE_DIR[0], EYE_DIR[1], EYE_DIR[2] * side])))
    return { p: add(p, n, -EYE_SINK * S), n, up: hdir([0, 1, 0]), fwd: hdir([1, 0, 0]) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * S), r: 0.078 * S }))

  // nose: a rounded triangle on the dome, in its own frame (across, up, out along NOSE_AXIS)
  const nc = hitSurface(f, hat([0.1, -0.078, 0]), NOSE_AXIS).p
  const across: V3 = [0, 0, 1]
  const nup = norm(cross(across, NOSE_AXIS))
  const ahead = (q: V3) => dot(sub(q, nc), NOSE_AXIS)
  const tri = (q: V3) => {
    const o = sub(q, nc)
    return sdTri([dot(o, across), dot(o, nup)], NOSE_TRI) - NOSE_ROUND
  }
  const noseAt = (a: number, u: number) => hitSurface(f, add(add(add(nc, across, a), nup, u), NOSE_AXIS, -0.05), NOSE_AXIS, 0.2)
  const nostrils: Part[] = [1, -1].map((side) => {
    const { p, n } = noseAt(NOSTRIL_AT[0] * side, NOSTRIL_AT[1])
    const along = norm(tangent(add(mul(across, side), nup, 0.7), n))
    return ellipsoid('nostril', add(p, n, 0.0015), NOSTRIL_R, 0, [along, cross(n, along), n])
  })

  // the mouth's lines, from the nose's point down: dropped onto the face along the head's forward, smoothed and
  // snapped back on
  const fwd = hdir([1, 0, 0])
  const hup = hdir([0, 1, 0])
  const tip = add(nc, nup, NOSE_TRI[2]![1] - NOSE_ROUND)
  const snap = (p: V3): V3 => {
    let q = p
    for (let it = 0; it < 6; it++) q = add(q, gradient(f, ...q), -f(...q))
    return q
  }
  const drop = ([a, u]: [number, number]) => hitSurface(f, add(add(add(tip, [0, 0, 1], a), hup, -u), fwd, -0.08), fwd, 0.3).p
  const lineOf = (ctrl: [number, number][], n: number) => {
    let line = resample(ctrl.map(drop), n)
    for (let pass = 0; pass < 4; pass++)
      line = line.map((p, i) => (i === 0 || i === line.length - 1 ? snap(p) : snap(add(mul(p, 0.5), add(line[i - 1]!, line[i + 1]!), 0.25))))
    return line
  }
  const lines = [
    lineOf(PHILTRUM, 12),
    lineOf(LOBE, 24),
    lineOf(
      LOBE.map(([a, u]) => [-a, u]),
      24,
    ),
  ]
  const grooves: Part[] = lines.map((l) => {
    const normals = l.map((p) => gradient(f, ...p))
    return tube(
      'groove',
      l.map((p, i) => add(p, normals[i]!, -MOUTH_R * 0.35)),
      l.map((_, i) => MOUTH_R * (1 - 0.5 * smooth(0.7, 1, i / (l.length - 1)))),
      0,
    )
  })
  /** the ink line's taper at a point along a line (0 … 1): the lobes fade out at their outer corners */
  const taper = (li: number, t: number) => MOUTH_LINE.w + (li === 0 ? 0 : MOUTH_LINE.fade * smooth(0.85, 1, t))
  const allPts = lines.flat()
  const mouthC: V3 = mul(allPts.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / allPts.length)
  const mouthR = Math.max(...allPts.map((q) => len(sub(q, mouthC)))) + 0.05
  const lineAt = (p: V3): [number, number, number, number] => {
    if (len(sub(p, mouthC)) > mouthR) return [0.1, 0, 0, 0]
    let best: [number, number, number, number] = [0.1, 0, 0, 0]
    let bd = Infinity
    lines.forEach((line, li) => {
      for (let i = 0; i < line.length - 1; i++) {
        const a = line[i]!
        const ab = sub(line[i + 1]!, a)
        const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
        const c = add(a, ab, k)
        const off = sub(c, p)
        const d = dot(off, off)
        if (d >= bd) continue
        bd = d
        const n = gradient(f, ...c)
        const t = tangent(off, n)
        best = [t[0], t[1], t[2], taper(li, (i + k) / (line.length - 1))]
      }
    })
    // only near the line: further off, the offset's tangent part can shrink to nothing across a bump (a whisker pad)
    // and ink a false stroke there
    return bd < MOUTH_LINE.reach ** 2 ? best : [0.1, 0, 0, 0]
  }

  // the mouth's line, along the ω's lower edge
  const top = lipTop(lines.flat())
  const near = (g: Part, p: V3, m: number) => Math.hypot(p[0] - g.bc[0], p[1] - g.bc[1], p[2] - g.bc[2]) - g.br < m

  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      const p: V3 = [x, y, z]
      let d = base(x, y, z)
      for (const s of sockets) d = -smin(-d, Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) - s.r, 0.02)
      for (const g of grooves) if (near(g, p, 0.03)) d = -smin(-d, g.dist(x, y, z), 0.006)
      // the pocket under the nose piece
      if (len(sub(p, nc)) < 0.1) d = Math.max(d, -Math.max(tri(p) + NOSE_TUCK, -base(x, y, z) - NOSE_POCKET, -ahead(p) - 0.05))
      return d
    }

  // the nose piece: the dome's surface a little proud (more over the middle), inside the triangle, a slab down into
  // the body, nostrils sunk in
  const proud = (p: V3) => NOSE_PROUD + NOSE_DOME * smooth(0, NOSE_DOME_W, -tri(p)) ** 0.7
  const noseField: Field = (x, y, z) => {
    const p: V3 = [x, y, z]
    const b = f(x, y, z)
    let d = b - proud(p)
    for (const o of nostrils) d = -smin(-d, o.dist(x, y, z), 0.003)
    return Math.max(d, tri(p), -b - NOSE_DEPTH, -ahead(p) - 0.05)
  }
  const box = 0.06
  const geometry = surfaceNets(noseField, sub(nc, [box, box, box]), add(nc, [box, box, box]), NOSE_H)
  const npos = geometry.attributes.position as THREE.BufferAttribute
  const colors = new Float32Array(npos.count * 3)
  const [cn, cd] = [srgb(NOSE_RGB), srgb(NOSTRIL_RGB)]
  const c = new THREE.Color()
  for (let i = 0; i < npos.count; i++) {
    const [x, y, z] = [npos.getX(i), npos.getY(i), npos.getZ(i)]
    const depth = proud([x, y, z]) - f(x, y, z)
    const t = nostrils.some((o) => o.dist(x, y, z) < 0.003) ? Math.min(1, Math.max(0, (depth - 0.0006) / 0.003)) : 0
    c.copy(cn).lerp(cd, t).toArray(colors, i * 3)
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const nose: Nose = { p: nc, geometry }
  return { eyes, nose, mouth: allPts, carve, lineAt, top }
}

// ── flaps ───────────────────────────────────────────────────────────────────
const tint = (rgb: Rgb, k: number): Rgb => [rgb[0] * k, rgb[1] * k, rgb[2] * k]
/** The fringe grows in tufts: the body is cut into cells FLAP_TUFT.cell wide, FLAP_TUFT.share of them get a tuft, and
 * in a tuft the share of sampled flaps kept is FLAP_KEEP, per bone (BONES order): only the back and the rump, behind
 * the shoulders (from the front, tufts on the flanks and haunches stuck out like shards; single flaps
 * scattered along the outline read as stray flags, not fluff) */
const FLAP_TUFT = { cell: 0.08, share: 0.14, backX: -0.1, backY: 0.42, haunchX: -0.12, haunchY: 0.16 }
const FLAP_KEEP = [0.8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]

function bodyFlaps(
  body: THREE.BufferGeometry,
  tiles: Tiles,
  s: OutlineFlapSettings,
  weights: (p: V3) => Float64Array,
  avoid: { p: V3; r: number }[],
  crease: (x: number, y: number, z: number) => number,
): Flap[][] {
  const toward = norm([-1, -0.35, 0])
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      // none on the face, round the pom-pom, near the ground or along the haunches' crease (edge-on there, it would fill with flaps)
      if (p[1] < 0.08 || avoid.some((a) => len(sub(p, a.p)) < a.r) || crease(...p) < 0.04) return null
      const r = regionAt(tiles, p)
      const b = dominant(weights(p))
      if (r === 'cream' || STRIPES.includes(r)) return null
      if (b === 0 ? p[0] > FLAP_TUFT.backX || p[1] < FLAP_TUFT.backY : p[0] > FLAP_TUFT.haunchX || p[1] < FLAP_TUFT.haunchY) return null
      const c = p.map((v) => Math.floor(v / FLAP_TUFT.cell))
      if (hash(c[0]!, c[1]!, c[2]!, 11) > FLAP_TUFT.share) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? PALETTE[r] : null
    },
    (p) => {
      const b = dominant(weights(p))
      if (b === 2 || b === 3) return EARS[b - 2]!.dir
      return b >= 7 ? [0, -1, 0] : toward
    },
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    if (f.n[1] < -0.25) continue
    if (regionAt(tiles, f.p) === 'deep' || regionAt(tiles, f.p) === 'pink' || f.n[1] > 0.6) {
      f.scale *= 0.62
      f.lift *= 0.5
    }
    out[b]!.push(f)
  }
  return out
}

/** The pom-pom's fluff: layers of short cards (inner ones sunk deeper and lying flatter), each [count, sink, lift]. */
const POM_LAYERS: [number, number, number][] = [
  [190, 0.026, 0.14],
  [240, 0.014, 0.28],
  [210, 0.004, 0.4],
]
/** the share of pink cards: a sprinkle */
const POM_PINK = 0.13

/** Fixed paper cards: the pom-pom tail's fluff, layers of short cream cards covering the ball (a sprinkle of pink),
 * each lying along it and swirled round the tail's axis, so the ball is hidden and its outline stays round and soft. */
function paperCards(): Flap[][] {
  const out: Flap[][] = BONES.map(() => [])
  const rand = seeded(29)
  const axis: V3 = [-1, 0, 0]
  POM_LAYERS.forEach(([count, sink, lift], layer) => {
    // evenly spread over the ball (a Fibonacci sphere, turned per layer), except where it sinks into the rump
    for (let i = 0; i < count; i++) {
      const y = 1 - (2 * (i + 0.5)) / count
      const th = i * 2.39996 + layer * 1.1
      const r = Math.sqrt(1 - y * y)
      const n: V3 = [r * Math.cos(th), y, r * Math.sin(th)]
      if (n[0] > 0.78) continue
      const p = add(TAIL_C, [n[0] * TAIL_R[0], n[1] * TAIL_R[1], n[2] * TAIL_R[2]])
      // round the axis (a swirl), a little back and down, jittered
      const swirl = cross(n, axis)
      const back = tangent([-0.6, -0.5, 0], n)
      const j: V3 = [(rand() - 0.5) * 0.5, (rand() - 0.5) * 0.5, (rand() - 0.5) * 0.5]
      const color = rand() < POM_PINK ? PALETTE.pink : PALETTE.cream
      out[TAIL_BONE]!.push({
        p: add(p, n, -sink),
        n,
        dir: norm(add(add(mul(swirl, 0.8), back, 0.7), j)),
        lift: lift + (rand() - 0.5) * 0.12,
        color: tint(color, 0.93 + rand() * 0.1),
        scale: 0.85 + rand() * 0.3,
      })
    }
  })
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Conejo {
  /** the whole body, skinned to BONES; it carries `ink` (unused: 1), `inkLine` (the mouth), `lip` (the open mouth), `shade` (the ear cups) and
   * `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  nose: Nose
  flaps: Flap[][]
  cards: Flap[][]
  /** where the grass blade it chews comes out of the mouth (rest pose) */
  bladeRoot: V3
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
  min[2] = Math.max(min[2]!, -0.66)
  max[2] = Math.min(max[2]!, 0.66)
  return { min, max }
}

/** The simplified body with its mid and far levels (see paper/lods.ts). The mid level pins what buildConejo's `lock` did
 * (the mouth's ink and the lips), read back from the body's own attributes, so the row that opens stays even there too. */
function withLods(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const { inkLine, lip } = geo.attributes as Record<string, THREE.BufferAttribute>
  const lock = new Uint8Array(geo.attributes.position!.count)
  for (let i = 0; i < lock.length; i++) lock[i] = Math.hypot(inkLine!.getX(i), inkLine!.getY(i), inkLine!.getZ(i)) < INK_KEEP || lip!.getX(i) < LIP.reach ? 1 : 0
  return addLods(geo, LODS, lock)
}

export function buildConejo(eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Conejo {
  const parts = bodyParts()
  const { field: plain, crease } = bodyField(parts)
  const { eyes, nose, mouth, carve, lineAt, top } = face(plain, eyeScale)
  const f = carve(plain)
  const each = expand(parts)
  const b = bounds(each, 0.04)
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  snapLips(body, top, f)
  const weights = skinner(each, top)
  const pos = body.attributes.position as THREE.BufferAttribute
  const ink = new Float32Array(pos.count).fill(1)
  const lip = lipAttribute(body, top)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const bias = new Float32Array(pos.count * 3)
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    inkLine.set(lineAt(p), i * 4)
    let sh = 1
    for (const e of EARS) {
      if (len(sub(p, e.solid.bc)) > e.solid.br) continue
      const k = Math.min(1, Math.max(0, -e.solid.dist(...p) / EAR_CUP_SHADE.depth))
      sh = Math.min(sh, 1 - EAR_CUP_SHADE.dark * k * k * (3 - 2 * k))
    }
    // on the head, the normal averaged with its mirror twin's, so the seams fall the same on both sides (the ears'
    // roots aren't level front to back, and the crown's seam fanned out on one side only)
    const g = norm(gradient(plain, ...p))
    const gm = norm(gradient(plain, p[0], p[1], -p[2]))
    const w = weights(p)
    const k = w[HEAD_BONE]!
    bias.set(planeBias(p, norm([g[0] + k * (gm[0] - g[0]) * 0.5, g[1] + k * (gm[1] - g[1]) * 0.5, g[2] - k * (gm[2] + g[2]) * 0.5]), w), i * 3)
    const c = crease(...p)
    if (c < 0.1) sh *= 1 - CREASE.shade * Math.exp(-((Math.max(0, c - CREASE.r) / CREASE.spread) ** 2))
    // and the thigh's dome a touch lighter than the body round it, so it reads as a raised disc from the side
    const hk = haunchK(p)
    if (hk < 1.1 && p[1] > 0.08) sh *= 1 + CREASE.lit * (1 - smooth(0.6, 1.05, hk))
    shade[i] = sh
    const line = inkLine.subarray(i * 4, i * 4 + 3)
    // the mouth's ink and its line keep the fine mesh (the row that opens stays one even row)
    lock[i] = Math.hypot(line[0]!, line[1]!, line[2]!) < INK_KEEP || lip[i]! < LIP.reach ? 1 : 0
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('lip', new THREE.BufferAttribute(lip, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  addSkin(body, weights)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(each, b.min, dims)
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), { p: nose.p, r: 0.1 }, ...mouth.map((p) => ({ p, r: 0.04 })), { p: TAIL_C, r: 0.17 }]
  const flaps = bodyFlaps(body, tiles, flapSettings, weights, avoid, crease)
  return {
    body: simplify ? withLods(simplifyMesh(body, simplify, lock)) : body,
    tiles,
    eyes,
    nose: simplify ? { ...nose, geometry: addLods(simplifyMesh(nose.geometry, NOSE_SIMPLIFY), NOSE_LODS) } : nose,
    flaps,
    cards: paperCards(),
    // between the lips, a little inside them, just to the left of the middle
    bladeRoot: hat([0.2, top(0.012), 0.012]),
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface ConejoPose {
  /** whole-body lift (model units), pitch about the body's middle (rad, + = nose up) and breath (a tiny swell) */
  bob: number
  lean: number
  breath: number
  /** a squash (0 … 1: lower and wider, toward the ground; negative: a stretch, taller and narrower) */
  squash: number
  /** head nod (rad, + = up), turn (+ = toward the bunny's left) and tilt (+ = left ear down) */
  nod: number
  headYaw: number
  headTilt: number
  /** per ear [left, right]: lean back (rad) and splay outward (rad) */
  earBack: [number, number]
  earOut: [number, number]
  /** the pom-pom's wiggle (rad, side to side) and lift */
  tailSwing: number
  tailLift: number
  /** per side [left, right]: haunch swing (+ = forward), hind foot (+ = toe up) and front leg swing (+ = forward) */
  haunch: [number, number]
  foot: [number, number]
  arm: [number, number]
  /** the mouth: the jaw's drop (rad, + = open) and grind (rad, + = the chin toward the bunny's left) */
  jaw?: number
  grind?: number
  /** a blade of grass in its mouth: how much of it still hangs out (0 = none, 1 = all of it) */
  blade?: number
}

export const FROZEN: ConejoPose = {
  bob: 0,
  lean: 0,
  breath: 1,
  squash: 0,
  nod: 0,
  headYaw: 0,
  headTilt: 0,
  earBack: [0.04, 0.04],
  earOut: [0.02, 0.02],
  tailSwing: 0,
  tailLift: 0,
  haunch: [0, 0],
  foot: [0, 0],
  arm: [0, 0],
}

/** How much of each motion (1 = as designed, 0 = still) and the rate (× the clip's). */
export interface ConejoAmount {
  legs: number
  head: number
  ears: number
  tail: number
  bob: number
  rate: number
  /** the mouth's opening and chewing (eat) */
  mouth?: number
}

export const CONEJO_AMOUNT: ConejoAmount = { legs: 1, head: 1, ears: 1, tail: 1, bob: 1, rate: 1, mouth: 1 }

const bump = (x: number, a: number, b: number) => (x <= a || x >= b ? 0 : Math.sin((Math.PI * (x - a)) / (b - a)))

/** One hop (s). */
export const HOP = 1.2

/** a smooth step from 0 at a to 1 at b */
const ramp = (x: number, a: number, b: number) => smooth(a, b, x)

/** the hind foot's outline in the side view (rest pose): heel, sole's back, toe's tip, toe's top */
const FOOT_ENDS: [number, number][] = [
  [FOOT.c[0] - FOOT.r[0], 0.01],
  [FOOT.c[0] + FOOT.r[0], 0.0],
  [FOOT.c[0] + FOOT.r[0] - 0.02, 2 * FOOT.r[1]],
]
const turn = ([x, y]: [number, number], [cx, cy]: [number, number], a: number): [number, number] => {
  const c = Math.cos(a)
  const s = Math.sin(a)
  return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]
}
/** How far the body must be lifted so a hind foot swung by `haunch` (about the hip) and `foot` (about the heel), with
 * the body leaning by `lean` about its rock point (see applyPose), stays above the ground: the legs can kick back and
 * down while the lift follows them, as a push off the ground does. */
function hindLift(haunch: number, foot: number, lean: number) {
  const rock = lean < 0 ? ROCK_FRONT : ROCK_BACK
  let low = 0
  for (const e of FOOT_ENDS) {
    const p = turn(turn(turn(e, [FOOT.heel[0], FOOT.heel[1]], foot), [HIP[0], HIP[1]], haunch), [rock[0], rock[1]], lean)
    low = Math.min(low, p[1])
  }
  return -low
}

/**
 * The hop, on the spot, in six beats: gather (0–0.24: the body sinks and squashes over its haunches, the head dips, the
 * ears fold back), push off (0.24–0.36: the body stretches and tips nose-up about the heels, the hind legs straighten and
 * kick back), fly (0.36–0.62: up, the hind legs trailing out behind, the front paws reaching, the ears streaming back,
 * the body tipping nose-down for the landing), land on the front paws (0.62–0.72: the rump still up), the hind feet come
 * down under it (0.72–0.8) and a squash (0.76–0.95), then sitting still until the next hop.
 */
export function hopPose(t: number, headYaw = 0, a: ConejoAmount = CONEJO_AMOUNT): ConejoPose {
  const u = ((t * a.rate) / HOP) % 1
  const gather = ramp(u, 0.02, 0.2) * (1 - ramp(u, 0.24, 0.32))
  const push = bump(u, 0.22, 0.4)
  const air = bump(u, 0.3, 0.68)
  // the hind legs: the heels lift and the feet roll onto their toes (the push), then straighten out behind (the kick),
  // then swing back under for the landing
  const back = 1 - ramp(u, 0.47, 0.66)
  const haunch = -a.legs * 0.5 * ramp(u, 0.26, 0.4) * back + a.legs * 0.08 * gather
  const foot = -a.legs * (0.55 * ramp(u, 0.22, 0.34) + 1.15 * ramp(u, 0.32, 0.44)) * back
  const reach = bump(u, 0.34, 0.68)
  const landF = bump(u, 0.62, 0.82)
  const squash = bump(u, 0.74, 0.96)
  // nose-up about the heels on the push, level at the top, nose-down onto the front paws, level again as the hind feet
  // come down
  const lean = a.bob * (-0.06 * gather + 0.2 * push - 0.26 * bump(u, 0.48, 0.8))
  const lift = hindLift(haunch, foot, lean)
  return {
    // the flight's arc, and at least enough lift for the kicking feet (so the push reads as the legs lifting the body)
    bob: Math.max(a.bob * 0.26 * air ** 1.3, lift > 0.001 ? lift + 0.004 : 0),
    lean,
    breath: 1 + a.bob * 0.03 * push,
    // squash: gather low, stretch on the push (negative), squash on the landing
    squash: a.bob * (0.9 * gather - 0.6 * push + squash),
    nod: a.head * (-0.1 * gather - 0.6 * lean + 0.1 * landF),
    headYaw,
    headTilt: 0,
    // the ears fold back gathering, stream back in the air (lagging the push), flop forward on the landing
    earBack: [0.04 + a.ears * (0.25 * gather + 1.0 * bump(u, 0.3, 0.74) - 0.3 * squash), 0.04 + a.ears * (0.2 * gather + 0.9 * bump(u, 0.32, 0.76) - 0.3 * squash)],
    earOut: [0.02 + a.ears * 0.18 * air, 0.02 + a.ears * 0.18 * air],
    tailSwing: 0,
    tailLift: a.tail * (0.35 * push - 0.15 * squash),
    haunch: [haunch, haunch],
    foot: [foot, foot],
    // the front paws stay planted gathering and pushing, reach forward in the air, then come down first
    arm: [a.legs * 0.8 * reach, a.legs * 0.8 * reach],
  }
}

/** One step of the slow walk (s): both front paws step, one after the other, then the hind feet hop up together. */
export const WALK = 1.4

/**
 * The bunny's slow walk on the spot: left paw, right paw (the body leaning after them), then the hind end hops to catch
 * up: the rump rises over the planted front paws (the body pivots on their toes, see applyPose), the hind legs tuck,
 * and it drops back down with a small squash.
 */
export function walkPose(t: number, headYaw = 0, a: ConejoAmount = CONEJO_AMOUNT): ConejoPose {
  const u = ((t * a.rate) / WALK) % 1
  const stepL = bump(u, 0, 0.24)
  const stepR = bump(u, 0.2, 0.44)
  // the lean after the paws, building over the two steps
  const reachOut = ramp(u, 0.05, 0.42) * (1 - ramp(u, 0.5, 0.62))
  const hind = bump(u, 0.5, 0.84)
  const settle = bump(u, 0.78, 0.98)
  const slow = Math.sin(2 * Math.PI * 0.31 * t)
  return {
    squash: a.bob * 0.6 * settle,
    bob: a.bob * (0.01 * (stepL + stepR) + 0.035 * hind),
    lean: a.bob * (-0.08 * reachOut - 0.34 * hind),
    breath: 1 + 0.008 * Math.sin((2 * Math.PI * t) / 3.2),
    nod: a.head * (0.1 * hind - 0.05 * (stepL + stepR) + 0.04 * slow),
    headYaw: headYaw + a.head * 0.06 * Math.sin(2 * Math.PI * u),
    headTilt: a.head * 0.05 * (stepL - stepR),
    earBack: [0.06 + a.ears * (0.3 * hind - 0.12 * settle + 0.05 * slow), 0.06 + a.ears * (0.26 * hind - 0.12 * settle - 0.05 * slow)],
    earOut: [0.04 + a.ears * 0.08 * stepR, 0.04 + a.ears * 0.08 * stepL],
    tailSwing: a.tail * 0.25 * Math.sin(4 * Math.PI * u),
    tailLift: a.tail * 0.25 * hind,
    // the hind feet tuck up level under the rising rump (a backward swing would drive their toes into the ground)
    haunch: [a.legs * 0.2 * hind, a.legs * 0.2 * hind],
    foot: [a.legs * 0.2 * hind, a.legs * 0.2 * hind],
    arm: [a.legs * (0.85 * stepL + 0.12 * reachOut), a.legs * (0.85 * stepR + 0.12 * reachOut)],
  }
}

/**
 * Sitting about: a slow breath, the nose twitching in quick sniffs, the head looking around (held turns and a curious
 * tilt), the ears turning one at a time, the pom-pom wiggling now and then and a hind foot thumping every few seconds.
 */
export function idlePose(t: number, headYaw = 0, a: ConejoAmount = CONEJO_AMOUNT): ConejoPose {
  // [turn, nod, tilt]; turns away from the viewer stay small and tilt the other way (much past 0.2 rad, or tilted
  // toward the turn, the near eye nears the head's outline and is hidden, see the stage's EYE_HIDE)
  const looks: [number, number, number][] = [
    [0, 0, 0],
    [0.4, 0.06, 0.26],
    [0.4, -0.04, 0.05],
    [-0.14, 0.1, 0.22],
    [0, 0.14, 0],
  ]
  const hold = 1.8
  const i = Math.floor(t / hold)
  const k = Math.min(1, (t - i * hold) / 0.3)
  const ease = k * k * (3 - 2 * k)
  const from = looks[(i + looks.length - 1) % looks.length]!
  const to = looks[i % looks.length]!
  const look = from.map((v, j) => v + (to[j]! - v) * ease)
  // sniffs: bursts of quick little nods
  const sn = (t % 2.3) / 2.3
  const sniff = sn < 0.35 ? Math.sin(t * 2 * Math.PI * 7) * Math.sin((Math.PI * sn) / 0.35) : 0
  const flick = (period: number, at: number) => {
    const x = ((t % period) / period - at) * period
    return x > 0 ? Math.exp(-x * 4) * Math.min(1, x * 16) : 0
  }
  const wg = (t % 3.1) / 3.1
  const wiggle = Math.sin(wg * Math.PI * 6) * Math.exp(-(((wg - 0.3) / 0.12) ** 2))
  const th = (t % 5.2) / 5.2
  const thump = Math.exp(-(((th - 0.6) / 0.03) ** 2))
  const breath = Math.sin((2 * Math.PI * t) / 2.6)
  return {
    ...FROZEN,
    bob: 0,
    breath: 1 + a.bob * 0.014 * breath,
    nod: a.head * (look[1]! + 0.025 * sniff),
    headYaw: headYaw + a.head * look[0]!,
    headTilt: a.head * look[2]!,
    earBack: [0.04 + a.ears * 0.45 * flick(3.3, 0.2), 0.04 + a.ears * 0.45 * flick(4.1, 0.6)],
    // (held a little apart, so the two don't merge into one bundle in profile)
    earOut: [0.12 + a.ears * (0.06 * Math.sin(t * 0.8) + 0.25 * flick(4.1, 0.1)), 0.12 + a.ears * 0.06 * Math.sin(t * 0.7 + 1)],
    tailSwing: a.tail * 0.5 * wiggle,
    tailLift: a.tail * 0.1 * Math.abs(wiggle),
    haunch: [0, 0],
    foot: [a.legs * 0.35 * thump, 0],
    arm: [0, 0],
  }
}

/** One visit to the grass (s): see eatPose. */
export const EAT = 5
/** where the grass tuft stands (conejo x) and how tall: its top at the mouth when the head is down */
export const TUFT = { x: 0.5, h: 0.4 }

/**
 * Eating: the bunny leans onto its front paws and dips its head to a tuft of grass (0–0.55 s), takes two nibbling bites
 * (the chin drops, snaps shut, a small tug up on each), sits back up (to 1.95 s) and chews fast, the chin grinding side to
 * side and the nose twitching with it (to 4.4 s), then settles. The ears lie back a little while the head is down.
 */
export function eatPose(t: number, headYaw = 0, a: ConejoAmount = CONEJO_AMOUNT): ConejoPose {
  const u = (t * a.rate) % EAT
  const m = a.mouth ?? 1
  const down = smooth(0, 0.55, u) * (1 - smooth(1.45, 1.95, u))
  const bite = (at: number) => bump(u, at, at + 0.36) ** 0.7
  const bites = bite(0.6) + bite(1.02)
  // the tug after each bite: the head lifts a touch, as if pulling the blade
  const tug = bump(u, 0.8, 1.02) + bump(u, 1.22, 1.45)
  const chewing = smooth(1.75, 1.95, u) * (1 - smooth(4.2, 4.4, u))
  const chew = chewing * (0.5 - 0.5 * Math.cos(2 * Math.PI * 4 * (u - 1.95)))
  const breath = Math.sin((2 * Math.PI * t) / 2.6)
  // the blade the second bite tore off, drawn in a little with every chew until it's gone
  const chews = Math.max(0, (u - 1.95) * 4)
  const blade = u < 1.2 ? 0 : Math.max(0, 1 - (Math.floor(chews) + smooth(0.2, 0.6, chews % 1)) / 9)
  return {
    ...FROZEN,
    bob: 0,
    blade,
    lean: a.bob * -0.2 * down,
    breath: 1 + a.bob * 0.014 * breath,
    nod: a.head * (-0.62 * down + 0.07 * tug + 0.04 * chew - 0.06 * chewing),
    headYaw: headYaw * (1 - down),
    headTilt: a.head * 0.04 * chewing * Math.sin(2 * Math.PI * 0.5 * u),
    earBack: [0.04 + a.ears * (0.22 * down + 0.05 * chew), 0.04 + a.ears * (0.18 * down + 0.05 * chew)],
    earOut: [0.1 + a.ears * 0.08 * down, 0.1 + a.ears * 0.08 * down],
    tailSwing: 0,
    tailLift: a.tail * 0.12 * down,
    haunch: [0, 0],
    foot: [0, 0],
    arm: [0, 0],
    jaw: m * (0.18 * bites + 0.1 * chew),
    grind: m * 0.1 * chewing * Math.sin(2 * Math.PI * 4 * (u - 1.95) - 1.2),
  }
}

/** where the body rocks on the ground when it leans: on the front paws' toes (nose down: the paws' soles tip up at the
 * back, never into the ground) or the heels (nose up) */
const ROCK_FRONT: V3 = [PAW_C[0] + PAW_R[0] * 0.8, 0, 0]
const ROCK_BACK: V3 = [FOOT.heel[0], 0, 0]
const _rock = new THREE.Vector3()

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: ConejoPose) {
  const [root, head, earL, earR, tail] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  root.rotation.set(0, 0, pose.lean)
  root.scale.set(1 + 0.05 * pose.squash, pose.breath * (1 - 0.1 * pose.squash), (1 + (pose.breath - 1) * 0.6) * (1 + 0.07 * pose.squash))
  // the body leans and squashes about the point it rocks on, on the ground, not about its middle: that point stays put
  // (lifted by bob), so the feet never sink into the ground
  const c = pose.lean < 0 ? ROCK_FRONT : ROCK_BACK
  _rock.set(c[0] - ROOT_PIVOT[0], c[1] - ROOT_PIVOT[1], c[2] - ROOT_PIVOT[2]).multiply(root.scale).applyEuler(root.rotation)
  root.position.set(c[0] - _rock.x, c[1] + pose.bob - _rock.y, c[2] - _rock.z)
  head.rotation.set(pose.headTilt, -pose.headYaw, pose.nod, 'YZX')
  // + about x swings a left (+z) ear outward; + about z leans it back
  earL.rotation.set(pose.earOut[0], 0, pose.earBack[0])
  earR.rotation.set(-pose.earOut[1], 0, pose.earBack[1])
  // the pom-pom sits behind its pivot: + about z lifts it
  tail.rotation.set(0, pose.tailSwing, pose.tailLift)
  for (let i = 0; i < 2; i++) {
    bones[5 + i]!.rotation.set(0, 0, pose.haunch[i]!)
    bones[7 + i]!.rotation.set(0, 0, pose.foot[i]!)
    bones[9 + i]!.rotation.set(0, 0, pose.arm[i]!)
  }
  bones[JAW_BONE]!.rotation.set(0, pose.grind ?? 0, -(pose.jaw ?? 0), 'YZX')
}
