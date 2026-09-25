// PROTOTYPE — la monarca: a piñata monarch butterfly, built procedurally once, in a rest pose, then posed by bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a big round head, a plump thorax, a short chubby abdomen
//             in soft segments and six short bent legs (unioned with a tiny blend, then blended on), all smooth-min'd.
//             Eye sockets and a closed smile (one groove, an upper-lip bead and an ink line) are carved in, on a softly
//             raised peach pad. The coiled proboscis is a swept tube on a thin disc, merged into the same mesh.
//             Space: +x forward (head), +y up, +z the butterfly's left. Model units: the butterfly is built ~1.7× its
//             size next to the fox (MODEL_SCALE), its paper tile scaled to match, so in the world the tiles are the fox's.
//   wings   — one piece per side: forewing and hindwing outlines (2D, smooth closed curves) blended into one field,
//             given a pillowy thickness with a rounded rim, raised vein piping on both faces and a raised rim along
//             the black border. Meshed on their own, hinged at the shoulders (the root tucked into the thorax), built
//             spread flat (rest) and posed by rotation; the right wing is the left one mirrored.
//   paint   — a 3D grid of regions: orange panes (burnt near the roots), black border and apex, white dots in the
//             border, pale spots in the apex, the pale orange underside; a charcoal body with white polka dots and pale
//             abdomen rings (each one tile row, in the abdomen's own paper frame: see ABD_PAPER).
//             ../paper/tileMaterial.ts lays one tile per region cell. Inked per fragment over the tiles (smooth edges):
//             the wings' veins (black piping on raised ridges, WING_INK), the peach muzzle pad and the mouth (MOUTH_INK).
//   antennae— two swept tubes ending in round clubs, bare charcoal, meshed apart and hinged on the head.
//   skin    — body vertices are weighted to three bones: root, head (neck pivot) and abdomen (waist pivot, rigid).
//   flaps   — outline mode (they show at the silhouette only): a charcoal-and-white ruff on the thorax, a few tufts
//             along the abdomen, and a sparse fringe of small black and white tabs on the wings' outer rims.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'

/** How big the model is next to the fox (world units per model unit): a ~1.3 wingspan spread flat, the head ~0.12 across. */
export const MODEL_SCALE = 0.6
/** Paper tile size: the fox's paper (0.032 × 0.025) in the world, so in model units 1/MODEL_SCALE bigger. */
export const TILE_W = 0.032 / MODEL_SCALE
export const TILE_H = 0.025 / MODEL_SCALE
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size: the body, and the wings (finer, so even their rim is 5+ cells thick). */
const MESH_H = 0.009
const WING_MESH_H = 0.0075
/** The body's and wings' simplification (the burro's): the surface moves at most 0.002, the normals weigh 8. */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.002, weights: { normal: 8 } }
/** The wings' (whenever the body is simplified): their faces are nearly flat, so a looser fit, 70k → ~12k triangles each. */
const WING_SIMPLIFY: SimplifySettings = { error: 0.004, weights: { normal: 1.5 } }
/** the wings' underside, which faces away from the key light, lifted this much so its pale orange stays orange (the
 * tile material's `shade`) */
const UNDER_LIFT = 2.1
/** the wings' tile-plane bias toward their faces' plane (see the wings' paper in buildMonarca) */
const WING_PLANE_BIAS = 0.45
/** Vertices this close to the mouth's ink line keep the fine mesh's spacing. */
const INK_KEEP = 0.025

// ── helpers ─────────────────────────────────────────────────────────────────
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const norm = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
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
const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

// ── body shape ──────────────────────────────────────────────────────────────
/** the head's centre: its top lands in the middle of a tile row (0.272 ≈ 6.5 rows), so the topmost row's edge — a
 * circle round the crown, the rows being level — runs small, through the antennae's roots, instead of round the
 * forehead as a helmet line */
export const HEAD_C: V3 = [0.3, 0.072, 0]
const HEAD_R: V3 = [0.2, 0.2, 0.205]
const THORAX_C: V3 = [0.02, 0, 0]
const THORAX_R: V3 = [0.2, 0.165, 0.155]
/** bone pivots */
export const NECK: V3 = [0.15, 0.04, 0]
export const WAIST: V3 = [-0.12, -0.03, 0]
const HEAD_AXIS = norm(sub(HEAD_C, NECK))
/** the abdomen: from inside the thorax back and a little down to a soft point — short and chubby */
const ABD_FROM: V3 = [-0.08, -0.02, 0]
const ABD_TO: V3 = [-0.43, -0.16, 0]
const ABD_AXIS = norm(sub(ABD_TO, ABD_FROM))
const ABD_LEN = Math.hypot(...sub(ABD_TO, ABD_FROM))
/** [t along, radius]: chubby, tapering to a rounded tip */
const ABD_R: [number, number][] = [
  [0, 0.115],
  [0.15, 0.13],
  [0.45, 0.13],
  [0.72, 0.105],
  [0.9, 0.07],
  [1, 0.036],
]
/**
 * The abdomen's paper frame. Its tiles are laid out on a copy of it turned to hang straight down (and moved aside, into
 * an empty corner of the region grid), where the tile rows run round it: so each pale ring is one whole tile row, level
 * all round, with no stagger. Its vertices carry those turned positions and ride the abdomen bone, which turns them back
 * (see the stage's bind); the cut between the two frames runs round the waist's groove, `ABD_SPLIT` along the axis from
 * the waist pivot.
 */
export const ABD_PAPER = { turn: -Math.PI / 2 - Math.atan2(ABD_AXIS[1], ABD_AXIS[0]), off: [0, -0.1, 0.62] as V3 }
/** the cut's height in the paper frame lands on an edge between two tile rows, so its tiles end in a clean row */
const ABD_SPLIT = WAIST[1] + ABD_PAPER.off[1] - Math.round((WAIST[1] + ABD_PAPER.off[1] - 0.075) / TILE_H) * TILE_H
/** axial distance from the waist pivot */
const abdAxial = (p: V3) => dot(sub(p, WAIST), ABD_AXIS)
const tAt = (axial: number) => (axial - abdAxial(ABD_FROM)) / ABD_LEN
/** rest → paper frame (a turn about z at the waist, then the offset) and back */
const abdTurn = (v: V3, a: number): V3 => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]]
const toAbdPaper = (p: V3): V3 => add(add(abdTurn(sub(p, WAIST), ABD_PAPER.turn), WAIST), ABD_PAPER.off)
const fromAbdPaper = (q: V3): V3 => add(abdTurn(sub(sub(q, ABD_PAPER.off), WAIST), -ABD_PAPER.turn), WAIST)
/** the pale rings: each exactly one tile row of the paper frame (its height snapped to a row's centre); a soft groove
 * runs under each, and a deeper one round the waist */
const ABD_RINGS: number[] = [0.47, 0.76].map((t) => {
  const axial = abdAxial(ABD_FROM) + t * ABD_LEN
  const y = WAIST[1] + ABD_PAPER.off[1] - axial
  const ry = (Math.round(y / TILE_H - 0.5) + 0.5) * TILE_H
  return WAIST[1] + ABD_PAPER.off[1] - ry
})
const ABD_GROOVES: [number, number][] = [[tAt(ABD_SPLIT), 0.12], ...ABD_RINGS.map((a): [number, number] => [tAt(a), 0.06])]

/** the six legs, per pair (left; the right mirrors z): hip (inside the thorax), knee, foot — short, jointed like an
 * insect's (a straight thigh out and down to a clear knee, a straight shin down), folded in under the thorax and
 * dangling a little, all clear of the waist's cut */
const LEG_PAIRS: V3[][] = [
  [
    [0.1, -0.09, 0.05],
    [0.17, -0.148, 0.108],
    [0.158, -0.245, 0.118],
  ],
  [
    [0.03, -0.11, 0.055],
    [0.065, -0.168, 0.125],
    [0.028, -0.255, 0.132],
  ],
  [
    [-0.04, -0.1, 0.05],
    [-0.062, -0.158, 0.118],
    [-0.11, -0.238, 0.124],
  ],
]
/** [u along the leg, radius]: thick at the hip, tapering down the shin to a fine, rounded tip (a cell thick) */
const LEG_R: [number, number][] = [
  [0, 0.02],
  [0.45, 0.0135],
  [1, 0.0088],
]
/** legs are unioned with each other with this tiny blend (no webs), then blended onto the body */
const LEG_UNION_K = 0.008
/** a leg as straight segments through its points (a crisp knee), finely sampled so its radius tapers smoothly */
function legPoints(pair: V3[], side: number): { pts: V3[]; radii: number[] } {
  const ctrl = pair.map((p): V3 => [p[0], p[1], p[2] * side])
  const lens = ctrl.slice(1).map((b, i) => Math.hypot(...sub(b, ctrl[i]!)))
  const total = lens.reduce((a, b) => a + b, 0)
  const pts: V3[] = []
  const radii: number[] = []
  for (let i = 0; i <= 16; i++) {
    let d = (i / 16) * total
    let k = 0
    while (k < lens.length - 1 && d > lens[k]!) d -= lens[k++]!
    pts.push(add(ctrl[k]!, sub(ctrl[k + 1]!, ctrl[k]!), Math.min(1, d / lens[k]!)))
    radii.push(lerpTable(LEG_R, i / 16))
  }
  return { pts, radii }
}
function legsPart(): Part {
  const legs: Part[] = []
  for (const pair of LEG_PAIRS)
    for (const side of [1, -1]) {
      const { pts, radii } = legPoints(pair, side)
      legs.push(tube('leg', pts, radii, 0))
    }
  return {
    name: 'legs',
    k: 0.018,
    bc: [0.0, -0.2, 0],
    br: 0.32,
    dist(x, y, z) {
      let d = 1e9
      for (const l of legs) {
        const lb = Math.hypot(x - l.bc[0], y - l.bc[1], z - l.bc[2]) - l.br
        if (lb > d + LEG_UNION_K) continue
        d = smin(d, l.dist(x, y, z), LEG_UNION_K)
      }
      return d
    },
    info(_x, _y, _z, out) {
      out.t = 0
      out.a = 0
      out.r = 0
    },
  }
}

