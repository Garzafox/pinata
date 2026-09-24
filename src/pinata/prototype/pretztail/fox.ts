// PROTOTYPE — Pretztail, the piñata fox, built procedurally for one pose at a time.
//   body    — one smooth implicit surface (sdf.ts), fox space: +x forward (nose), +y up, +z the fox's left.
//             Eye sockets, the mouth groove and the flat nose cut are carved into it.
//   regions — a 3D grid of band regions (red / orange / yellow / white / heart) painted per part along each
//             limb's axis; the body shader (tileMaterial.ts) lays shingled paper tiles over it
//   strips  — for the fringe view: instanced paper strips lying down the surface, coloured from the same regions
import * as THREE from 'three'
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js'
import type { EyeSpec } from '../paper/Eye'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'

export type View = 'side' | 'threequarter' | 'fringe'

/** One paper tile: a little wider than tall (fox units; the skull is ~0.5 across). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size. */
const MESH_H = 0.013

type LegKey = 'FL' | 'FR' | 'BL' | 'BR'
interface Pose {
  torso: { front: V3; back: V3; rFront: number; rBack: number }
  /** cranium centre */
  head: V3
  /** + = nose up (rad) */
  pitch: number
  /** + = nose turned toward the fox's left (+z) */
  yaw: number
  /** ear lean back from the head's up axis, and outward (rad), [left, right] */
  earBack: [number, number]
  earSplay: [number, number]
  /** tail control points, root → tip */
  tail: V3[]
  /** hip → knee → paw */
  legs: Record<LegKey, V3[]>
  /** leg radius at each leg point */
  legR: number[]
  /** mouth slightly open (pink inside) */
  mouthOpen: boolean
  /** lip line thickness */
  lipR: number
  /** snout length multiplier */
  snout: number
  /** how far each ear blade's face turns outward from straight ahead (rad) */
  earFace: number
  /** tail girth multiplier */
  tailGirth: number
}

