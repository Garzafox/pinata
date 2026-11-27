// PROTOTYPE — the piñata-garden humans' shared body kit (see docs/pinata-humans.md), moved here from ./humano.ts when
// the second human (../mariachi) arrived: extra SDF shapes, the body in its A-pose (joints, hands, five-toe feet),
// sleeves and shoulders, the skeleton with its bone volumes and skin weights, and `Kit`, which collects each figure's
// pieces, weights them and thins them. One pose for everyone: facing +x, y up, feet on y = 0, about 1.75 to the crown.
// Node-safe: the figures are baked on the dev server (see ../paper/bake.ts).
import * as THREE from 'three'
import { type Flap, type FlapLook, type Rgb, sampleSurface, seeded } from '../paper/flaps'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'

/** a mesh and the material it gets on the stage (the stage owns the materials, per variant) */
export interface Piece {
  key: string
  geo: THREE.BufferGeometry
}

export interface Fringe {
  key: string
  /** the bone it rides */
  bone: string
  look: FlapLook
  flaps: Flap[]
}

/** a finished figure: what a builder returns and the stage draws */
export interface Figure<V extends string = string> {
  variant: V
  /** skinned: each geometry carries skinIndex / skinWeight into BONES */
  pieces: Piece[]
  fringes: Fringe[]
  bones: BoneDef[]
  /** per hand, the axis the fingers curl about (in rest space), R = +z */
  curl: { R: V3; L: V3 }
}

// ── extra shapes ─────────────────────────────────────────────────────────────────────────────────────────────────
export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)
export const NO_INFO = (_x: number, _y: number, _z: number, out: PartInfo) => {
  out.t = 0
  out.a = 0
  out.r = 0
}

/** A box with rounded edges, centre c, half-extents half. */
export function rbox(name: string, c: V3, half: V3, round: number, k: number): Part {
  const [hx, hy, hz] = [half[0] - round, half[1] - round, half[2] - round]
  return {
    name,
    k,
    bc: c,
    br: Math.hypot(...half),
    dist(x, y, z) {
      const qx = Math.abs(x - c[0]) - hx
      const qy = Math.abs(y - c[1]) - hy
      const qz = Math.abs(z - c[2]) - hz
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - round
    },
    info: NO_INFO,
  }
}

/** An upright cylinder with rounded rims. */
export function rcyl(name: string, c: V3, radius: number, halfH: number, round: number, k: number): Part {
  return {
    name,
    k,
    bc: c,
    br: Math.hypot(radius, halfH),
    dist(x, y, z) {
      const dx = Math.hypot(x - c[0], z - c[2]) - radius + round
      const dy = Math.abs(y - c[1]) - halfH + round
      return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) - round
    },
    info: NO_INFO,
  }
}

/** Keep only the side of `part` behind the plane through `at` with outward normal `n` (a hem, a cuff). */
export function cut(part: Part, at: V3, n: V3): Part {
  const l = Math.hypot(...n)
  const [nx, ny, nz] = [n[0] / l, n[1] / l, n[2] / l]
  return { ...part, dist: (x, y, z) => Math.max(part.dist(x, y, z), (x - at[0]) * nx + (y - at[1]) * ny + (z - at[2]) * nz) }
}

/**
 * `part` where it's also inside `region` (a bib, a strap). The result lies inside both, so it keeps the bounding sphere of
 * whichever is smaller (the mandil's panel: the region's 0.45 m, not the body outline's 1.33 m, which sampled a 0.6 × 0.3 m
 * apron over a 2.7 m cube): a region's sphere must hold everything inside it, or meshOf clips the cloth at its box.
 */
export function within(part: Part, region: Part): Part {
  const t = region.br < part.br ? region : part
  return { ...part, bc: t.bc, br: t.br, dist: (x, y, z) => Math.max(part.dist(x, y, z), region.dist(x, y, z)) }
}

/** `part` grown outward by d (cloth over a limb). */
export function grown(part: Part, d: number): Part {
  return { ...part, br: part.br + d, dist: (x, y, z) => part.dist(x, y, z) - d }
}