function abdomenPart(): Part {
  const n = 40
  const pts: V3[] = []
  const radii: number[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    pts.push(add(ABD_FROM, ABD_AXIS, t * ABD_LEN))
    let r = lerpTable(ABD_R, t)
    for (const [g, depth] of ABD_GROOVES) r *= 1 - depth * Math.exp(-(((t - g) / 0.04) ** 2))
    radii.push(r)
  }
  return tube('abdomen', pts, radii, 0.06, [0, -1, 0])
}

/** the round head, with the peach pad round the mouth raised a touch (see PAD) */
function headPart(): Part {
  const e = ellipsoid('head', HEAD_C, HEAD_R, 0.07)
  return { ...e, br: e.br + PAD.h, dist: (x, y, z) => e.dist(x, y, z) - padBump([x, y, z]) }
}

export function bodyParts(): Part[] {
  return [
    ellipsoid('thorax', THORAX_C, THORAX_R, 0),
    headPart(),
    abdomenPart(),
    legsPart(),
  ]
}

// ── swept tubes (proboscis, antennae) ───────────────────────────────────────
/** A tube along a smooth curve through `pts`, radius(u) (u 0…1 along it), closed at both ends. Position and normal only. */
function sweep(pts: V3[], radius: (u: number) => number, n: number, radial: number): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)))
  const frames = curve.computeFrenetFrames(n, false)
  const pos: number[] = []
  const nrm: number[] = []
  const idx: number[] = []
  const P = new THREE.Vector3()
  const d = new THREE.Vector3()
  for (let i = 0; i <= n; i++) {
    const u = i / n
    curve.getPointAt(u, P)
    const N = frames.normals[i]!
    const B = frames.binormals[i]!
    const r = radius(u)
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * Math.PI * 2
      d.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a))
      pos.push(P.x + d.x * r, P.y + d.y * r, P.z + d.z * r)
      nrm.push(d.x, d.y, d.z)
    }
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < radial; j++) {
      const a = i * radial + j
      const b = i * radial + ((j + 1) % radial)
      const c = (i + 1) * radial + j
      const e = (i + 1) * radial + ((j + 1) % radial)
      idx.push(a, b, c, b, e, c)
    }
  // round caps: a vertex just past each end
  for (const end of [0, 1] as const) {
    curve.getPointAt(end, P)
    const T = frames.tangents[end === 0 ? 0 : n]!
    const r = radius(end)
    const sgn = end === 0 ? -1 : 1
    const tip = pos.length / 3
    pos.push(P.x + T.x * r * 0.8 * sgn, P.y + T.y * r * 0.8 * sgn, P.z + T.z * r * 0.8 * sgn)
    nrm.push(T.x * sgn, T.y * sgn, T.z * sgn)
    const ring = end === 0 ? 0 : n * radial
    for (let j = 0; j < radial; j++) {
      const a = ring + j
      const b = ring + ((j + 1) % radial)
      if (end === 1) idx.push(a, b, tip)
      else idx.push(b, a, tip)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  g.setIndex(idx)
  return g
}

/**
 * The proboscis: a flat watch-spring coil of two turns, wound tight (each turn resting on the next, closed in the
 * middle), tucked up under the chin — its top third sunk in the face, so nothing hangs. Its plane is stood upright and
 * turned 45° off the mid-plane, so the spiral shows face-on enough from the front, the side and three-quarters alike.
 */
const COIL = { pitch: -1.0, r: 0.032, turns: 2.2, sink: 0.55, yaw: -Math.PI / 4, tilt: 0.45 }
const PROBOSCIS_R: [number, number] = [0.0084, 0.0074]
/** the coil's centre and plane: upright, turned `yaw` about the vertical from the mid-plane, then its lower half swung
 * back (`tilt`) to lie up against the chin's underside; w is the plane's normal */
function coilFrame() {
  const dir: V3 = [Math.cos(COIL.pitch), Math.sin(COIL.pitch), 0]
  const chin = add(HEAD_C, dir, HEAD_R[0] - 0.004)
  const c = add(chin, [0, -1, 0], COIL.r * (1 - COIL.sink) - 0.006)
  const u: V3 = [Math.cos(COIL.yaw), 0, -Math.sin(COIL.yaw)]
  const n: V3 = [-Math.sin(COIL.yaw), 0, -Math.cos(COIL.yaw)]
  const v: V3 = add(mul([0, 1, 0], Math.cos(COIL.tilt)), n, Math.sin(COIL.tilt))
  return { c, u, v, w: norm(add(mul(n, Math.cos(COIL.tilt)), [0, 1, 0], -Math.sin(COIL.tilt))) }
}
function proboscisPath(): V3[] {
  const { c, u, v } = coilFrame()
  const end = COIL.turns * 2 * Math.PI
  // each turn resting on the one outside it, winding in until the tube closes the middle
  const pitch = (COIL.r - PROBOSCIS_R[1] * 0.6) / end
  // from inside the chin, down into the outer turn at its top, winding in
  const pts: V3[] = [add(c, v, COIL.r + 0.03)]
  for (let th = 0; th <= end; th += 0.2) {
    const r = COIL.r - pitch * th
    pts.push(add(add(c, u, r * Math.sin(th)), v, r * Math.cos(th)))
  }
  return pts
}
const proboscisRadius = (u: number) => PROBOSCIS_R[0] + (PROBOSCIS_R[1] - PROBOSCIS_R[0]) * u
/** the coil, wound on a thin disc filling it (so no daylight shows between its turns from any side) */
function proboscisGeometry() {
  const { c, u, v, w } = coilFrame()
  const disc = new THREE.SphereGeometry(1, 24, 12)
  disc.deleteAttribute('uv')
  disc.scale(COIL.r * 0.96, COIL.r * 0.96, PROBOSCIS_R[1] * 0.55)
  disc.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(...u), new THREE.Vector3(...v), new THREE.Vector3(...w)).setPosition(...c))
  return mergeGeometries([sweep(proboscisPath(), proboscisRadius, 120, 9), disc])
}
/** its paint-only part (the region grid marks it bare) */
function proboscisPart(): Part {
  const pts = proboscisPath()
  return tube(
    'proboscis',
    pts,
    pts.map((_, i) => proboscisRadius(i / (pts.length - 1)) + 0.004),
    0,
  )
}

/** An antenna from its root on the head (sunk in along −n): up and a little forward, then curving outward (its club in
 * clear air ahead of the wings' roots, never over the eyes from above). */
function antennaPath(root: V3, n: V3, side: number): V3[] {
  const o: V3[] = [
    [0.04, 0.1, 0.022],
    [0.075, 0.19, 0.066],
    [0.103, 0.27, 0.125],
    [0.122, 0.327, 0.196],
    [0.13, 0.358, 0.274],
  ]
  return [add(root, n, -0.035), root, ...o.map((d) => add(root, [d[0], d[1], d[2] * side]))]
}
const antennaRadius = (u: number) => 0.0115 - 0.002 * u
/** the socket round each antenna's root */
const ANTENNA_BOSS = 0.02
/** the club at each antenna's tip: a round knob */
const ANTENNA_KNOB = 0.027
function antennaGeometry(root: V3, n: V3, side: number) {
  const path = antennaPath(root, n, side)
  const tip = path[path.length - 1]!
  const back = path[path.length - 2]!
  const dir = norm(sub(tip, back))
  const shaft = sweep(path, antennaRadius, 64, 10)
  const knob = new THREE.SphereGeometry(ANTENNA_KNOB, 16, 12)
  knob.deleteAttribute('uv')
  // the knob's centre a little past the shaft's end, a touch longer than round along it
  knob.scale(1, 1.15, 1)
  knob.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir)))
  knob.translate(...add(tip, dir, ANTENNA_KNOB * 0.55))
  return mergeGeometries([shaft, knob])
}

// ── wings (2D layout) ───────────────────────────────────────────────────────
type P2 = [number, number]
const sub2 = (a: P2, b: P2): P2 => [a[0] - b[0], a[1] - b[1]]
/** Left wing, rest pose, in (x forward, s = outward along +z). The hinge: */
export const SHOULDER: V3 = [0.03, 0.05, 0.1]
const WING_Y = SHOULDER[1]
const ROOT2: P2 = [SHOULDER[0], SHOULDER[2]]
/** the wing's mid-surface height: the tips curl up a little, and across the chord it arches (a gentle camber, flat by
 * the root), so a wing seen edge-on is a bow, not a plank */
const CAMBER = 0.04
export const wingMid = (x: number, s: number) => WING_Y + 0.05 * s * s - CAMBER * Math.min(1, ((x + 0.15) / 0.5) ** 2) * smooth(0.12, 0.45, s)

/**
 * forewing outline: a rounded triangle, well bigger than the hindwing — root, the long, gently curved costa out to a
 * rounded apex, the outer margin sloping back to the tornus, the inner margin back to the root
 */
const FORE: P2[] = [
  [0.1, 0.1],
  [0.155, 0.3],
  [0.22, 0.52],
  [0.28, 0.74],
  [0.33, 0.93],
  [0.35, 1.05],
  [0.3, 1.13],
  [0.19, 1.15],
  [0.06, 1.1],
  [-0.07, 1.01],
  [-0.18, 0.9],
  [-0.27, 0.79],
  [-0.32, 0.69],
  [-0.29, 0.58],
  [-0.2, 0.43],
  [-0.11, 0.27],
  [-0.03, 0.12],
]
/** hindwing outline: a smaller round lobe tucked under the forewing's inner margin, meeting it at the tornus (drawn
 * about its root and shrunk by HIND_K, so the forewing dominates from above) */
