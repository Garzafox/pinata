// PROTOTYPE — Pretztail, the piñata fox, built procedurally for one pose at a time.
//   body    — one smooth implicit surface (sdf.ts), fox space: +x forward (nose), +y up, +z the fox's left.
//             Eye sockets, the mouth (groove + lips) and the flat nose cut are carved into it; the nose is a
//             separate finely meshed dark piece with the nostrils sunk in. The body's even grid is then thinned
//             (../paper/simplify.ts) to about a quarter of its triangles, the mouth pinned at full resolution; the nose
//             stays as it is.
//   regions — a 3D grid of band regions (red / orange / yellow / white / heart) painted per part along each
//             limb's axis; the body shader (tileMaterial.ts) lays shingled paper tiles over it
//   strips  — for the fringe view: instanced paper strips lying down the surface, coloured from the same regions
import * as THREE from 'three'
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js'
import type { EyeSpec } from '../paper/Eye'
import type { Ink } from '../paper/tileMaterial'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'

export type View = 'side' | 'threequarter' | 'fringe'

/** One paper tile: a little wider than tall (fox units; the skull is ~0.5 across). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size. */
const MESH_H = 0.01
/** The body's simplification: the burro's (the surface moves at most 0.002, the normals weigh 8, the mouth's tile
 * plane bias 4), 176k → 44k triangles. */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.002, weights: { normal: 8, planeBias: 4 } }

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
  /** how far the upper lip swells over the mouth groove (radius of the lip's bead) */
  lip: number
  /** snout length multiplier */
  snout: number
  /** how far each ear's front (where its hearts sit) turns outward from straight ahead (rad) */
  earFace: number
  /** tail girth multiplier */
  tailGirth: number
}

/**
 * The one rest body every view is built from (standing, straight legs, tail out behind, head straight ahead); the
 * views' poses — the leap, the float — are reached through the rig (see foxPose).
 */
const NEUTRAL: Pose = {
  torso: { front: [0.1, 0.46, 0], back: [-0.18, 0.44, 0], rFront: 0.15, rBack: 0.135 },
  head: [0.36, 0.78, 0],
  pitch: -0.16,
  yaw: 0,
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
  lip: 0.011,
  snout: 1,
  earFace: 0.3,
  tailGirth: 1.12,
}

/** What a view changes on the rest body: its look (the face, proportions) — not its pose. */
type ViewLook = Pick<Pose, 'lip' | 'snout' | 'earFace' | 'tailGirth'>
const LOOKS_BY_VIEW: Record<View, ViewLook> = {
  // standing, seen from the front-right
  threequarter: { lip: 0.011, snout: 1, earFace: 0.3, tailGirth: 1.12 },
  // leaping, seen from the fox's left: the ears' hearts turned to the camera
  side: { lip: 0.011, snout: 1, earFace: 0.85, tailGirth: 0.96 },
  // flying, seen from the front-left: a longer snout
  fringe: { lip: 0.013, snout: 1.3, earFace: 0.55, tailGirth: 1 },
}
/** Each view's head turn toward its camera (rad, + = toward the fox's left), and the animation it opens with. */
export const VIEW_HEAD_YAW: Record<View, number> = { threequarter: 0.18, side: 0, fringe: 0.35 }
export const DEFAULT_CLIP: Record<View, FoxClip> = { threequarter: 'idle', side: 'run', fringe: 'float' }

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
  /** fox space → head-local */
  local(p: V3): V3
}
function headFrame(p: Pose): HeadFrame {
  const c = new THREE.Vector3(...p.head)
  // yaw about y, then pitch about z
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -p.yaw, p.pitch, 'YZX'))
  const v = new THREE.Vector3()
  const qi = q.clone().invert()
  return {
    c,
    at: (l) => v.set(...l).applyQuaternion(q).add(c).toArray() as V3,
    dir: (l) => v.set(...l).applyQuaternion(q).normalize().toArray() as V3,
    local: (p) => v.set(...p).sub(c).applyQuaternion(qi).toArray() as V3,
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
/**
 * Ear radius along its length, in the tail's shape language: a spindle, narrow where it leaves the head (so the two
 * ears stay apart), fullest around 40%, then EAR_TIP cones it off to a soft point.
 */
const EAR_R: [number, number][] = [
  [0, 0.07],
  [0.12, 0.1],
  [0.3, 0.134],
  [0.45, 0.14],
  [0.65, 0.126],
  [1, 0.1],
]
/** the ear's tip cone (as TAIL_TIP: radius = r + slope · distance from the end, smoothly clamping EAR_R) */
const EAR_TIP = { r: 0.016, slope: 0.42, blend: 0.12 }

function buildParts(p: Pose): { parts: Part[]; earTips: V3[]; bones: Bone[]; legJoints: LegJoints } {
  const H = headFrame(p)
  const axes: [V3, V3, V3] = [H.dir([1, 0, 0]), H.dir([0, 1, 0]), H.dir([0, 0, 1])]
  const parts: Part[] = []
  const earTips: V3[] = []
  const pivots: Partial<Record<BoneName, V3>> = {}
  const t = p.torso
  pivots.root = [(t.front[0] + t.back[0]) / 2, (t.front[1] + t.back[1]) / 2, 0]
  parts.push(tube('torso', [t.front, t.back], [t.rFront, t.rBack], 0))
  parts.push(ellipsoid('head', H.c.toArray() as V3, SKULL, 0.1, axes))
  parts.push(ellipsoid('cheek', H.at([0.1, -0.12, 0]), [0.22, 0.13, 0.2], 0.08, axes))
  const snout = snoutOf(p.snout)
  parts.push(tube('snout', snout.map((s) => H.at(s.p)), snout.map((s) => s.r), 0.1, H.dir([0, 1, 0])))
  // the nose dome swells the snout's tip (the tip's own round end sits inside it)
  const nose = noseOf(H, p.snout)
  parts.push(ellipsoid('nose', nose.c, [nose.r, nose.r, nose.r], 0.025, axes))
  // the head sits straight on the chest: a short, thick join rather than a neck
  const neck: [V3, V3] = [[t.front[0] + 0.04, t.front[1] + 0.04, 0], H.at([-0.08, -0.12, 0])]
  parts.push(tube('neck', neck, [0.13, 0.14], 0.12))
  // the head turns about the middle of the neck; the lower jaw hinges at the back of the mouth, under the eyes
  pivots.head = [(neck[0][0] + neck[1][0]) / 2, (neck[0][1] + neck[1][1]) / 2, (neck[0][2] + neck[1][2]) / 2]
  pivots.jaw = H.at(JAW_PIVOT)
  for (const side of [1, -1] as const) {
    const i = side === 1 ? 0 : 1
    const back = p.earBack[i]!
    const splay = p.earSplay[i]!
    // bases set apart so the two ears rise separately
    const base = H.at([-0.04, 0.15, 0.19 * side])
    const d = H.dir([-Math.sin(back), Math.cos(back), Math.sin(splay) * side])
    const n = 16
    const pts: V3[] = []
    const radii: number[] = []
    for (let s = 0; s <= n; s++) {
      const u = s / n
      pts.push([base[0] + d[0] * EAR_LEN * u, base[1] + d[1] * EAR_LEN * u, base[2] + d[2] * EAR_LEN * u])
      radii.push(smin(lerpTable(EAR_R, u), EAR_TIP.r + EAR_TIP.slope * EAR_LEN * (1 - u), EAR_TIP.blend))
    }
    earTips.push(pts[n]!)
    pivots[side === 1 ? 'earL' : 'earR'] = base
    // the ear's front looks forward and outward; that's where the hearts go
    const face = new THREE.Vector3(...H.dir([Math.cos(p.earFace), 0, Math.sin(p.earFace) * side]))
    const dv = new THREE.Vector3(...d)
    face.addScaledVector(dv, -face.dot(dv)).normalize()
    // a small fillet where it leaves the head
    parts.push(tube(side === 1 ? 'earL' : 'earR', pts, radii, 0.04, face.toArray() as V3))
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
  TAIL_JOINTS.forEach((u, i) => (pivots[`tail${i}` as BoneName] = tailPts[Math.round(u * N)]!))
  const legJoints = {} as LegJoints
  for (const key of LEGS) {
    const pts = p.legs[key]
    parts.push(tube(`leg${key}`, pts, p.legR, 0.06))
    // the knee at the leg's first bend; the paw joint at the wrist / hock where there is one, else low on the shin
    const knee = pts[1]!
    const paw: V3 = pts.length > 3 ? pts[2]! : [0, 1, 2].map((i) => knee[i]! + (pts[2]![i]! - knee[i]!) * 0.7) as V3
    pivots[`leg${key}`] = pts[0]!
    pivots[`knee${key}`] = knee
    pivots[`paw${key}`] = paw
    const lens = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i]![0], q[1] - pts[i]![1], q[2] - pts[i]![2]))
    const total = lens.reduce((a, b) => a + b, 0)
    const pawT = pts.length > 3 ? (lens[0]! + lens[1]!) / total : (lens[0]! + 0.7 * lens[1]!) / total
    legJoints[key] = [lens[0]! / total, pawT]
  }
  const bones = BONES.map((name) => ({ name, parent: PARENT[name] ? BONES.indexOf(PARENT[name]) : -1, pivot: pivots[name]! }))
  return { parts, earTips, bones, legJoints }
}