const POSES: Record<View, Pose> = {
  // standing, seen from the front-right
  threequarter: {
    torso: { front: [0.1, 0.46, 0], back: [-0.18, 0.44, 0], rFront: 0.15, rBack: 0.135 },
    head: [0.36, 0.78, 0],
    pitch: -0.16,
    yaw: 0.18,
    earBack: [0.08, 0.04],
    earSplay: [0.14, 0.14],
    tail: [
      [-0.2, 0.47, 0],
      [-0.57, 0.52, 0],
      [-0.97, 0.58, 0],
      [-1.37, 0.64, 0],
      [-1.75, 0.7, 0],
    ],
    legs: {
      FL: [[0.1, 0.4, 0.085], [0.11, 0.22, 0.09], [0.12, 0.06, 0.09]],
      FR: [[0.1, 0.4, -0.085], [0.11, 0.22, -0.09], [0.12, 0.06, -0.09]],
      BL: [[-0.18, 0.38, 0.085], [-0.19, 0.22, 0.09], [-0.2, 0.06, 0.09]],
      BR: [[-0.18, 0.38, -0.085], [-0.19, 0.22, -0.09], [-0.2, 0.06, -0.09]],
    },
    legR: [0.066, 0.06, 0.06],
    mouthOpen: true,
    lipR: 0.006,
    snout: 1,
    earFace: 0.3,
    tailGirth: 1.12,
  },
  // leaping, seen from the fox's left
  side: {
    torso: { front: [0.12, 0.45, 0], back: [-0.2, 0.43, 0], rFront: 0.15, rBack: 0.135 },
    head: [0.5, 0.7, 0],
    pitch: -0.06,
    yaw: 0,
    earBack: [0.8, 1.0],
    earSplay: [0.1, 0.1],
    tail: [
      [-0.26, 0.5, 0],
      [-0.62, 0.59, 0],
      [-1.0, 0.69, 0],
      [-1.38, 0.79, 0],
      [-1.72, 0.88, 0],
    ],
    // hip → knee/elbow → wrist → paw: front legs reach forward and down, hind legs fold back with a knee
    legs: {
      FL: [[0.1, 0.36, 0.08], [0.2, 0.22, 0.09], [0.3, 0.08, 0.1], [0.36, 0.05, 0.1]],
      FR: [[0.05, 0.36, -0.08], [0.12, 0.2, -0.09], [0.2, 0.06, -0.1], [0.26, 0.03, -0.1]],
      BL: [[-0.2, 0.36, 0.08], [-0.1, 0.2, 0.09], [-0.24, 0.1, 0.1], [-0.31, 0.06, 0.1]],
      BR: [[-0.16, 0.36, -0.08], [-0.05, 0.19, -0.09], [-0.18, 0.07, -0.1], [-0.25, 0.03, -0.1]],
    },
    legR: [0.075, 0.062, 0.05, 0.058],
    mouthOpen: false,
    lipR: 0.006,
    snout: 1,
    earFace: 0.85,
    tailGirth: 0.96,
  },
  // flying/sitting: legs tucked, tail curled up behind, seen from the front-left
  fringe: {
    torso: { front: [0.1, 0.54, 0], back: [-0.1, 0.43, 0], rFront: 0.15, rBack: 0.135 },
    head: [0.3, 0.82, 0],
    pitch: -0.08,
    yaw: 0.35,
    earBack: [0.04, 0.04],
    earSplay: [0.12, 0.12],
    tail: [
      [-0.14, 0.44, -0.04],
      [-0.38, 0.48, -0.1],
      [-0.56, 0.68, -0.14],
      [-0.58, 0.94, -0.15],
      [-0.48, 1.16, -0.14],
      [-0.34, 1.3, -0.12],
    ],
    legs: {
      FL: [[0.1, 0.46, 0.08], [0.2, 0.37, 0.09], [0.15, 0.29, 0.1]],
      FR: [[0.1, 0.46, -0.08], [0.22, 0.38, -0.09], [0.18, 0.3, -0.1]],
      BL: [[-0.08, 0.4, 0.1], [0.04, 0.34, 0.13], [0.0, 0.27, 0.12]],
      BR: [[-0.08, 0.4, -0.1], [0.04, 0.34, -0.13], [0.0, 0.27, -0.12]],
    },
    legR: [0.066, 0.06, 0.06],
    mouthOpen: false,
    lipR: 0.009,
    snout: 1.3,
    earFace: 0.55,
    tailGirth: 1,
  },
}

// ── shape ───────────────────────────────────────────────────────────────────
/** Tail radius along its length: a thick carrot — narrows only near the body, wide to a rounded tip. */
const TAIL_R: [number, number][] = [
  [0, 0.09],
  [0.12, 0.13],
  [0.3, 0.215],
  [0.5, 0.275],
  [0.7, 0.305],
  [0.84, 0.285],
  [0.94, 0.21],
  [1, 0.09],
]
const lerpTable = (tab: [number, number][], t: number) => {
  for (let i = 1; i < tab.length; i++) {
    const [t1, v1] = tab[i]!
    const [t0, v0] = tab[i - 1]!
    if (t <= t1) return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0)
  }
  return tab[tab.length - 1]![1]
}

interface HeadFrame {
  c: THREE.Vector3
  /** head-local (x forward, y up, z left) → fox space */
  at(l: V3): V3
  dir(l: V3): V3
}
function headFrame(p: Pose): HeadFrame {
  const c = new THREE.Vector3(...p.head)
  // yaw about y, then pitch about z
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -p.yaw, p.pitch, 'YZX'))
  const v = new THREE.Vector3()
  return {
    c,
    at: (l) => v.set(...l).applyQuaternion(q).add(c).toArray() as V3,
    dir: (l) => v.set(...l).applyQuaternion(q).normalize().toArray() as V3,
  }
}