const HIND_K = 0.9
const HIND_ROOT: P2 = [0.0, 0.1]
const HIND: P2[] = (
  [
    [0.03, 0.1],
    [0.04, 0.3],
    [-0.03, 0.5],
    [-0.14, 0.64],
    [-0.28, 0.71],
    [-0.42, 0.66],
    [-0.54, 0.56],
    [-0.63, 0.45],
    [-0.67, 0.34],
    [-0.63, 0.24],
    [-0.53, 0.18],
    [-0.38, 0.155],
    [-0.22, 0.13],
    [-0.08, 0.1],
  ] as P2[]
).map(([x, s]): P2 => [HIND_ROOT[0] + (x - HIND_ROOT[0]) * HIND_K, HIND_ROOT[1] + (s - HIND_ROOT[1]) * HIND_K])

/**
 * The veins: black piping inked along raised ridges (per fragment, see WING_INK), so each vein is one smooth, even
 * line over the tiles instead of a staircase of black tiles, and the orange panes between them read as leaded stained
 * glass. On each wing a closed, rounded discal cell by the root and a fan of veins radiating from it to the margin.
 * Forewing: the cell's edge runs from the root down and round the cell's end back up into the costa (whose black border
 * is the cell's top); from its end, one vein into the black apex and three out to the margin, and one from its lower edge.
 */
const FORE_VEINS: P2[][] = [
  // the discal cell
  [
    [0.05, 0.12],
    [0.005, 0.28],
    [0.0, 0.45],
    [0.04, 0.58],
    [0.11, 0.64],
    [0.19, 0.655],
    [0.28, 0.64],
  ],
  // from the cell's end: into the apex, then out to the margin
  [
    [0.2, 0.655],
    [0.22, 0.8],
    [0.25, 0.94],
  ],
  [
    [0.12, 0.645],
    [0.11, 0.82],
    [0.08, 1.0],
    [0.07, 1.1],
  ],
  [
    [0.05, 0.595],
    [0.0, 0.77],
    [-0.06, 0.95],
    [-0.08, 1.02],
  ],
  // from the cell's lower edge
  [
    [0.005, 0.45],
    [-0.07, 0.64],
    [-0.16, 0.84],
    [-0.19, 0.9],
  ],
  [
    [0.0, 0.3],
    [-0.12, 0.5],
    [-0.24, 0.72],
    [-0.28, 0.79],
  ],
]
/** hindwing: a rounded cell in the middle (its root end under the forewing), veins fanning from it round the margin */
const HIND_CELL: P2[] = [
  [-0.1, 0.15],
  [-0.2, 0.25],
  [-0.3, 0.35],
  [-0.38, 0.375],
  [-0.425, 0.33],
  [-0.4, 0.26],
  [-0.3, 0.2],
  [-0.19, 0.165],
]
const HIND_VEINS: P2[][] = [
  [
    [-0.3, 0.35],
    [-0.29, 0.5],
    [-0.28, 0.66],
  ],
  [
    [-0.37, 0.375],
    [-0.4, 0.5],
    [-0.43, 0.62],
  ],
  [
    [-0.415, 0.355],
    [-0.49, 0.43],
    [-0.56, 0.5],
  ],
  [
    [-0.425, 0.31],
    [-0.52, 0.31],
    [-0.62, 0.32],
  ],
  [
    [-0.405, 0.26],
    [-0.49, 0.22],
    [-0.57, 0.19],
  ],
]
/** the veins' inked half-width on the upper face (≈ 0.7 of a tile across) and on the paler underside; how far the
 * rounded piping under the ink stands proud of each face, and how wide that ridge is (a narrow bead) */
const VEIN_W = 0.019
const VEIN_W_UNDER = 0.016
const VEIN_H = 0.014
const RIDGE_W = 0.042
/** the vein ink's signed distance is clamped to this (the ink edge is all that matters: see the simplifier's lock) */
const INK_CLAMP = 0.012
/** wing vertices this close to a vein's ink edge keep the fine mesh's spacing */
const INK_LOCK = 0.005
/** The veins' ink (see tileMaterial's Ink): the soft charcoal of the tiled black. */
export const WING_INK: Ink = [{ below: 0, color: [0x2b, 0x25, 0x22] }]
/** the rounded rim's width, kept black */
const WING_RIM = 0.026
/** the border's raised piping */
const RIM_H = 0.01
/** the black border's width: about three tiles along the outer margins (a row of white dots down its middle, black
 * both sides of them), one along the costa and along the hindwing's inner edge by the abdomen; `n` is the outline's
 * outward direction there */
const OUTER_BORDER = 0.118
const EDGE_BORDER = 0.036
const foreBorder = (rd: number, n: P2) => EDGE_BORDER + (OUTER_BORDER - EDGE_BORDER) * smooth(0.55, 0.85, rd) * (1 - smooth(0.2, 0.6, n[0]))
const hindBorder = (n: P2) => EDGE_BORDER + (OUTER_BORDER - EDGE_BORDER) * smooth(-0.6, -0.2, n[1])
/** the forewing's black apex: the border widens to this inset within this far of the apex's tip */
const APEX = { c: [0.3, 1.13] as P2, r: 0.3, inset: 0.17 }
/** the apex's pale spots, each a 2 × 2 block of tiles with black all round, in a band running diagonally across it:
 * [x, s, region] */
const APEX_SPOTS: [number, number, 'white' | 'apricot'][] = [
  [0.25, 0.925, 'apricot'],
  [0.13, 1.045, 'white'],
]
/** the white dots in the outer border: one tile each, down the border's middle (this far in from the edge), spread
 * evenly in each space between two veins' ends, at least this far apart (two tiles) */
const DOT_INSET = 0.064
const DOT_GAP = 0.11