// ── rig ─────────────────────────────────────────────────────────────────────
const LEGS: readonly LegKey[] = ['FL', 'FR', 'BL', 'BR'] as const
/**
 * The skeleton: the body, the head (turning about the neck), the ears, three bones down the tail, and three per leg:
 * the upper leg (at the hip / shoulder), the lower leg (at the knee / elbow) and the paw (at the hock / wrist).
 */
export const BONES = [
  'root',
  'head',
  'jaw',
  'earL',
  'earR',
  'tail0',
  'tail1',
  'tail2',
  'tail3',
  'tail4',
  ...LEGS.map((k) => `leg${k}` as const),
  ...LEGS.map((k) => `knee${k}` as const),
  ...LEGS.map((k) => `paw${k}` as const),
] as const
export type BoneName = (typeof BONES)[number]
const PARENT: Record<BoneName, BoneName | null> = {
  root: null,
  head: 'root',
  jaw: 'head',
  earL: 'head',
  earR: 'head',
  tail0: 'root',
  tail1: 'tail0',
  tail2: 'tail1',
  tail3: 'tail2',
  tail4: 'tail3',
  ...(Object.fromEntries(LEGS.flatMap((k) => [[`leg${k}`, 'root'], [`knee${k}`, `leg${k}`], [`paw${k}`, `knee${k}`]])) as Record<
    `leg${LegKey}` | `knee${LegKey}` | `paw${LegKey}`,
    BoneName
  >),
}
/** where each leg's knee and paw joints sit along it (fractions of its length) */
type LegJoints = Record<LegKey, [number, number]>
/** A bone: its parent (index into BONES, -1 = none) and its pivot (rest pose, fox space). */
export interface Bone {
  name: BoneName
  parent: number
  pivot: V3
}
/** the jaw's hinge (head-local): at the back of the mouth, under the eyes */
const JAW_PIVOT: V3 = [0.04, -0.12, 0]
/** the lower jaw's back face (head-local x), just behind the mouth's corners (the jaw is meshed on its own, see buildFox) */
const JAW_BACK = 0.075
/** the fillet on the cut between the head and the jaw (fox units): along the sides, and at the U under the nose (where
 * the two sides meet, rounded so the jaw's tip is a smooth U, not a wedge) */
const JAW_FILLET = { side: 0.007, front: 0.007 }
/** the tongue: an ellipsoid lying in the jaw's trough (head-local centre x, drop below the snout's axis, radii) */
const TONGUE = { x: 0.34, drop: 0.012, r: [0.24, 0.032, 0.05] as V3 }

/** where the tail's bones start, as fractions of its length */
const TAIL_JOINTS = [0, 0.2, 0.4, 0.6, 0.8]
/** how softly neighbouring parts share a point (fox units): wider = smoother bends at the joins */
const SKIN_SOFT = 0.035

const smooth = (a: number, b: number, x: number) => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return u * u * (3 - 2 * u)
}

/** How a part's points split between bones, by where they sit along it (t, root → tip). */
function partBones(name: string, t: number, legJoints: LegJoints): [BoneName, number][] {
  if (name === 'torso') return [['root', 1]]
  if (name === 'neck') {
    const s = smooth(0.2, 0.85, t)
    return [
      ['root', 1 - s],
      ['head', s],
    ]
  }
  if (name === 'earL' || name === 'earR') {
    const s = smooth(0, 0.16, t)
    return [
      ['head', 1 - s],
      [name, s],
    ]
  }
  if (name === 'tail') {
    // soft bends across each joint (a fat tube: wide windows, so a curl doesn't pinch)
    const s = TAIL_JOINTS.map((u, i) => (i === 0 ? 1 : smooth(u - 0.09, u + 0.09, t)))
    return TAIL_JOINTS.map((_, i) => [`tail${i}` as BoneName, s[i]! - (s[i + 1] ?? 0)])
  }
  if (name.startsWith('leg')) {
    // the body → the upper leg near the hip, then soft bends (a tube, not a hinge) across the knee and the paw joint
    const key = name.slice(3) as LegKey
    const [tk, tp] = legJoints[key]
    const h = smooth(0, 0.22, t)
    const k = smooth(tk - 0.12, tk + 0.1, t)
    const w = smooth(tp - 0.08, tp + 0.08, t)
    return [
      ['root', 1 - h],
      [`leg${key}`, h - k],
      [`knee${key}`, k - w],
      [`paw${key}`, w],
    ]
  }
  // head, cheek, snout, nose
  return [['head', 1]]
}

/** The bone a part's point mostly follows. */
const mainBone = (name: string, t: number, legJoints: LegJoints) => {
  let best: [BoneName, number] = ['root', -1]
  for (const b of partBones(name, t, legJoints)) if (b[1] > best[1]) best = b
  return BONES.indexOf(best[0])
}

/**
 * Smooth skin weights from the parts' distance fields: every part near a point gets a share that falls off with how
 * much farther its surface is than the nearest one's (so joins blend over ~SKIN_SOFT), then splits it between its
 * bones by where the point sits along it. The four largest shares are kept.
 */
function addSkin(geo: THREE.BufferGeometry, parts: Part[], legJoints: LegJoints) {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const idx = new Uint16Array(pos.count * 4)
  const wts = new Float32Array(pos.count * 4)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  const d = new Float64Array(parts.length)
  const acc = new Float64Array(BONES.length)
  const reach = SKIN_SOFT * 6
  for (let v = 0; v < pos.count; v++) {
    const [x, y, z] = [pos.getX(v), pos.getY(v), pos.getZ(v)]
    let dmin = Infinity
    parts.forEach((p, i) => {
      const lb = Math.hypot(x - p.bc[0], y - p.bc[1], z - p.bc[2]) - p.br
      d[i] = lb > 0.4 ? Infinity : p.dist(x, y, z)
      dmin = Math.min(dmin, d[i]!)
    })
    acc.fill(0)
    // two legs never share a point (there's no web between them any more): only the nearer leg counts
    let nearLeg = -1
    parts.forEach((p, i) => {
      if (p.name.startsWith('leg') && (nearLeg < 0 || d[i]! < d[nearLeg]!)) nearLeg = i
    })
    parts.forEach((p, i) => {
      const e = d[i]! - dmin
      if (e > reach || (p.name.startsWith('leg') && i !== nearLeg)) return
      const w = Math.exp(-e / SKIN_SOFT)
      p.info(x, y, z, info)
      for (const [b, f] of partBones(p.name, info.t, legJoints)) acc[BONES.indexOf(b)]! += w * f
    })
    const order = [...acc.keys()].sort((a, b) => acc[b]! - acc[a]!).slice(0, 4)
    const sum = order.reduce((m, b) => m + acc[b]!, 0) || 1
    order.forEach((b, k) => {
      idx[v * 4 + k] = b
      wts[v * 4 + k] = acc[b]! / sum
    })
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4))
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wts, 4))
}