// value noise, for the papier-mâché's lumps
export function hash3(x: number, y: number, z: number) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453
  return s - Math.floor(s)
}
export function vnoise(x: number, y: number, z: number) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const iz = Math.floor(z)
  const fx = x - ix
  const fy = y - iy
  const fz = z - iz
  const u = fx * fx * (3 - 2 * fx)
  const v = fy * fy * (3 - 2 * fy)
  const w = fz * fz * (3 - 2 * fz)
  const L = (a: number, b: number, t: number) => a + (b - a) * t
  const h = (a: number, b: number, c: number) => hash3(ix + a, iy + b, iz + c)
  return L(L(L(h(0, 0, 0), h(1, 0, 0), u), L(h(0, 1, 0), h(1, 1, 0), u), v), L(L(h(0, 0, 1), h(1, 0, 1), u), L(h(0, 1, 1), h(1, 1, 1), u), v), w)
}

export const add = (a: V3, b: V3, s = 1): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const norm = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

export interface MeshOpts {
  /** cell size */
  h: number
  /** carved out of the blend (sockets, mouths, neck holes) */
  holes?: Part[]
  holeK?: number
  /** added to the field (lumps) */
  bumps?: (x: number, y: number, z: number) => number
}

/** The box meshOf samples: the parts' spheres and three cells of margin. */
export function meshBox(parts: Part[], h: number): { lo: V3; hi: V3 } {
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i]!, p.bc[i]! - p.br - 3 * h)
      hi[i] = Math.max(hi[i]!, p.bc[i]! + p.br + 3 * h)
    }
  return { lo, hi }
}

/** The blended parts (minus holes), meshed. The box it sampled stays in the geometry's userData, for the Vestidor's check. */
export function meshOf(parts: Part[], { h, holes = [], holeK = 0.008, bumps }: MeshOpts): THREE.BufferGeometry {
  const f = fieldWith(parts, holes, holeK, bumps)
  const { lo, hi } = meshBox(parts, h)
  const geo = surfaceNets(f, lo, hi, h)
  geo.userData.box = { lo, hi, h }
  return geo
}

export function fieldWith(parts: Part[], holes: Part[] = [], holeK = 0.008, bumps?: (x: number, y: number, z: number) => number): Field {
  const base = fieldOf(parts)
  return (x, y, z) => {
    let d = base(x, y, z)
    for (const hole of holes) d = smax(d, -hole.dist(x, y, z), holeK)
    return bumps ? d + bumps(x, y, z) : d
  }
}

/** Thin strands (whiskers) as tubes. */
export function strands(paths: V3[][], r: number): THREE.BufferGeometry {
  const geos = paths.map((pts) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 16, r, 6, false))
  return mergeGeos(geos)
}

export function mergeGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = []
  const nrm: number[] = []
  const idx: number[] = []
  for (const g of geos) {
    const base = pos.length / 3
    const p = g.attributes.position as THREE.BufferAttribute
    const n = g.attributes.normal as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i))
      nrm.push(n.getX(i), n.getY(i), n.getZ(i))
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i))
    else for (let i = 0; i < p.count; i++) idx.push(base + i)
    g.dispose()
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  out.setIndex(idx)
  return out
}


/** a union of parts, as one part (to grow or clip clothes from) */
export function unionOf(name: string, parts: Part[]): Part {
  const f = fieldOf(parts)
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i]!, p.bc[i]! - p.br)
      hi[i] = Math.max(hi[i]!, p.bc[i]! + p.br)
    }
  const bc: V3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]
  return { name, k: 0, bc, br: Math.hypot(hi[0] - bc[0], hi[1] - bc[1], hi[2] - bc[2]), dist: f, info: NO_INFO }
}

// ── the body: one pose for all three (facing +x, y up, feet on y = 0), about 1.75 to the mask's crown ─────────────
// s = +1 is the figure's right (+z), s = −1 its left.
export const SIDES = [1, -1] as const
export const SIDE_NAME = (s: number) => (s > 0 ? 'R' : 'L')