// head-local landmarks
const SKULL: V3 = [0.29, 0.26, 0.25]
const SNOUT: { p: V3; r: number }[] = [
  { p: [0.12, -0.05, 0], r: 0.2 },
  { p: [0.46, -0.085, 0], r: 0.11 },
  { p: [0.8, -0.11, 0], r: 0.04 },
]
/** the snout stretched by the pose's multiplier (from its root at head-local x = 0.12) */
const stretch = (x: number, k: number) => (x <= SNOUT[0]!.p[0] ? x : SNOUT[0]!.p[0] + (x - SNOUT[0]!.p[0]) * k)
const snoutOf = (k: number) => SNOUT.map((s) => ({ p: [stretch(s.p[0], k), s.p[1], s.p[2]] as V3, r: s.r }))
/** where the snout is cut off flat for the nose cap (head-local x), and the cap's facing */
const NOSE_X = 0.72
const NOSE_N: V3 = [1, -0.4, 0]
const EAR_LEN = 1.08
/** ear half-width along its length (it's flattened into a blade) */
const EAR_R: [number, number][] = [
  [0, 0.17],
  [0.3, 0.155],
  [0.65, 0.095],
  [1, 0.004],
]
const EAR_FLAT = 0.4
/** how much the blade's front face is cupped */
const EAR_CUP = 0.9

function buildParts(p: Pose): { parts: Part[]; earTips: V3[] } {
  const H = headFrame(p)
  const axes: [V3, V3, V3] = [H.dir([1, 0, 0]), H.dir([0, 1, 0]), H.dir([0, 0, 1])]
  const parts: Part[] = []
  const earTips: V3[] = []
  const t = p.torso
  parts.push(tube('torso', [t.front, t.back], [t.rFront, t.rBack], 0))
  parts.push(ellipsoid('head', H.c.toArray() as V3, SKULL, 0.1, axes))
  parts.push(ellipsoid('cheek', H.at([0.1, -0.12, 0]), [0.22, 0.13, 0.2], 0.08, axes))
  const snout = snoutOf(p.snout)
  parts.push(tube('snout', snout.map((s) => H.at(s.p)), snout.map((s) => s.r), 0.1, H.dir([0, 1, 0])))
  // the head sits straight on the chest: a short, thick join rather than a neck
  parts.push(tube('neck', [[t.front[0] + 0.04, t.front[1] + 0.04, 0], H.at([-0.08, -0.12, 0])], [0.13, 0.14], 0.12))
  for (const side of [1, -1] as const) {
    const i = side === 1 ? 0 : 1
    const back = p.earBack[i]!
    const splay = p.earSplay[i]!
    // bases set apart so the two blades rise separately
    const base = H.at([-0.04, 0.15, 0.19 * side])
    const d = H.dir([-Math.sin(back), Math.cos(back), Math.sin(splay) * side])
    const n = 6
    const pts: V3[] = []
    const radii: number[] = []
    for (let s = 0; s <= n; s++) {
      const u = s / n
      pts.push([base[0] + d[0] * EAR_LEN * u, base[1] + d[1] * EAR_LEN * u, base[2] + d[2] * EAR_LEN * u])
      radii.push(lerpTable(EAR_R, u))
    }
    earTips.push(pts[n]!)
    // the blade's (slightly cupped) face looks forward and outward; that's where the hearts go
    const face = new THREE.Vector3(...H.dir([Math.cos(p.earFace), 0, Math.sin(p.earFace) * side]))
    const dv = new THREE.Vector3(...d)
    face.addScaledVector(dv, -face.dot(dv)).normalize()
    const fv = face.toArray() as V3
    const lateral = new THREE.Vector3().crossVectors(dv, face).normalize().toArray() as V3
    parts.push(squashed(tube(side === 1 ? 'earL' : 'earR', pts, radii, 0.06, fv), base, fv, EAR_FLAT, { lateral, amount: EAR_CUP }))
  }
  const curve = new THREE.CatmullRomCurve3(p.tail.map((v) => new THREE.Vector3(...v)))
  const N = 20
  const tailPts = curve.getSpacedPoints(N).map((v) => v.toArray() as V3)
  parts.push(tube('tail', tailPts, tailPts.map((_, i) => lerpTable(TAIL_R, i / N) * p.tailGirth), 0.07))
  for (const key of ['FL', 'FR', 'BL', 'BR'] as const) parts.push(tube(`leg${key}`, p.legs[key], p.legR, 0.06))
  return { parts, earTips }
}