/** The bone (index into BONES) a point rides on, from the baked grid (paper strips, outline flaps). */
export function boneAt(grid: Tiles, p: V3): number {
  const [ni, nj, nk] = grid.dims
  const i = Math.min(ni - 1, Math.max(0, Math.floor((p[0] - grid.min[0]) / VOX)))
  const j = Math.min(nj - 1, Math.max(0, Math.floor((p[1] - grid.min[1]) / VOX)))
  const k = Math.min(nk - 1, Math.max(0, Math.floor((p[2] - grid.min[2]) / VOX)))
  return grid.data[i + ni * (j + nj * k)]!
}

// ── animation ───────────────────────────────────────────────────────────────
/** The animations (clips): any of them plays on any view. */
export const FOX_CLIPS = ['idle', 'walk', 'run', 'float', 'hop', 'eat'] as const
export type FoxClip = (typeof FOX_CLIPS)[number]
export const isFoxClip = (c: string): c is FoxClip => (FOX_CLIPS as readonly string[]).includes(c)

/** How much of each motion (1 = as designed, 0 = still), and the leg cycle's rate (Hz). */
export interface FoxAmount {
  breathe: number
  head: number
  ears: number
  tail: number
  legs: number
  /** how much the knees and paws bend in the leg motions */
  knees: number
  gait: number
  /** hop: how high */
  hop: number
  /** float: how far the tail curls up */
  curl: number
  /** how wide the jaw opens (eat's bite; run's pant) */
  jaw: number
}
export const FOX_AMOUNT: FoxAmount = { breathe: 1, head: 1, ears: 1, tail: 1, legs: 1, knees: 1, gait: 2.2, hop: 1, curl: 1, jaw: 1 }
/** one eat cycle (s): lean down, open wide, bite, chew three times, swallow, pause */
export const EAT_CYCLE = 3.4

/** A pose: the body's offset (fox units) and scale (breathing, squash), and each bone's turn (rad; Euler x, y, z, YZX). */
export interface FoxPose {
  offset: V3
  scale: V3
  rot: Partial<Record<BoneName, V3>>
}

/** Where the head looks, [yaw, pitch, tilt]: it moves quickly to each and holds (a new look every LOOK_HOLD s). */
const LOOKS: V3[] = [
  [0, 0, 0],
  [0.32, 0.06, 0.08],
  [0.26, -0.08, -0.02],
  [-0.22, 0.02, -0.1],
  [-0.3, 0.12, 0.02],
  [0.08, -0.05, 0.12],
]
const LOOK_HOLD = 1.6
/** the scrubber's natural loop: one pass through the looks */
export const FOX_LOOP = LOOKS.length * LOOK_HOLD

function lookAround(t: number): V3 {
  const k = Math.floor(t / LOOK_HOLD)
  const u = t / LOOK_HOLD - k
  const a = LOOKS[((k % LOOKS.length) + LOOKS.length) % LOOKS.length]!
  const b = LOOKS[(((k + 1) % LOOKS.length) + LOOKS.length) % LOOKS.length]!
  // hold; wind up a little the other way (and dip); then a quick move with a little overshoot (piñata-bouncy)
  const wind = Math.sin(Math.PI * smooth(0.48, 0.66, u)) * (u < 0.66 ? 1 : 0)
  const m = smooth(0.62, 0.9, u)
  const over = Math.sin(Math.PI * smooth(0.8, 1, u)) * 0.12
  const out = [0, 1, 2].map((i) => {
    const d = b[i]! - a[i]!
    return a[i]! + d * (m - 0.18 * wind + over * Math.sign(d) * Math.min(1, Math.abs(d) * 4))
  }) as V3
  out[1] -= 0.05 * wind
  return out
}

/** A quick ear flick every `period` s: out and back with a little bounce (0 → ~1 → 0 over ~0.4 s). */
function twitch(t: number, period: number, offset: number) {
  const u = (((t + offset) % period) + period) % period
  if (u > 0.6) return 0
  return (u / 0.07) * Math.exp(1 - u / 0.07) * Math.cos((2 * Math.PI * u) / 0.42)
}

/**
 * Where a leg is in its stride at u (0…1): `pos` +1 reaching forward … −1 pushed back; `fold` how tucked it is on
 * the way forward (0 planted … 1 folded); `push` the toe-off at the end of the stance; `load` the weight on it.
 * The stance (planted) takes the first `stance` of the cycle.
 */
function stride(u: number, stance: number) {
  const w = ((u % 1) + 1) % 1
  if (w < stance) {
    const s = w / stance
    return { pos: Math.cos(Math.PI * s), fold: 0, push: smooth(0.65, 1, s), load: Math.sin(Math.PI * s) }
  }
  const s = (w - stance) / (1 - stance)
  // lingers folded under, then reaches out to land
  return { pos: -Math.cos(Math.PI * smooth(0.05, 0.95, s)), fold: Math.sin(Math.PI * s) ** 0.8, push: 1 - smooth(0, 0.3, s), load: 0 }
}

/**
 * A stride's leg angles, [upper, lower, paw] as `bend` takes them. The front leg folds at the elbow and wrist (the paw
 * curls back and up); the hind leg at the stifle and hock (the shin swings back and up, the foot hangs under it). While
 * planted, the paw stays flat (its turns cancel the leg's); at toe-off it pushes back.
 */
function strideAngles(hind: boolean, st: ReturnType<typeof stride>, reach: number, fold: number): [number, number, number] {
  const upper = reach * st.pos + (hind ? 0.08 : 0) * st.fold
  if (hind) {
    const knee = 0.12 * st.load + 1.15 * fold * st.fold
    const flat = knee - upper
    return [upper, knee, (1 - st.fold) * flat - 0.35 * st.push * (1 - st.fold) + 0.55 * fold * st.fold]
  }
  const knee = 0.08 * st.load + 1.05 * fold * st.fold
  const flat = upper - knee
  return [upper, knee, (1 - st.fold) * flat + 0.3 * st.push * (1 - st.fold) + 0.95 * fold * st.fold]
}

/** Where each leg is in the cycle when the stride starts (fractions of a stride). */
export const GAIT_PHASE: Record<'run' | 'walk', Record<LegKey, number>> = {
  run: { BL: 0, BR: 0.1, FL: 0.12, FR: 0.22 },
  walk: { BL: 0, FL: 0.25, BR: 0.5, FR: 0.75 },
}

/** The run's still (the reference's leap): front legs reaching, hind legs gathered, as [upper, lower, paw]. */
const LEAP: Record<LegKey, [number, number, number]> = {
  FL: [0.7, 0.15, -0.1],
  FR: [0.55, 0.2, -0.05],
  BL: [0.45, 1.2, 0.35],
  BR: [0.3, 1.05, 0.3],
}

/**
 * The fox's pose for a clip at animation time t: a pure function of t, so scrubbing is exact. `still` gives the clip's
 * posture without its motion (the frozen screenshots).
 */