export function joints(s: number) {
  return {
    hip: [-0.01, 0.75, s * 0.085] as V3,
    knee: [0.006, 0.42, s * 0.096] as V3,
    calf: [-0.008, 0.26, s * 0.1] as V3,
    ankle: [0, 0.088, s * 0.1] as V3,
    ball: [0.088, 0.026, s * 0.1] as V3,
    shoulder: [-0.012, 1.2, s * 0.18] as V3,
    elbow: [-0.04, 0.98, s * 0.292] as V3,
    wrist: [0.022, 0.782, s * 0.342] as V3,
  }
}
export const forearmDir = (s: number) => norm(sub(joints(s).wrist, joints(s).elbow))
export const upperArmDir = (s: number) => norm(sub(joints(s).elbow, joints(s).shoulder))

/** chest, belly and hips: the core that clothes are grown from */
export const CHEST = (g = 0) => ellipsoid('chest', [0, 1.06, 0], [0.125 + g, 0.17 + g, 0.175 + g], 0)
export const BELLY = (g = 0) => ellipsoid('belly', [0.012, 0.885, 0], [0.12 + g, 0.13 + g, 0.155 + g], 0.07)
export const HIPS = (g = 0) => ellipsoid('hips', [-0.01, 0.765, 0], [0.11 + g, 0.1 + g, 0.15 + g], 0.07)
export const NECK = () => tube('neck', [[0, 1.17, 0], [0.012, 1.42, 0]], [0.052, 0.047], 0.03)

/** the hand's frame: e1 down the hand, e2 toward the thumb (forward), e3 out of the palm (toward the body) */
export function handFrame(s: number) {
  const { wrist } = joints(s)
  const e1 = forearmDir(s)
  let e3 = norm([0, 0, -s])
  e3 = norm(add(e3, e1, -(e3[0] * e1[0] + e3[1] * e1[1] + e3[2] * e1[2])))
  const curl = cross(e1, e3)
  const e2: V3 = curl[0] < 0 ? [-curl[0], -curl[1], -curl[2]] : curl
  const c = add(wrist, e1, 0.05)
  return { e1, e2, e3, c, curl: norm(curl) }
}

export interface HandPts {
  fingers: { pts: V3[]; r: number[] }[]
  thumb: { pts: V3[]; r: number[] }
}
export function handPts(s: number, fat = 0): HandPts {
  const { e1, e2, e3, c } = handFrame(s)
  const offs = [0.028, 0.0095, -0.0095, -0.028]
  const lens = [0.062, 0.07, 0.066, 0.054]
  const fingers = offs.map((o, i) => {
    const b = add(add(c, e1, 0.038), e2, o)
    const L = lens[i]!
    return { pts: [b, add(add(b, e1, L * 0.55), e3, 0.008), add(add(b, e1, L * 0.95), e3, 0.024)], r: [0.0128 + fat, 0.0118 + fat, 0.0105 + fat] }
  })
  const t0 = add(add(c, e2, 0.03), e1, -0.018)
  const t1 = add(add(add(t0, e2, 0.022), e1, 0.026), e3, 0.012)
  const t2 = add(add(add(t1, e1, 0.03), e3, 0.014), e2, -0.004)
  return { fingers, thumb: { pts: [t0, t1, t2], r: [0.0165 + fat, 0.0145 + fat, 0.0125 + fat] } }
}

/** A big cartoon hand hanging at the wrist, palm in, thumb forward; `fat` thickens it (a glove). */
export function handParts(s: number, fat = 0): Part[] {
  const { e1, e2, e3, c } = handFrame(s)
  const h = handPts(s, fat)
  return [
    ellipsoid('palm', c, [0.052 + fat, 0.043 + fat, 0.021 + fat], 0.03, [e1, e2, e3]),
    ...h.fingers.map((f, i) => tube(`finger${i}`, f.pts, f.r, 0.007)),
    tube('thumb', h.thumb.pts, h.thumb.r, 0.012),
  ]
}

export function armParts(s: number): Part[] {
  const j = joints(s)
  return [tube('upperarm', [j.shoulder, j.elbow], [0.045, 0.036], 0), tube('forearm', [j.elbow, j.wrist], [0.036, 0.027], 0.02), ...handParts(s)]
}

export function shinParts(s: number): Part[] {
  const j = joints(s)
  return [tube('shin', [j.ankle, j.calf, j.knee], [0.033, 0.047, 0.043], 0)]
}

