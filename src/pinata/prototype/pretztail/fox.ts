// PROTOTYPE — Pretztail, the piñata fox, built procedurally for one pose at a time.
//   body    — one smooth implicit surface (sdf.ts), fox space: +x forward (nose), +y up, +z the fox's left.
//             Eye sockets, the mouth (groove + lips) and the flat nose cut are carved into it; the nose is a
//             separate finely meshed dark piece with the nostrils sunk in.
//   regions — a 3D grid of band regions (red / orange / yellow / white / heart) painted per part along each
//             limb's axis; the body shader (tileMaterial.ts) lays shingled paper tiles over it
//   strips  — for the fringe view: instanced paper strips lying down the surface, coloured from the same regions
import * as THREE from 'three'
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js'
import type { EyeSpec } from '../paper/Eye'
import type { Ink } from '../paper/tileMaterial'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, hitSurface, smin, surfaceNets, tube } from '../paper/sdf'

export type View = 'side' | 'threequarter' | 'fringe'

/** One paper tile: a little wider than tall (fox units; the skull is ~0.5 across). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size. */
const MESH_H = 0.01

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
  /** how far the upper lip swells over the mouth groove (radius of the lip's bead) */
  lip: number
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
      // the end swings up and toward the camera, so the white tip shows past the bulb
      [-1.36, 0.65, -0.06],
      [-1.72, 0.76, -0.2],
    ],
    legs: {
      FL: [[0.1, 0.4, 0.085], [0.11, 0.22, 0.09], [0.12, 0.06, 0.09]],
      FR: [[0.1, 0.4, -0.085], [0.11, 0.22, -0.09], [0.12, 0.06, -0.09]],
      BL: [[-0.18, 0.38, 0.085], [-0.19, 0.22, 0.09], [-0.2, 0.06, 0.09]],
      BR: [[-0.18, 0.38, -0.085], [-0.19, 0.22, -0.09], [-0.2, 0.06, -0.09]],
    },
    legR: [0.066, 0.06, 0.06],
    mouthOpen: true,
    lip: 0.011,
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
    lip: 0.011,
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
    lip: 0.013,
    snout: 1.3,
    earFace: 0.55,
    tailGirth: 1,
  },
}

// ── shape ───────────────────────────────────────────────────────────────────
/** Tail radius along its length: a thick carrot — narrows only near the body, then stays wide (TAIL_TIP cones it off). */
const TAIL_R: [number, number][] = [
  [0, 0.09],
  [0.12, 0.13],
  [0.3, 0.215],
  [0.5, 0.275],
  [0.7, 0.305],
  [0.84, 0.29],
  [1, 0.26],
]
/**
 * The tail's tip: a cone (radius = r + slope · distance from the end) smoothly clamping TAIL_R, so the white end
 * narrows to a soft point. slope < 1 keeps every round cone in the chain proper; ext lengthens the tail past its
 * last control point (fox units) so the cone doesn't eat the wide part.
 */
const TAIL_TIP = { r: 0.034, slope: 0.5, ext: 0.26 }
/** how gradually the tip cone takes over from the wide part (a smooth-min width, fox units) */
const TAIL_BLEND = 0.22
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
  // the tip tapers into the nose dome
  { p: [0.74, -0.106, 0], r: 0.035 },
]
/** the snout stretched by the pose's multiplier (from its root at head-local x = 0.12) */
const stretch = (x: number, k: number) => (x <= SNOUT[0]!.p[0] ? x : SNOUT[0]!.p[0] + (x - SNOUT[0]!.p[0]) * k)
const snoutOf = (k: number) => SNOUT.map((s) => ({ p: [stretch(s.p[0], k), s.p[1], s.p[2]] as V3, r: s.r }))
/** the snout's axis height at head-local x */
const snoutAxisY = (SN: { p: V3 }[], x: number) => {
  const [a, b] = x < SN[1]!.p[0] ? [SN[0]!, SN[1]!] : [SN[1]!, SN[2]!]
  return a.p[1] + ((b.p[1] - a.p[1]) * (x - a.p[0])) / (b.p[0] - a.p[0])
}
/** the nose: a small dome swelling the snout's tapered tip (head-local x before the stretch), a little below its axis */
const NOSE = { x: 0.73, r: 0.044, drop: 0.002 }
function noseOf(H: HeadFrame, k: number) {
  const SN = snoutOf(k)
  const x = stretch(NOSE.x, k)
  const [s1, s2] = [SN[1]!.p, SN[2]!.p]
  return { c: H.at([x, snoutAxisY(SN, x) - NOSE.drop, 0]), axis: H.dir([s2[0] - s1[0], s2[1] - s1[1], 0]), r: NOSE.r }
}
const EAR_LEN = 1.08
/** ear half-width along its length: a tall cone, thick at the base, rounding off to a point */
const EAR_R: [number, number][] = [
  [0, 0.165],
  [0.3, 0.15],
  [0.62, 0.102],
  [0.86, 0.05],
  [1, 0.006],
]
/**
 * The ear's cross-section, in fractions of its half-width: an egg — a rounded back reaching `back` behind the axis and a
 * flatter half-ellipse reaching only `front` ahead of it (so ~70% as deep as wide), with no cut edge anywhere — and a
 * groove pressed into the front: a circle of radius `r`, `depth` deep, over the lower part (full depth up to `until`,
 * gone by `fade`, of the ear's length). Near the root the ear stays a plain round cone: the egg and the groove grow in
 * together over `rise` (fractions of its length).
 */