export function foxPose(clip: FoxClip, t: number, a: FoxAmount = FOX_AMOUNT, still = false): FoxPose {
  const TAU = 2 * Math.PI
  const m = still ? 0 : 1
  const rot: FoxPose['rot'] = {}
  const breathe = m * Math.sin(TAU * 0.4 * t)
  const offset: V3 = [0, a.breathe * 0.008 * breathe, 0]
  const scale: V3 = [1, 1, 1].map(() => 1 + a.breathe * 0.012 * breathe) as V3
  const root: V3 = [0, 0, 0]
  /** how far the jaw is open (rad) */
  let jaw = 0
  // head: looks around, and nods a touch with each breath
  const [yaw, pitch, tilt] = still ? [0, 0, 0] : lookAround(t)
  const head: V3 = [a.head * tilt, a.head * yaw, a.head * pitch + a.breathe * 0.015 * breathe]
  // ears: independent flicks back and out, and a slow drift
  const ears = (['earL', 'earR'] as const).map((ear, i) => {
    const side = i === 0 ? 1 : -1
    const f = m * (twitch(t, [2.9, 3.7][i]!, [0.4, 2.3][i]!) + 0.6 * twitch(t, [2.9, 3.7][i]!, [0.4 - 0.45, 2.3 - 0.45][i]!))
    const drift = m * 0.05 * Math.sin(TAU * 0.3 * t + i * 2)
    const r: V3 = [a.ears * (side * 0.22 * f + side * drift), 0, a.ears * (0.38 * f + drift)]
    rot[ear] = r
    return r
  })
  // tail: a lazy S-swing, each bone a beat behind the one before
  const wag = TAU * 0.55 * t
  const tail = TAIL_JOINTS.map((_, k): V3 => [0, m * a.tail * 0.2 * Math.sin(wag - k * 0.7), m * a.tail * 0.05 * Math.sin(wag * 2 - k * 0.7 + 1)])
  // each leg: [upper leg, lower leg, paw] turns about z (+ = forward); a lower leg's + bends the knee back, and a
  // front paw's + curls it back while a hind paw's + folds the hock. `spread` turns the leg out from the midline.
  const legs = {} as Record<LegKey, [V3, V3, V3]>
  const L = a.legs
  const K = a.knees
  const bend = (k: LegKey, [upper, knee, paw]: [number, number, number], roll = 0, spread = 0) => {
    const hind = k[0] === 'B'
    const side = k[1] === 'L' ? 1 : -1
    legs[k] = [
      [roll - side * spread, 0, L * upper],
      [0, 0, -K * knee],
      [0, 0, K * paw * (hind ? 1 : -1)],
    ]
  }
  for (const k of LEGS) bend(k, [0, 0, 0])

  if (clip === 'run' || clip === 'walk') {
    const run = clip === 'run'
    const g = TAU * a.gait * (run ? 1 : 0.42) * t
    const u = g / TAU
    // run: a bounding gallop (the hind pair lands, the front pair just after, each pair slightly split); walk: four
    // beats, each leg a quarter apart. The timing keeps the front and hind legs on one side from meeting under the
    // body (see GAIT_PHASE); pushed harder (the Legs / Knees sliders past 1) the hind legs also turn out more.
    const phase = run ? GAIT_PHASE.run : GAIT_PHASE.walk
    for (const k of LEGS) {
      const hind = k[0] === 'B'
      if (still && run) {
        bend(k, LEAP[k])
        continue
      }
      const st = stride(u + phase[k], run ? 0.45 : 0.62)
      const reach = run ? (hind ? 0.4 : 0.44) : hind ? 0.24 : 0.26
      const extra = Math.max(0, L * K - 1)
      bend(k, strideAngles(hind, st, reach, run ? 1 : 0.55), 0, hind ? 0.05 + 0.12 * extra : 0.02)
    }
    if (run) {
      // up as the legs gather, down at each landing (twice a stride), with a squash; the body rocks nose-up at the push
      const up = m * Math.abs(Math.sin(g))
      offset[1] += L * (0.085 * up - 0.04 * m)
      const land = m * L * Math.max(0, 1 - up * 3) ** 2
      scale[0] *= 1 + 0.06 * land
      scale[1] *= 1 - 0.08 * land
      scale[2] *= 1 + 0.04 * land
      root[2] = m * L * 0.06 * Math.sin(g + 0.3)
      // ears streaming back, tail out behind and up a touch; the head rides it out a little behind, and the ears and
      // tail follow through a few frames later
      ears[0]![2] += 0.75
      ears[1]![2] += 0.95
      head[2] += 0.08 - m * L * 0.06 * Math.sin(2 * g - 1.9)
      tail[0]![2] -= 0.12
      const follow = (lag: number) => m * Math.sin(2 * g - Math.PI / 2 - lag)
      ears[0]![2] += L * 0.2 * follow(1.3)
      ears[1]![2] += L * 0.2 * follow(1.5)
      tail.forEach((r, k) => (r[2] -= L * 0.08 * follow(1 + k * 0.5)))
      // panting a little, twice a stride
      jaw = m * a.jaw * (0.07 + 0.05 * Math.sin(2 * g - 0.8))
    } else {
      // an easy walk: a small bob twice a stride, a sway from side to side, the head nodding along
      offset[1] += m * L * 0.012 * Math.cos(2 * g)
      root[0] = m * L * 0.03 * Math.sin(g)
      head[2] += m * L * 0.03 * Math.cos(2 * g - 0.6)
      ears.forEach((r, i) => (r[2] += m * L * 0.06 * Math.cos(2 * g - 1.4 - i * 0.2)))
    }
  } else if (clip === 'idle') {
    // weight shift from side to side: the legs stay planted and the loaded side's knees give a little, each leg a beat
    // apart. Now and then the near front paw lifts: the knee bends and the paw curls.
    const shift = m * Math.sin(TAU * 0.22 * t)
    root[0] = L * 0.035 * shift
    offset[2] = L * 0.012 * shift
    const u = ((t % 4.8) + 4.8) % 4.8
    const lift = m * (u > 3.1 && u < 4.25 ? Math.sin((Math.PI * (u - 3.1)) / 1.15) ** 2 : 0)
    const delay: Record<LegKey, number> = { FL: 0, FR: 0.35, BL: 0.7, BR: 1.0 }
    for (const k of LEGS) {
      const side = k[1] === 'L' ? 1 : -1
      const give = m * 0.12 * Math.max(0, side * Math.sin(TAU * 0.22 * t - delay[k]))
      // upper forward by half the knee bend, paw back by half: the foot stays under the leg
      bend(k, [give / 2, give, k[0] === 'B' ? give / 2 : -give / 2], -root[0])
    }
    const fr = legs.FR
    fr[0][2] += L * 0.28 * lift
    // turned out as it folds, so the curled paw clears the other front leg
    fr[0][0] += 0.3 * lift
    fr[1][2] -= K * 1.15 * lift
    fr[2][2] -= K * 0.8 * lift
    head[2] -= a.head * 0.1 * lift
  } else if (clip === 'float') {
    // flying: the body tipped nose-up and bobbing, the head held level, the legs tucked and paddling (each side's front
    // and hind together, the sides alternating), the tail curled up over the back
    const f = TAU * 0.5 * t
    const tip = 0.42
    offset[1] += m * a.breathe * 0.035 * Math.sin(f) + 0.06
    root[2] = tip + m * a.breathe * 0.04 * Math.sin(f + 1)
    head[2] -= tip - 0.08
    ears.forEach((r) => (r[2] += 0.06))
    const base = TAU * a.gait * 0.55 * t
    const pace: Record<LegKey, number> = { FL: 0, FR: Math.PI + 0.3, BL: 0.35, BR: Math.PI + 0.6 }
    for (const k of LEGS) {
      const p = m * Math.sin(base + pace[k])
      const q = m * Math.sin(base + pace[k] + 1.3)
      if (k[0] === 'B') bend(k, [1.0 + 0.14 * p, 1.5 + 0.2 * q, 0.9 + 0.15 * p], 0, 0.12)
      else bend(k, [0.8 + 0.18 * p, 1.35 + 0.25 * q, 0.5 + 0.2 * p], 0, 0.06)
    }
    const c = a.curl
    const curl = [-0.6, -0.5, -0.55, -0.5, -0.35]
    tail.forEach((r, k) => {
      r[2] += c * curl[k]! + m * a.tail * 0.06 * Math.sin(f - k * 0.5)
      r[1] *= 0.5
    })
    tail[0]![1] -= 0.15
  } else if (clip === 'eat') {
    // eat: lean down to the ground in front, open wide (a little pull-back first), snap shut on the bite, chew three
    // times with a head bob, swallow with a lift and a satisfied squash, then a pause before the next bite
    const u = still ? 0.85 : ((t % EAT_CYCLE) + EAT_CYCLE) % EAT_CYCLE
    const bump = (a0: number, b0: number) => (u > a0 && u < b0 ? Math.sin((Math.PI * (u - a0)) / (b0 - a0)) : 0)
    const lower = smooth(0.2, 0.85, u) - smooth(2.55, 3.1, u)
    const bite = smooth(0.98, 1.06, u)
    const chewing = u > 1.2 && u < 2.25 ? Math.sin((Math.PI * (u - 1.2)) / 0.35) ** 2 : 0
    // the head: a small lift (anticipation), down to the food, a dip on the bite, bobbing as it chews, a lift to swallow
    head[2] += a.head * (0.07 * bump(0, 0.35) - 0.36 * lower - 0.08 * bump(0.98, 1.25) + 0.05 * chewing + 0.22 * bump(2.25, 2.85))
    head[1] *= 0.3
    // the body leans in over the front legs, whose knees give; the ears tip back a little to keep level
    root[2] = -0.12 * lower
    ears.forEach((r) => (r[2] += 0.3 * lower))
    offset[1] -= 0.03 * lower
    for (const k of LEGS) {
      const give = k[0] === 'F' ? 0.3 * lower : 0.08 * lower
      bend(k, [give / 2, give, k[0] === 'B' ? give / 2 : -give / 2])
    }
    // the jaw: opens wide as the head comes down (pulling a touch shut first), snaps shut, three quick chews
    jaw = a.jaw * (0.5 * smooth(0.5, 0.88, u) * (1 - bite) - 0.03 * bump(0.38, 0.52) + 0.14 * chewing)
    // swallow: a little squash and rebound
    const gulp = bump(2.35, 2.75)
    scale[0] *= 1 + 0.035 * gulp
    scale[1] *= 1 - 0.045 * gulp
    scale[2] *= 1 + 0.03 * gulp
    // ears perk up and forward on the bite; the tail wags quicker while it chews
    ears.forEach((r) => (r[2] -= a.ears * 0.3 * bump(0.98, 1.6)))
    tail.forEach((r, k) => (r[1] += m * a.tail * 0.22 * (u > 1.1 && u < 2.4 ? 1 : 0) * Math.sin(TAU * 2.6 * u - k * 0.7)))
  } else {
    // hop: crouch (anticipation), spring up stretched, tuck in the air, land in a squash and settle — about once a second
    const u = m * ((((t * 0.9) % 1) + 1) % 1)
    const air = u > 0.3 && u < 0.78 ? (u - 0.3) / 0.48 : -1
    const h = air >= 0 ? 4 * air * (1 - air) : 0
    const crouch = still ? 0 : Math.sin(Math.PI * smooth(0, 0.3, u)) * (u < 0.3 ? 1 : 0) + Math.sin(Math.PI * smooth(0.78, 1, u)) * (u > 0.78 ? 1 : 0)
    const launch = u > 0.24 && u < 0.45 ? Math.sin((Math.PI * (u - 0.24)) / 0.21) : 0
    const tuck = air >= 0 ? Math.sin(Math.PI * air) : 0
    offset[1] += a.hop * 0.32 * h - L * 0.07 * crouch
    scale[0] *= 1 + 0.07 * crouch - 0.04 * launch
    scale[1] *= 1 - 0.1 * crouch + 0.1 * launch
    scale[2] *= 1 + 0.05 * crouch - 0.03 * launch
    root[2] = -0.08 * crouch + 0.1 * launch - 0.06 * tuck
    for (const k of LEGS) {
      const hind = k[0] === 'B'
      // crouch: knees bend with the paws flat; in the air: tucked up
      const c: [number, number, number] = hind ? [0.35, 0.7, 0.35] : [0.3, 0.6, 0.3]
      const tk: [number, number, number] = hind ? [0.55, 1.2, 0.8] : [0.45, 1.1, 0.9]
      bend(k, [0, 1, 2].map((i) => c[i]! * crouch + tk[i]! * tuck) as [number, number, number])
    }
    // ears and tail lag the body: up on the way up, flopping down as it lands
    const lagH = air >= 0 ? 4 * Math.max(0, air - 0.15) * (1 - Math.max(0, air - 0.15)) : 0
    ears.forEach((r) => (r[2] += 0.35 * (lagH - h) + 0.25 * crouch))
    tail.forEach((r, k) => (r[2] += 0.25 * (h - lagH) - 0.1 * crouch * (k + 1) * 0.3))
    head[2] += 0.1 * crouch - 0.08 * launch
  }
  rot.root = root
  rot.head = head
  // the jaw hinges down (about the head's lateral axis)
  rot.jaw = [0, 0, -Math.max(0, jaw)]
  tail.forEach((r, k) => (rot[`tail${k}` as BoneName] = r))
  for (const k of LEGS) {
    rot[`leg${k}`] = legs[k][0]
    rot[`knee${k}`] = legs[k][1]
    rot[`paw${k}`] = legs[k][2]
  }
  return { offset, scale, rot }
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

/** The band regions, and alongside them the bone each voxel mostly follows (see boneAt). */
function paint(parts: Part[], min: V3, dims: V3, legJoints: LegJoints): { tiles: Tiles; bones: Tiles } {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const boneData = new Uint8Array(ni * nj * nk)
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
        boneData[i + ni * (j + nj * k)] = mainBone(part.name, info.t, legJoints)
      }
  return { tiles: { data, min, dims }, bones: { data: boneData, min, dims } }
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
/** The nose piece's simplification: its grid is finer (NOSE_H), so the error is too (about a seventh of a cell); the
 * normals weigh heavily (it's glossy: a bent normal shows as a wobble in the highlight) and so do the nostrils'
 * vertex colours, so their dark edge stays where it was. */
const NOSE_SIMPLIFY: SimplifySettings = { error: 0.0004, weights: { normal: 8, color: 4 } }
/** sRGB: the nose, and the inside of its nostrils */
const NOSE_RGB: Rgb = [140, 36, 46]
const NOSTRIL_RGB: Rgb = [24, 4, 8]
/** nostril dimples: half-length (slanting up and out), half-width, depth; and how far apart / forward they sit */
const NOSTRIL = { r: [0.012, 0.008, 0.013] as V3, out: 0.31, up: 0.42 }
/** mouth groove radius at each control point of its curve (corner curl → front) */
const GROOVE_R = [0.011, 0.013, 0.0155, 0.0155, 0.0155, 0.014, 0.013, 0.013, 0.0135]
/** the groove's radius where the two sides meet under the snout's front */
const GROOVE_JOIN_R = 0.0135
/** mouth curve control points, one side, corner curl → front: [head-local x, angle below the side direction] */
const MOUTH_CTRL: [number, number][] = [
  [0.09, -0.1],
  [0.11, -0.24],
  [0.16, -0.36],
  [0.28, -0.52],
  [0.42, -0.72],
  [0.55, -0.9],
  [0.595, -0.99],
  // turning in under the snout's front along a quarter circle (radius ~0.03), so the two sides meet in a round U
  [0.63, -1.075],
  [0.651, -1.221],
]
/** where the two sides meet: straight under the snout, a little behind the nose (head-local x) */
const MOUTH_JOIN_X = 0.66
/** the inked line's half-width at the front (fox units; `corner`× that at the cheeks), and where it runs: on the
 * groove's wall, `at` radians from its bottom toward the lower lip (where the upper lip's overhang doesn't hide it) */
const MOUTH_LINE = 0.006
const MOUTH_LINE_CORNER = 1.7
const MOUTH_LINE_AT = 0.15
/** ink values: the line's darker core (toward the cheeks) and the groove's walls (plain paper colour, no tiles) */
const MOUTH_CORE = 0.0025
const MOUTH_WALL = 0.1
/** sRGB mouth inks: the dark line and its darker core */
const MOUTH_RGB: Rgb = [92, 12, 20]
const MOUTH_CORE_RGB: Rgb = [66, 8, 14]
/** the groove's walls: the red paper, a little shaded */
const GROOVE_RGB: Rgb = [200, 48, 14]
/** sRGB: the mouth's inside (the palate, the jaw's floor, the cheeks) and the tongue; MOUTH_INSIDE / MOUTH_TONGUE are
 * their ink values */
const MOUTH_INSIDE = -1
const MOUTH_TONGUE = -2
export const MOUTH_INSIDE_RGB: Rgb = [58, 8, 14]
export const TONGUE_RGB: Rgb = [214, 92, 110]

export interface Mouth {
  /** points along the mouth grooves, so paper strips / shells can leave them visible */
  line: V3[]
  /** the ink bands over the body's `ink` attribute (distance to the groove's wall), see tileMaterial's Ink; the palate */
  ink: Ink
  /** the same for the lower jaw, with the tongue on its floor */
  jawInk: Ink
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

  // mouth: one groove curving from a small upturned curl under one eye, along the lower snout, round under its front and
  // back up the other side, with the upper lip swelling over it and the lower lip raised under it, so it reads by its
  // own shading too.
  // The curve is laid out in (x, angle round the snout from straight down) and sampled finely, each sample hit on the
  // surface, so the two sides meet smoothly.
  const gr = GROOVE_R
  const half = MOUTH_CTRL.map(([x, ang], i) => ({ x, th: Math.PI / 2 + ang, r: gr[i]! }))
  const ctrl = [...half.map((c) => ({ ...c, th: -c.th })), { x: MOUTH_JOIN_X, th: 0, r: GROOVE_JOIN_R }, ...[...half].reverse()]
  const path = new THREE.CatmullRomCurve3(ctrl.map((c) => new THREE.Vector3(c.x, c.th, c.r)), false, 'centripetal')
  const M = 48
  const pts: V3[] = []
  const radii: number[] = []
  const nrm: THREE.Vector3[] = []
  for (const q of path.getSpacedPoints(M)) {
    const xs = stretch(q.x, k)
    const from = H.at([xs, snoutAxisY(SN, Math.max(xs, SN[0]!.p[0])), 0])
    const { p, n } = hitSurface(f, from, H.dir([0, -Math.cos(q.y), Math.sin(q.y)]), 0.6)
    const nv = new THREE.Vector3(...n)
    pts.push(new THREE.Vector3(...p).addScaledVector(nv, -q.z * 0.3).toArray() as V3)
    radii.push(q.z)
    nrm.push(nv)
  }
  // the lips run either side of the groove: across it, toward the upper jaw (up the sides, toward the nose underneath)
  const jaw = up.clone().add(new THREE.Vector3(...H.dir([1, 0, 0])))
  const upper: V3[] = []
  const lower: V3[] = []
  const acrosses: THREE.Vector3[] = []
  pts.forEach((p, i) => {
    const a = new THREE.Vector3(...pts[Math.max(0, i - 1)]!)
    const tangent = new THREE.Vector3(...pts[Math.min(M, i + 1)]!).sub(a).normalize()
    const n = nrm[i]!
    const across = new THREE.Vector3().crossVectors(tangent, n).normalize()
    if (across.dot(jaw) < 0) across.negate()
    const r = radii[i]!
    const P = new THREE.Vector3(...p)
    upper.push(P.clone().addScaledVector(across, r * 0.95).addScaledVector(n, r * 0.25 - pose.lip * 0.3).toArray() as V3)
    lower.push(P.clone().addScaledVector(across, -r * 1.05).addScaledVector(n, r * 0.3 - pose.lip * 0.35).toArray() as V3)
    acrosses.push(across)
  })
  const line = pts
  const grooves: Part[] = [tube('groove', pts, radii, 0)]
  const lips: Part[] = [
    tube('lip', upper, radii.map((r) => Math.max(pose.lip, r * 0.7)), 0),
    // the lower lip's bead fades out round the U, so the jaw's tip there is a smooth curve, not a peak
    tube('lip', lower, radii.map((r, i) => Math.max(pose.lip, r * 0.6) * 0.9 * (1 - 0.45 * Math.exp(-(((i - M / 2) / 3.5) ** 2)))), 0),
  ]
  const near = (g: Part, x: number, y: number, z: number, m: number) => Math.hypot(x - g.bc[0], y - g.bc[1], z - g.bc[2]) - g.br < m
  const mouthDist = (x: number, y: number, z: number) => {
    let d = 1
    for (const g of grooves) if (near(g, x, y, z, 0.1)) d = Math.min(d, g.dist(x, y, z))
    return d
  }
  /** distance (round the groove's wall) to the inked line on it, and how wide the groove is there */
  const centre = pts.map((p) => new THREE.Vector3(...p))
  const seg = new THREE.Line3()
  const onSeg = new THREE.Vector3()
  const lineAtGroove = (x: number, y: number, z: number) => {
    const V = new THREE.Vector3(x, y, z)
    let best = Infinity
    let i0 = 0
    let t0 = 0
    for (let i = 0; i < M; i++) {
      seg.set(centre[i]!, centre[i + 1]!)
      const t = seg.closestPointToPointParameter(V, true)
      const dd = seg.at(t, onSeg).distanceTo(V)
      if (dd < best) [best, i0, t0] = [dd, i, t]
    }
    const r = radii[i0]! + (radii[i0 + 1]! - radii[i0]!) * t0
    const w = V.sub(seg.set(centre[i0]!, centre[i0 + 1]!).at(t0, onSeg))
    // the angle round the groove from its bottom, toward the lower lip
    const phi = Math.atan2(-w.dot(acrosses[i0]!), -w.dot(nrm[i0]!))
    // 0 at the front join … 1 at either cheek corner
    const corner = Math.abs((2 * (i0 + t0)) / M - 1)
    return { d: Math.abs(phi - MOUTH_LINE_AT) * r, r, corner }
  }
  /**
   * The body's ink (see the bands below). Closed: on the groove's wall, the distance to the line along it (scaled so the
   * line widens toward the cheeks, and offset so only there does it reach the darker core), so the ink is a thin line in
   * the groove; the rest of the wall reads MOUTH_WALL, plain paper; off the wall it climbs on past that, into the tiles.
   */
  const inkAt = (x: number, y: number, z: number) => {
    const inside = insideMouth(x, y, z)
    if (inside) return inside
    const d = mouthDist(x, y, z)
    if (d > 0.05) return 1
    const b = lineAtGroove(x, y, z)
    // the plain wall is only inside the groove (below the uncarved surface), not on the lips
    const sunk = -f(x, y, z)
    if (d > 0.004 || sunk < 0.003) return MOUTH_WALL + Math.max(d - 0.004, 0.003 - sunk) * 20
    const off = (1 - b.corner) * 0.003
    const v = (b.d / (1 + (MOUTH_LINE_CORNER - 1) * b.corner)) * ((MOUTH_LINE - off) / MOUTH_LINE) + off
    return Math.min(v, MOUTH_WALL * 0.99)
  }
  /**
   * The lower jaw: the snout below the mouth line — in the snout's cross-section, the wedge from its axis out to the line
   * on either side, from the mouth's corners forward to where the two sides meet in the U — cut off the head and meshed
   * on its own (see buildFox). `jawRegion` is a signed distance (< 0 inside that region): the line's angle round the
   * snout at each x, and inversely the x where the line reaches each angle, give the distance to the boundary along
   * both, and the chord between those two boundary points is close to the boundary itself.
   */
  const edge = path
    .getSpacedPoints(M)
    .slice(0, M / 2 + 1)
    .map((q) => [stretch(q.x, k), Math.abs(q.y)] as [number, number])
  const joinX = stretch(MOUTH_JOIN_X, k)
  /** the mouth line's angle from straight down at head-local x (past the U it keeps falling, below 0, so the region's
   * distance ahead of the U grows, rather than reading as a sliver along the snout's underside) */
  const lineAt = (lx: number) => {
    if (lx >= joinX) return -(lx - joinX) * 30
    if (lx <= edge[0]![0]) return edge[0]![1]
    for (let i = 1; i < edge.length; i++) {
      const [x1, t1] = edge[i]!
      const [x0, t0] = edge[i - 1]!
      if (lx <= x1) return t0 + ((t1 - t0) * (lx - x0)) / (x1 - x0 || 1)
    }
    return 0
  }
  /** where (head-local x) the line reaches angle th; before the corners past the corner's angle */
  const xAt = (th: number) => {
    if (th >= edge[0]![1]) return edge[0]![0] - (th - edge[0]![1])
    for (let i = 1; i < edge.length; i++) {
      const [x1, t1] = edge[i]!
      const [x0, t0] = edge[i - 1]!
      if (th >= t1) return x0 + ((x1 - x0) * (t0 - th)) / (t0 - t1 || 1)
    }
    return joinX
  }
  const reach = H.c.distanceTo(new THREE.Vector3(...H.at([0.4, -0.1, 0]))) + 0.5
  const hc = H.at([0.4, -0.1, 0])
  const jawRegion = (x: number, y: number, z: number) => {
    if (Math.hypot(x - hc[0], y - hc[1], z - hc[2]) > reach) return 1
    const [lx, ly, lz] = H.local([x, y, z])
    const dy = ly - snoutAxisY(SN, Math.max(lx, SN[0]!.p[0]))
    const rho = Math.hypot(dy, lz)
    const th = Math.atan2(Math.abs(lz), -dy)
    const dx = lx - xAt(th)
    const da = (th - lineAt(lx)) * rho
    const side =
      dx > 0 === da > 0 ? (Math.sign(dx) * Math.abs(dx * da)) / Math.hypot(dx, da) || 0 : Math.sign(dx + da) * Math.min(Math.abs(dx), Math.abs(da))
    return Math.max(side, JAW_BACK - lx)
  }
  // the tongue, lying in the jaw's trough (kept inside the snout, clear of the lips)
  const tongue = ellipsoid('tongue', H.at([TONGUE.x, snoutAxisY(SN, TONGUE.x) - TONGUE.drop, 0]), TONGUE.r, 0, [
    H.dir([1, 0, 0]),
    H.dir([0, 1, 0]),
    H.dir([0, 0, 1]),
  ])
  // everything carved into the body: eye sockets, lips and mouth grooves, and the nose cut back under the nose piece
  const sockets = eyes.map((e) => {
    const o = (EYE_SINK + 0.035) * S
    return { c: [e.p[0] + e.n[0] * o, e.p[1] + e.n[1] * o, e.p[2] + e.n[2] * o] as V3, r: 0.078 * S }
  })
  /** the carved body, whole (the jaw not yet cut off) */
  const sculpt =
    (base: Field): Field =>
    (x, y, z) => {
      let d = base(x, y, z)
      for (const m of mounds) d = smin(d, Math.hypot(x - m.c[0], y - m.c[1], z - m.c[2]) - m.r, 0.05 * S)
      for (const s of sockets) d = -smin(-d, Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) - s.r, 0.02)
      for (const l of lips) if (near(l, x, y, z, 0.05)) d = smin(d, l.dist(x, y, z), 0.016)
      for (const g of grooves) if (near(g, x, y, z, 0.05)) d = -smin(-d, g.dist(x, y, z), 0.01)
      if (Math.hypot(x - nose.c[0], y - nose.c[1], z - nose.c[2]) < 0.2) d = -smin(-d, NOSE_TUCK - NOSE_BACK - ahead(x, y, z), 0.006)
      return d
    }
  const filletAt = (x: number, y: number, z: number) =>
    JAW_FILLET.side + (JAW_FILLET.front - JAW_FILLET.side) * smooth(joinX - 0.1, joinX, H.local([x, y, z])[0])
  /** the head and body: the carved body with the lower jaw cut away (its cut face is the palate) */
  const carve =
    (base: Field): Field => {
      const whole = sculpt(base)
      // a small fillet on the cut, so its edge (the groove's bottom) meshes smooth rather than stepped
      return (x, y, z) => -smin(-whole(x, y, z), jawRegion(x, y, z), filletAt(x, y, z))
    }
  /** the lower jaw on its own: the carved body inside the jaw's region, with the tongue in its trough */
  const jawField =
    (base: Field): Field => {
      const whole = sculpt(base)
      return (x, y, z) => {
        const w = whole(x, y, z)
        const jaw = -smin(-w, -jawRegion(x, y, z), filletAt(x, y, z))
        return Math.min(jaw, Math.max(tongue.dist(x, y, z), w + 0.014, JAW_BACK + 0.03 - H.local([x, y, z])[0]))
      }
    }
  /**
   * inside the mouth: the faces the cut makes (inside the whole carved body: the palate, the jaw's top) and the tongue.
   * Deep in, they're the dark mouth and the pink tongue; near the lips, plain groove paper (MOUTH_WALL: no tiles to
   * sliver along the lips' edges), so the closed crevice shows only the groove and the inked line.
   */
  const wholeF = sculpt(f)
  const insideMouth = (x: number, y: number, z: number) => {
    const onTongue = Math.abs(tongue.dist(x, y, z)) < 0.006
    if (!onTongue && (Math.abs(jawRegion(x, y, z)) > 0.02 || wholeF(x, y, z) > -0.0015)) return 0
    if (f(x, y, z) >= -0.05) return MOUTH_WALL * 0.5
    return onTongue ? MOUTH_TONGUE : MOUTH_INSIDE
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

  const lineInk: Ink = [
    { below: MOUTH_WALL, color: GROOVE_RGB },
    { below: MOUTH_LINE, color: MOUTH_RGB },
    { below: MOUTH_CORE, color: MOUTH_CORE_RGB },
  ]
  const ink: Ink = [...lineInk, { below: MOUTH_INSIDE / 2, color: MOUTH_INSIDE_RGB }]
  const jawInk: Ink = [...lineInk, { below: MOUTH_INSIDE / 2, color: MOUTH_INSIDE_RGB }, { below: (MOUTH_INSIDE + MOUTH_TONGUE) / 2, color: TONGUE_RGB }]
  // the corners' cheeks: along the mouth line's first stretch from each corner, a strip at the groove's bottom with one
  // edge on the head and one on the jaw — closed it has no width; open it's the dark wall at the back of the mouth
  const cheek = { pts: [] as V3[], tris: [] as number[] }
  // the last few points of the line at each corner
  const CHEEK_N = 6
  for (const range of [
    [...Array(CHEEK_N).keys()],
    [...Array(CHEEK_N).keys()].map((i) => M - i),
  ]) {
    const base = cheek.pts.length
    for (const i of range) {
      const b = centre[i]!.clone().addScaledVector(nrm[i]!, -radii[i]! * 0.9).toArray() as V3
      cheek.pts.push(b, b)
    }
    for (let j = 0; j < CHEEK_N - 1; j++) {
      const [a0, a1, b0, b1] = [base + 2 * j, base + 2 * j + 1, base + 2 * j + 2, base + 2 * j + 3]
      cheek.tris.push(a0, b0, a1, a1, b0, b1)
    }
  }
  return { eyes, nose: noseOut, mouth: { line, ink, jawInk } satisfies Mouth, carve, jawField, mouthDist, inkAt, cheek }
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

/** `clear`: whether a strip may root at a surface point. Also returns the bone each strip rides on (see boneAt). */
function strips(body: THREE.BufferGeometry, tiles: Tiles, bones: Tiles, s: StripSettings, clear: (p: THREE.Vector3) => boolean) {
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
  const stripBones = new Uint8Array(count)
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
    stripBones[used] = boneAt(bones, p.toArray() as V3)
    used++
  }
  mesh.count = used
  return { mesh, bones: stripBones }
}

// ── assemble ────────────────────────────────────────────────────────────────
/** A mesh's paper attributes: the mouth's ink, and the tile plane bias around it (see buildFox). */
function paperAttributes(
  geo: THREE.BufferGeometry,
  inkAt: (x: number, y: number, z: number) => number,
  mouthDist: (x: number, y: number, z: number) => number,
  plain: Field,
) {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  for (let i = 0; i < pos.count; i++) ink[i] = inkAt(pos.getX(i), pos.getY(i), pos.getZ(i))
  geo.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  // around the mouth the tiles keep to the plane the uncarved snout faces, so they don't flip plane (and shred) across
  // the groove's steep walls and the lips (see tileMaterial's `bias`)
  const bias = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const w = 1 - Math.min(1, Math.max(0, (mouthDist(x, y, z) - 0.012) / 0.03))
    if (w <= 0) continue
    const n = gradient(plain, x, y, z)
    const a = Math.abs(n[0]) > Math.abs(n[1]) ? (Math.abs(n[0]) > Math.abs(n[2]) ? 0 : 2) : Math.abs(n[1]) > Math.abs(n[2]) ? 1 : 2
    bias[i * 3 + a] = 0.9 * w * w * (3 - 2 * w)
  }
  geo.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  // the mouth's ink is interpolated between vertices: around it they stay put when the mesh is simplified
  return new Uint8Array(ink.map((v) => (v < 0.999 ? 1 : 0)))
}