/** toes: short, flattened, pointing forward out of the ball; the big toe on the inside, the little one set back */
export function toeSpecs(s: number) {
  return [0, 1, 2, 3, 4].map((i) => {
    const r = [0.0172, 0.0128, 0.012, 0.0112, 0.0104][i]!
    const z = s * (0.1 - 0.037 + i * 0.019 + (i === 0 ? -0.004 : 0))
    const y = r * 0.8 + 0.001
    const tip: V3 = [0.158 - i * 0.008 - (i === 0 ? 0 : 0.007), y, z]
    return { base: [0.098, y + 0.006, z] as V3, tip, c: lerp3([0.098, y, z], tip, 0.6), r }
  })
}

/** a bare foot: a heel, an arched sole widening to the ball, an instep from the ankle, ankle bones and five toes */
export function footParts(s: number): Part[] {
  const j = joints(s)
  const z = s * 0.1
  const parts: Part[] = [
    ellipsoid('heel', [-0.028, 0.036, z], [0.042, 0.036, 0.038], 0),
    ellipsoid('sole', [0.045, 0.028, z + s * 0.002], [0.09, 0.028, 0.046], 0.03),
    ellipsoid('ball', [0.08, 0.024, z + s * 0.002], [0.04, 0.024, 0.056], 0.025),
    tube('instep', [j.ankle, [0.06, 0.05, z]], [0.034, 0.028], 0.03),
    ellipsoid('ankleIn', [0.0, 0.086, z - s * 0.03], [0.013, 0.014, 0.01], 0.012),
    ellipsoid('ankleOut', [-0.006, 0.08, z + s * 0.031], [0.013, 0.014, 0.01], 0.012),
  ]
  // a small blend: each toe reads on its own, with a crease to the next
  for (const t of toeSpecs(s)) parts.push(squashed(tube('toe', [t.base, t.tip], [t.r * 1.05, t.r], 0.005), t.c, [0, 1, 0], 0.78))
  return parts
}

export const legSkin = (s: number) => [...shinParts(s), ...footParts(s)]

/** where `sleeve(s, until)` ends and the way the arm runs there (for hem bands) */
export function sleeveEnd(s: number, until: number): { at: V3; dir: V3 } {
  const j = joints(s)
  return until >= 0 ? { at: lerp3(j.elbow, j.wrist, until), dir: forearmDir(s) } : { at: lerp3(j.shoulder, j.elbow, 1 + until), dir: upperArmDir(s) }
}

/**
 * A sleeve as its own piece: a round cap on the shoulder joint running down the arm, cut square at `until` (0…1 of
 * the forearm, or <0: on the upper arm), radii [cap, elbow, hem]. It rides the arm alone (see Kit.sleeves), turning
 * about the joint under the shirt's shoulder, so raising the arm never stretches cloth between the arm and the side.
 */
export function sleeve(s: number, until: number, r: [number, number, number]): Part {
  const j = joints(s)
  const { at: end, dir } = sleeveEnd(s, until)
  const pts: V3[] = until >= 0 ? [j.shoulder, j.elbow, end] : [j.shoulder, end]
  const radii = until >= 0 ? r : [r[0], r[2]]
  return cut(tube('sleeve', pts, radii, 0), end, dir)
}

/** the shirt's shoulders: a slope from the neck out over each shoulder joint, covering the sleeve's cap */
export const shoulders = (g: number): Part[] => SIDES.map((s) => tube('shoulder', [[0.0, 1.2, s * 0.05], [-0.012, 1.2, s * 0.17]], [0.05 + g, 0.047 + g], 0.05))

/** a torus around the y axis (a cuff, a collar) */
export function ringY(name: string, c: V3, R: number, r: number, k: number, squashX = 1): Part {
  return {
    name,
    k,
    bc: c,
    br: R + r,
    dist(x, y, z) {
      const q = Math.hypot((x - c[0]) / squashX, z - c[2]) - R
      return Math.hypot(q, y - c[1]) - r
    },
    info: NO_INFO,
  }
}

export const neckHole = (y = 1.27, r = 0.068) => ellipsoid('neckhole', [0.025, y, 0], [r, r * 0.9, r], 0)

