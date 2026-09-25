// PROTOTYPE — throwaway look test on the prototype/pinata-animals branch: what should a human look like in the piñata
// garden? The Viva Piñata humans (docs/reference/humans/VP) are plain cartoon people in cloth wearing an oversized,
// hard, crafted mask with a topper on a stalk; the mask is the character. Three looks, one per variant:
//   A · Tecuani — a painted-wood jaguar dance mask with mirror eyes, fangs and a jute fringe; manta clothes, a red faja, bare feet
//   B · Hojalatero — a punched-tin watering-can helmet (the spout is the nose); denim overalls, gloves, boots
//   C · Cartonera — a glazed talavera jar mask with a painted face and a cempasúchil; a huipil and a tissue-paper fringe skirt
// One skeleton for all three (pelvis to finger curls, see BONES); skin and clothes are weighted from the same bone
// volumes and blended over the mesh (see skin), so they bend together; each piece is then thinned (see SIMPLIFY).
// Poses and clips: ./pose.ts. Node-safe: baked on the dev server (see ../paper/bake.ts). After an edit, check the served
// bake is fresh (its list of pieces changes); the shared server can keep serving the old one.
import * as THREE from 'three'
import { type Flap, type FlapLook, type Rgb, sampleSurface, seeded } from '../paper/flaps'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'

export type HumanoVariant = 'A' | 'B' | 'C'

export const VARIANTS: { key: HumanoVariant; name: string }[] = [
  { key: 'A', name: 'Tecuani · painted wood' },
  { key: 'B', name: 'Hojalatero · tin' },
  { key: 'C', name: 'Cartonera · papier-mâché' },
]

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

export interface Humano {
  variant: HumanoVariant
  /** skinned: each geometry carries skinIndex / skinWeight into BONES */
  pieces: Piece[]
  fringes: Fringe[]
  bones: BoneDef[]
  /** per hand, the axis the fingers curl about (in rest space), R = +z */
  curl: { R: V3; L: V3 }
}

// ── extra shapes ─────────────────────────────────────────────────────────────────────────────────────────────────
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)
const NO_INFO = (_x: number, _y: number, _z: number, out: PartInfo) => {
  out.t = 0
  out.a = 0
  out.r = 0
}

/** A box with rounded edges, centre c, half-extents half. */
function rbox(name: string, c: V3, half: V3, round: number, k: number): Part {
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
function rcyl(name: string, c: V3, radius: number, halfH: number, round: number, k: number): Part {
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
function cut(part: Part, at: V3, n: V3): Part {
  const l = Math.hypot(...n)
  const [nx, ny, nz] = [n[0] / l, n[1] / l, n[2] / l]
  return { ...part, dist: (x, y, z) => Math.max(part.dist(x, y, z), (x - at[0]) * nx + (y - at[1]) * ny + (z - at[2]) * nz) }
}

/** `part` where it's also inside `region` (a bib, a strap). */
function within(part: Part, region: Part): Part {
  return { ...part, dist: (x, y, z) => Math.max(part.dist(x, y, z), region.dist(x, y, z)) }
}

/** `part` grown outward by d (cloth over a limb). */
function grown(part: Part, d: number): Part {
  return { ...part, br: part.br + d, dist: (x, y, z) => part.dist(x, y, z) - d }
}

// value noise, for the papier-mâché's lumps
function hash3(x: number, y: number, z: number) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453
  return s - Math.floor(s)
}
function vnoise(x: number, y: number, z: number) {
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

const add = (a: V3, b: V3, s = 1): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s]
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const norm = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

interface MeshOpts {
  /** cell size */
  h: number
  /** carved out of the blend (sockets, mouths, neck holes) */
  holes?: Part[]
  holeK?: number
  /** added to the field (lumps) */
  bumps?: (x: number, y: number, z: number) => number
}

/** The blended parts (minus holes), meshed. */
function meshOf(parts: Part[], { h, holes = [], holeK = 0.008, bumps }: MeshOpts): THREE.BufferGeometry {
  const f = fieldWith(parts, holes, holeK, bumps)
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i]!, p.bc[i]! - p.br - 3 * h)
      hi[i] = Math.max(hi[i]!, p.bc[i]! + p.br + 3 * h)
    }
  return surfaceNets(f, lo, hi, h)
}

function fieldWith(parts: Part[], holes: Part[] = [], holeK = 0.008, bumps?: (x: number, y: number, z: number) => number): Field {
  const base = fieldOf(parts)
  return (x, y, z) => {
    let d = base(x, y, z)
    for (const hole of holes) d = smax(d, -hole.dist(x, y, z), holeK)
    return bumps ? d + bumps(x, y, z) : d
  }
}

/** Thin strands (whiskers) as tubes. */
function strands(paths: V3[][], r: number): THREE.BufferGeometry {
  const geos = paths.map((pts) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 16, r, 6, false))
  return mergeGeos(geos)
}

function mergeGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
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
function unionOf(name: string, parts: Part[]): Part {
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
const SIDES = [1, -1] as const
const SIDE_NAME = (s: number) => (s > 0 ? 'R' : 'L')

function joints(s: number) {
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
const forearmDir = (s: number) => norm(sub(joints(s).wrist, joints(s).elbow))
const upperArmDir = (s: number) => norm(sub(joints(s).elbow, joints(s).shoulder))

/** chest, belly and hips: the core that clothes are grown from */
const CHEST = (g = 0) => ellipsoid('chest', [0, 1.06, 0], [0.125 + g, 0.17 + g, 0.175 + g], 0)
const BELLY = (g = 0) => ellipsoid('belly', [0.012, 0.885, 0], [0.12 + g, 0.13 + g, 0.155 + g], 0.07)
const HIPS = (g = 0) => ellipsoid('hips', [-0.01, 0.765, 0], [0.11 + g, 0.1 + g, 0.15 + g], 0.07)
const NECK = () => tube('neck', [[0, 1.17, 0], [0.012, 1.42, 0]], [0.052, 0.047], 0.03)

/** the hand's frame: e1 down the hand, e2 toward the thumb (forward), e3 out of the palm (toward the body) */
function handFrame(s: number) {
  const { wrist } = joints(s)
  const e1 = forearmDir(s)
  let e3 = norm([0, 0, -s])
  e3 = norm(add(e3, e1, -(e3[0] * e1[0] + e3[1] * e1[1] + e3[2] * e1[2])))
  const curl = cross(e1, e3)
  const e2: V3 = curl[0] < 0 ? [-curl[0], -curl[1], -curl[2]] : curl
  const c = add(wrist, e1, 0.05)
  return { e1, e2, e3, c, curl: norm(curl) }
}

interface HandPts {
  fingers: { pts: V3[]; r: number[] }[]
  thumb: { pts: V3[]; r: number[] }
}
function handPts(s: number, fat = 0): HandPts {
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
function handParts(s: number, fat = 0): Part[] {
  const { e1, e2, e3, c } = handFrame(s)
  const h = handPts(s, fat)
  return [
    ellipsoid('palm', c, [0.052 + fat, 0.043 + fat, 0.021 + fat], 0.03, [e1, e2, e3]),
    ...h.fingers.map((f, i) => tube(`finger${i}`, f.pts, f.r, 0.007)),
    tube('thumb', h.thumb.pts, h.thumb.r, 0.012),
  ]
}

function armParts(s: number): Part[] {
  const j = joints(s)
  return [tube('upperarm', [j.shoulder, j.elbow], [0.045, 0.036], 0), tube('forearm', [j.elbow, j.wrist], [0.036, 0.027], 0.02), ...handParts(s)]
}

function shinParts(s: number): Part[] {
  const j = joints(s)
  return [tube('shin', [j.ankle, j.calf, j.knee], [0.033, 0.047, 0.043], 0)]
}

/** toes: short, flattened, pointing forward out of the ball; the big toe on the inside, the little one set back */
function toeSpecs(s: number) {
  return [0, 1, 2, 3, 4].map((i) => {
    const r = [0.0172, 0.0128, 0.012, 0.0112, 0.0104][i]!
    const z = s * (0.1 - 0.037 + i * 0.019 + (i === 0 ? -0.004 : 0))
    const y = r * 0.8 + 0.001
    const tip: V3 = [0.158 - i * 0.008 - (i === 0 ? 0 : 0.007), y, z]
    return { base: [0.098, y + 0.006, z] as V3, tip, c: lerp3([0.098, y, z], tip, 0.6), r }
  })
}

/** a bare foot: a heel, an arched sole widening to the ball, an instep from the ankle, ankle bones and five toes */
function footParts(s: number): Part[] {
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

const legSkin = (s: number) => [...shinParts(s), ...footParts(s)]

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
function sleeve(s: number, until: number, r: [number, number, number]): Part {
  const j = joints(s)
  const { at: end, dir } = sleeveEnd(s, until)
  const pts: V3[] = until >= 0 ? [j.shoulder, j.elbow, end] : [j.shoulder, end]
  const radii = until >= 0 ? r : [r[0], r[2]]
  return cut(tube('sleeve', pts, radii, 0), end, dir)
}

/** the shirt's shoulders: a slope from the neck out over each shoulder joint, covering the sleeve's cap */
const shoulders = (g: number): Part[] => SIDES.map((s) => tube('shoulder', [[0.0, 1.2, s * 0.05], [-0.012, 1.2, s * 0.17]], [0.05 + g, 0.047 + g], 0.05))

/** a torus around the y axis (a cuff, a collar) */
function ringY(name: string, c: V3, R: number, r: number, k: number, squashX = 1): Part {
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

const neckHole = (y = 1.27, r = 0.068) => ellipsoid('neckhole', [0.025, y, 0], [r, r * 0.9, r], 0)

// ── the rig ──────────────────────────────────────────────────────────────────────────────────────────────────────
export interface BoneDef {
  name: string
  parent: string | null
  pivot: V3
}

function boneDefs(): BoneDef[] {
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
const BONE_INDEX = new Map(BONES.map((b, i) => [b.name, i]))

/** per bone, a rough volume: its value is 1 on the body's surface there and grows away from it */
type Proxy = (x: number, y: number, z: number) => number

function tubeProxy(segs: { pts: V3[]; r: number[] }[]): Proxy {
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
function ellProxy(c: V3, r: V3, axes: [V3, V3, V3] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]): Proxy {
  return (x, y, z) => {
    const d: V3 = [x - c[0], y - c[1], z - c[2]]
    const l = axes.map((a) => d[0] * a[0] + d[1] * a[1] + d[2] * a[2])
    return Math.hypot(l[0]! / r[0], l[1]! / r[1], l[2]! / r[2])
  }
}
const minProxy = (...ps: Proxy[]): Proxy => (x, y, z) => Math.min(...ps.map((p) => p(x, y, z)))

function proxies(): Proxy[] {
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
const PROXIES = proxies()

/** softmax sharpness over the proxies' values (smaller: sharper joints) */
const TAU = 0.12

/** the bare body (no clothes): cloth takes its weights from the point of this under it */
const BODY: Field = fieldOf([CHEST(), BELLY(), HIPS(), NECK(), ...SIDES.flatMap((s) => [...armParts(s), ...legSkin(s)])])
function onBody(x: number, y: number, z: number): V3 {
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
function skin(geo: THREE.BufferGeometry, allowed: string[], cloth = false, blend = 0) {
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
const SIMPLIFY: SimplifySettings = { error: 0.003, weights: { normal: 2.5 } }

const side = (s: number, ...names: string[]) => names.map((n) => `${n}${SIDE_NAME(s)}`)
const both = (...names: string[]) => SIDES.flatMap((s) => side(s, ...names))
const TORSO = ['pelvis', 'spine', 'chest', 'neck']
const ARM = ['upperarm', 'forearm', 'hand', 'fingers', 'thumb']
const LEG = ['thigh', 'shin', 'foot', 'toes']

// ── fringes ──────────────────────────────────────────────────────────────────────────────────────────────────────
const hex = (c: string): Rgb => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]

/** strips hanging down from sampled points of a mesh where `keep` says so */
function hangingFringe(geo: THREE.BufferGeometry, density: number, keep: (p: V3, n: V3) => Rgb | null, lift: number, seed: number): Flap[] {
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
class Kit {
  pieces: Piece[] = []
  fringes: Fringe[] = []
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
    return this.add(key, geo, [bone])
  }
  fringe(key: string, bone: string, look: FlapLook, flaps: Flap[]) {
    this.fringes.push({ key, bone, look, flaps })
  }
  bareArms() {
    for (const s of SIDES) this.add('skin', meshOf(armParts(s), { h: 0.0055 }), ['chest', ...side(s, ...ARM)])
  }
  bareLegs() {
    // fine enough for the toes to stay apart
    for (const s of SIDES) this.add('skin', meshOf(legSkin(s), { h: 0.0033 }), side(s, 'shin', 'foot', 'toes'))
  }
  neck() {
    this.add('skin', meshOf([NECK()], { h: 0.008 }), ['chest', 'neck', 'head'])
  }
  done(variant: HumanoVariant): Humano {
    return { variant, pieces: this.pieces, fringes: this.fringes, bones: BONES, curl: { R: handFrame(1).curl, L: handFrame(-1).curl } }
  }
}

// ── A · Tecuani ──────────────────────────────────────────────────────────────────────────────────────────────────
function buildA(): Humano {
  const K = new Kit()
  K.bareArms()
  K.bareLegs()
  K.neck()

  // the manta shirt: a loose tunic to the hips, and wide elbow-length sleeves on their own
  const tunic: Part[] = [
    CHEST(0.018),
    BELLY(0.02),
    ...shoulders(0.018),
    cut(squashed(tube('tunic', [[0.005, 0.95, 0], [0.005, 0.66, 0]], [0.16, 0.182], 0.08), [0.005, 0.8, 0], [1, 0, 0], 0.8), [0, 0.655, 0], [0, -1, 0]),
  ]
  K.cloth('cloth', meshOf(tunic, { h: 0.0085, holes: [neckHole(), ellipsoid('inside', [0.005, 0.64, 0], [0.108, 0.2, 0.148], 0)], holeK: 0.02 }), TORSO)
  K.sleeves('sleeve', 0.3, [0.064, 0.058, 0.07])

  // manta trousers in one piece (so the seat and the crotch never split), rolled at mid-shin
  const trousers: Part[] = [HIPS(0.016)]
  for (const s of SIDES) {
    const j = joints(s)
    trousers.push(cut(tube('leg', [j.hip, j.knee, [0.002, 0.2, s * 0.1]], [0.08, 0.066, 0.072], 0.02), [0, 0.215, 0], [0, -1, 0]))
    trousers.push(ringY('cuff', [0.002, 0.222, s * 0.1], 0.069, 0.017, 0.012))
  }
  K.cloth('pants', meshOf(trousers, { h: 0.0085 }), ['pelvis', ...both('thigh', 'shin')])

  // the red faja: a woven band standing clear of the tunic round the waist, weighted like the tunic under it
  const faja: Part[] = [
    cut(cut(squashed(tube('faja', [[0.005, 0.9, 0], [0.005, 0.73, 0]], [0.198, 0.2], 0), [0.005, 0.8, 0], [1, 0, 0], 0.84), [0, 0.87, 0], [0, 1, 0]), [0, 0.755, 0], [0, -1, 0]),
  ]
  // knotted at the front of the left hip, two loose tails hanging down over the tunic
  const z0 = -0.095
  faja.push(ellipsoid('knot', [0.158, 0.81, z0], [0.024, 0.034, 0.036], 0.015))
  faja.push(squashed(tube('tail1', [[0.16, 0.8, z0 + 0.012], [0.172, 0.7, z0 + 0.02], [0.178, 0.6, z0 + 0.024]], [0.024, 0.022, 0.021], 0.012), [0.17, 0.7, z0], [1, 0, 0.15], 0.3))
  faja.push(squashed(tube('tail2', [[0.16, 0.8, z0 - 0.012], [0.17, 0.71, z0 - 0.026], [0.174, 0.63, z0 - 0.034]], [0.022, 0.02, 0.019], 0.012), [0.17, 0.71, z0], [1, 0, -0.15], 0.3))
  const fajaGeo = K.cloth('cloth2', meshOf(faja, { h: 0.0055 }), [...TORSO])
  const red = hex('#b3262a')
  K.fringe('fajaEnds', 'pelvis', { width: 0.007, length: 0.05, curl: 0.05, silhouette: null }, hangingFringe(fajaGeo, 16000, (p) => (p[1] < 0.64 && p[1] > 0.585 && p[0] > 0.14 ? red : null), 0.05, 9))

  // a turquoise paliacate: a roll round the neck and a triangle lying on the chest
  const bandana: Part[] = [
    ringY('collar', [0.012, 1.232, 0], 0.062, 0.018, 0, 0.95),
    within(unionOf('chestcloth', [CHEST(0.032), BELLY(0.034), ...shoulders(0.032)]), {
      name: 'triangle',
      k: 0,
      bc: [0.1, 1.16, 0],
      br: 0.2,
      dist: (x, y, z) => Math.max(y - 1.262, (Math.abs(z) - 0.5526 * (y - 1.07)) / 1.142, 0.03 - x),
      info: NO_INFO,
    }),
  ]
  K.cloth('cloth3', meshOf(bandana, { h: 0.006 }), ['chest', 'neck'])

  // the mask: a carved block head with a muzzle, a nose ridge, cupped ears, sockets and an open fanged mouth
  const core: Part[] = [
    rbox('head', [0.035, 1.52, 0], [0.15, 0.2, 0.162], 0.095, 0),
    rbox('muzzle', [0.165, 1.435, 0], [0.078, 0.088, 0.118], 0.06, 0.05),
    ...SIDES.map((s) =>
      squashed(
        tube('ear', [[0.0, 1.62, s * 0.1], [-0.01, 1.77, s * 0.165], [-0.03, 1.89, s * 0.21]], [0.072, 0.05, 0.016], 0.045),
        [-0.01, 1.76, s * 0.16],
        [1, 0, 0.12 * s],
        0.6,
        { lateral: [0, 0, 1], amount: 2.5 },
      ),
    ),
  ]
  const plain = fieldOf(core)
  const ridgePts = [1.71, 1.64, 1.56, 1.5].map((y) => {
    const { p, n } = hitSurface(plain, [0.6, y, 0], [-1, 0, 0])
    return add(p, n, 0.004)
  })
  core.push(tube('ridge', ridgePts, [0.02, 0.023, 0.026, 0.028], 0.014))
  const eyes = SIDES.map((s) => hitSurface(plain, [0.6, 1.585, s * 0.084], [-1, 0, 0]))
  const mouth = rbox('mouth', [0.252, 1.388, 0], [0.04, 0.021, 0.082], 0.012, 0)
  const holes = [...eyes.map((e) => ellipsoid('socket', add(e.p, e.n, 0.022), [0.05, 0.05, 0.05], 0)), mouth]
  const maskGeo = K.rigid('mask', meshOf(core, { h: 0.0065, holes, holeK: 0.008 }))

  // mirror eyes in red rings, a pink tongue, four fangs
  for (const e of eyes) {
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...e.n))
    const at = add(e.p, e.n, -0.012)
    const disk = new THREE.CylinderGeometry(0.037, 0.037, 0.008, 40)
    disk.applyQuaternion(q).translate(...at)
    K.rigid('mirror', disk)
    const pupil = new THREE.CylinderGeometry(0.011, 0.011, 0.004, 24)
    pupil.applyQuaternion(q).translate(...add(at, e.n, 0.005))
    K.rigid('pupil', pupil)
    const ring = new THREE.TorusGeometry(0.046, 0.0095, 12, 48)
    ring.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...e.n)))
    ring.translate(...add(e.p, e.n, -0.004))
    K.rigid('ring', ring)
  }
  const tongue = squashed(
    tube('tongue', [[0.215, 1.388, 0], [0.265, 1.382, 0], [0.292, 1.33, 0], [0.288, 1.275, 0]], [0.028, 0.034, 0.035, 0.026], 0.02),
    [0.28, 1.33, 0],
    [1, 0.15, 0],
    0.38,
  )
  K.rigid('tongue', meshOf([tongue], { h: 0.005 }))
  const teeth: Part[] = []
  for (const s of SIDES) {
    teeth.push(tube('fang', [[0.25, 1.41, s * 0.071], [0.26, 1.357, s * 0.069]], [0.012, 0.002], 0))
    teeth.push(tube('lowfang', [[0.252, 1.366, s * 0.048], [0.26, 1.405, s * 0.048]], [0.0095, 0.002], 0))
  }
  K.rigid('tooth', meshOf(teeth, { h: 0.0035 }))

  // whiskers, three a side
  const paths: V3[][] = []
  for (const s of SIDES) {
    const { p } = hitSurface(plain, [0.2, 1.43, s * 0.6], [0, 0, -s])
    for (const j of [-1, 0, 1]) paths.push([add(p, [0.01, j * 0.014, 0]), add(p, [-0.01, j * 0.02 + 0.005, s * 0.09]), add(p, [-0.045, j * 0.04 - 0.008, s * 0.2])])
  }
  K.rigid('whisker', strands(paths, 0.0024))

  // the topper: a sprout on a stalk
  const sprout: Part[] = [
    tube('stalk', [[0.02, 1.7, 0], [0.0, 1.84, 0], [0.028, 1.96, 0]], [0.02, 0.0135, 0.011], 0),
    squashed(tube('leaf1', [[0.028, 1.955, 0], [0.09, 2.0, 0.035], [0.17, 2.0, 0.06], [0.22, 1.975, 0.075]], [0.01, 0.052, 0.04, 0.006], 0.014), [0.12, 1.99, 0.045], [0.25, 1, -0.2], 0.3, { lateral: [0, 0, 1], amount: 5 }),
    squashed(tube('leaf2', [[0.028, 1.955, 0], [-0.03, 2.02, -0.05], [-0.09, 2.07, -0.1], [-0.13, 2.08, -0.13]], [0.01, 0.046, 0.035, 0.006], 0.014), [-0.06, 2.04, -0.08], [-0.25, 1, 0.1], 0.3, { lateral: [1, 0, 0], amount: 5 }),
  ]
  K.rigid('leaf', meshOf(sprout, { h: 0.005 }))

  // ixtle (jute) fringe round the back and sides of the mask
  const straw = hex('#cdb07a')
  K.fringe('jute', 'head', { width: 0.012, length: 0.15, curl: 0.12, silhouette: null }, hangingFringe(maskGeo, 5200, (p) => (p[0] < 0.02 && p[1] > 1.36 && p[1] < 1.66 ? straw : null), 0.12, 7))
  return K.done('A')
}

// ── B · Hojalatero ───────────────────────────────────────────────────────────────────────────────────────────────
function buildB(): Humano {
  const K = new Kit()
  K.neck()

  // an orange work shirt: long sleeves, a plain rolled crew collar
  const shirt: Part[] = [CHEST(0.012), BELLY(0.01), ...shoulders(0.012), ringY('collar', [0.012, 1.232, 0], 0.057, 0.017, 0.012, 0.95)]
  K.cloth('cloth2', meshOf(shirt, { h: 0.0085 }), TORSO)
  K.sleeves('cloth2', 0.9, [0.058, 0.049, 0.045], ['hand'])

  // denim overalls in one piece: trousers to the boots, a waist, a bib and two straps over the shoulders to the back
  const torsoCloth = (g: number) => unionOf('torsocloth', [CHEST(g), BELLY(g + 0.006), ...shoulders(g)])
  const overalls: Part[] = [HIPS(0.022), cut(BELLY(0.026), [0, 0.965, 0], [0, 1, 0]), within(torsoCloth(0.026), rbox('bib', [0.12, 1.0, 0], [0.08, 0.125, 0.1], 0.02, 0))]
  for (const s of SIDES) overalls.push(within(torsoCloth(0.03), rbox('strap', [-0.01, 1.09, s * 0.082], [0.2, 0.21, 0.022], 0.006, 0)))
  for (const s of SIDES) {
    const j = joints(s)
    overalls.push(cut(tube('leg', [j.hip, j.knee, [0.0, 0.11, s * 0.1]], [0.084, 0.074, 0.075], 0.02), [0, 0.1, 0], [0, -1, 0]))
  }
  // one piece, so the seat, the crotch and the waist move as one cloth
  K.cloth('cloth', meshOf(overalls, { h: 0.0085 }), [...TORSO, ...both('thigh', 'shin')])

  // brass buttons on the bib's corners
  const buttons: Part[] = SIDES.map((s) => {
    const { p, n } = hitSurface(fieldWith([torsoCloth(0.026)]), [0.5, 1.1, s * 0.082], [-1, 0, 0])
    return ellipsoid('button', add(p, n, 0.008), [0.013, 0.013, 0.013], 0)
  })
  K.rigid('brass', meshOf(buttons, { h: 0.003 }), 'chest')

  // chunky leather boots: a round toe cap, a heel, a welt round the sole
  for (const s of SIDES) {
    const z = s * 0.1
    const boot: Part[] = [
      ellipsoid('heel', [-0.03, 0.052, z], [0.056, 0.052, 0.062], 0),
      ellipsoid('vamp', [0.05, 0.048, z], [0.1, 0.048, 0.068], 0.04),
      ellipsoid('toecap', [0.112, 0.046, z + s * 0.004], [0.06, 0.046, 0.072], 0.04),
      tube('shaft', [[0, 0.07, z], [0.0, 0.2, z]], [0.066, 0.068], 0.04),
      ellipsoid('welt', [0.04, 0.013, z], [0.148, 0.014, 0.08], 0.008),
    ]
    K.cloth('boot', meshOf(boot, { h: 0.0065 }), side(s, 'shin', 'foot'))
  }

  // yellow work gloves with flared cuffs, over the sleeves
  for (const s of SIDES) {
    const { wrist } = joints(s)
    const d = forearmDir(s)
    const cuff = cut(tube('cuff', [add(wrist, d, -0.045), add(wrist, d, 0.02)], [0.05, 0.036], 0.02), add(wrist, d, -0.045), [-d[0], -d[1], -d[2]])
    K.cloth('glove', meshOf([cuff, ...handParts(s, 0.004)], { h: 0.0055 }), side(s, 'forearm', 'hand', 'fingers', 'thumb'))
  }

  // the helmet: a watering can with a domed lid, the spout for a nose, the handle behind as the topper
  const can: Part[] = [
    rcyl('can', [0.02, 1.51, 0], 0.186, 0.225, 0.05, 0),
    ellipsoid('lid', [0.02, 1.728, 0], [0.145, 0.04, 0.145], 0.02),
    ellipsoid('knob', [0.02, 1.78, 0], [0.024, 0.024, 0.024], 0.012),
    tube('spout', [[0.18, 1.47, 0], [0.31, 1.54, 0], [0.4, 1.7, 0]], [0.04, 0.028, 0.022], 0.03),
    tube('handle', [[-0.08, 1.72, 0], [-0.19, 1.8, 0], [-0.28, 1.7, 0], [-0.275, 1.52, 0], [-0.16, 1.44, 0]], [0.019, 0.019, 0.019, 0.019, 0.019], 0.015),
  ]
  // the sprinkler rose at the spout's tip, facing along it
  const sd = norm([0.09, 0.16, 0])
  can.push(ellipsoid('rose', add([0.4, 1.7, 0], sd, 0.028), [0.03, 0.054, 0.054], 0.014, [sd, norm(cross(sd, [0, 0, 1])), [0, 0, 1]]))
  // embossed brows: tin pressed out in an arch over each eye
  for (const s of SIDES) can.push(tube('brow', [[0.19, 1.645, s * 0.045], [0.2, 1.662, s * 0.09], [0.19, 1.652, s * 0.132]], [0.009, 0.011, 0.008], 0.008))
  const eyeHoles = SIDES.map((s) => tube('eyehole', [[0.12, 1.59, s * 0.088], [0.32, 1.59, s * 0.088]], [0.047, 0.047], 0))
  // a grille that smiles: slots on a curve, lowest in the middle
  const grille = [-2, -1, 0, 1, 2].map((i) => rbox('slot', [0.205, 1.372 + 0.006 * i * i, i * 0.03], [0.03, 0.028 - 0.002 * Math.abs(i), 0.0075], 0.006, 0))
  K.rigid('mask', meshOf(can, { h: 0.0065, holes: [...eyeHoles, ...grille], holeK: 0.005 }))

  // eyes behind the holes: whites and pupils, looking a little in and up, under tin lids
  const eyes: Part[] = []
  const pupils: Part[] = []
  const lids: Part[] = []
  for (const s of SIDES) {
    eyes.push(ellipsoid('eye', [0.16, 1.59, s * 0.088], [0.046, 0.046, 0.046], 0))
    pupils.push(ellipsoid('pupil', [0.2, 1.594, s * 0.081], [0.01, 0.021, 0.018], 0))
    lids.push(cut(ellipsoid('lid', [0.162, 1.592, s * 0.088], [0.05, 0.05, 0.05], 0), [0, 1.612, 0], [0, -1, 0]))
  }
  K.rigid('eyeWhite', meshOf(eyes, { h: 0.004 }))
  K.rigid('pupil', meshOf(pupils, { h: 0.0025 }))
  K.rigid('lidTin', meshOf(lids, { h: 0.004 }))
  // punched-tin rims round the eye holes
  for (const s of SIDES) {
    const ring = new THREE.TorusGeometry(0.053, 0.008, 12, 48)
    ring.rotateY(Math.PI / 2)
    ring.translate(0.2, 1.59, s * 0.088)
    K.rigid('mask', ring)
  }
  return K.done('B')
}

// ── C · Cartonera ────────────────────────────────────────────────────────────────────────────────────────────────
function buildC(): Humano {
  const K = new Kit()
  K.bareArms()
  K.bareLegs()
  K.neck()

  // huaraches: a sole and woven straps
  for (const s of SIDES) {
    const z = s * 0.1
    const foot = unionOf('foot', legSkin(s))
    const band = (name: string, c: V3, half: V3) => within(grown(foot, 0.0038), rbox(name, c, half, 0.002, 0))
    const sandal: Part[] = [
      ellipsoid('sole', [0.05, 0.006, z + s * 0.002], [0.13, 0.009, 0.064], 0),
      band('toeStrap', [0.092, 0.05, z], [0.007, 0.045, 0.08]),
      band('instepStrap', [0.04, 0.04, z], [0.007, 0.036, 0.08]),
      band('ankleStrap', [0, 0.078, z], [0.08, 0.006, 0.08]),
    ]
    K.cloth('sole', meshOf(sandal, { h: 0.004 }), side(s, 'foot', 'toes'))
  }

  // the huipil: soft and loose, flaring a little over the skirt, with short wide sleeves
  const huipil: Part[] = [
    CHEST(0.024),
    BELLY(0.016),
    ...shoulders(0.024),
    cut(squashed(tube('flare', [[0.005, 0.95, 0], [0.005, 0.84, 0]], [0.148, 0.172], 0.05), [0.005, 0.9, 0], [1, 0, 0], 0.82), [0, 0.835, 0], [0, -1, 0]),
  ]
  K.cloth('cloth', meshOf(huipil, { h: 0.0085, holes: [neckHole(1.26, 0.066), ellipsoid('inside', [0.005, 0.79, 0], [0.1, 0.1, 0.14], 0)], holeK: 0.02 }), TORSO)
  K.sleeves('cloth', -0.4, [0.07, 0.07, 0.085])

  // the skirt: a bell under tiers of tissue-paper fringe
  const skirt = [cut(squashed(tube('skirt', [[0, 0.92, 0], [0, 0.55, 0], [0, 0.18, 0]], [0.14, 0.222, 0.27], 0), [0, 0.55, 0], [1, 0, 0], 0.86), [0, 0.2, 0], [0, -1, 0])]
  const skirtField = fieldWith(skirt)
  K.add('cloth2', meshOf(skirt, { h: 0.009 }), ['pelvis'])
  const TIERS = ['#d6247f', '#f27eb4', '#7b3fb3', '#2fb4c6', '#f6c445'].map(hex)
  const tissue: Flap[] = []
  const rand = seeded(21)
  ;[0.855, 0.725, 0.595, 0.465, 0.335].forEach((y, i) => {
    const r = 0.14 + ((0.92 - y) / 0.72) * 0.13
    const n = Math.round((2 * Math.PI * r) / 0.012)
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 2 * Math.PI + i * 0.37
      const dir: V3 = [Math.cos(a), 0, Math.sin(a)]
      const hit = hitSurface(skirtField, [dir[0] * 0.5, y, dir[2] * 0.5], [-dir[0], 0, -dir[2]], 0.6)
      const v = 0.86 + rand() * 0.26
      const c = TIERS[i]!
      tissue.push({ p: add(hit.p, hit.n, 0.004 + i * 0.001), n: hit.n, dir: [0, -1, 0], lift: 0.08 + rand() * 0.14, color: [c[0] * v, c[1] * v, c[2] * v], scale: 0.9 + rand() * 0.2 })
    }
  })
  K.fringe('tissue', 'pelvis', { width: 0.02, length: 0.15, curl: 0.08, silhouette: null }, tissue)

  // the mask: a glazed talavera jar — a round body, a beaded shoulder, a waisted neck, a rolled lip with an opening
  // for the flower, and a foot ring round its lower edge
  const jar: Part[] = [
    ellipsoid('body', [0.03, 1.478, 0], [0.172, 0.178, 0.176], 0),
    ringY('base', [0.024, 1.322, 0], 0.118, 0.02, 0.03),
    tube('neck', [[0.002, 1.6, 0], [-0.005, 1.72, 0], [-0.008, 1.79, 0]], [0.1, 0.056, 0.05], 0.05),
    ringY('shoulder', [0.004, 1.628, 0], 0.078, 0.014, 0.02),
    cut(tube('mouth', [[-0.008, 1.79, 0], [-0.009, 1.86, 0]], [0.05, 0.08], 0.02), [0, 1.858, 0], [0, 1, 0]),
    ringY('rim', [-0.009, 1.858, 0], 0.074, 0.013, 0.012),
    ellipsoid('nose', [0.197, 1.476, 0], [0.028, 0.036, 0.024], 0.03),
  ]
  K.rigid('mask', meshOf(jar, { h: 0.006, holes: [ellipsoid('opening', [-0.009, 1.875, 0], [0.062, 0.03, 0.062], 0)], holeK: 0.01 }))

  // black hair: combed down flat at the nape under the jar, parted into two braids over the shoulders tied with ribbon
  const hair: Part[] = [ellipsoid('nape', [-0.07, 1.36, 0], [0.08, 0.07, 0.14], 0)]
  // the nape rides the head (it sits under the jar); the braids hang from it onto the chest
  const bunCount = hair.length
  const bows: Part[] = []
  for (const s of SIDES) {
    const path: V3[] = [[-0.06, 1.34, s * 0.13], [0.02, 1.27, s * 0.19], [0.14, 1.17, s * 0.2], [0.19, 1.04, s * 0.18], [0.2, 0.93, s * 0.165]]
    let prev = path[0]!
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]!
      const b = path[i]!
      const steps = Math.ceil(Math.hypot(...sub(b, a)) / 0.028)
      for (let k = 1; k <= steps; k++) {
        const p = lerp3(a, b, k / steps)
        const lr = hair.length % 2 ? 1 : -1
        const sd2 = norm(cross(norm(sub(p, prev)), [1, 0, 0]))
        // lobes shrink toward the tail
        const r = 0.027 - 0.006 * ((i - 1 + k / steps) / (path.length - 1))
        hair.push(squashed(ellipsoid('lobe', add(p, sd2, lr * 0.008), [r, r, r], 0.006), add(p, sd2, lr * 0.008), norm(sub(p, prev)), 0.8))
        prev = p
      }
    }
    // the tail: a tapered tuft past the last plait, tied off with a ribbon bow just above it
    const end = path[path.length - 1]!
    const dir = norm(sub(end, path[path.length - 2]!))
    hair.push(tube('tuft', [end, add(end, dir, 0.045)], [0.019, 0.006], 0.012))
    const tie = add(end, dir, -0.03)
    hair.push(ellipsoid('tie', tie, [0.016, 0.016, 0.016], 0.006))
    // the bow on the braid's front
    let out = norm(cross(dir, [0, 0, 1]))
    if (out[0] < 0) out = [-out[0], -out[1], -out[2]]
    bows.push(ellipsoid('knotbow', add(tie, out, 0.022), [0.009, 0.009, 0.009], 0.004))
    bows.push(ellipsoid('bow1', add(add(tie, out, 0.024), [0, 0.006, s * 0.022]), [0.008, 0.013, 0.018], 0.006))
    bows.push(ellipsoid('bow2', add(add(tie, out, 0.024), [0, 0.006, -s * 0.022]), [0.008, 0.013, 0.018], 0.006))
  }
  K.rigid('hair', meshOf(hair.slice(0, bunCount), { h: 0.005 }))
  K.cloth('hair', meshOf(hair.slice(bunCount), { h: 0.005 }), ['head', 'neck', 'chest'])
  K.cloth('ribbon', meshOf(bows, { h: 0.004 }), ['head', 'neck', 'chest'])

  // the topper: a cempasúchil standing in the jar's mouth
  K.rigid('leaf', meshOf([tube('stem', [[-0.009, 1.84, 0], [0.0, 1.95, 0]], [0.013, 0.011], 0)], { h: 0.004 }))
  const flowerC: V3 = [0.0, 1.99, 0]
  K.rigid('flower', meshOf([ellipsoid('flower', flowerC, [0.052, 0.046, 0.052], 0)], { h: 0.004 }))
  const petals: Flap[] = []
  const pr = seeded(5)
  const N = 170
  for (let i = 0; i < N; i++) {
    // a Fibonacci sphere, upper part only
    const y = 1 - (i / (N - 1)) * 1.3
    const rr = Math.sqrt(Math.max(0, 1 - y * y))
    const a = i * 2.39996
    const n: V3 = [Math.cos(a) * rr, y, Math.sin(a) * rr]
    const p = add(flowerC, [n[0] * 0.05, n[1] * 0.044, n[2] * 0.05])
    const col = pr() < 0.35 ? hex('#ffb300') : hex('#f57c00')
    const v = 0.88 + pr() * 0.2
    petals.push({ p, n, dir: norm(add([0, -1, 0], n, 0.2)), lift: 0.7 + pr() * 0.4, color: [col[0] * v, col[1] * v, col[2] * v], scale: 0.85 + pr() * 0.3 })
  }
  K.fringe('petals', 'head', { width: 0.03, length: 0.034, curl: 0.3, silhouette: null }, petals)
  return K.done('C')
}

export function buildHumano(variant: HumanoVariant): Humano {
  return variant === 'B' ? buildB() : variant === 'C' ? buildC() : buildA()
}