const EAR_SHAPE = { back: 0.95, front: 0.45, round: 0.3, rise: [0.1, 0.45] as const }
const EAR_CUP = { depth: 0.34, r: 0.62, until: 0.55, fade: 0.76 }

/** An ear rising from `base` along `d`, its flat face toward `fv` (see EAR_SHAPE); `cup` presses the groove in. */
function earPart(name: string, base: V3, d: V3, fv: V3, cup: boolean): Part {
  const lat = new THREE.Vector3().crossVectors(new THREE.Vector3(...d), new THREE.Vector3(...fv)).toArray() as V3
  const dot = (a: V3, x: number, y: number, z: number) => a[0] * x + a[1] * y + a[2] * z
  const smoothstep = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }
  /** a slower-starting ramp, flat at both ends in slope and curvature, so the D shape grows in without a shelf */
  const smootherstep = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
    return t * t * t * (t * (6 * t - 15) + 10)
  }
  /** 2D distance in the cross-section at u (0 base … 1 tip), for a point f ahead of the axis and l to the side */
  const section = (u: number, f: number, l: number) => {
    const r = lerpTable(EAR_R, Math.min(1, Math.max(0, u)))
    // how far the D shape has formed: round at the root
    const w = smootherstep(EAR_SHAPE.rise[0], EAR_SHAPE.rise[1], u)
    // two half-ellipses of half-width r: the back reaching `back` behind the axis, the flatter front `front` ahead
    const a = r
    const front = r * (1 + (EAR_SHAPE.front - 1) * w)
    const b = f > 0 ? front : r * (1 + (EAR_SHAPE.back - 1) * w)
    const k0 = Math.hypot(f / b, l / a)
    const k1 = Math.hypot(f / (b * b), l / (a * a))
    let dd = k1 < 1e-9 ? -Math.min(a, b) : (k0 * (k0 - 1)) / k1
    const round = Math.min(0.03, r * EAR_SHAPE.round)
    // the groove pressed into the front
    if (cup) {
      const depth = r * EAR_CUP.depth * w * (1 - smoothstep(EAR_CUP.until, EAR_CUP.fade, u))
      const gr = r * EAR_CUP.r
      dd = -smin(-dd, Math.hypot(f - (front + gr - depth), l) - gr, round * 0.8)
    }
    return dd
  }
  const bc: V3 = [base[0] + (d[0] * EAR_LEN) / 2, base[1] + (d[1] * EAR_LEN) / 2, base[2] + (d[2] * EAR_LEN) / 2]
  return {
    name,
    k: 0.06,
    bc,
    br: EAR_LEN / 2 + EAR_R[0]![1] + 0.02,
    dist(x, y, z) {
      const [px, py, pz] = [x - base[0], y - base[1], z - base[2]]
      const along = dot(d, px, py, pz)
      // below the base: a round cap, as a round cone ends
      if (along < 0) return Math.hypot(px, py, pz) - EAR_R[0]![1]
      const d2 = section(along / EAR_LEN, dot(fv, px, py, pz), dot(lat, px, py, pz))
      // past the tip: the distance to that end
      if (along <= EAR_LEN) return d2
      const out = along - EAR_LEN
      return d2 > 0 ? Math.hypot(d2, out) : Math.max(d2, out)
    },
    info(x, y, z, o) {
      const [px, py, pz] = [x - base[0], y - base[1], z - base[2]]
      const f = dot(fv, px, py, pz)
      const l = dot(lat, px, py, pz)
      o.t = Math.min(1, Math.max(0, dot(d, px, py, pz) / EAR_LEN))
      o.a = Math.atan2(l, f)
      o.r = Math.hypot(f, l)
    },
  }
}