// ── the rig ──────────────────────────────────────────────────────────────────────────────────────────────────────
export interface BoneDef {
  name: string
  parent: string | null
  pivot: V3
}

export function boneDefs(): BoneDef[] {
  const out: BoneDef[] = [
    { name: 'pelvis', parent: null, pivot: [-0.01, 0.8, 0] },
    { name: 'spine', parent: 'pelvis', pivot: [0, 0.9, 0] },
    { name: 'chest', parent: 'spine', pivot: [0, 1.02, 0] },
    { name: 'neck', parent: 'chest', pivot: [0.005, 1.24, 0] },
    { name: 'head', parent: 'neck', pivot: [0.012, 1.38, 0] },
  ]
  for (const s of SIDES) {
    const n = SIDE_NAME(s)
    const j = joints(s)
    const { e1, c } = handFrame(s)
    const h = handPts(s)
    out.push(
      { name: `upperarm${n}`, parent: 'chest', pivot: j.shoulder },
      { name: `forearm${n}`, parent: `upperarm${n}`, pivot: j.elbow },
      { name: `hand${n}`, parent: `forearm${n}`, pivot: j.wrist },
      { name: `fingers${n}`, parent: `hand${n}`, pivot: add(c, e1, 0.036) },
      { name: `thumb${n}`, parent: `hand${n}`, pivot: h.thumb.pts[0]! },
      { name: `thigh${n}`, parent: 'pelvis', pivot: j.hip },
      { name: `shin${n}`, parent: `thigh${n}`, pivot: j.knee },
      { name: `foot${n}`, parent: `shin${n}`, pivot: j.ankle },
      { name: `toes${n}`, parent: `foot${n}`, pivot: j.ball },
    )
  }
  return out
}
export const BONES = boneDefs()
export const BONE_INDEX = new Map(BONES.map((b, i) => [b.name, i]))

/** per bone, a rough volume: its value is 1 on the body's surface there and grows away from it */
export type Proxy = (x: number, y: number, z: number) => number

export function tubeProxy(segs: { pts: V3[]; r: number[] }[]): Proxy {
  return (x, y, z) => {
    let best = Infinity
    for (const { pts, r } of segs)
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i]!
        const b = pts[i + 1]!
        const ab = sub(b, a)
        const l2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2]
        const t = Math.max(0, Math.min(1, ((x - a[0]) * ab[0] + (y - a[1]) * ab[1] + (z - a[2]) * ab[2]) / l2))
        const d = Math.hypot(x - a[0] - ab[0] * t, y - a[1] - ab[1] * t, z - a[2] - ab[2] * t)
        best = Math.min(best, d / (r[i]! + (r[i + 1]! - r[i]!) * t))
      }
    return best
  }
}
export function ellProxy(c: V3, r: V3, axes: [V3, V3, V3] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]): Proxy {
  return (x, y, z) => {
    const d: V3 = [x - c[0], y - c[1], z - c[2]]
    const l = axes.map((a) => d[0] * a[0] + d[1] * a[1] + d[2] * a[2])
    return Math.hypot(l[0]! / r[0], l[1]! / r[1], l[2]! / r[2])
  }
}
export const minProxy = (...ps: Proxy[]): Proxy => (x, y, z) => Math.min(...ps.map((p) => p(x, y, z)))