/** A closed (or open) Catmull–Rom curve through the control points, `per` samples per span. */
function spline(ctrl: P2[], per: number, closed: boolean): P2[] {
  const n = ctrl.length
  const at = (i: number): P2 => (closed ? ctrl[((i % n) + n) % n]! : ctrl[Math.min(n - 1, Math.max(0, i))]!)
  const out: P2[] = []
  const spans = closed ? n : n - 1
  for (let i = 0; i < spans; i++) {
    const p0 = at(i - 1)
    const p1 = at(i)
    const p2 = at(i + 1)
    const p3 = at(i + 2)
    for (let k = 0; k < per; k++) {
      const t = k / per
      const t2 = t * t
      const t3 = t2 * t
      const c = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  if (!closed) out.push(ctrl[n - 1]!)
  return out
}

/** iq's polygon SDF in 2D (negative inside). */
function polygonSdf(v: P2[], px: number, pz: number) {
  let d = Infinity
  let sgn = 1
  for (let i = 0, j = v.length - 1; i < v.length; j = i, i++) {
    const [vix, viz] = v[i]!
    const [vjx, vjz] = v[j]!
    const ex = vjx - vix
    const ez = vjz - viz
    const wx = px - vix
    const wz = pz - viz
    const h = Math.min(1, Math.max(0, (wx * ex + wz * ez) / (ex * ex + ez * ez)))
    const bx = wx - ex * h
    const bz = wz - ez * h
    d = Math.min(d, bx * bx + bz * bz)
    const c1 = pz >= viz
    const c2 = pz < vjz
    const c3 = ex * wz > ez * wx
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) sgn = -sgn
  }
  return sgn * Math.sqrt(d)
}

/** distance to a polyline */
function polylineDist(v: P2[], px: number, pz: number) {
  let d = Infinity
  for (let i = 1; i < v.length; i++) {
    const [ax, az] = v[i - 1]!
    const [bx, bz] = v[i]!
    const ex = bx - ax
    const ez = bz - az
    const h = Math.min(1, Math.max(0, ((px - ax) * ex + (pz - az) * ez) / (ex * ex + ez * ez || 1)))
    d = Math.min(d, Math.hypot(px - ax - ex * h, pz - az - ez * h))
  }
  return d
}

/** The wing's 2D fields, rasterised once: outline (union), forewing, hindwing, veins; plus the border's dots. */
export interface WingMap {
  /** sample a field at (x, s), bilinear; far outside the raster: 1 */
  at: (a: Float32Array, x: number, s: number) => number
  dO: Float32Array
  dF: Float32Array
  dH: Float32Array
  dV: Float32Array
  /** the outline's outward direction at (x, s) (from the union's field) */
  grad: (x: number, s: number) => P2
  /** white dots in the border, each one tile: [x (a tile row's centre), s] */
  dots: P2[]
}

const WG = { x0: -0.72, s0: 0.0, step: 0.005, nx: 250, ns: 240 }

/** snap x to a tile row's centre (rest pose, the wing's tiles lie on the y plane: rows run along s) */
const rowCentre = (x: number) => (Math.round(x / TILE_H - 0.5) + 0.5) * TILE_H
/** snap x to the edge between two tile rows */
const rowEdge = (x: number) => Math.round(x / TILE_H) * TILE_H

export function wingMap(): WingMap {
  const fore = spline(FORE, 10, true)
  const hind = spline(HIND, 10, true)
  const foreVeins = FORE_VEINS.map((v) => spline(v, 10, false))
  const hindCell = spline(HIND_CELL, 10, true)
  const hindVeins = [[...hindCell, hindCell[0]!], ...HIND_VEINS.map((v) => spline(v, 10, false))]
  const { nx, ns, step, x0, s0 } = WG
  const dO = new Float32Array(nx * ns)
  const dF = new Float32Array(nx * ns)
  const dH = new Float32Array(nx * ns)
  const dV = new Float32Array(nx * ns)
  for (let j = 0; j < ns; j++)
    for (let i = 0; i < nx; i++) {
      const x = x0 + i * step
      const s = s0 + j * step
      const f = polygonSdf(fore, x, s)
      const h = polygonSdf(hind, x, s)
      const k = i + nx * j
      dF[k] = f
      dH[k] = h
      dO[k] = smin(f, h, 0.05)
      // fore veins only on the forewing, hind veins only where the forewing doesn't cover them, and the forewing's
      // inner margin drawn as a vein where it lies over the hindwing (all fading out smoothly past their edges)
      let fv = Infinity
      for (const v of foreVeins) fv = Math.min(fv, polylineDist(v, x, s))
      let hv = Infinity
      for (const v of hindVeins) hv = Math.min(hv, polylineDist(v, x, s))
      const fold = Math.abs(f) + 4 * Math.max(0, h + 0.01)
      dV[k] = Math.min(fv + 3 * Math.max(0, f), hv + 3 * Math.max(0, -f), fold)
    }
  const at = (a: Float32Array, x: number, s: number) => {
    const fx = (x - x0) / step
    const fs = (s - s0) / step
    if (fx < 0 || fs < 0 || fx > nx - 1 || fs > ns - 1) return 1
    const i = Math.min(nx - 2, Math.floor(fx))
    const j = Math.min(ns - 2, Math.floor(fs))
    const u = fx - i
    const v = fs - j
    const k = i + nx * j
    return (a[k]! * (1 - u) + a[k + 1]! * u) * (1 - v) + (a[k + nx]! * (1 - u) + a[k + nx + 1]! * u) * v
  }
  const gradO = (x: number, s: number): P2 => {
    const e = 0.006
    const gx = at(dO, x + e, s) - at(dO, x - e, s)
    const gs = at(dO, x, s + e) - at(dO, x, s - e)
    const l = Math.hypot(gx, gs) || 1
    return [gx / l, gs / l]
  }
  // the white dots, along the outer margins (not the costa, not in the apex, not where the other wing covers it): one
  // in each space between two veins' ends, two where the space is wide — so they stand in an even row, each centred
  // between two veins like the monarch's. Each sits DOT_INSET in from the edge, on a tile row's centre.
  const dots: P2[] = []
  for (const [loop, other, onFore, veins] of [
    [fore, dH, true, FORE_VEINS.slice(2)],
    [hind, dF, false, HIND_VEINS],
  ] as const) {
    const dotted = (p: P2) => {
      if (at(other, p[0], p[1]) < 0.02) return false
      const g = gradO(p[0], p[1])
      const rd = Math.hypot(p[0] - ROOT2[0], p[1] - ROOT2[1])
      if (onFore) return rd > 0.6 && g[0] < 0.3
      return rd > 0.4 && g[1] > -0.2
    }
    // arc length round the loop, and the dotted run(s)
    const cum = [0]
    for (let i = 1; i <= loop.length; i++) cum.push(cum[i - 1]! + Math.hypot(...sub2(loop[i % loop.length]!, loop[i - 1]!)))
    const nearest = (q: P2) => {
      let bi = 0
      let bd = Infinity
      loop.forEach((p, i) => {
        const d = Math.hypot(p[0] - q[0], p[1] - q[1])
        if (d < bd) ((bd = d), (bi = i))
      })
      return bi
    }
    // the dotted stretch: the longest run of dotted outline points
    let best: [number, number] = [0, -1]
    for (let i = 0; i < loop.length; i++) {
      if (!dotted(loop[i]!) || dotted(loop[(i - 1 + loop.length) % loop.length]!)) continue
      let j = i
      while (dotted(loop[(j + 1) % loop.length]!) && j - i < loop.length) j++
      if (j - i > best[1] - best[0]) best = [i, j]
    }
    const a0 = cum[best[0]]!
    const along = (i: number) => (((cum[i]! - a0) % cum[loop.length]!) + cum[loop.length]!) % cum[loop.length]!
    const len = along(best[1] % loop.length)
    // the veins' ends as fractions along the stretch, with the stretch's two ends
    const stops = [0, len, ...veins.map((v) => along(nearest(v[v.length - 1]!))).filter((a) => a > 0.02 && a < len - 0.02)].sort((a, b) => a - b)
    const pointAt = (a: number): P2 => {
      const t = (a0 + a) % cum[loop.length]!
      let i = 0
      while (i < loop.length - 1 && cum[i + 1]! < t) i++
      const k = (t - cum[i]!) / (cum[i + 1]! - cum[i]! || 1)
      const p = loop[i]!
      const q = loop[(i + 1) % loop.length]!
      return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]
    }
    for (let i = 1; i < stops.length; i++) {
      const gap = stops[i]! - stops[i - 1]!
      const n = gap < 0.06 ? 0 : Math.max(1, Math.floor(gap / DOT_GAP))
      for (let d = 1; d <= n; d++) {
        const p = pointAt(stops[i - 1]! + (gap * d) / (n + 1))
        const g = gradO(p[0], p[1])
        // the tile row whose centre lands nearest DOT_INSET in along the normal
        let c: P2 | null = null
        let err = Infinity
        for (let t = 0.03; t < 0.11; t += 0.002) {
          const q: P2 = [rowCentre(p[0] - g[0] * t), p[1] - g[1] * t]
          const e = Math.abs(-at(dO, q[0], q[1]) - DOT_INSET)
          if (e < err) ((err = e), (c = q))
        }
        if (c && err < 0.021) dots.push(c)
      }
    }
  }
  return { at, dO, dF, dH, dV, grad: gradO, dots }
}

/** The veins' ink at (x, s) on the upper or lower face: the signed distance past the vein's edge (< 0: inked), clamped;
 * it fades out into the black border and apex, where the tiles are black already. */
export function wingInk(m: WingMap, x: number, s: number, upper: boolean) {
  const inset = -m.at(m.dO, x, s)
  const inFore = m.at(m.dF, x, s) < 0
  const rd = Math.hypot(x - ROOT2[0], s - ROOT2[1])
  const n = m.grad(x, s)
  const border = inFore ? foreBorder(rd, n) : hindBorder(n)
  const apex = upper && inFore && Math.hypot(x - APEX.c[0], s - APEX.c[1]) < APEX.r ? APEX.inset : 0
  const into = Math.max(border * (upper ? 1 : 0.85), apex) * 0.75 - inset
  const d = m.at(m.dV, x, s) - (upper ? VEIN_W : VEIN_W_UNDER) + Math.max(0, into) * 2
  return Math.max(-INK_CLAMP, Math.min(INK_CLAMP, d))
}

/** The wing's half-thickness at (x, s): pillowy by the root, thinner out to the rim, plus the veins' rounded piping
 * and the border's. */
export function wingHalf(m: WingMap, x: number, s: number) {
  const rd = Math.hypot(x - ROOT2[0], s - ROOT2[1])
  const base = 0.034 - 0.012 * smooth(0.15, 0.95, rd)
  const v = Math.min(1, m.at(m.dV, x, s) / RIDGE_W)
  const vein = v < 1 ? 0.5 + 0.5 * Math.cos(Math.PI * v) : 0
  const rim = 1 - smooth(0.03, 0.09, -m.at(m.dO, x, s))
  return base + VEIN_H * vein + RIM_H * rim
}

/** One wing, rest pose; `side` +1 = left (+z). PartInfo.t is the distance from the hinge. */
function wingPart(m: WingMap, side: 1 | -1): Part {
  return {
    name: side === 1 ? 'wingL' : 'wingR',
    k: 0,
    bc: [-0.1, WING_Y + 0.03, 0.6 * side],
    br: 0.78,
    dist(x, y, z) {
      const s = z * side
      const h = wingHalf(m, x, s)
      const dy = Math.abs(y - wingMid(x, s)) - h
      if (dy > 0.05) return dy
      const d2 = m.at(m.dO, x, s)
      // a slab with rounded edges
      const rr = h * 0.85
      const w0 = d2 + rr
      const w1 = dy + rr
      return Math.min(Math.max(w0, w1), 0) + Math.hypot(Math.max(w0, 0), Math.max(w1, 0)) - rr
    },
    info(x, _y, z, out) {
      out.t = Math.hypot(x - ROOT2[0], z * side - ROOT2[1])
      out.a = 0
      out.r = 0
    },
  }
}