// ── paint ───────────────────────────────────────────────────────────────────
type Rgb = [number, number, number]
export const REGIONS = ['red', 'orange', 'yellow', 'white', 'heart'] as const
type Region = (typeof REGIONS)[number]
/** One sRGB colour per region; tiles only vary in value (±15%) around it. */
export const PALETTE: Record<Region, Rgb> = {
  red: [230, 58, 16],
  orange: [246, 124, 20],
  yellow: [252, 200, 24],
  white: [244, 244, 242],
  heart: [200, 26, 18],
}

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** Pick a band from [upper bound, region] stops for t. */
const bands = (t: number, stops: [number, Region][]): Region => {
  for (const [hi, r] of stops) if (t < hi) return r
  return stops[stops.length - 1]![1]
}

/** Band layout per part; t runs root → tip (torso: chest → rump, legs: hip → paw). */
function regionOf(name: string, info: PartInfo, jitter: number): Region {
  const t = info.t + jitter
  if (name === 'tail')
    return bands(t, [
      [0.26, 'red'],
      [0.3, 'yellow'],
      [0.34, 'orange'],
      [0.38, 'yellow'],
      [0.6, 'red'],
      [0.64, 'yellow'],
      [0.69, 'orange'],
      [0.8, 'yellow'],
      [2, 'white'],
    ])
  if (name === 'earL' || name === 'earR') {
    const r = bands(t, [
      [0.34, 'red'],
      [0.52, 'yellow'],
      [0.8, 'orange'],
      [2, 'white'],
    ])
    // a row of red hearts across the front of the yellow band
    if (r === 'yellow' && Math.cos(info.a) > 0) {
      const lateral = info.r * Math.sin(info.a)
      const cell = lateral / 0.13 + 0.5
      const x = (cell - Math.floor(cell) - 0.5) * 2
      const y = (info.t - 0.43) / 0.075
      // each heart fills ~2/3 of its cell so yellow shows between them
      const hx = x * 1.6
      const hy = y * 1.45 + 0.3
      const q = hx * hx + hy * hy - 1
      if (q * q * q - hx * hx * hy * hy * hy < 0) return 'heart'
    }
    return r
  }
  if (name === 'snout')
    // the mask: a double ring, yellow outside with an orange stripe inside
    return bands(t, [
      [0.18, 'red'],
      [0.235, 'yellow'],
      [0.285, 'orange'],
      [0.34, 'yellow'],
      [2, 'red'],
    ])
  if (name === 'torso')
    return bands(t, [
      [0.4, 'red'],
      [0.56, 'yellow'],
      [2, 'red'],
    ])
  if (name === 'neck')
    return bands(t, [
      [0.15, 'red'],
      [0.55, 'yellow'],
      [2, 'red'],
    ])
  if (name.startsWith('leg'))
    // a yellow cuff just above the paw
    return bands(t, [
      [0.62, 'red'],
      [0.76, 'yellow'],
      [2, 'orange'],
    ])
  return 'red'
}

/** Band regions on a VOX-sized 3D grid (one byte per voxel, an index into REGIONS). */
export interface Tiles {
  data: Uint8Array
  min: V3
  dims: V3
}