/**
 * The body's field: everything but the legs blended as usual; the legs joined to each other with only a hair of blend
 * (LEG_UNION_K: enough to close slivers where they touch, far too little to grow a web between them), then that blended
 * onto the body with the legs' own fillet.
 */
const LEG_UNION_K = 0.008
function foxField(parts: Part[]): Field {
  const legs = parts.filter((p) => p.name.startsWith('leg'))
  const body = fieldOf(parts.filter((p) => !p.name.startsWith('leg')))
  const k = legs[0]?.k ?? 0
  return (x, y, z) => {
    const b = body(x, y, z)
    let l = Infinity
    for (const p of legs) {
      if (Math.hypot(x - p.bc[0], y - p.bc[1], z - p.bc[2]) - p.br > Math.min(l, b + k)) continue
      l = smin(l, p.dist(x, y, z), LEG_UNION_K)
    }
    return smin(b, l, k)
  }
}
export interface Fox {
  body: THREE.BufferGeometry
  /** the lower jaw, a solid of its own on the jaw bone (rest pose, fox space; not skinned) */
  jaw: THREE.BufferGeometry
  /** the mouth's corners: dark strips skinned between the head and the jaw */
  cheeks: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  nose: Nose
  mouth: Mouth
  strips: THREE.InstancedMesh | null
  /** the bone each strip rides on (index into BONES) */
  stripBones: Uint8Array | null
  /** the skeleton (the body carries skinIndex / skinWeight for it) */
  bones: Bone[]
  /** the bone each point near the surface mostly follows (see boneAt) */
  boneGrid: Tiles
}