function wingBounds(side: 1 | -1): { min: V3; max: V3 } {
  const z0 = 0.03
  const z1 = 1.18
  return {
    min: [-0.68, WING_Y - 0.11, side === 1 ? z0 : -z1],
    max: [0.46, WING_Y + 0.13, side === 1 ? z1 : -z0],
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
// 'body' first: a tile whose centre falls in an unpainted cell reads as charcoal
export const REGIONS = ['body', 'orange', 'burnt', 'ochre', 'black', 'white', 'apricot', 'cream', 'pale', 'bare'] as const
export type Region = (typeof REGIONS)[number]
export const PALETTE: Record<Region, Rgb> = {
  // the wings' panes: a warm amber-orange (more yellow than the fox's red-orange), burnt by the roots
  orange: [0xf5, 0x9a, 0x1f],
  burnt: [0xe0, 0x70, 0x1a],
  // the underside: a paler, warm ochre-orange
  ochre: [0xff, 0xb0, 0x4e],
  // veins, border and apex: a soft charcoal, so the tile relief still shows
  black: [0x2b, 0x25, 0x22],
  white: [0xf6, 0xf1, 0xe4],
  apricot: [0xf9, 0xc7, 0x7e],
  // the body: a touch lighter than the wings' black
  body: [0x36, 0x2e, 0x2a],
  // the muzzle's warm peach (the pad itself is inked: see MOUTH_INK)
  cream: [0xf6, 0xc4, 0x9c],
  // the abdomen's rings: a warm grey-cream close to the body's value, so they mark the segments without a bee's stripes
  pale: [0xa8, 0x96, 0x80],
  bare: [0x2b, 0x25, 0x22],
}
export const BARE_REGIONS: Region[] = ['bare']
export const MONARCA_PAPER = (tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTE[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})

/** The wing's pattern at (x, s), on its upper or lower face. */
export function wingRegion(m: WingMap, x: number, s: number, upper: boolean): Region {
  const rd = Math.hypot(x - ROOT2[0], s - ROOT2[1])
  // the border's dots: one tile each (a row's height, about a tile's width)
  for (const [dx, ds] of m.dots) if (Math.abs(x - dx) < TILE_H * 0.5 && Math.abs(s - ds) < TILE_W * 0.52) return 'white'
  const inFore = m.at(m.dF, x, s) < 0
  const apex = inFore && Math.hypot(x - APEX.c[0], s - APEX.c[1]) < APEX.r
  // the apex's spots: 2 × 2 tiles, on the upper face
  if (apex && upper)
    for (const [ax, as, reg] of APEX_SPOTS) if (Math.abs(x - rowEdge(ax)) < TILE_H && Math.abs(s - as) < TILE_W * 1.02) return reg
  const inset = -m.at(m.dO, x, s)
  const n = m.grad(x, s)
  const border = inFore ? foreBorder(rd, n) : hindBorder(n)
  if (inset < border * (upper ? 1 : 0.85)) return 'black'
  // (the underside's apex is pale: ochre panes, the veins running on into it)
  if (apex && upper && inset < APEX.inset) return 'black'
  // (the veins are ink over the panes' tiles: see wingInk)
  // the root, dark by the body, and the hindwing's inner edge along the abdomen
  if (rd < 0.075 || (!inFore && s < 0.13)) return 'black'
  if (!upper) return 'ochre'
  return rd < 0.3 ? 'burnt' : 'orange'
}

/** the smile: head-centre yaw span (rad, each way), pitch at the middle, how much the corners rise (they curl up and
 * round the cheeks, so the smile still reads from three-quarters), groove radius */
const MOUTH = { yaw: 0.54, pitch: -0.33, rise: 0.25, r: 0.013 }
/**
 * The peach cheek-and-mouth pad: a soft oval round the smile, in the head's own angles (yaw from the front, pitch),
 * raised a touch proud of the head (`h`, falling off softly to its rim) and inked peach inside `edge` of its extent.
 */
const PAD = { yaw: 0.68, pitch: -0.19, pitchR: 0.36, h: 0.011, edge: 0.86 }
/** where p lies in the pad's oval: 0 at its middle, 1 at its rim */
function padE(p: V3) {
  const dx = p[0] - HEAD_C[0]
  if (dx <= 0) return 9
  const yaw = Math.atan2(p[2], dx)
  const pitch = Math.atan2(p[1] - HEAD_C[1], Math.hypot(dx, p[2]))
  return (yaw / PAD.yaw) ** 2 + ((pitch - PAD.pitch) / PAD.pitchR) ** 2
}
const padBump = (p: V3) => PAD.h * (1 - smooth(0.25, 1.05, padE(p)))
/**
 * The pad's peach is ink, not tiles, so its edge is one smooth oval (a stepped oval this small, four tiles across, reads
 * as a block): the ink below PAD_INK inside it, rising steadily out past its edge (roughly this many units per unit
 * of distance) to 1, clear of every band.
 */
function padInk(p: V3) {
  const sd = (Math.sqrt(padE(p)) - Math.sqrt(PAD.edge)) * HEAD_R[0] * PAD.pitchR
  return Math.max(0.004, Math.min(1, PAD_INK + 5 * sd))
}
/** where the face's tiles are kept on its front plane: the pad and a margin round it */
const inFaceBias = (p: V3) => padE(p) < 1.1

interface Spot {
  c: V3
  r: number
}

function regionOf(name: string, p: V3, m: WingMap, spots: Spot[]): Region {
  if (name === 'legs' || name === 'proboscis') return 'bare'
  if (name === 'wingL' || name === 'wingR') {
    const side = name === 'wingL' ? 1 : -1
    const s = p[2] * side
    // the rounded rim itself stays black (its tiles lie on the side planes: no dot or pane may spill onto it)
    if (-m.at(m.dO, p[0], s) < WING_RIM) return 'black'
    return wingRegion(m, p[0], s, p[1] > wingMid(p[0], s))
  }
  // the abdomen's rings are painted in its own paper frame (paintAbdomen)
  if (name === 'abdomen') return 'body'
  // (the peach pad is ink over charcoal tiles: see padInk)
  for (const s of spots) if (Math.hypot(p[0] - s.c[0], p[1] - s.c[1], p[2] - s.c[2]) < s.r) return 'white'
  return 'body'
}

function paint(parts: Part[], body: Field, m: WingMap, spots: Spot[], min: V3, dims: V3): Tiles {
  const [ni, nj, nk] = dims
  const probo = parts.find((q) => q.name === 'proboscis')!
  const data = new Uint8Array(ni * nj * nk)
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        let best = VOX * 3
        let part: Part | null = null
        // by the body's surface the body's own colours win, so no tile there (the waist, the wing roots) can pick up
        // a wing's orange
        const onBody = Math.abs(body(...p)) < VOX * 1.5
        for (const q of parts) {
          if (onBody && q.name.startsWith('wing')) continue
          if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > best) continue
          const d = q.dist(...p)
          if (d < best) {
            best = d
            part = q
          }
        }
        // the proboscis keeps its own (bare) colour right up to where it sinks into the face
        if (probo.dist(...p) < VOX * 0.4) part = probo
        if (!part) continue
        // the legs' roots, where they blend into the thorax, stay tiled (no ragged bare shards)
        const name = part.name === 'legs' && body(...p) < 0.02 ? 'thorax' : part.name
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(name, p, m, spots))
      }
  paintAbdomen(data, parts[2]!, min, dims)
  return { data, min, dims }
}

/** The abdomen in its paper frame (see ABD_PAPER): charcoal, with each pale ring exactly one tile row. */
function paintAbdomen(data: Uint8Array, abdomen: Part, min: V3, dims: V3) {
  const [ni, nj, nk] = dims
  const b = abdPaperBounds()
  const pale = REGIONS.indexOf('pale')
  const body = REGIONS.indexOf('body')
  const lo = b.min.map((v, i) => Math.max(0, Math.floor((v - min[i]!) / VOX)))
  const hi = b.max.map((v, i) => Math.min(dims[i]! - 1, Math.ceil((v - min[i]!) / VOX)))
  for (let k = lo[2]!; k <= hi[2]!; k++)
    for (let j = lo[1]!; j <= hi[1]!; j++)
      for (let i = lo[0]!; i <= hi[0]!; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        const q = fromAbdPaper(p)
        if (abdAxial(q) < ABD_SPLIT - 0.05 || abdomen.dist(...q) > VOX * 3) continue
        const ring = ABD_RINGS.some((a) => Math.abs(p[1] - (WAIST[1] + ABD_PAPER.off[1] - a)) < VOX)
        data[i + ni * (j + nj * k)] = ring ? pale : body
      }
}

/** where the abdomen's paper frame lies */
function abdPaperBounds(): { min: V3; max: V3 } {
  const c = add(WAIST, ABD_PAPER.off)
  const top = c[1] - (ABD_SPLIT - 0.06)
  const bottom = c[1] - (abdAxial(ABD_TO) + 0.1)
  return { min: [c[0] - 0.2, bottom, c[2] - 0.2], max: [c[0] + 0.2, top, c[2] + 0.2] }
}

export function regionAt(tiles: Tiles, p: V3): Region {
  const [ni, nj, nk] = tiles.dims
  const i = Math.min(ni - 1, Math.max(0, Math.floor((p[0] - tiles.min[0]) / VOX)))
  const j = Math.min(nj - 1, Math.max(0, Math.floor((p[1] - tiles.min[1]) / VOX)))
  const k = Math.min(nk - 1, Math.max(0, Math.floor((p[2] - tiles.min[2]) / VOX)))
  return REGIONS[tiles.data[i + ni * (j + nj * k)]!]!
}

// ── skin ────────────────────────────────────────────────────────────────────
/** Which side of the waist's cut a rest-pose body point lies on (≥ 0: the abdomen). The legs all stand clear of it. */
const waistSide = (p: V3) => abdAxial(p) - ABD_SPLIT

/**
 * [root, head, abdomen, waist] weights for a rest-pose body point (`abdomen`: on the abdomen's side of the cut). The
 * head blends in at the neck; the abdomen is rigid (its paper frame, see ABD_PAPER); the body just in front of the cut
 * blends onto the waist bone, which turns exactly like the abdomen but is bound at rest, so the cut's two rings move
 * as one and never open.
 */
export function skinWeights(p: V3, legs: Part, abdomen = waistSide(p) >= 0): [number, number, number, number] {
  if (abdomen) return [0, 0, 1, 0]
  const h = smooth(-0.05, 0.05, dot(sub(p, NECK), HEAD_AXIS))
  // the legs ride the thorax (the root), whatever the head does
  const leg = 1 - smooth(0.0, 0.03, legs.dist(...p))
  const head = h * (1 - leg)
  const waist = smooth(-0.09, 0, waistSide(p)) * (1 - leg) * (1 - head)
  return [1 - head - waist, head, 0, waist]
}

/**
 * The body mesh cut along the waist's plane (abdAxial = ABD_SPLIT, at the bottom of the waist's groove): every triangle
 * crossing it is split, and each point on the cut is doubled, one copy per side. So no triangle spans the body's and
 * the abdomen's paper frames (a triangle across the two would smear its tiles into a jagged crease): the frames meet
 * in one clean ring. Returns which vertices are the abdomen's.
 */