function paint(parts: Part[], min: V3, dims: V3): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  const lengths = new Map(parts.map((p) => [p.name, p.br * 2]))
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const x = min[0] + (i + 0.5) * VOX
        const y = min[1] + (j + 0.5) * VOX
        const z = min[2] + (k + 0.5) * VOX
        let best = VOX * 3
        let part: Part | null = null
        for (const p of parts) {
          if (Math.hypot(x - p.bc[0], y - p.bc[1], z - p.bc[2]) - p.br > best) continue
          const d = p.dist(x, y, z)
          if (d < best) {
            best = d
            part = p
          }
        }
        if (!part) continue
        part.info(x, y, z, info)
        // stepped band edges: each cell nudges its band boundary by up to ±half a tile
        const jitter = ((hash(i, j, k, 1) - 0.5) * TILE_H) / lengths.get(part.name)!
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(part.name, info, jitter))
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

// ── face ────────────────────────────────────────────────────────────────────
const EYE_SINK = 0.028

export interface Mouth {
  /** dark-red lip lines along the groove's edges */
  lips: THREE.BufferGeometry[]
  /** the inside of the groove */
  inside: THREE.BufferGeometry[]
  open: boolean
}

export interface Nose {
  p: V3
  n: V3
  r: number
}

/**
 * Eyes, nose cap and mouth, placed on the plain body field `f`; `carve` then cuts them into it.
 * eyeScale grows the whole eye (and its socket); with a mound the eye sits on a raised bump.
 */
function face(f: Field, H: HeadFrame, pose: Pose, eyeScale: number, mound: boolean) {
  const S = eyeScale
  const raise = mound ? 0.022 * S : 0
  const mounds: { c: V3; r: number }[] = []
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, H.at([0.06, 0.04, 0]), H.dir([0.17, 0.2, 0.95 * side]))
    const at = (k: number): V3 => [p[0] + n[0] * k, p[1] + n[1] * k, p[2] + n[2] * k]
    if (mound) mounds.push({ c: at(raise - 0.11 * S), r: 0.11 * S })
    // the eyeball sits in a socket (carved below), flush with the surface (or mound) around it
    return { p: at(raise - EYE_SINK * S), n, up: H.dir([0, 1, 0]), fwd: H.dir([1, 0, 0]) }
  })
  const open = pose.mouthOpen
  const k = pose.snout
  const SN = snoutOf(k)
  // nose: the snout is cut off flat and capped
  const axisY = (x: number) => {
    const [a, b] = x < SN[1]!.p[0] ? [SN[0]!, SN[1]!] : [SN[1]!, SN[2]!]
    return a.p[1] + ((b.p[1] - a.p[1]) * (x - a.p[0])) / (b.p[0] - a.p[0])
  }
  const [s1, s2] = [SN[1]!, SN[2]!]
  const noseX = stretch(NOSE_X, k)
  const noseR = s1.r + ((s2.r - s1.r) * (noseX - s1.p[0])) / (s2.p[0] - s1.p[0])
  const nose: Nose = { p: H.at([noseX, axisY(noseX), 0]), n: H.dir(NOSE_N), r: noseR * 1.02 }
  // mouth: a groove along the lower snout, from a small upturned curl under the eye to ~10% short of the nose
  const groove = open ? 0.016 : 0.011
  const mouth: Mouth = { lips: [], inside: [], open }
  const grooves: V3[][] = []
  const up = new THREE.Vector3(...H.dir([0, 1, 0]))
  for (const side of [1, -1]) {
    // [head-local x, angle below the side direction]
    const ctrl: [number, number][] = [
      [0.09, -0.1],
      [0.11, -0.24],
      [0.16, -0.36],
      [0.28, -0.52],
      [0.42, -0.72],
      [0.54, -0.92],
      [0.64, -1.12],
    ]
    const pts: V3[] = []
    const nrm: THREE.Vector3[] = []
    for (const [x, ang] of ctrl) {
      const xs = stretch(x, k)
      const from = H.at([xs, axisY(Math.max(xs, SN[0]!.p[0])), 0])
      const { p, n } = hitSurface(f, from, H.dir([0, Math.sin(ang), Math.cos(ang) * side]), 0.6)
      pts.push(p)
      nrm.push(new THREE.Vector3(...n))
    }
    grooves.push(pts)
    const curve = (off: (i: number) => THREE.Vector3) => new THREE.CatmullRomCurve3(pts.map((p, i) => off(i).add(new THREE.Vector3(...p))))
    const edge = (i: number, sgn: number) => {
      const n = nrm[i]!
      return up.clone().addScaledVector(n, -up.dot(n)).normalize().multiplyScalar(sgn * groove * 0.95).addScaledVector(n, -0.004)
    }
    mouth.inside.push(new THREE.TubeGeometry(curve((i) => nrm[i]!.clone().multiplyScalar(-groove * 0.6)), 64, groove * 0.72, 8, false))
    mouth.lips.push(new THREE.TubeGeometry(curve((i) => edge(i, 1)), 64, pose.lipR, 6, false))
    if (open) mouth.lips.push(new THREE.TubeGeometry(curve((i) => edge(i, -1)), 64, 0.006, 6, false))
  }
  // everything carved into the body: eye sockets, mouth grooves, the flat nose cut
  const sockets = eyes.map((e) => {
    const o = (EYE_SINK + 0.035) * S
    return { c: [e.p[0] + e.n[0] * o, e.p[1] + e.n[1] * o, e.p[2] + e.n[2] * o] as V3, r: 0.078 * S }
  })
  const grooveParts = grooves.map((pts) => tube('groove', pts, pts.map(() => groove), 0))
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      let d = base(x, y, z)
      for (const m of mounds) d = smin(d, Math.hypot(x - m.c[0], y - m.c[1], z - m.c[2]) - m.r, 0.05 * S)
      for (const s of sockets) d = -smin(-d, Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) - s.r, 0.02)
      for (const g of grooveParts) {
        if (Math.hypot(x - g.bc[0], y - g.bc[1], z - g.bc[2]) - g.br > 0.05) continue
        d = -smin(-d, g.dist(x, y, z), 0.008)
      }
      if (Math.hypot(x - nose.p[0], y - nose.p[1], z - nose.p[2]) < 0.3) {
        const plane = (x - nose.p[0]) * nose.n[0] + (y - nose.p[1]) * nose.n[1] + (z - nose.p[2]) * nose.n[2]
        d = -smin(-d, -plane, 0.01)
      }
      return d
    }
  // where the lips run, so paper strips can leave them visible
  const lipPoints = grooves.flat()
  return { eyes, nose, mouth, carve, lipPoints }
}