/** how much darker the cup's deepest point is (baked into the body's `shade`: face-on, the lights alone barely show it) */
const EAR_CUP_SHADE = { dark: 0.36, depth: 0.035 }

function buildParts(p: Pose): { parts: Part[]; earTips: V3[]; ears: Part[] } {
  const H = headFrame(p)
  const axes: [V3, V3, V3] = [H.dir([1, 0, 0]), H.dir([0, 1, 0]), H.dir([0, 0, 1])]
  const parts: Part[] = []
  const earTips: V3[] = []
  /** the ears without their grooves (how deep a point on the body sits in a groove) */
  const ears: Part[] = []
  const t = p.torso
  parts.push(tube('torso', [t.front, t.back], [t.rFront, t.rBack], 0))
  parts.push(ellipsoid('head', H.c.toArray() as V3, SKULL, 0.1, axes))
  parts.push(ellipsoid('cheek', H.at([0.1, -0.12, 0]), [0.22, 0.13, 0.2], 0.08, axes))
  const snout = snoutOf(p.snout)
  parts.push(tube('snout', snout.map((s) => H.at(s.p)), snout.map((s) => s.r), 0.1, H.dir([0, 1, 0])))
  // the nose dome swells the snout's tip (the tip's own round end sits inside it)
  const nose = noseOf(H, p.snout)
  parts.push(ellipsoid('nose', nose.c, [nose.r, nose.r, nose.r], 0.025, axes))
  // the head sits straight on the chest: a short, thick join rather than a neck
  parts.push(tube('neck', [[t.front[0] + 0.04, t.front[1] + 0.04, 0], H.at([-0.08, -0.12, 0])], [0.13, 0.14], 0.12))
  for (const side of [1, -1] as const) {
    const i = side === 1 ? 0 : 1
    const back = p.earBack[i]!
    const splay = p.earSplay[i]!
    // bases set apart so the two blades rise separately
    const base = H.at([-0.04, 0.15, 0.19 * side])
    const d = H.dir([-Math.sin(back), Math.cos(back), Math.sin(splay) * side])
    earTips.push([base[0] + d[0] * EAR_LEN, base[1] + d[1] * EAR_LEN, base[2] + d[2] * EAR_LEN])
    // the ear's flat, grooved face looks forward and outward; that's where the hearts go
    const face = new THREE.Vector3(...H.dir([Math.cos(p.earFace), 0, Math.sin(p.earFace) * side]))
    const dv = new THREE.Vector3(...d)
    face.addScaledVector(dv, -face.dot(dv)).normalize()
    const fv = face.toArray() as V3
    const name = side === 1 ? 'earL' : 'earR'
    ears.push(earPart(name, base, d, fv, false))
    parts.push(earPart(name, base, d, fv, true))
  }
  // the tail runs on past its last control point, along its end direction, into the tip cone
  const tail = p.tail.map((v) => new THREE.Vector3(...v))
  const [end, prev] = [tail[tail.length - 1]!, tail[tail.length - 2]!]
  tail.push(end.clone().add(end.clone().sub(prev).setLength(TAIL_TIP.ext)))
  const curve = new THREE.CatmullRomCurve3(tail)
  const N = 32
  const len = curve.getLength()
  const tailPts = curve.getSpacedPoints(N).map((v) => v.toArray() as V3)
  const tailR = tailPts.map((_, i) => {
    const body = lerpTable(TAIL_R, i / N) * p.tailGirth
    const cone = TAIL_TIP.r + TAIL_TIP.slope * len * (1 - i / N)
    return smin(body, cone, TAIL_BLEND)
  })
  parts.push(tube('tail', tailPts, tailR, 0.07))
  for (const key of ['FL', 'FR', 'BL', 'BR'] as const) parts.push(tube(`leg${key}`, p.legs[key], p.legR, 0.06))
  return { parts, earTips, ears }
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
      [0.655, 'yellow'],
      [0.715, 'orange'],
      [0.79, 'yellow'],
      [2, 'white'],
    ])
  if (name === 'earL' || name === 'earR') {
    const r = bands(t, [
      [0.34, 'red'],
      [0.52, 'yellow'],
      [0.78, 'orange'],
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
      [0.197, 'red'],
      [0.258, 'yellow'],
      [0.313, 'orange'],
      [0.373, 'yellow'],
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
/** the nose piece covers the nose ball from this far behind its centre (along the snout); the body is cut back
 * under it from NOSE_TUCK further forward, so the coarse body mesh can't show through */
const NOSE_BACK = 0.004
const NOSE_TUCK = 0.008
/** the nose piece's mesh cell (much finer than the body's, for the nostrils) */
const NOSE_H = 0.003
/** sRGB: the nose, and the inside of its nostrils */
const NOSE_RGB: Rgb = [140, 36, 46]
const NOSTRIL_RGB: Rgb = [24, 4, 8]
/** nostril dimples: half-length (slanting up and out), half-width, depth; and how far apart / forward they sit */
const NOSTRIL = { r: [0.012, 0.008, 0.013] as V3, out: 0.31, up: 0.42 }
/** mouth groove radius at each control point of its curve (corner curl → front), closed and open */
const GROOVE_R = { closed: [0.012, 0.015, 0.018, 0.018, 0.018, 0.016, 0.012], open: [0.014, 0.02, 0.026, 0.03, 0.03, 0.026, 0.017] }
/** sRGB mouth inks: the dark line, and the inside of an open mouth, darkening deeper in */
const MOUTH_RGB: Rgb = [112, 18, 26]
const PINK_RGB: Rgb = [226, 112, 128]
const PINK_DEEP_RGB: Rgb = [184, 64, 86]
const CAVITY_RGB: Rgb = [118, 26, 44]
/** an open mouth stops this far back along the snout (its curve is squeezed toward the corner) */
const OPEN_REACH = 0.76

export interface Mouth {
  open: boolean
  /** points along the mouth grooves, so paper strips / shells can leave them visible */
  line: V3[]
  /** the ink bands over the body's `ink` attribute (distance to the groove's wall), see tileMaterial's Ink */
  ink: Ink
}

/** The nose: a dark piece capping the ball on the snout's tip, with the nostrils sculpted into it (vertex-coloured). */
export interface Nose {
  p: V3
  n: V3
  r: number
  geometry: THREE.BufferGeometry
}

/**
 * Eyes, nose and mouth, placed on the plain body field `f`; `carve` then cuts them into it, and `mouthDist` is the
 * distance to the mouth groove's wall (the body's ink). eyeScale grows the whole eye (and its socket); with a mound
 * the eye sits on a raised bump.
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

  // nose: the ball on the snout's tip. `ahead` is the distance in front of its centre along the snout.
  const nose = noseOf(H, k)
  const nc = new THREE.Vector3(...nose.c)
  const ahead = (x: number, y: number, z: number) =>
    (x - nose.c[0]) * nose.axis[0] + (y - nose.c[1]) * nose.axis[1] + (z - nose.c[2]) * nose.axis[2]
  // nostrils: two dimples on the ball's front, a little up and out, slanting up toward the outside
  const fwd = new THREE.Vector3(...H.dir([1, -0.1, 0]))
  const up = new THREE.Vector3(...H.dir([0, 1, 0]))
  const left = new THREE.Vector3(...H.dir([0, 0, 1]))
  const nostrils = [1, -1].map((side) => {
    const d = fwd.clone().addScaledVector(left, side * NOSTRIL.out).addScaledVector(up, NOSTRIL.up).normalize()
    const along = left.clone().multiplyScalar(side).addScaledVector(up, 0.55)
    along.addScaledVector(d, -along.dot(d)).normalize()
    const across = new THREE.Vector3().crossVectors(d, along)
    const c = nc.clone().addScaledVector(d, nose.r + 0.002)
    return ellipsoid('nostril', c.toArray() as V3, NOSTRIL.r, 0, [along.toArray() as V3, across.toArray() as V3, d.toArray() as V3])
  })

  // mouth: a groove along the lower snout, from a small upturned curl under the eye to just short of the nose, with the
  // upper lip swelling over it and the lower lip raised under it, so it reads by its own shading too
  const grooves: Part[] = []
  const lips: Part[] = []
  const line: V3[] = []
  const gr = open ? GROOVE_R.open : GROOVE_R.closed
  for (const side of [1, -1]) {
    // [head-local x, angle below the side direction]
    const ctrl: [number, number][] = [
      [0.09, -0.1],
      [0.11, -0.24],
      [0.16, -0.36],
      [0.28, -0.52],
      [0.42, -0.72],
      [0.53, -0.92],
      [0.62, -1.1],
    ]
    const pts: V3[] = []
    const upper: V3[] = []
    const lower: V3[] = []
    ctrl.forEach(([x0, ang], i) => {
      const x = open ? ctrl[0]![0] + (x0 - ctrl[0]![0]) * OPEN_REACH : x0
      const xs = stretch(x, k)
      const from = H.at([xs, snoutAxisY(SN, Math.max(xs, SN[0]!.p[0])), 0])
      const { p, n } = hitSurface(f, from, H.dir([0, Math.sin(ang), Math.cos(ang) * side]), 0.6)
      const nv = new THREE.Vector3(...n)
      const u = up.clone().addScaledVector(nv, -up.dot(nv)).normalize()
      const r = gr[i]!
      // an open mouth is sunk deeper than a closed one's line
      const P = new THREE.Vector3(...p).addScaledVector(nv, open ? -r * 0.35 : -r * 0.3)
      pts.push(P.toArray() as V3)
      upper.push(P.clone().addScaledVector(u, r * 0.95).addScaledVector(nv, r * 0.25 - pose.lip * 0.3).toArray() as V3)
      lower.push(P.clone().addScaledVector(u, -r * 1.05).addScaledVector(nv, r * 0.3 - pose.lip * 0.35).toArray() as V3)
    })
    line.push(...pts)
    grooves.push(tube('groove', pts, gr, 0))
    lips.push(tube('lip', upper, gr.map((r) => Math.max(pose.lip, r * 0.7)), 0))
    lips.push(tube('lip', lower, gr.map((r) => Math.max(pose.lip, r * 0.6) * 0.9), 0))
  }
  const near = (g: Part, x: number, y: number, z: number, m: number) => Math.hypot(x - g.bc[0], y - g.bc[1], z - g.bc[2]) - g.br < m
  const mouthDist = (x: number, y: number, z: number) => {
    let d = 1
    for (const g of grooves) if (near(g, x, y, z, 0.1)) d = Math.min(d, g.dist(x, y, z))
    return d
  }
  /** the body's ink: the distance to the groove's wall, less how far below the uncarved surface it is (so deeper in the
   * mouth reads lower, for the cavity's darker bands) */
  const inkAt = (x: number, y: number, z: number) => {
    const d = mouthDist(x, y, z)
    return d < 0.05 ? d - Math.max(0, -f(x, y, z)) : d
  }
  // everything carved into the body: eye sockets, lips and mouth grooves, and the nose cut back under the nose piece
  const sockets = eyes.map((e) => {
    const o = (EYE_SINK + 0.035) * S
    return { c: [e.p[0] + e.n[0] * o, e.p[1] + e.n[1] * o, e.p[2] + e.n[2] * o] as V3, r: 0.078 * S }
  })
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      let d = base(x, y, z)
      for (const m of mounds) d = smin(d, Math.hypot(x - m.c[0], y - m.c[1], z - m.c[2]) - m.r, 0.05 * S)
      for (const s of sockets) d = -smin(-d, Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) - s.r, 0.02)
      for (const l of lips) if (near(l, x, y, z, 0.05)) d = smin(d, l.dist(x, y, z), 0.016)
      // an open mouth's rims are softer, so the lips' edges stay clean over the wider gape
      for (const g of grooves) if (near(g, x, y, z, 0.05)) d = -smin(-d, g.dist(x, y, z), open ? 0.016 : 0.01)
      if (Math.hypot(x - nose.c[0], y - nose.c[1], z - nose.c[2]) < 0.2) d = -smin(-d, NOSE_TUCK - NOSE_BACK - ahead(x, y, z), 0.006)
      return d
    }

  // the nose piece: the front of the ball (and the snout's end around it), a hair proud of the body, nostrils sunk in
  const noseField: Field = (x, y, z) => {
    let d = f(x, y, z) - 0.002
    for (const o of nostrils) d = -smin(-d, o.dist(x, y, z), 0.005)
    return Math.max(d, -NOSE_BACK - ahead(x, y, z))
  }
  const box = nose.r + 0.05
  const geometry = surfaceNets(noseField, [nose.c[0] - box, nose.c[1] - box, nose.c[2] - box], [nose.c[0] + box, nose.c[1] + box, nose.c[2] + box], NOSE_H)
  // vertex colours: the nostrils (sunk below the ball's surface, next to a dimple) are nearly black
  const pos = geometry.attributes.position as THREE.BufferAttribute
  const colors = new Float32Array(pos.count * 3)
  const srgb = ([r, g, b]: Rgb) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace)
  const [cn, cd] = [srgb(NOSE_RGB), srgb(NOSTRIL_RGB)]
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const depth = -f(x, y, z)
    const t = nostrils.some((o) => o.dist(x, y, z) < 0.005) ? Math.min(1, Math.max(0, (depth - 0.0005) / 0.004)) : 0
    c.copy(cn).lerp(cd, t).toArray(colors, i * 3)
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const tip = nc.clone().addScaledVector(new THREE.Vector3(...nose.axis), nose.r)
  const noseOut: Nose = { p: tip.toArray() as V3, n: nose.axis, r: nose.r, geometry }

  const ink: Ink = open
    ? [
        { below: 0.011, color: MOUTH_RGB },
        { below: 0.0045, color: PINK_RGB },
        { below: -0.01, color: PINK_DEEP_RGB },
        { below: -0.02, color: CAVITY_RGB },
      ]
    : [{ below: 0.007, color: MOUTH_RGB }]
  return { eyes, nose: noseOut, mouth: { open, line, ink } satisfies Mouth, carve, mouthDist, inkAt }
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