export function proxies(): Proxy[] {
  const P = new Map<string, Proxy>()
  P.set('pelvis', ellProxy([-0.01, 0.765, 0], [0.11, 0.1, 0.15]))
  P.set('spine', ellProxy([0.012, 0.885, 0], [0.12, 0.13, 0.155]))
  P.set('chest', ellProxy([0, 1.06, 0], [0.125, 0.17, 0.175]))
  P.set('neck', tubeProxy([{ pts: [[0, 1.2, 0], [0.012, 1.4, 0]], r: [0.05, 0.047] }]))
  P.set('head', ellProxy([0.03, 1.55, 0], [0.19, 0.22, 0.19]))
  for (const s of SIDES) {
    const n = SIDE_NAME(s)
    const j = joints(s)
    const { e1, e2, e3, c } = handFrame(s)
    const h = handPts(s)
    P.set(`upperarm${n}`, tubeProxy([{ pts: [j.shoulder, j.elbow], r: [0.045, 0.036] }]))
    P.set(`forearm${n}`, tubeProxy([{ pts: [j.elbow, j.wrist], r: [0.036, 0.027] }]))
    P.set(`hand${n}`, ellProxy(c, [0.052, 0.043, 0.021], [e1, e2, e3]))
    P.set(`fingers${n}`, tubeProxy(h.fingers))
    P.set(`thumb${n}`, tubeProxy([h.thumb]))
    P.set(`thigh${n}`, tubeProxy([{ pts: [j.hip, j.knee], r: [0.07, 0.048] }]))
    P.set(`shin${n}`, tubeProxy([{ pts: [j.knee, j.calf, j.ankle], r: [0.043, 0.047, 0.033] }]))
    P.set(`foot${n}`, minProxy(ellProxy([-0.028, 0.036, s * 0.1], [0.042, 0.036, 0.038]), ellProxy([0.04, 0.03, s * 0.1], [0.075, 0.03, 0.046])))
    P.set(`toes${n}`, minProxy(ellProxy([0.12, 0.022, s * 0.102], [0.03, 0.022, 0.056]), ...toeSpecs(s).map((t) => tubeProxy([{ pts: [t.base, t.tip], r: [t.r, t.r] }]))))
  }
  return BONES.map((b) => P.get(b.name)!)
}
export const PROXIES = proxies()

/** softmax sharpness over the proxies' values (smaller: sharper joints) */
export const TAU = 0.12

/** the bare body (no clothes): cloth takes its weights from the point of this under it */
export const BODY: Field = fieldOf([CHEST(), BELLY(), HIPS(), NECK(), ...SIDES.flatMap((s) => [...armParts(s), ...legSkin(s)])])
export function onBody(x: number, y: number, z: number): V3 {
  let p: V3 = [x, y, z]
  for (let i = 0; i < 4; i++) {
    const d = BODY(...p)
    const g = gradient(BODY, ...p, 0.003)
    p = [p[0] - g[0] * d, p[1] - g[1] * d, p[2] - g[2] * d]
  }
  return p
}

/**
 * Skin weights for a mesh, from the bones in `allowed` (a single bone: rigid). Top 4 per vertex. With `cloth`, each
 * vertex is weighted like the body point under it, so a loose sleeve moves with the arm inside it (not with the
 * nearer-looking torso) and layers over the same spot (a belt on a tunic, a glove on a sleeve) move as one.
 */