// ── strips ──────────────────────────────────────────────────────────────────
export interface StripSettings {
  /** strips per unit² of surface */
  density: number
  /** how far strips lift off the surface (rad) */
  lift: number
  /** strip size, fox units */
  width: number
  length: number
}

function stripGeometry(w: number, l: number) {
  const g = new THREE.PlaneGeometry(w, l, 1, 2)
  g.translate(0, -l / 2, 0)
  const pos = g.attributes.position as THREE.BufferAttribute
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const k = -pos.getY(i) / l // 0 root … 1 tip
    pos.setZ(i, k * k * l * 0.15) // tip curls out a touch
    const shade = 0.8 + 0.32 * k // the lower edge catches the light
    colors.set([shade, shade, shade], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}

/** Paper strip material: vertex-colored, and both sides lit as the outer face. */
export function stripMaterial() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })
  // both sides of a strip are lit as its outer face: seen from behind they'd otherwise go dark crimson
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;'),
    )
  }
  material.customProgramCacheKey = () => 'pretztail-strips'
  return material
}

function strips(body: THREE.BufferGeometry, tiles: Tiles, s: StripSettings, avoid: { p: V3; r: number }[]) {
  const pos = body.attributes.position as THREE.BufferAttribute
  const index = body.index!
  let area = 0
  const A = new THREE.Vector3()
  const B = new THREE.Vector3()
  const C = new THREE.Vector3()
  for (let i = 0; i < index.count; i += 3) {
    A.fromBufferAttribute(pos, index.getX(i))
    B.fromBufferAttribute(pos, index.getX(i + 1))
    C.fromBufferAttribute(pos, index.getX(i + 2))
    area += B.sub(A).cross(C.sub(A)).length() / 2
  }
  const count = Math.round(area * s.density)
  let seed = 7
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const sampler = new MeshSurfaceSampler(new THREE.Mesh(body))
  ;(sampler as unknown as { randomFunction: () => number }).randomFunction = rand
  sampler.build()
  const mesh = new THREE.InstancedMesh(stripGeometry(s.width, s.length), stripMaterial(), count)
  const avoidV = avoid.map((a) => ({ p: new THREE.Vector3(...a.p), r: a.r }))
  const p = new THREE.Vector3()
  const n = new THREE.Vector3()
  const down = new THREE.Vector3()
  const toward = new THREE.Vector3(-0.55, -1, 0).normalize() // down and back, toward the feet and tail
  const x = new THREE.Vector3()
  const y = new THREE.Vector3()
  const z = new THREE.Vector3()
  const m = new THREE.Matrix4()
  const c = new THREE.Color()
  let used = 0
  for (let i = 0; i < count; i++) {
    sampler.sample(p, n)
    n.normalize()
    if (avoidV.some((a) => p.distanceTo(a.p) < a.r)) continue
    // lie down along the surface, pointing down and back
    down.copy(toward).addScaledVector(n, -n.dot(toward))
    if (down.lengthSq() < 0.02) down.set(-1, 0, 0).addScaledVector(n, -n.x)
    down.normalize()
    // on tops (brow, snout ridge) strips lie flatter so they don't form a crest
    const lift = s.lift * (0.85 + 0.3 * rand()) * (n.y > 0.5 ? 0.55 : 1)
    const dir = down.multiplyScalar(Math.cos(lift)).addScaledVector(n, Math.sin(lift)).normalize()
    y.copy(dir).negate()
    x.crossVectors(y, n).normalize()
    z.crossVectors(x, y).normalize()
    const sc = 0.95 + rand() * 0.1
    m.makeBasis(x.multiplyScalar(sc), y.multiplyScalar(sc), z.multiplyScalar(sc)).setPosition(p.addScaledVector(n, -0.001))
    mesh.setMatrixAt(used, m)
    const rgb = PALETTE[regionAt(tiles, p.toArray() as V3)]
    c.setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace).multiplyScalar(0.8 + rand() * 0.4)
    mesh.setColorAt(used, c)
    used++
  }
  mesh.count = used
  return mesh
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Fox {
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  nose: Nose
  mouth: Mouth
  strips: THREE.InstancedMesh | null
}

export function buildFox(view: View, stripSettings: StripSettings | null, eyeScale = 1, eyeMound = false): Fox {
  const pose = POSES[view]
  const { parts, earTips } = buildParts(pose)
  const H = headFrame(pose)
  const plain = fieldOf(parts)
  const { eyes, nose, mouth, carve, lipPoints } = face(plain, H, pose, eyeScale, eyeMound)
  const f = carve(plain)
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - 0.05)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + 0.05)
    }
  const body = surfaceNets(f, min, max, MESH_H)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((max[i]! - min[i]!) / VOX) + 1) as V3
  const tiles = paint(parts, min, dims)
  // strips stay off the eyes, the nose cap and the needle-sharp ear tips
  const avoid = [
    ...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })),
    { p: nose.p, r: 0.07 },
    ...earTips.map((p) => ({ p, r: 0.08 })),
    ...lipPoints.map((p) => ({ p, r: 0.035 })),
  ]
  return { body, tiles, eyes, nose, mouth, strips: stripSettings ? strips(body, tiles, stripSettings, avoid) : null }
}