function splitAtWaist(geo: THREE.BufferGeometry): Uint8Array {
  const names = Object.keys(geo.attributes)
  const src = names.map((n) => geo.attributes[n] as THREE.BufferAttribute)
  const out = src.map((a) => Array.from(a.array as ArrayLike<number>))
  const pos = geo.attributes.position as THREE.BufferAttribute
  const side: number[] = []
  const val: number[] = []
  for (let i = 0; i < pos.count; i++) {
    const v = waistSide([pos.getX(i), pos.getY(i), pos.getZ(i)])
    val.push(v)
    side.push(v >= 0 ? 1 : 0)
  }
  const cache = new Map<string, [number, number]>()
  /** the cut's point on edge a–b: [its body copy, its abdomen copy] */
  const cut = (a: number, b: number): [number, number] => {
    const key = a < b ? `${a},${b}` : `${b},${a}`
    const hit = cache.get(key)
    if (hit) return hit
    const t = val[a]! / (val[a]! - val[b]!)
    const made: number[] = []
    for (const copy of [0, 1]) {
      src.forEach((attr, k) => {
        const n = attr.itemSize
        for (let c = 0; c < n; c++) out[k]!.push(out[k]![a * n + c]! * (1 - t) + out[k]![b * n + c]! * t)
      })
      made.push(side.length)
      side.push(copy)
      val.push(0)
    }
    const pair: [number, number] = [made[0]!, made[1]!]
    cache.set(key, pair)
    return pair
  }
  const index = geo.index!
  const tris: number[] = []
  for (let i = 0; i < index.count; i += 3) {
    const v = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]
    const sd = v.map((x) => side[x]!)
    if (sd[0] === sd[1] && sd[1] === sd[2]) {
      tris.push(...v)
      continue
    }
    // the lone vertex first, keeping the winding
    const k = sd[0] === sd[1] ? 2 : sd[0] === sd[2] ? 1 : 0
    const A = v[k]!
    const B = v[(k + 1) % 3]!
    const C = v[(k + 2) % 3]!
    const sa = side[A]!
    const ab = cut(A, B)
    const ac = cut(A, C)
    tris.push(A, ab[sa]!, ac[sa]!)
    tris.push(ab[1 - sa]!, B, C, ab[1 - sa]!, C, ac[1 - sa]!)
  }
  src.forEach((attr, k) => {
    const Arr = attr.array.constructor as new (a: number[]) => THREE.TypedArray
    geo.setAttribute(names[k]!, new THREE.BufferAttribute(new Arr(out[k]!), attr.itemSize, attr.normalized))
  })
  geo.setIndex(tris)
  return Uint8Array.from(side)
}

/**
 * Skin weights, and the abdomen's vertices moved into its paper frame (positions and normals turned, see ABD_PAPER):
 * the stage binds the abdomen bone in that frame, so skinning turns them back. Also each vertex's tile-plane bias: on
 * the head the top plane is left out (see HEAD_BIAS), so from the front and three-quarters the head is one smooth dome,
 * and the muzzle is kept on the face's front plane.
 */
function addSkin(geo: THREE.BufferGeometry, legs: Part) {
  const abd = splitAtWaist(geo)
  const pos = geo.attributes.position as THREE.BufferAttribute
  const nrm = geo.attributes.normal as THREE.BufferAttribute
  const bias = geo.attributes.planeBias as THREE.BufferAttribute
  const idx = new Uint16Array(pos.count * 4)
  const w = new Float32Array(pos.count * 4)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const s = skinWeights(p, legs, abd[i] === 1)
    idx.set([0, 1, 2, 3], i * 4)
    w.set(s, i * 4)
    if (s[2] === 1) {
      pos.setXYZ(i, ...toAbdPaper(p))
      nrm.setXYZ(i, ...abdTurn([nrm.getX(i), nrm.getY(i), nrm.getZ(i)], ABD_PAPER.turn))
      bias.setXYZ(i, 0, 0, 0.1)
    } else {
      // the head's bias holds right back to the neck's groove and fades out there, where the thorax's top takes over
      // (a fade across the back of the crown left a ring there)
      const k = smooth(-0.1, -0.03, dot(sub(p, NECK), HEAD_AXIS))
      if (k > 0) bias.setXYZ(i, (HEAD_BIAS[0] + (inFaceBias(p) ? FACE_BIAS : 0)) * k, (p[1] > HEAD_C[1] ? HEAD_BIAS[1] : CHIN_BIAS) * k, 0)
    }
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4))
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4))
}
/** the head's tile-plane bias (x, y): the top plane's cap kept mid-way between two of the side planes' row edges
 * (which run round the head as level circles), so its edge steps tile by tile like any other seam instead of tracing
 * one clean helmet line; under the chin, less top plane */
const HEAD_BIAS: [number, number] = [0.1, 0.12]
const CHIN_BIAS = -0.3
/** and a little more toward the front plane on and round the muzzle */
const FACE_BIAS = 0.1

// ── face ────────────────────────────────────────────────────────────────────
/** how deep the eye sits in its socket (the rim stays proud of the surface) */
const EYE_SINK = 0.03
/** the crater's sphere centre sits this far out from the surface (× eye scale) */
const SOCKET_OUT = 0.035
const MOUTH_STEPS = 90
/** the mouth's ink line: the amount added to the distance from it (more negative = wider), middle and corners */
const MOUTH_LINE = { mid: -0.0068, corner: -0.0035 }
/** the upper lip's bead radius */
const LIP = 0.012
/** the pad's ink (see padInk): below this, peach */
const PAD_INK = 0.05
/** The face's ink (per fragment, not per tile): the peach pad, smooth-edged, and over it the mouth, a dark crease along
 * the groove's floor, deeper in the middle. */
export const MOUTH_INK: Ink = [
  { below: PAD_INK, color: PALETTE.cream },
  { below: 0.0026, color: [0x6a, 0x2a, 0x1c] },
  { below: -0.0045, color: [0x2c, 0x12, 0x0c] },
]
/** the head's and thorax's white polka dots, each a round cluster of about 2×2 tiles: [direction from the centre, radius] */
const HEAD_SPOTS: [V3, number][] = []
const THORAX_SPOTS: [V3, number][] = [
  [[0.18, 0.95, 0.27], 0.037],
  [[0.18, 0.95, -0.27], 0.037],
]

/** Eyes, mouth, polka dots and antenna roots, placed on the plain body field `f`; `carve` cuts the face in. */
function face(f: Field, eyeScale: number) {
  const S = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    // on the front-sides of the round head, a little high, so both show from the front
    const { p, n } = hitSurface(f, add(HEAD_C, [0.03, 0.03, 0]), [0.56, 0.3, 0.78 * side])
    return { p: add(p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * S), r: 0.078 * S }))

  // the smile: a shallow upturned arc across the lower face, sampled from the head's centre, resampled evenly,
  // smoothed and dropped back onto the surface
  const rough: { p: V3; r: number }[] = []
  for (let i = 0; i <= 16; i++) {
    const u = (i / 16) * 2 - 1
    const yaw = u * MOUTH.yaw
    const pitch = MOUTH.pitch + MOUTH.rise * u * u
    const { p } = hitSurface(f, HEAD_C, [Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), Math.cos(pitch) * Math.sin(yaw)], 0.6)
    rough.push({ p, r: MOUTH.r * (1 - 0.3 * u ** 4) })
  }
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
  for (let pass = 0; pass < 6; pass++)
    line = line.map((p, i) => (i === 0 || i === line.length - 1 ? p : snap(add(mul(p, 0.5), add(line[i - 1]!, line[i + 1]!), 0.25))))
  const up: V3 = [0, 1, 0]
  const pts: V3[] = []
  const upper: V3[] = []
  const normals = line.map((p) => gradient(f, ...p))
  line.forEach((p, i) => {
    const n = normals[i]!
    const r = radii[i]!
    const u = norm(tangent(up, n))
    const P = add(p, n, -r * 0.3)
    pts.push(P)
    // the bead sits just above the groove, its foot meeting the groove's upper wall (an overhang folds the mesh into a
    // ragged crease)
    upper.push(add(add(P, u, r * 1.7), n, r * 0.3 - LIP * 0.35))
    // the ink runs a little under the groove's middle, on its lower wall
    line[i] = add(p, u, -r * 0.3)
  })
  const groove = tube('groove', pts, radii, 0)
  const lip = tube('lip', upper, radii.map((r) => Math.max(LIP, r * 0.8)), 0)
  const lineTaper = (t: number) => {
    const mid = Math.abs(t - 0.5) * 2
    return MOUTH_LINE.mid + (MOUTH_LINE.corner - MOUTH_LINE.mid) * smooth(0.55, 1, mid)
  }
  const mouthC: V3 = mul(line.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / line.length)
  const mouthR = Math.max(...line.map((q) => Math.hypot(...sub(q, mouthC)))) + 0.05
  /** the mouth's ink line at p (see tileMaterial's `line`): the offset to the line along the surface, and its taper */
  const lineAt = (p: V3): [number, number, number, number] => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return [0.1, 0, 0, 0]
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
  const antennae = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, HEAD_C, [0.34, 0.88, 0.3 * side])
    return { root: p, n, side }
  })
  /** a little raised socket round each antenna's root, blended into the crown, so it grows out of the head */
  const bosses = antennae.map((a) => add(a.root, a.n, -0.004))
  const near = (g: Part, p: V3, m: number) => Math.hypot(p[0] - g.bc[0], p[1] - g.bc[1], p[2] - g.bc[2]) - g.br < m
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      const p: V3 = [x, y, z]
      let d = base(x, y, z)
      for (const s of sockets) d = -smin(-d, Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) - s.r, 0.02)
      for (const b of bosses) d = smin(d, Math.hypot(x - b[0], y - b[1], z - b[2]) - ANTENNA_BOSS, 0.018)
      if (near(lip, p, 0.04)) d = smin(d, lip.dist(x, y, z), 0.014)
      if (near(groove, p, 0.04)) d = -smin(-d, groove.dist(x, y, z), 0.008)
      return d
    }

  const spots: Spot[] = [
    ...HEAD_SPOTS.map(([dir, r]) => ({ c: hitSurface(f, HEAD_C, dir).p, r })),
    ...THORAX_SPOTS.map(([dir, r]) => ({ c: hitSurface(f, THORAX_C, dir).p, r })),
  ]
  return { eyes, carve, lineAt, mouth: line, spots, antennae }
}