export function skin(geo: THREE.BufferGeometry, allowed: string[], cloth = false, blend = 0) {
  const ids = allowed.map((n) => {
    const i = BONE_INDEX.get(n)
    if (i === undefined) throw new Error(`no bone ${n}`)
    return i
  })
  const pos = geo.attributes.position as THREE.BufferAttribute
  const nb = ids.length
  // every allowed bone's weight per vertex, from the proxies (a softmax)
  let W = new Float32Array(pos.count * nb)
  const vals = new Float64Array(nb)
  for (let v = 0; v < pos.count; v++) {
    const [x, y, z] = cloth ? onBody(pos.getX(v), pos.getY(v), pos.getZ(v)) : [pos.getX(v), pos.getY(v), pos.getZ(v)]
    let lo = Infinity
    for (let k = 0; k < nb; k++) {
      vals[k] = nb === 1 ? 0 : PROXIES[ids[k]!]!(x, y, z)
      lo = Math.min(lo, vals[k]!)
    }
    let sum = 0
    for (let k = 0; k < nb; k++) sum += W[v * nb + k] = Math.exp(-(vals[k]! - lo) / TAU)
    for (let k = 0; k < nb; k++) W[v * nb + k]! /= sum
  }
  // then diffused over the mesh, so every joint (a hip, a knee, an elbow) bends over `blend` of cloth or skin instead
  // of folding along the line where one bone's volume takes over from the next
  if (blend > 0 && nb > 1 && geo.index) {
    const idx = geo.index.array
    const deg = new Uint32Array(pos.count + 1)
    for (let i = 0; i < idx.length; i++) deg[idx[i]! + 1]! += 2
    for (let v = 0; v < pos.count; v++) deg[v + 1]! += deg[v]!
    const nbr = new Uint32Array(deg[pos.count]!)
    const fill = deg.slice(0, pos.count)
    let edge = 0
    for (let t = 0; t < idx.length; t += 3)
      for (let e = 0; e < 3; e++) {
        const a = idx[t + e]!
        const b = idx[t + ((e + 1) % 3)]!
        nbr[fill[a]!++] = b
        nbr[fill[b]!++] = a
        if (t < 3000) edge += Math.hypot(pos.getX(a) - pos.getX(b), pos.getY(a) - pos.getY(b), pos.getZ(a) - pos.getZ(b))
      }
    edge /= Math.min(idx.length, 3000)
    // diffusion spreads by about edge·√steps
    const steps = Math.min(120, Math.ceil((blend / edge) ** 2))
    let next = new Float32Array(W.length)
    for (let it = 0; it < steps; it++) {
      for (let v = 0; v < pos.count; v++) {
        const a = deg[v]!
        const b = deg[v + 1]!
        for (let k = 0; k < nb; k++) {
          let m = 0
          for (let j = a; j < b; j++) m += W[nbr[j]! * nb + k]!
          next[v * nb + k] = b > a ? 0.5 * W[v * nb + k]! + (0.5 * m) / (b - a) : W[v * nb + k]!
        }
      }
      ;[W, next] = [next, W]
    }
  }
  // the top four per vertex
  const index = new Uint16Array(pos.count * 4)
  const weight = new Float32Array(pos.count * 4)
  const order = ids.map((_, k) => k)
  for (let v = 0; v < pos.count; v++) {
    order.sort((a, b) => W[v * nb + b]! - W[v * nb + a]!)
    let sum = 0
    for (let i = 0; i < Math.min(4, nb); i++) sum += W[v * nb + order[i]!]!
    for (let i = 0; i < Math.min(4, nb); i++) {
      index[v * 4 + i] = ids[order[i]!]!
      weight[v * 4 + i] = W[v * nb + order[i]!]! / sum
    }
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4))
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4))
  return geo
}

/**
 * Every piece is meshed on a fine uniform grid, then thinned wherever the surface stays within `error` of it: all the
 * patterns are painted per pixel from the rest position (./paint.ts), so they don't need the triangles.
 */
/** how far bare skin runs on inside a cuff or a hem, so no gap opens when the cloth moves */
const COVERED = 0.03

export const SIMPLIFY: SimplifySettings = { error: 0.003, weights: { normal: 2.5 } }

export const side = (s: number, ...names: string[]) => names.map((n) => `${n}${SIDE_NAME(s)}`)
export const both = (...names: string[]) => SIDES.flatMap((s) => side(s, ...names))
export const TORSO = ['pelvis', 'spine', 'chest', 'neck']
export const ARM = ['upperarm', 'forearm', 'hand', 'fingers', 'thumb']
export const LEG = ['thigh', 'shin', 'foot', 'toes']

// ── fringes ──────────────────────────────────────────────────────────────────────────────────────────────────────
export const hex = (c: string): Rgb => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]

/** strips hanging down from sampled points of a mesh where `keep` says so */
export function hangingFringe(geo: THREE.BufferGeometry, density: number, keep: (p: V3, n: V3) => Rgb | null, lift: number, seed: number): Flap[] {
  const rand = seeded(seed)
  const out: Flap[] = []
  for (const { p, n } of sampleSurface(geo, density, rand)) {
    const r1 = rand()
    const r2 = rand()
    const col = keep(p, n)
    if (!col) continue
    const v = 0.86 + r1 * 0.26
    out.push({ p, n, dir: [0, -1, 0], lift: lift * (0.6 + r2 * 0.8), color: [col[0] * v, col[1] * v, col[2] * v], scale: 0.8 + r2 * 0.4 })
  }
  return out
}