/** `simplify`: null keeps the mesher's full grid (for comparison, ?mesh=full). */
export function buildFox(view: View, stripSettings: StripSettings | null, eyeScale = 1, eyeMound = false, simplify: SimplifySettings | null = null): Fox {
  const pose: Pose = { ...NEUTRAL, ...LOOKS_BY_VIEW[view] }
  const { parts, earTips, bones, legJoints } = buildParts(pose)
  const H = headFrame(pose)
  const plain = foxField(parts)
  const { eyes, nose, mouth, carve, jawField, mouthDist, inkAt, cheek } = face(plain, H, pose, eyeScale, eyeMound)
  const f = carve(plain)
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - 0.05)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + 0.05)
    }
  const body = surfaceNets(f, min, max, MESH_H)
  const lock = paperAttributes(body, inkAt, mouthDist, plain)
  addSkin(body, parts, legJoints)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((max[i]! - min[i]!) / VOX) + 1) as V3
  const { tiles, bones: boneGrid } = paint(parts, min, dims, legJoints)
  // strips stay off the eyes, the nose, the ear tips and the mouth
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), { p: nose.p, r: 0.07 }, ...earTips.map((p) => ({ p, r: 0.08 }))]
  const clear = (p: THREE.Vector3) => !avoid.some((a) => Math.hypot(p.x - a.p[0], p.y - a.p[1], p.z - a.p[2]) < a.r) && mouthDist(p.x, p.y, p.z) > 0.04
  // the strips are scattered over the full mesh, so they sit the same with or without simplification
  const st = stripSettings ? strips(body, tiles, boneGrid, stripSettings, clear) : null
  const final = simplify ? simplifyMesh(body, simplify, lock) : body
  // the lower jaw: its own solid, rigid on the jaw bone
  const jawF = jawField(plain)
  const corners = [0, 1].flatMap((i) => [0, 1].flatMap((j) => [0, 1].map((l) => H.at([i ? 0.78 : 0.03, j ? 0.02 : -0.32, l ? 0.26 : -0.26]))))
  const jmin = [0, 1, 2].map((a) => Math.min(...corners.map((c) => c[a]!))) as V3
  const jmax = [0, 1, 2].map((a) => Math.max(...corners.map((c) => c[a]!))) as V3
  const jaw0 = surfaceNets(jawF, jmin, jmax, MESH_H)
  const jawLock = paperAttributes(jaw0, inkAt, mouthDist, plain)
  const jaw = simplify ? simplifyMesh(jaw0, simplify, jawLock) : jaw0
  // the corner cheeks, skinned half to the head and half to the jaw
  const cheeks = new THREE.BufferGeometry()
  cheeks.setAttribute('position', new THREE.Float32BufferAttribute(cheek.pts.flat(), 3))
  const [HEAD, JAW] = [BONES.indexOf('head'), BONES.indexOf('jaw')]
  cheeks.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(cheek.pts.flatMap((_, i) => [i % 2 ? JAW : HEAD, 0, 0, 0]), 4))
  cheeks.setAttribute('skinWeight', new THREE.Float32BufferAttribute(cheek.pts.flatMap(() => [1, 0, 0, 0]), 4))
  cheeks.setIndex(cheek.tris)
  cheeks.computeVertexNormals()
  return {
    body: final,
    jaw,
    cheeks,
    tiles,
    eyes,
    nose: simplify ? { ...nose, geometry: simplifyMesh(nose.geometry, NOSE_SIMPLIFY) } : nose,
    mouth,
    strips: st?.mesh ?? null,
    stripBones: st?.bones ?? null,
    bones,
    boneGrid,
  }
}