// ── flaps ───────────────────────────────────────────────────────────────────
const tint = (rgb: Rgb, k: number): Rgb => [rgb[0] * k, rgb[1] * k, rgb[2] * k]
/** the share of the thorax's sampled flaps kept (a sparse ruff), and of those, the white ones */
const RUFF_KEEP = 0.85
const RUFF_WHITE = 0.14
/** the wings' rim tabs: the share of the sampled rim points kept, and of those, the white ones */
const TAB_KEEP = 0.26
const TAB_WHITE = 0.3

/** the abdomen's (much sparser: a few tufts along its outline, none by the tip) */
const ABD_FLAP_KEEP = 0.3

/**
 * Silhouette flaps: a fuzzy ruff round the thorax — its flanks and the chest and belly between the legs (so its outline
 * reads furry in profile and under the chin from the front), lying back along it — and a few tufts along the
 * abdomen. None on the face, eyes, legs, proboscis or head, none where the wings grow out, none on the top of the
 * thorax just behind the crown (they'd stand up over the head from the front), none by the abdomen's tip. Grouped by
 * the bone they ride on (0 root, 1 head, 2 abdomen).
 */
function bodyFlaps(body: THREE.BufferGeometry, s: OutlineFlapSettings, legs: Part): Flap[][] {
  const onAbdomen = (p: V3) => waistSide(p) > 0.02
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      const h = hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 5)
      if (onAbdomen(p)) {
        if (tAt(abdAxial(p)) > 0.78 || h > ABD_FLAP_KEEP) return null
        return PALETTE.body
      }
      const q = sub(p, THORAX_C)
      if ((q[0] / (THORAX_R[0] + 0.03)) ** 2 + (q[1] / (THORAX_R[1] + 0.03)) ** 2 + (q[2] / (THORAX_R[2] + 0.03)) ** 2 > 1) return null
      if (skinWeights(p, legs)[0] < 0.9 || legs.dist(...p) < 0.014) return null
      // not where the wings grow out, nor on the top just behind the crown, nor at the waist
      if (Math.abs(p[1] - WING_Y) < 0.07 && Math.abs(p[2]) > 0.06) return null
      if (q[1] > 0.06 && p[0] > -0.02 && Math.abs(p[2]) < 0.09) return null
      if (p[0] < -0.1) return null
      if (h > RUFF_KEEP) return null
      // a few white ones on the flanks, none down among the legs (in their shade they read as grey shards)
      return h < RUFF_KEEP * RUFF_WHITE && q[1] > -0.06 ? tint(PALETTE.white, 0.92) : PALETTE.body
    },
    // lying back along the body (down and back under the thorax), along the abdomen toward its tip
    (p) => (onAbdomen(p) ? ABD_AXIS : norm([-1, p[1] < THORAX_C[1] - 0.05 ? -0.5 : -0.15, 0])),
    17,
  )
  const out: Flap[][] = [[], [], []]
  for (const fl of flaps) out[onAbdomen(fl.p) ? 2 : 0]!.push(fl)
  return out
}

/**
 * A sparse fringe of little black and white paper tabs along each wing's outer margins, on the rounded rim only (not
 * the costa, not the hindwing's inner edge, never on the flat faces), lying along the edge: the left wing's, and the
 * same mirrored for the right.
 */
function wingFlaps(wing: THREE.BufferGeometry, m: WingMap, s: OutlineFlapSettings): [Flap[], Flap[]] {
  const left = outlineFlaps(
    wing,
    s,
    (p) => {
      const [x, , z] = p
      if (-m.at(m.dO, x, z) > 0.016) return null
      const g = m.grad(x, z)
      const rd = Math.hypot(x - ROOT2[0], z - ROOT2[1])
      const onFore = m.at(m.dF, x, z) < 0.01 && m.at(m.dH, x, z) > -0.02
      if (onFore ? rd < 0.62 || g[0] > 0.25 : rd < 0.42 || g[1] < -0.15) return null
      const h = hash(Math.round(x * 997), Math.round(p[1] * 997), Math.round(z * 997), 11)
      if (h > TAB_KEEP) return null
      return h < TAB_KEEP * TAB_WHITE ? tint(PALETTE.white, 0.95) : PALETTE.black
    },
    // along the edge, toward the tornus
    (p) => {
      const g = m.grad(p[0], p[2])
      return [g[1], 0, -g[0]]
    },
    29,
  )
  const mirror = (v: V3): V3 => [v[0], v[1], -v[2]]
  return [left, left.map((f) => ({ ...f, p: mirror(f.p), n: mirror(f.n), dir: mirror(f.dir) }))]
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Monarca {
  /** head, thorax, abdomen, legs and proboscis: skinned to [root, head, abdomen]; carries `ink`, `inkLine` (the mouth)
   * and `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  /** rest-pose wings (left, right), hinged at ±SHOULDER; they carry the same (constant) paper attributes */
  wings: [THREE.BufferGeometry, THREE.BufferGeometry]
  /** the antennae (left, right) in rest-pose coordinates, and where each is hinged on the head */
  antennae: [THREE.BufferGeometry, THREE.BufferGeometry]
  antennaRoots: [V3, V3]
  tiles: Tiles
  eyes: EyeSpec[]
  /** silhouette flaps per bone [root, head, abdomen] */
  flaps: Flap[][]
  /** the wings' rim tabs (left, right), in rest-pose coordinates */
  wingFlaps: [Flap[], Flap[]]
}

function bounds(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  return { min, max }
}

/** constant paper attributes (no ink, no line, no plane bias) on a piece meshed apart */
function plainPaper(g: THREE.BufferGeometry) {
  const n = (g.attributes.position as THREE.BufferAttribute).count
  const line = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) line[i * 4] = 0.1
  g.setAttribute('ink', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1))
  g.setAttribute('inkLine', new THREE.BufferAttribute(line, 4))
  g.setAttribute('planeBias', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
  return g
}

/** The left wing mirrored into the right (z flipped, winding reversed). */
function mirrorZ(g: THREE.BufferGeometry) {
  const out = g.clone()
  for (const name of ['position', 'normal']) {
    const a = out.attributes[name] as THREE.BufferAttribute
    for (let i = 0; i < a.count; i++) a.setZ(i, -a.getZ(i))
  }
  const index = out.index!
  for (let i = 0; i < index.count; i += 3) {
    const b = index.getX(i + 1)
    index.setX(i + 1, index.getX(i + 2))
    index.setX(i + 2, b)
  }
  out.computeBoundingSphere()
  return out
}