/** `clear`: whether a strip may root at a surface point. */
function strips(body: THREE.BufferGeometry, tiles: Tiles, s: StripSettings, clear: (p: THREE.Vector3) => boolean) {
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
    if (!clear(p)) continue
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
  const { parts, earTips, ears } = buildParts(pose)
  const H = headFrame(pose)
  const plain = fieldOf(parts)
  const { eyes, nose, mouth, carve, mouthDist, inkAt } = face(plain, H, pose, eyeScale, eyeMound)
  const f = carve(plain)
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - 0.05)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + 0.05)
    }
  const body = surfaceNets(f, min, max, MESH_H)
  // the mouth is inked per fragment from this (see tileMaterial's Ink), so its edge is smooth, not tile-stepped
  const pos = body.attributes.position as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  for (let i = 0; i < pos.count; i++) ink[i] = inkAt(pos.getX(i), pos.getY(i), pos.getZ(i))
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  // the ear cups darken toward their deepest point
  const shade = new Float32Array(pos.count).fill(1)
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    for (const e of ears) {
      if (Math.hypot(x - e.bc[0], y - e.bc[1], z - e.bc[2]) > e.br) continue
      const depth = Math.min(1, Math.max(0, -e.dist(x, y, z) / EAR_CUP_SHADE.depth))
      shade[i] = Math.min(shade[i]!, 1 - EAR_CUP_SHADE.dark * depth * depth * (3 - 2 * depth))
    }
  }
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((max[i]! - min[i]!) / VOX) + 1) as V3
  const tiles = paint(parts, min, dims)
  // strips stay off the eyes, the nose, the needle-sharp ear tips and the mouth
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), { p: nose.p, r: 0.07 }, ...earTips.map((p) => ({ p, r: 0.08 }))]
  const clear = (p: THREE.Vector3) => !avoid.some((a) => Math.hypot(p.x - a.p[0], p.y - a.p[1], p.z - a.p[2]) < a.r) && mouthDist(p.x, p.y, p.z) > 0.04
  return { body, tiles, eyes, nose, mouth, strips: stripSettings ? strips(body, tiles, stripSettings, clear) : null }
}