/** the parts every variant builds the same way, collected with their bones */
export class Kit {
  pieces: Piece[] = []
  fringes: Fringe[] = []
  /** bones of the figure's own, after BONES (a prop that moves on its own: the mariachi's guitar); rigid pieces only */
  constructor(private extra: BoneDef[] = []) {}
  /** weighted on the fine mesh (smooth joints), then thinned (see SIMPLIFY) */
  private push(key: string, geo: THREE.BufferGeometry) {
    // meshed pieces only: three's own primitives (the rings, discs and whiskers, which carry uvs) are already lean
    const out = geo.index && !geo.attributes.uv ? simplifyMesh(geo, SIMPLIFY) : geo
    if (out !== geo) geo.dispose()
    this.pieces.push({ key, geo: out })
    return out
  }
  add(key: string, geo: THREE.BufferGeometry, bones: string[], blend = 0.015) {
    return this.push(key, skin(geo, bones, false, blend))
  }
  /** clothing: weighted from the body under it (see skin), its joints blended wider */
  cloth(key: string, geo: THREE.BufferGeometry, bones: string[], blend = 0.045) {
    return this.push(key, skin(geo, bones, true, blend))
  }
  /** two sleeves (see sleeve), each riding its arm only */
  sleeves(key: string, until: number, r: [number, number, number], extra: string[] = []) {
    for (const s of SIDES) this.cloth(key, meshOf([sleeve(s, until, r)], { h: 0.007 }), side(s, 'upperarm', 'forearm', ...extra))
  }
  /** a hard piece riding one bone (the mask and everything on it) */
  rigid(key: string, geo: THREE.BufferGeometry, bone = 'head') {
    const i = this.extra.findIndex((b) => b.name === bone)
    if (i < 0) return this.add(key, geo, [bone])
    const n = (geo.attributes.position as THREE.BufferAttribute).count
    const index = new Uint16Array(n * 4)
    const weight = new Float32Array(n * 4)
    for (let v = 0; v < n; v++) {
      index[v * 4] = BONES.length + i
      weight[v * 4] = 1
    }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4))
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4))
    return this.push(key, geo)
  }
  fringe(key: string, bone: string, look: FlapLook, flaps: Flap[]) {
    this.fringes.push({ key, bone, look, flaps })
  }
  /**
   * Bare arms. With `sleeve` (the sleeves' `until`), only from just inside the cuff down: skin under a sleeve is never
   * seen, and weighted apart from the cloth over it, it pushes through at a bend. Then the skin rides the arm alone:
   * starting down the arm, any share of the chest held it back as the arm rose, and a wedge of it hung into the armpit
   * under the sleeve (the user, on the mariposa). A whole bare arm keeps the chest, for its shoulder.
   */
  bareArms(sleeve?: number) {
    for (const s of SIDES) {
      let parts = armParts(s)
      if (sleeve !== undefined) {
        const { at, dir } = sleeveEnd(s, sleeve)
        parts = parts.map((p) => cut(p, add(at, dir, -COVERED), [-dir[0], -dir[1], -dir[2]]))
      }
      this.add('skin', meshOf(parts, { h: 0.0055 }), sleeve === undefined ? ['chest', ...side(s, ...ARM)] : side(s, ...ARM))
    }
  }
  /**
   * Bare shins and feet. With `hem` (the height where trousers or a skirt stop), only from just inside the hem down: the
   * knee under the cloth came through it mid-stride (the viejito). With `to` (a boot's top), only down to just inside it:
   * the leg in the boot is never seen. A boot that reaches the hem leaves no bare leg at all.
   */
  bareLegs(hem?: number, to?: number) {
    if (hem !== undefined && to !== undefined && to >= hem) return
    for (const s of SIDES) {
      let parts = legSkin(s)
      if (hem !== undefined) parts = parts.map((p) => cut(p, [0, hem + COVERED, 0], [0, 1, 0]))
      if (to !== undefined) parts = parts.map((p) => cut(p, [0, to - COVERED, 0], [0, -1, 0]))
      // fine enough for the toes to stay apart
      this.add('skin', meshOf(parts, { h: 0.0033 }), side(s, 'shin', 'foot', 'toes'))
    }
  }
  neck() {
    this.add('skin', meshOf([NECK()], { h: 0.008 }), ['chest', 'neck', 'head'])
  }
  done<V extends string>(variant: V): Figure<V> {
    return { variant, pieces: this.pieces, fringes: this.fringes, bones: [...BONES, ...this.extra], curl: { R: handFrame(1).curl, L: handFrame(-1).curl } }
  }
}