/** `simplify`: null keeps the mesher's full grid (for comparison, ?mesh=full). */
export function buildMonarca(eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Monarca {
  const wm = wingMap()
  const parts = bodyParts()
  const legs = parts[3]!
  const plain = fieldOf(parts)
  const { eyes, carve, lineAt, mouth, spots, antennae } = face(plain, eyeScale)
  const b = bounds(parts.slice(0, 3), 0.04)
  b.min[1] = Math.min(b.min[1]!, -0.36)
  const mesh = surfaceNets(carve(plain), b.min, b.max, MESH_H)
  // the pad's and the mouth's ink; everything else plain paper
  plainPaper(mesh)
  const inkLine = mesh.attributes.inkLine as THREE.BufferAttribute
  const ink = mesh.attributes.ink as THREE.BufferAttribute
  const pos = mesh.attributes.position as THREE.BufferAttribute
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const l = lineAt([pos.getX(i), pos.getY(i), pos.getZ(i)])
    inkLine.setXYZW(i, ...l)
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const pad = padInk(p)
    ink.setX(i, pad)
    // the fine mesh is kept round the mouth, round the pad's edge, and round the waist's cut between the body's and the
    // abdomen's paper frames, so the triangles spanning it stay small
    lock[i] = Math.hypot(l[0], l[1], l[2]) < INK_KEEP || (pad > 0.005 && pad < 0.1) || (Math.abs(abdAxial(p) - ABD_SPLIT) < 0.02 && legs.dist(...p) > 0.02) ? 1 : 0
  }
  const body = mergeGeometries([simplify ? simplifyMesh(mesh, simplify, lock) : mesh, plainPaper(proboscisGeometry())])
  addSkin(body, legs)

  const wl = wingPart(wm, 1)
  const wb = wingBounds(1)
  const wingFine = plainPaper(surfaceNets(fieldOf([wl]), wb.min, wb.max, WING_MESH_H))
  // the veins' ink, and the underside's lift (see UNDER_LIFT); the fine mesh is kept round each ink edge, so it runs smooth
  const wpos = wingFine.attributes.position as THREE.BufferAttribute
  const wink = wingFine.attributes.ink as THREE.BufferAttribute
  const wshade = new Float32Array(wpos.count)
  const wlock = new Uint8Array(wpos.count)
  for (let i = 0; i < wpos.count; i++) {
    const [x, y, z] = [wpos.getX(i), wpos.getY(i), wpos.getZ(i)]
    const mid = wingMid(x, z)
    const ink = wingInk(wm, x, z, y > mid)
    wink.setX(i, ink)
    wlock[i] = Math.abs(ink) < INK_LOCK ? 1 : 0
    wshade[i] = UNDER_LIFT + (1 - UNDER_LIFT) * smooth(-0.6, 0.6, (y - mid) / wingHalf(wm, x, z))
  }
  wingFine.setAttribute('shade', new THREE.BufferAttribute(wshade, 1))
  const left = simplify ? simplifyMesh(wingFine, WING_SIMPLIFY, wlock) : wingFine
  // the wing's tiles stay on its flat faces' plane (y) over the veins' piping and the camber, so no seam crosses a
  // face; only the rim's outer edge takes the side planes
  const wbias = left.attributes.planeBias as THREE.BufferAttribute
  for (let i = 0; i < wbias.count; i++) wbias.setY(i, WING_PLANE_BIAS)
  const wings: [THREE.BufferGeometry, THREE.BufferGeometry] = [left, mirrorZ(left)]

  const ant = antennae.map((a) => antennaGeometry(a.root, a.n, a.side)) as [THREE.BufferGeometry, THREE.BufferGeometry]

  // the region grid: body, proboscis and both wings at rest
  const all = [...parts, proboscisPart(), wl, wingPart(wm, -1)]
  const pb = bounds(parts.slice(0, 3), 0.06)
  for (const side of [1, -1] as const) {
    const w = wingBounds(side)
    for (let i = 0; i < 3; i++) {
      pb.min[i] = Math.min(pb.min[i]!, w.min[i]!)
      pb.max[i] = Math.max(pb.max[i]!, w.max[i]!)
    }
  }
  pb.min[1] = Math.min(pb.min[1]!, -0.4)
  // and the abdomen's paper frame
  const ap = abdPaperBounds()
  for (let i = 0; i < 3; i++) {
    pb.min[i] = Math.min(pb.min[i]!, ap.min[i]! - VOX)
    pb.max[i] = Math.max(pb.max[i]!, ap.max[i]! + VOX)
  }
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((pb.max[i]! - pb.min[i]!) / VOX) + 1) as V3
  const tiles = paint(all, fieldOf(parts.slice(0, 3)), wm, spots, pb.min, dims)
  void mouth
  // on the full mesh, so they sit the same with or without simplification
  const flaps = bodyFlaps(mesh, flapSettings, legs)
  const wingTabs = wingFlaps(wingFine, wm, { ...flapSettings, density: flapSettings.density * 1.6, lift: 0.15, liftJitter: 0.08 })
  return {
    body,
    wings,
    antennae: ant,
    antennaRoots: [antennae[0]!.root, antennae[1]!.root],
    tiles,
    eyes,
    flaps,
    wingFlaps: wingTabs,
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface MonarcaPose {
  /** whole-body bob (model units), pitch (rad, + = head up) and bank (rad) */
  bob: number
  pitch: number
  roll: number
  /** head turn: yaw + = toward the butterfly's left, pitch + = up */
  headYaw: number
  headPitch: number
  /** abdomen pitch (rad, + = tip up) */
  abdomen: number
  /** wing stroke: elevation (+ = raised), sweep (+ = forward), twist about the wing's long axis (+ = leading edge up) */
  elev: number
  sweep: number
  twist: number
  /** antennae: swing back (rad, + = tips back) and spread (rad, + = outward), each clamped (see ANTENNA_MAX) */
  antBack: number
  antOut: number
}

/** A fixed, pleasing pose: wings raised ~26° and fully spread, leading edges tipped down a little, so the pattern
 * shows (from the front too). */
export const FROZEN: MonarcaPose = {
  bob: 0,
  pitch: 0.05,
  roll: 0,
  headYaw: 0,
  headPitch: 0,
  abdomen: 0,
  elev: 0.45,
  sweep: 0,
  twist: -0.15,
  antBack: 0,
  antOut: 0,
}

/** How much of each motion (1 = as designed, 0 = still), the wingbeat (Hz) and the clip's rate (× its speed). */
export interface MonarcaAmount {
  wings: number
  beat: number
  bob: number
  antennae: number
  abdomen: number
  rate: number
}

export const BEAT_HZ = 2.5
export const MONARCA_AMOUNT: MonarcaAmount = { wings: 1, beat: BEAT_HZ, bob: 1, antennae: 1, abdomen: 1, rate: 1 }

/** the antennae never swing further than this (rad), so they stay clear of the eyes and each other */
export const ANTENNA_MAX = 0.3
const clampAnt = (v: number) => Math.max(-ANTENNA_MAX, Math.min(ANTENNA_MAX, v))
/** the wings' elevation range across every clip (rad): never down into the legs, never past upright (they'd cross) */
const ELEV_RANGE: [number, number] = [-0.3, 1.45]
const clampElev = (v: number) => Math.max(ELEV_RANGE[0], Math.min(ELEV_RANGE[1], v))

/**
 * The travelling flight, on the spot: a slow toy wingbeat from ~70° up to ~15° down with a little twist (leading
 * edge down on the downstroke), the body lifting on each downstroke, the abdomen pitching against it and the
 * antennae lagging behind.
 */
export function flutterPose(t: number, a: MonarcaAmount = MONARCA_AMOUNT): MonarcaPose {
  const tt = t * a.rate
  const w = 2 * Math.PI * a.beat * tt
  // a quicker downstroke: the phase runs faster through the stroke's lower half
  const wd = w + 0.3 * Math.sin(w)
  const lift = -Math.cos(wd)
  return {
    bob: a.bob * (0.045 * lift + 0.02 * Math.sin(2 * Math.PI * 0.45 * tt)),
    pitch: 0.06 + a.bob * 0.04 * Math.sin(wd - 0.4),
    roll: a.bob * 0.05 * Math.sin(2 * Math.PI * 0.3 * tt),
    headYaw: 0,
    headPitch: a.bob * 0.04 * Math.sin(wd - 0.9),
    abdomen: a.abdomen * 0.15 * Math.cos(wd - 0.4),
    elev: clampElev(0.48 + a.wings * 0.74 * Math.cos(wd)),
    sweep: a.wings * 0.08 * Math.sin(wd),
    twist: -a.wings * 0.22 * Math.sin(wd),
    antBack: clampAnt(a.antennae * 0.16 * Math.cos(wd - 1.3)),
    antOut: clampAnt(a.antennae * 0.05 * Math.sin(wd - 1.3)),
  }
}

/** Gliding: wings held flat to slightly raised, a gentle sway, and every few seconds a single flap. */
export function glidePose(t: number, a: MonarcaAmount = MONARCA_AMOUNT): MonarcaPose {
  const tt = t * a.rate
  const ph = (tt % 3.4) / 3.4
  const u = (ph - 0.1) / 0.32
  const flap = u > 0 && u < 1 ? 0.5 - 0.5 * Math.cos(2 * Math.PI * u) : 0
  const sway = Math.sin(2 * Math.PI * 0.25 * tt)
  return {
    bob: a.bob * (0.03 * Math.sin(2 * Math.PI * 0.3 * tt) + 0.03 * flap),
    pitch: 0.02 + a.bob * 0.03 * Math.sin(2 * Math.PI * 0.3 * tt + 1),
    roll: a.bob * 0.12 * sway,
    headYaw: a.bob * 0.08 * sway,
    headPitch: 0,
    abdomen: a.abdomen * (0.06 * Math.sin(2 * Math.PI * 0.3 * tt + 1.4) + 0.08 * flap),
    elev: clampElev(0.2 + a.wings * (0.05 * Math.sin(2 * Math.PI * 0.4 * tt) + 0.75 * flap)),
    sweep: a.wings * 0.04 * sway,
    twist: a.wings * (0.05 * sway - 0.15 * flap),
    antBack: clampAnt(a.antennae * (0.08 * Math.sin(2 * Math.PI * 0.5 * tt) + 0.12 * flap)),
    antOut: clampAnt(a.antennae * 0.05 * Math.sin(2 * Math.PI * 0.37 * tt)),
  }
}

/**
 * Perched (the idle): wings raised together above the back, slowly opening out flat to bask and closing again (never
 * past upright, so they never cross), legs down, the antennae twitching now and then.
 */
export function perchPose(t: number, a: MonarcaAmount = MONARCA_AMOUNT): MonarcaPose {
  const tt = t * a.rate
  // basking: hold closed, open slowly, hold open, close
  const ph = (tt % 5.5) / 5.5
  const open = smooth(0.1, 0.4, ph) * (1 - smooth(0.62, 0.92, ph))
  const tw = (tt % 2.3) / 2.3
  const twitch = Math.exp(-(((tw - 0.3) / 0.035) ** 2)) - 0.5 * Math.exp(-(((tw - 0.4) / 0.05) ** 2))
  const breath = Math.sin((2 * Math.PI * tt) / 3.2)
  return {
    bob: a.bob * 0.006 * breath,
    pitch: 0.1 + a.bob * 0.01 * breath,
    roll: 0,
    headYaw: 0,
    headPitch: 0,
    abdomen: a.abdomen * (0.05 * breath - 0.04),
    elev: clampElev(1.3 - a.wings * 0.95 * open),
    sweep: 0,
    twist: 0,
    antBack: clampAnt(a.antennae * 0.14 * twitch),
    antOut: clampAnt(a.antennae * 0.06 * Math.sin(tt * 1.3)),
  }
}

const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const X = new THREE.Vector3(1, 0, 0)
const Y = new THREE.Vector3(0, 1, 0)
const Z = new THREE.Vector3(0, 0, 1)

/** Wing hinge rotation for a pose; side +1 = left (+z). */
export function wingQuaternion(pose: MonarcaPose, side: 1 | -1, out: THREE.Quaternion) {
  // sweep (about y), then raise (about x), then twist about the wing's long axis (z)
  out.setFromAxisAngle(Y, pose.sweep * side)
  out.multiply(_q.setFromAxisAngle(X, -pose.elev * side))
  out.multiply(_q.setFromAxisAngle(Z, pose.twist))
  return out
}

export function headEuler(pose: MonarcaPose) {
  return _e.set(0, -pose.headYaw, pose.headPitch, 'YZX')
}
