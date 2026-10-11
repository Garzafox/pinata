// PROTOTYPE — el oso hormiguero, the piñata anteater, built procedurally once, standing, then posed by bones.
// Six kept variants (the user's picks), each a shape then the colours it wears (AA, AB, AC, BA, BB, BC):
//   A  the giant anteater (Myrmecophaga tridactyla): a long tube of a head and snout (head + snout ≈ a quarter of the
//      body), tiny round ears, small eyes far back, a deep narrow body with a coarse mane along the back, a huge flag
//      tail as long as the body (crepe flecos along its outline), bowed fore legs walking on the knuckles with the big
//      claws folded in, flat hind feet.
//   B  a toy anteater: a big round head on a short fat snout, a round body, short chunky legs, big eyes, round ears and
//      a pom-pom of a tail.
//   colours A grizzled grey-brown (the real one's), B pastel lilac, C the fiesta tamandua vest (golden cream, a black
//      vest edged in fuchsia and turquoise).
//   body    — ONE smooth implicit surface (../paper/sdf.ts): the torso (squashed side to side), belly, shoulders and
//             haunches, a thick neck, the head (a cranium and a tapering snout tube), round disc ears, the tail (built
//             STRAIGHT back along −x: its rest curl is a pose), and the legs (fore legs into knuckle fists with the
//             claws curled in along their inner side, hind legs onto flat feet), all blended with smooth-min. Eye
//             sockets, the mouth (a small round O at the very tip of the snout, a short tunnel carved in along its
//             axis) and two comma nostrils on the tip's top are carved into it.
//             Hormiguero space: +x forward (the snout), +y up (the ground is y = 0), +z the anteater's left.
//   regions — a 3D grid of regions painted per part, every marking laid on the shape's own anchors (the shoulder,
//             the chest's radius, the tail's length), so any colours fit either shape: the diagonal shoulder stripe with
//             its edges (colours A, B) or the tamandua's vest with two edge rows (colours C), pale fore legs with a
//             wrist band on whole tile rows, darker hind quarters, a bare nose cap and claws.
//   skin    — 30 bones (root, neck, head, both ears, an 8-bone tail chain, an upper and a lower bone per leg, a hand
//             per fore leg, the jaw and a 6-bone tongue): softmax weights over part groups, the tail split along its
//             own length, the jaw taking the lower half of the snout's tip under the mouth's tunnel, so the O opens.
//   tongue  — a thin pink tube of its own, skinned to the tongue chain, lying retracted inside the snout.
//   flaps   — tile-sized paper sheets at the silhouette only (../paper/flaps.ts outline mode): sparse on the body,
//             many and big along the flag tail (A) and round the pom-pom (B); fixed paper cards for A's mane.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps, seeded } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (the anteater is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size. */
const MESH_H = 0.0105
/** The body's simplification: about half a mesher cell, the normals weighed 3 (the burro's); the mouth's tunnel rim and
 * the nostrils keep the fine mesh (see lock in buildHormiguero). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.006, weights: { normal: 3, shade: 4, ink: 3 } }

/** The kept variants (the user's picks): a shape (A the giant anteater, B the toy), then the colours it wears. */
export const VARIANTS = ['AA', 'AB', 'AC', 'BA', 'BB', 'BC'] as const
export type HormigueroVariant = (typeof VARIANTS)[number]
export type HormigueroShape = 'A' | 'B'
export type HormigueroColours = 'A' | 'B' | 'C'
export const shapeOf = (v: HormigueroVariant) => v[0] as HormigueroShape
export const coloursOf = (v: HormigueroVariant) => v[1] as HormigueroColours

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

// ── shapes ──────────────────────────────────────────────────────────────────
/** the tail's bones (a chain back along its length) and the tongue's */
export const TAIL_N = 8
export const TONGUE_N = 6

interface Shape {
  /** the torso's spine (chest → rump) and radii; `flatZ` squashes it side to side (an anteater is deep and narrow) */
  spine: V3[]
  spineR: number[]
  flatZ: number
  belly: { c: V3; r: V3 }
  /** the shoulders' and haunches' masses (one ellipsoid each, across both sides) */
  shoulder: { c: V3; r: V3 }
  haunch: { c: V3; r: V3 }
  neck: { pts: V3[]; r: number[] }
  /** the head's frame (the cranium's centre and pitch, + = snout up); the cranium's radii; the snout tube through
   * head-local points (x along the snout) and its radii, the last one the round tip's */
  head: { c: V3; pitch: number; cranium: V3; snout: V3[]; snoutR: number[] }
  /** a round disc ear: head-local centre (z per side), radius, half-thickness, how far it turns out from facing forward */
  ear: { at: V3; r: number; thick: number; out: number }
  /** the eye: hit from the head's centre toward this head-local direction (z per side); its scale */
  eye: { from: V3; dir: V3; scale: number }
  /** fore legs: x, z (half-spread), shoulder, elbow and wrist heights, radii; the knuckle fist's radii; claw length */
  fore: { x: number; z: number; hip: number; knee: number; wrist: number; r: [number, number, number]; fist: V3; claw: number }
  /** hind legs: the same, onto a flat foot `foot` long (heel to toe) of radius `footR` */
  hind: { x: number; z: number; hip: number; knee: number; ankle: number; r: [number, number, number]; foot: number; footR: number }
  /**
   * The tail, straight back from `root` along −x, `len` long: its radius profile along it (fraction, radius), how flat
   * side to side (`flatZ`), how far its centre line drops toward the end (a flag hangs), and its kind. `rest`: each
   * chain bone's bend at rest (rad, + = down and under).
   */
  tail: { root: V3; len: number; prof: [number, number][]; flatZ: number; drop: number; kind: 'flag' | 'pom'; rest: number[]; pom?: number }
  /** the mane: how high a ridge stands off the back's top line (0 = none) */
  mane: number
  /** the mouth's tunnel (half-width, half-height, depth), the jaw's hinge behind the tip, the tongue's segment and
   * radius, and how far the snout reaches down to eat (the eat clip's neck and nod) */
  mouth: { w: number; h: number; depth: number; hinge: number }
  tongue: { seg: number; r: number }
  reach: { neck: number; nod: number }
}

/** A: the giant anteater, from the photos (docs/reference/animals/hormiguero): back ≈ 0.79 (1.3× the fox's), nose to
 * rump ≈ 2.2 with the head and snout ≈ 0.6 of it, a body as deep as ~0.65 of the back's height, the flag tail ≈ 1.15. */
const SHAPE_A: Shape = {
  spine: [
    [0.32, 0.56, 0],
    [-0.02, 0.57, 0],
    [-0.36, 0.565, 0],
  ],
  spineR: [0.23, 0.235, 0.225],
  flatZ: 0.8,
  belly: { c: [-0.02, 0.5, 0], r: [0.42, 0.2, 0.17] },
  shoulder: { c: [0.28, 0.52, 0], r: [0.18, 0.24, 0.21] },
  haunch: { c: [-0.34, 0.54, 0], r: [0.2, 0.23, 0.21] },
  neck: {
    pts: [
      [0.44, 0.6, 0],
      [0.6, 0.58, 0],
      [0.72, 0.555, 0],
    ],
    r: [0.2, 0.16, 0.122],
  },
  head: {
    c: [0.78, 0.54, 0],
    pitch: -0.34,
    cranium: [0.14, 0.115, 0.105],
    snout: [
      [0.06, -0.01, 0],
      [0.24, -0.02, 0],
      [0.4, -0.035, 0],
      [0.51, -0.05, 0],
    ],
    snoutR: [0.095, 0.068, 0.05, 0.041],
  },
  ear: { at: [-0.035, 0.105, 0.088], r: 0.044, thick: 0.017, out: 1.0 },
  eye: { from: [0.0, 0.02, 0], dir: [0.15, 0.35, 0.92], scale: 0.52 },
  fore: { x: 0.3, z: 0.15, hip: 0.46, knee: 0.24, wrist: 0.1, r: [0.12, 0.09, 0.07], fist: [0.085, 0.055, 0.07], claw: 0.1 },
  hind: { x: -0.33, z: 0.14, hip: 0.46, knee: 0.24, ankle: 0.075, r: [0.13, 0.085, 0.065], foot: 0.17, footR: 0.05 },
  tail: {
    root: [-0.53, 0.62, 0],
    len: 1.12,
    prof: [
      [0, 0.12],
      [0.12, 0.16],
      [0.45, 0.19],
      [0.8, 0.165],
      [0.95, 0.11],
      [1, 0.07],
    ],
    flatZ: 0.36,
    drop: 0.05,
    kind: 'flag',
    rest: [0.1, 0.04, 0, -0.02, -0.02, 0, 0, 0],
  },
  mane: 0.035,
  mouth: { w: 0.023, h: 0.0155, depth: 0.09, hinge: 0.13 },
  tongue: { seg: 0.065, r: 0.011 },
  reach: { neck: 0.3, nod: -0.4 },
}

/** B: a toy anteater — a big round head on a short fat snout, a round body, short chunky legs, big eyes, round ears
 * and a pom-pom tail. */
const SHAPE_B: Shape = {
  spine: [
    [0.2, 0.46, 0],
    [-0.25, 0.47, 0],
  ],
  spineR: [0.28, 0.27],
  flatZ: 0.94,
  belly: { c: [-0.02, 0.42, 0], r: [0.4, 0.27, 0.27] },
  shoulder: { c: [0.18, 0.42, 0], r: [0.17, 0.22, 0.27] },
  haunch: { c: [-0.24, 0.43, 0], r: [0.18, 0.22, 0.27] },
  neck: {
    pts: [
      [0.3, 0.55, 0],
      [0.42, 0.6, 0],
    ],
    r: [0.2, 0.18],
  },
  head: {
    c: [0.56, 0.7, 0],
    pitch: -0.18,
    cranium: [0.25, 0.235, 0.225],
    snout: [
      [0.12, -0.04, 0],
      [0.29, -0.065, 0],
      [0.41, -0.08, 0],
    ],
    snoutR: [0.14, 0.1, 0.08],
  },
  ear: { at: [-0.06, 0.185, 0.15], r: 0.08, thick: 0.026, out: 0.75 },
  eye: { from: [0.04, 0.03, 0], dir: [0.55, 0.32, 0.78], scale: 1.08 },
  fore: { x: 0.22, z: 0.16, hip: 0.32, knee: 0.18, wrist: 0.085, r: [0.115, 0.1, 0.088], fist: [0.09, 0.06, 0.08], claw: 0.045 },
  hind: { x: -0.25, z: 0.16, hip: 0.32, knee: 0.18, ankle: 0.07, r: [0.12, 0.1, 0.085], foot: 0.15, footR: 0.06 },
  tail: {
    root: [-0.47, 0.55, 0],
    len: 0.36,
    prof: [
      [0, 0.075],
      [0.45, 0.06],
      [1, 0.055],
    ],
    flatZ: 1,
    drop: 0,
    kind: 'pom',
    rest: [-0.4, -0.3, -0.15, -0.05, 0, 0, 0, 0],
    pom: 0.15,
  },
  mane: 0,
  mouth: { w: 0.024, h: 0.0165, depth: 0.085, hinge: 0.12 },
  tongue: { seg: 0.05, r: 0.012 },
  reach: { neck: 0.05, nod: -0.4 },
}

const SHAPES: Record<HormigueroShape, Shape> = { A: SHAPE_A, B: SHAPE_B }

/** The head frame of a shape: head-local (x along the snout, y up, z left) ↔ hormiguero space. */
function headFrame(s: Shape) {
  const c = Math.cos(s.head.pitch)
  const sn = Math.sin(s.head.pitch)
  const C = s.head.c
  const hdir = (l: V3): V3 => [l[0] * c - l[1] * sn, l[0] * sn + l[1] * c, l[2]]
  const hat = (l: V3): V3 => add(C, hdir(l))
  const hlocal = (p: V3): V3 => {
    const q = sub(p, C)
    return [q[0] * c + q[1] * sn, -q[0] * sn + q[1] * c, q[2]]
  }
  const axes: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
  // the snout's tip: the last point, its direction there, and the mouth's centre a little under the tip's axis
  const n = s.head.snout.length
  const tip = s.head.snout[n - 1]!
  const dTip = norm(sub(tip, s.head.snout[n - 2]!))
  const vUp: V3 = [-dTip[1], dTip[0], 0]
  const tipR = s.head.snoutR[n - 1]!
  const mouthC = add(tip, vUp, -0.12 * tipR)
  return { hdir, hat, hlocal, axes, tip, dTip, vUp, tipR, mouthC }
}

// ── legs ────────────────────────────────────────────────────────────────────
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
/** hip → knee (elbow) → wrist / ankle; the fore legs bow out a little at the elbow */
function legPts(s: Shape, k: LegKey): V3[] {
  const side = legSide(k)
  if (k[0] === 'F') {
    const f = s.fore
    return [
      [f.x, f.hip, f.z * side],
      [f.x + 0.015, f.knee, f.z * 1.12 * side],
      [f.x + 0.02, f.wrist, f.z * 1.04 * side],
    ]
  }
  const h = s.hind
  return [
    [h.x, h.hip, h.z * side],
    [h.x + 0.04, h.knee, h.z * 1.05 * side],
    [h.x - 0.01, h.ankle, h.z * 1.05 * side],
  ]
}
const legR = (s: Shape, k: LegKey) => (k[0] === 'F' ? s.fore.r : s.hind.r)

/** a part cut flat on the ground, its edge just rounded */
const onGround = (p: Part): Part => ({ ...p, dist: (x, y, z) => -smin(-p.dist(x, y, z), y, 0.012) })

/** The fore foot: a knuckle fist on the ground, the hand turned in, with two big claws curled back along its inner
 * side (the anteater walks on the outside of its hand to keep them sharp). */
function forePaw(s: Shape, k: LegKey): Part[] {
  const side = legSide(k)
  const [x, , z] = legPts(s, k)[2]!
  const F = s.fore.fist
  const fist = onGround(ellipsoid(`fist${k}`, [x + 0.025, F[1] * 0.85, z], F, 0.05))
  const claws: Part[] = []
  // (clear of the ground: cut flat there, their tips broke into shards)
  for (const [i, len] of [
    [0, s.fore.claw],
    [1, s.fore.claw * 0.75],
  ] as const) {
    const zi = z - side * (F[2] * 0.45 + i * 0.026)
    const x0 = x + 0.025 + F[0] * 0.55 - i * 0.012
    const y0 = F[1] * 1.15
    // from the knuckles' top front, over and down round the fist's front, tucked back under its inner edge
    const pts: V3[] = [
      [x0, y0, zi],
      [x0 + len * 0.32, y0 * 0.85, zi - side * 0.006],
      [x0 + len * 0.42, y0 * 0.45, zi - side * 0.01],
      [x0 + len * 0.2, 0.032, zi - side * 0.012],
    ]
    claws.push(tube(`claw${k}`, pts, [0.027 - i * 0.003, 0.025 - i * 0.003, 0.021 - i * 0.002, 0.016 - i * 0.002], 0.014))
  }
  return [fist, ...claws]
}

/** The hind foot: flat on the ground from the heel to the toes, the claws' tips painted bare at its front. */
function hindFoot(s: Shape, k: LegKey): Part {
  const [x, , z] = legPts(s, k)[2]!
  const r = s.hind.footR
  return onGround(tube(`foot${k}`, [[x - 0.03, r * 0.9, z], [x - 0.03 + s.hind.foot, r * 0.75, z * 1.02]], [r, r * 0.85], 0.04))
}

// ── ears ────────────────────────────────────────────────────────────────────
interface Ear {
  part: Part
  /** the cup sunk into its face (how deep a point sits in it shades it) */
  cup: Part
  c: V3
  face: V3
}

/** A round ear: a disc flattened front to back, its lower half sunk into the skull (the oso's), its cupped face turned
 * forward and out. */
function earPart(s: Shape, side: 1 | -1): Ear {
  const H = headFrame(s)
  const E = s.ear
  const c = H.hat([E.at[0], E.at[1], E.at[2] * side])
  const face = norm(H.hdir([Math.cos(E.out), 0.05, Math.sin(E.out) * side]))
  const up = norm(tangent(H.hdir([-0.15, 1, 0]), face))
  const lat = cross(face, up)
  const disc = ellipsoid(side === 1 ? 'earL' : 'earR', c, [E.thick, E.r, E.r * 0.92], 0.03, [face, up, lat])
  const cup = ellipsoid('earCup', add(add(c, face, E.thick * 1.05), up, E.r * 0.12), [E.thick * 0.8, E.r * 0.62, E.r * 0.55], 0, [face, up, lat])
  return { part: { ...disc, dist: (x, y, z) => -smin(-disc.dist(x, y, z), cup.dist(x, y, z), 0.008) }, cup, c, face }
}

// ── tail ────────────────────────────────────────────────────────────────────
/** the tail's radius at fraction u along it */
const tailR = (s: Shape, u: number) => lerpTable(s.tail.prof, u)
/** the tail's centre line at fraction u (straight back, a flag's centre dropping toward its end) */
const tailAt = (s: Shape, u: number): V3 => {
  const T = s.tail
  return [T.root[0] - T.len * u, T.root[1] - T.drop * smooth(0.05, 1, u), 0]
}

function tailParts(s: Shape): Part[] {
  const T = s.tail
  const n = 16
  const pts: V3[] = []
  const radii: number[] = []
  for (let i = 0; i <= n; i++) {
    const u = i / n
    pts.push(tailAt(s, u))
    radii.push(tailR(s, u))
  }
  const core = tube('tail', pts, radii, 0.06)
  const out: Part[] = [T.flatZ < 1 ? squashed(core, T.root, [0, 0, 1], T.flatZ) : core]
  if (T.kind === 'pom' && T.pom) out.push(ellipsoid('pom', add(tailAt(s, 1), [-T.pom * 0.55, 0, 0]), [T.pom, T.pom * 0.95, T.pom], 0.05))
  return out
}

// ── body ────────────────────────────────────────────────────────────────────
function bodyParts(s: Shape, ears: Ear[]): Part[] {
  const H = headFrame(s)
  const parts: Part[] = []
  const torso = tube('torso', s.spine, s.spineR, 0)
  parts.push(squashed(torso, s.spine[0]!, [0, 0, 1], s.flatZ))
  parts.push(ellipsoid('belly', s.belly.c, s.belly.r, 0.1))
  parts.push(ellipsoid('shoulder', s.shoulder.c, s.shoulder.r, 0.08))
  parts.push(ellipsoid('haunch', s.haunch.c, s.haunch.r, 0.08))
  parts.push(tube('neck', s.neck.pts, s.neck.r, 0.1))
  parts.push(ellipsoid('cranium', s.head.c, s.head.cranium, 0.12, H.axes))
  parts.push(tube('snout', s.head.snout.map(H.hat), s.head.snoutR, 0.08, H.hdir([0, 1, 0])))
  for (const e of ears) parts.push(e.part)
  parts.push(...tailParts(s))
  for (const k of LEGS) {
    parts.push(tube(`leg${k}`, legPts(s, k), legR(s, k), 0.06))
    if (k[0] === 'F') parts.push(...forePaw(s, k))
    else parts.push(hindFoot(s, k))
  }
  return parts
}

/** The mane: a low ridge along the back's top line from the withers to the rump (found by dropping onto the body),
 * flattened side to side. */
function manePart(s: Shape, f: Field): Part {
  const x0 = s.spine[0]![0] + 0.12
  const x1 = s.spine[s.spine.length - 1]![0] - 0.12
  const n = 18
  const pts: V3[] = []
  const radii: number[] = []
  for (let i = 0; i <= n; i++) {
    const u = i / n
    const { p, n: nrm } = hitSurface(f, [x0 + (x1 - x0) * u, 2, 0], [0, -1, 0], 2)
    pts.push(add(p, nrm, s.mane * (0.3 + 0.7 * Math.sin(Math.PI * Math.min(1, u * 1.15)))))
    radii.push(0.04 * (0.6 + 0.4 * Math.sin(Math.PI * u)))
  }
  return squashed(tube('mane', pts, radii, 0.05, [0, 1, 0]), [0, 0, 0], [0, 0, 1], 0.45)
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['coat', 'head', 'rump', 'tail', 'mane', 'stripe', 'edge', 'edge2', 'fore', 'wrist', 'belly', 'earIn', 'nose', 'claw'] as const
export type Region = (typeof REGIONS)[number]
/** regions without paper (plain colour): the nose cap and the claws */
export const BARE_REGIONS: Region[] = ['nose', 'claw']

interface Palette {
  colors: Record<Region, Rgb>
  /** the shoulder marking: the giant anteater's diagonal stripe, or the tamandua's vest */
  mark: 'stripe' | 'vest'
  /** the bare nose: the whole snout tip (the real animals') or a cap over its top front only (the toy's pad) */
  nose: 'tip' | 'cap'
}

const PALETTES: Record<HormigueroColours, Palette> = {
  // the real giant anteater: grizzled grey-brown, the black stripe edged in white, pale fore legs with black wrists,
  // a dark rump and flag
  A: {
    mark: 'stripe',
    nose: 'tip',
    colors: {
      coat: [0x9a, 0x90, 0x82],
      head: [0xaa, 0xa3, 0x96],
      rump: [0x58, 0x4d, 0x46],
      tail: [0x4e, 0x44, 0x3e],
      mane: [0x84, 0x7a, 0x6e],
      stripe: [0x26, 0x22, 0x26],
      edge: [0xf2, 0xee, 0xe2],
      edge2: [0xe6, 0xe0, 0xd2],
      fore: [0xdc, 0xd6, 0xc8],
      wrist: [0x26, 0x22, 0x26],
      belly: [0x5e, 0x55, 0x4e],
      earIn: [0x7e, 0x70, 0x68],
      nose: [0x2e, 0x2a, 0x2c],
      claw: [0x3c, 0x33, 0x2e],
    },
  },
  // the toy: pastel lilac-grey with a butter-cream stripe edged in mint
  B: {
    mark: 'stripe',
    nose: 'cap',
    colors: {
      coat: [0xb4, 0xa6, 0xd2],
      head: [0xc6, 0xba, 0xe0],
      rump: [0x94, 0x82, 0xbe],
      tail: [0x9c, 0x8a, 0xc6],
      mane: [0xa4, 0x94, 0xca],
      stripe: [0xfb, 0xe4, 0x9c],
      edge: [0x90, 0xe0, 0xbe],
      edge2: [0x90, 0xe0, 0xbe],
      fore: [0xe8, 0xe0, 0xf4],
      wrist: [0x90, 0xe0, 0xbe],
      belly: [0xa2, 0x92, 0xc8],
      earIn: [0xf6, 0xb0, 0xcc],
      nose: [0xc8, 0x6a, 0x96],
      claw: [0xf4, 0xe6, 0xcc],
    },
  },
  // the tamandua's vest as a fiesta palette: golden cream with a black vest edged in fuchsia and turquoise tile rows
  C: {
    mark: 'vest',
    nose: 'tip',
    colors: {
      coat: [0xf0, 0xc6, 0x6a],
      head: [0xf4, 0xd2, 0x82],
      rump: [0xe6, 0xb6, 0x5c],
      tail: [0xee, 0xc2, 0x66],
      mane: [0xe2, 0xb4, 0x5a],
      stripe: [0x2a, 0x22, 0x2e],
      edge: [0xee, 0x2a, 0x8a],
      edge2: [0x1c, 0xbd, 0xbd],
      fore: [0xf4, 0xd0, 0x7c],
      wrist: [0x1c, 0xbd, 0xbd],
      belly: [0xe8, 0xbc, 0x64],
      earIn: [0xee, 0x6a, 0xa8],
      nose: [0x2c, 0x24, 0x28],
      claw: [0x3a, 0x30, 0x2c],
    },
  },
}

export const hormigueroPaper = (variant: HormigueroVariant): Paper => ({
  colors: REGIONS.map((r) => PALETTES[coloursOf(variant)].colors[r]),
  tileW: TILE_W,
  tileH: TILE_H,
  vox: VOX,
})
export const paletteColor = (variant: HormigueroVariant, r: Region) => PALETTES[coloursOf(variant)].colors[r]

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

const BODY_PARTS = new Set(['torso', 'belly', 'shoulder', 'haunch', 'neck', 'mane'])
const HEAD_PARTS = new Set(['cranium', 'snout'])
/** two tile rows: each edge band of the stripe or the vest */
const EDGE = 2 * TILE_H

/**
 * The shoulder marking's bands at a body point, side view (x, y), laid on the shape's anchors (the fore leg's x, the
 * chest's centre and radius), so it sits the same on every body. Returns the band, or null off the marking.
 * - stripe: a wedge whose top edge runs from the throat up and back over the shoulder to a point on the upper flank,
 *   black below that edge down to a width tapering to nothing, a white (edge) band above it and a thinner one (edge2)
 *   along its lower side;
 * - vest: the tamandua's, black round the trunk from just behind the neck to in front of the haunches, with a round
 *   arm hole over each shoulder (so a strap of it passes down in front of the fore leg), edged with two rows of each.
 */
function markAt(s: Shape, pal: Palette, x: number, y: number, jit: number): Region | null {
  const r = s.spineR[0]!
  const cy = s.spine[0]![1]
  const sx = s.fore.x
  if (pal.mark === 'stripe') {
    const p0: [number, number] = [sx + 1.3 * r, cy + 0.2 * r]
    const p1: [number, number] = [sx - 1.2 * r, cy + 0.8 * r]
    const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1])
    const d: [number, number] = [(p1[0] - p0[0]) / L, (p1[1] - p0[1]) / L]
    const u = ((x - p0[0]) * d[0] + (y - p0[1]) * d[1]) / L
    // how far below the top edge (perpendicular, + = down and forward)
    const below = (x - p0[0]) * d[1] - (y - p0[1]) * d[0] + jit * 0.4
    if (u < -0.15 || u > 1.06) return null
    const w = 1.6 * r * (1 - smooth(0.0, 1, u) ** 0.8)
    if (below < 0 && below > -EDGE) return 'edge'
    if (below >= 0 && below < w) return 'stripe'
    if (below >= w && below < w + EDGE * 0.6 && u < 0.92) return 'edge2'
    return null
  }
  // the vest: front edge slanting down and forward from behind the neck to the chest; rear edge in front of the haunch
  const front = sx + 0.95 * r + (cy + r - y) * 0.3
  const rear = s.hind.x + 0.5 * s.hind.r[0]
  // the arm hole round the shoulder, open below into the leg (an ellipse, absolute units)
  const ax = 0.72 * r
  const ay = 1.2 * r
  const ex = (x - (sx + 0.02)) / ax
  const ey = (y - (cy - 0.8 * r)) / ay
  const arm = (Math.hypot(ex, ey) - 1) * Math.min(ax, ay)
  const sd = Math.max(x - front, rear - x, -arm) + jit * 0.4
  if (sd < 0) return 'stripe'
  if (sd < EDGE) return 'edge'
  if (sd < 2 * EDGE) return 'edge2'
  return null
}

/** Band layout. `jit` is ±half a tile per region cell, so edges step; ring bands (the wrist) have none. */
function regionOf(s: Shape, pal: Palette, name: string, info: PartInfo, jit: number, p: V3, H: ReturnType<typeof headFrame>): Region {
  const [x, y] = p
  if (name.startsWith('claw')) return 'claw'
  if (name.startsWith('fist')) return 'fore'
  if (name.startsWith('foot')) {
    // the toes' tips bare (the claws)
    const toe = s.hind.x - 0.03 + s.hind.foot + s.hind.footR * 0.85
    return x > toe - 0.03 ? 'claw' : 'rump'
  }
  if (name.startsWith('leg')) {
    if (name[3] === 'F') {
      // pale fore legs, a whole-row band at the wrist; the top blends into the shoulder's marking
      const wristTop = s.fore.wrist + 0.03
      if (y < wristTop + 2 * TILE_H && y >= wristTop) return 'wrist'
      const m = y > s.spine[0]![1] - 0.85 * s.spineR[0]! ? markAt(s, pal, x, y, jit) : null
      return m ?? 'fore'
    }
    return 'rump'
  }
  if (name === 'earL' || name === 'earR') return info.t > 0.62 ? 'earIn' : 'head'
  if (name === 'tail' || name === 'pom') return 'tail'
  if (HEAD_PARTS.has(name)) {
    // the bare nose cap: the snout's tip above the mouth
    const l = H.hlocal(p)
    const q = sub(l, H.mouthC)
    const u = dot(q, H.dTip)
    const v = dot(q, H.vUp)
    // the whole tip black (the O reads by its rosy lip ring), or the toy's pad over its top front only, so the O under
    // it sits on the head's colour
    if (pal.nose === 'tip' ? u > -0.9 * H.tipR + jit * 0.3 : u > -0.4 * H.tipR && v > 0.42 * H.tipR + 0.3 * Math.max(0, -u)) return 'nose'
    return 'head'
  }
  if (BODY_PARTS.has(name)) {
    if (name === 'mane') return 'mane'
    // the throat and chest in the head's colour ahead of the marking's reach; the dark rump behind
    const m = markAt(s, pal, x, y, jit)
    if (m) return m
    const r = s.spineR[0]!
    const cy = s.spine[0]![1]
    if (y + jit < cy - 0.62 * r) return 'belly'
    const rumpX = s.hind.x + 0.5 * s.hind.r[0]
    if (x + jit < rumpX) return 'rump'
    return 'coat'
  }
  return 'coat'
}

function paint(s: Shape, pal: Palette, parts: Part[], min: V3, dims: V3, core: Field): Tiles {
  const H = headFrame(s)
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        let best = VOX * 3
        let part: Part | null = null
        for (const q of parts) {
          if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > best) continue
          // the mane only where it stands off the back
          if (q.name === 'mane' && core(...p) < 0.012) continue
          const d = q.dist(...p)
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part) continue
        part.info(...p, info)
        const jit = (hash(i, j, k, 1) - 0.5) * TILE_H
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(s, pal, part.name, info, jit, p, H))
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
/** root · neck · head · ears · tail chain (8) · upper legs · lower legs · fore hands · jaw · tongue chain (6) */
export const BONES = [
  'root',
  'neck',
  'head',
  'earL',
  'earR',
  ...Array.from({ length: TAIL_N }, (_, i) => `tail${i}`),
  'upFL',
  'upFR',
  'upBL',
  'upBR',
  'lowFL',
  'lowFR',
  'lowBL',
  'lowBR',
  'handFL',
  'handFR',
  'jaw',
  ...Array.from({ length: TONGUE_N }, (_, i) => `tongue${i}`),
] as const
export const HEAD_BONE = 2
export const TAIL_BONE = 5
export const UP_BONE = TAIL_BONE + TAIL_N
export const LOW_BONE = UP_BONE + 4
export const HAND_BONE = LOW_BONE + 4
export const JAW_BONE = HAND_BONE + 2
export const TONGUE_BONE = JAW_BONE + 1
export const BONE_PARENT: number[] = [
  -1,
  0,
  1,
  2,
  2,
  ...Array.from({ length: TAIL_N }, (_, i) => (i === 0 ? 0 : TAIL_BONE + i - 1)),
  0,
  0,
  0,
  0,
  UP_BONE,
  UP_BONE + 1,
  UP_BONE + 2,
  UP_BONE + 3,
  LOW_BONE,
  LOW_BONE + 1,
  HEAD_BONE,
  ...Array.from({ length: TONGUE_N }, (_, i) => (i === 0 ? HEAD_BONE : TONGUE_BONE + i - 1)),
]

/** Rest pivots, the tongue's direction and the rest curls a shape's rig needs (plain data: it is baked). */
export interface HormigueroRig {
  pivots: V3[]
  /** the hind hips' midpoint: the rearing stand pitches the body about it */
  hindHip: V3
  /** each tail bone's rest bend (rad, + = down and under) */
  tailRest: number[]
  tailSeg: number
  /** the tongue's direction (rest space) and its segment */
  tongueDir: V3
  tongueSeg: number
  /** the mouth's centre (rest space): the anthill is placed where it reaches */
  mouth: V3
}

function rigOf(s: Shape, ears: Ear[]): HormigueroRig {
  const H = headFrame(s)
  const T = s.tail
  const seg = T.len / TAIL_N
  const neckPivot = s.neck.pts[0]!
  const poll = H.hat([-0.08, 0, 0])
  const tongueDir = H.hdir(H.dTip)
  const tongueRoot = H.hat(add(H.mouthC, H.dTip, -(s.mouth.depth + s.tongue.seg + 0.035)))
  const hinge = H.hat(add(add(H.mouthC, H.dTip, -s.mouth.hinge), H.vUp, -0.6 * H.tipR))
  const pivots: V3[] = [
    [0, 0, 0],
    neckPivot,
    poll,
    ears[0]!.c,
    ears[1]!.c,
    ...Array.from({ length: TAIL_N }, (_, i) => tailAt(s, (i * seg) / T.len)),
    ...LEGS.map((k) => legPts(s, k)[0]!),
    ...LEGS.map((k) => legPts(s, k)[1]!),
    legPts(s, 'FL')[2]!,
    legPts(s, 'FR')[2]!,
    hinge,
    ...Array.from({ length: TONGUE_N }, (_, i) => add(tongueRoot, tongueDir, i * s.tongue.seg)),
  ]
  return {
    pivots,
    hindHip: [s.hind.x, s.hind.hip, 0],
    tailRest: T.rest,
    tailSeg: seg,
    tongueDir,
    tongueSeg: s.tongue.seg,
    mouth: H.hat(H.mouthC),
  }
}

/** skinning groups: body, neck, head, each ear, tail, each leg, each fore hand */
const GROUPS = 12
const groupOf = (name: string): number | undefined => {
  if (BODY_PARTS.has(name) && name !== 'neck') return name === 'mane' ? undefined : 0
  if (name === 'neck') return 1
  if (HEAD_PARTS.has(name)) return 2
  if (name === 'earL') return 3
  if (name === 'earR') return 4
  if (name === 'tail' || name === 'pom') return 5
  const k = name.slice(-2) as LegKey
  const li = LEGS.indexOf(k)
  if (li < 0) return undefined
  if (name.startsWith('fist') || name.startsWith('claw')) return 10 + li
  return 6 + li
}
const SKIN_TAU = 0.03
/** the tail's bones hand over across this much either side of each joint */
const TAIL_BLEND = 0.04

/**
 * Bone weights for a rest-pose point: per group, the distance to its nearest part, softmaxed (τ = SKIN_TAU); only the
 * nearest leg counts (no webs between them); the tail splits along its own length between the chain's bones; each leg
 * between its upper and lower bone at the knee, a fore leg's fist and claws going to its hand; the jaw takes what of
 * the head lies under the mouth's tunnel (`jawShare`).
 */
function skinner(s: Shape, parts: Part[], jawShare: (p: V3) => number) {
  const named = parts.map((q) => ({ q, g: groupOf(q.name) }))
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const seg = s.tail.len / TAIL_N
  /** a leg's distance: its own tube, or a fore leg's fist and claws */
  const legD = (i: number) => Math.min(d[6 + i]!, i < 2 ? d[10 + i]! : Infinity)
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const { q, g } of named) {
      if (g === undefined) continue
      if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    let leg = 0
    for (let i = 1; i < 4; i++) if (legD(i) < legD(leg)) leg = i
    for (let i = 0; i < 4; i++)
      if (i !== leg) {
        d[6 + i] = Infinity
        if (i < 2) d[10 + i] = Infinity
      }
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    for (let g = 0; g < 5; g++) w[g] = e[g]! / sum
    const tw = e[5]! / sum
    if (tw > 1e-6) {
      const along = s.tail.root[0] - p[0]
      let prev = smooth(-TAIL_BLEND, TAIL_BLEND, along)
      w[0] = w[0]! + tw * (1 - prev)
      for (let i = 0; i < TAIL_N; i++) {
        const next = i + 1 < TAIL_N ? smooth(seg * (i + 1) - TAIL_BLEND, seg * (i + 1) + TAIL_BLEND, along) : 0
        w[TAIL_BONE + i] = tw * (prev - next)
        prev = next
      }
    }
    for (let i = 0; i < 4; i++) {
      const lw = e[6 + i]! / sum
      const hw = i < 2 ? e[10 + i]! / sum : 0
      const knee = i < 2 ? s.fore.knee : s.hind.knee
      const low = smooth(knee + 0.05, knee - 0.05, p[1])
      w[UP_BONE + i] = lw * (1 - low)
      w[LOW_BONE + i] = lw * low
      if (i < 2) w[HAND_BONE + i] = hw
    }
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
      wt[v * 4 + j] = w[order[j]!]! / (s || 1)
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
/** how deep the eye sits in its socket, and the socket's sphere centre out from the surface (× eye scale) */
const EYE_SINK = 0.03
const SOCKET_OUT = 0.035
/** how fast the tunnel's walls darken with depth under the plain surface (see MOUTH_INK) */
const MOUTH_DEPTH_INK = 3
/** the lips' plum ring round the O: how far out from the tunnel's edge, on the surface */
const LIP_RING = 0.011
export const MOUTH_INK: Ink = [
  { below: 0.0028, color: [0xc4, 0x66, 0x86] },
  { below: -0.0045, color: [0x2c, 0x10, 0x1a] },
  { below: -0.02, color: [0x0c, 0x04, 0x07] },
]
const NOSTRIL_SHADE = { dark: 0.7, depth: 0.008 }
const EAR_CUP_SHADE = { dark: 0.4, depth: 0.012 }

/** Eyes, nostrils and the mouth's tunnel, placed on the plain field `f`; `carve` cuts them in. */
function face(s: Shape, f: Field) {
  const H = headFrame(s)
  const S = s.eye.scale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, H.hat(s.eye.from), H.hdir([s.eye.dir[0], s.eye.dir[1], s.eye.dir[2] * side]))
    return { p: add(p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: H.hdir([1, 0, 0]) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * S), r: 0.078 * S }))

  // the mouth: a short tunnel along the snout's axis from its tip, an O a little wider than tall
  const M = s.mouth
  const front = H.tipR + 0.06
  /** head-local: along the tip's axis (u), up across it (v), and across (w) */
  const mouthFrame = (l: V3) => {
    const q = sub(l, H.mouthC)
    return { u: dot(q, H.dTip), v: dot(q, H.vUp), w: q[2] }
  }
  const tunnel = (l: V3) => {
    const { u, v, w } = mouthFrame(l)
    const e = (Math.hypot(v / M.h, w / M.w) - 1) * Math.min(M.h, M.w)
    return Math.max(e, -M.depth - u, u - front)
  }
  const tipW = H.hat(H.tip)
  const tipNear = (p: V3) => Math.hypot(...sub(p, tipW)) < H.tipR + M.depth + 0.08

  // nostrils: two small commas on the tip's top, just behind its front, splayed outward
  const nostrils: Part[] = []
  for (const side of [1, -1]) {
    const dirL = norm(add(add(mul(H.dTip, 0.3), H.vUp, 0.9), [0, 0, 0.4 * side]))
    const { p, n } = hitSurface(f, H.hat(H.tip), H.hdir(dirL), 0.3)
    const along = norm(tangent(add(H.hdir(H.vUp), [0, 0, side], -0.6), n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.003), [0.012, 0.0075, 0.012], 0, [along, across, n]))
  }
  const near = (g: Part, p: V3, m: number) => Math.hypot(p[0] - g.bc[0], p[1] - g.bc[1], p[2] - g.bc[2]) - g.br < m

  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      const p: V3 = [x, y, z]
      let d = base(x, y, z)
      for (const sk of sockets) d = -smin(-d, Math.hypot(x - sk.c[0], y - sk.c[1], z - sk.c[2]) - sk.r, 0.02)
      if (tipNear(p)) {
        d = -smin(-d, tunnel(H.hlocal(p)), 0.006)
        for (const o of nostrils) if (near(o, p, 0.02)) d = -smin(-d, o.dist(x, y, z), 0.006)
      }
      return d
    }

  /** the jaw's share of the head's weight: the lower half of the tip under the tunnel's mid-plane (a hard step across
   * the tunnel itself, whose walls are separate surfaces; a wide soft one round its sides and behind it, where the
   * snout stretches instead of splitting), fading out toward the hinge */
  const jawShare = (p: V3) => {
    if (!tipNear(p)) return 0
    const { u, v, w } = mouthFrame(H.hlocal(p))
    const soft = Math.max(smooth(M.w * 0.75, M.w * 1.5, Math.abs(w)), smooth(-M.depth + 0.01, -M.depth - 0.03, u))
    const ramp = 0.003 + 0.05 * soft
    return smooth(-ramp, ramp, -v) * smooth(-M.hinge, -M.hinge + 0.06, u)
  }

  const inkAt = (p: V3) => {
    if (!tipNear(p)) return 1
    const l = H.hlocal(p)
    const depth = Math.max(0, -f(...p))
    const t = tunnel(l)
    // the walls darken with depth; a thin plum ring of lip round the O on the surface
    let ink = t < 0.008 ? 0.004 - MOUTH_DEPTH_INK * depth : 1
    ink = Math.min(ink, t + 0.0028 - LIP_RING)
    // (the nostrils are shaded, not inked: an ink edge on them drew a rosy outline that read as little hearts)
    return ink
  }
  const shadeAt = (p: V3) => {
    if (!tipNear(p)) return 1
    let near0 = 1
    for (const o of nostrils) near0 = Math.min(near0, o.dist(...p))
    if (near0 > 0.008) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / NOSTRIL_SHADE.depth))
    return 1 - NOSTRIL_SHADE.dark * k * k * (3 - 2 * k)
  }
  const inMouth = (p: V3) => tipNear(p) && tunnel(H.hlocal(p)) < 0.012
  return { eyes, carve, jawShare, inkAt, shadeAt, inMouth }
}

// ── tongue ──────────────────────────────────────────────────────────────────
/** The tongue: a thin round tube along the mouth's axis from its root inside the snout, tapering to a rounded tip,
 * skinned to the tongue chain (each ring to its bone, blended across the joints). Rest pose: laid out full length;
 * the clips pull it back in by shortening the chain. */
function tongueGeometry(rig: HormigueroRig, r0: number): THREE.BufferGeometry {
  const seg = rig.tongueSeg
  const L = TONGUE_N * seg
  const d = rig.tongueDir
  const root = rig.pivots[TONGUE_BONE]!
  const side = norm(cross(d, [0, 1, 0]))
  const up = cross(side, d)
  const rows = TONGUE_N * 5
  const around = 8
  const pos: number[] = []
  const nrm: number[] = []
  const idx: number[] = []
  const si: number[] = []
  const sw: number[] = []
  const ring = (s: number, r: number, n: V3 | null) => {
    const c = add(root, d, s)
    for (let a = 0; a < around; a++) {
      const th = (a / around) * Math.PI * 2
      const o = add(mul(side, Math.cos(th)), up, Math.sin(th))
      pos.push(...add(c, o, r))
      nrm.push(...(n ?? o))
      // the ring's bone, blended into the next across the joint
      const b = Math.min(TONGUE_N - 1, Math.floor(s / seg))
      const f = s / seg - b
      const nb = Math.min(TONGUE_N - 1, b + 1)
      const k = nb === b ? 0 : smooth(0.7, 1, f) * 0.5
      si.push(TONGUE_BONE + b, TONGUE_BONE + nb, 0, 0)
      sw.push(1 - k, k, 0, 0)
    }
  }
  for (let i = 0; i <= rows; i++) {
    const s = (i / rows) * L
    ring(s, r0 * (1 - 0.5 * (i / rows)), null)
  }
  // a rounded tip: one more ring and a point
  ring(L + r0 * 0.3, r0 * 0.35, null)
  const tipAt = pos.length / 3
  pos.push(...add(root, d, L + r0 * 0.55))
  nrm.push(...d)
  si.push(TONGUE_BONE + TONGUE_N - 1, 0, 0, 0)
  sw.push(1, 0, 0, 0)
  const ringsN = rows + 2
  for (let i = 0; i < ringsN - 1; i++)
    for (let a = 0; a < around; a++) {
      const a1 = (a + 1) % around
      const p0 = i * around + a
      const p1 = i * around + a1
      const q0 = (i + 1) * around + a
      const q1 = (i + 1) * around + a1
      idx.push(p0, q0, p1, p1, q0, q1)
    }
  for (let a = 0; a < around; a++) idx.push((ringsN - 1) * around + a, tipAt, (ringsN - 1) * around + ((a + 1) % around))
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4))
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4))
  g.setIndex(idx)
  return g
}

// ── flaps and cards ─────────────────────────────────────────────────────────
const tint = (rgb: Rgb, k: number): Rgb => [rgb[0] * k, rgb[1] * k, rgb[2] * k]
const NO_FLAPS = new Set<Region>(['stripe', 'edge', 'edge2', 'wrist', 'nose', 'claw', 'earIn'])

/** the share of sampled flaps kept per bone: sparse on the body and legs, none on the face, jaw and hands; the
 * flag (A) and the pom-pom (B) many (crepe flecos) */
function flapKeep(s: Shape): number[] {
  const tail = s.tail.kind === 'pom' ? [0.2, 0.3, 0.5, 0.9, 0.9, 0.9, 0.9, 0.9] : [0.55, 0.85, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9]
  return [0.07, 0.05, 0.015, 0.04, 0.04, ...tail, 0.06, 0.06, 0.06, 0.06, 0.04, 0.04, 0.04, 0.04, 0, 0, 0, ...Array.from({ length: TONGUE_N }, () => 0)]
}

function bodyFlaps(
  s: Shape,
  pal: Palette,
  body: THREE.BufferGeometry,
  tiles: Tiles,
  settings: OutlineFlapSettings,
  weights: (p: V3) => Float64Array,
  avoid: { p: V3; r: number }[],
  inMouth: (p: V3) => boolean,
): Flap[][] {
  const keep = flapKeep(s)
  const flaps = outlineFlaps(
    body,
    settings,
    (p) => {
      if (avoid.some((a) => Math.hypot(p[0] - a.p[0], p[1] - a.p[1], p[2] - a.p[2]) < a.r) || inMouth(p)) return null
      const r = regionAt(tiles, p)
      const b = dominant(weights(p))
      if (NO_FLAPS.has(r) && !(b >= TAIL_BONE && b < TAIL_BONE + TAIL_N)) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < keep[b]! ? pal.colors[r] : null
    },
    (p) => {
      const b = dominant(weights(p))
      if (b >= TAIL_BONE && b < TAIL_BONE + TAIL_N) return s.tail.kind === 'flag' ? norm([-0.5, -1, 0]) : [-1, 0, 0]
      return b >= UP_BONE ? [0, -1, 0] : norm([-1, -0.4, 0])
    },
    23,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    const tail = b >= TAIL_BONE && b < TAIL_BONE + TAIL_N
    if (tail) {
      // crepe flecos: bigger and freer on the flag's and the pom-pom's outline
      f.scale *= 1.45
      f.lift *= 1.3
    } else if (b === 0 && f.n[1] < -0.5) continue
    else if (f.n[1] > 0.6) {
      f.scale *= 0.65
      f.lift *= 0.5
    }
    out[b]!.push(f)
  }
  return out
}

/** A's mane: thin strips of coarse hair rooted along the ridge, standing up and raked back, fanned a little. */
function maneCards(s: Shape, pal: Palette, f: Field, weights: (p: V3) => Float64Array): Flap[][] {
  const out: Flap[][] = BONES.map(() => [])
  if (s.mane <= 0) return out
  const rand = seeded(31)
  const x0 = s.neck.pts[1]![0]
  const x1 = s.spine[s.spine.length - 1]![0] - 0.1
  const n = 40
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n
    for (const side of [1, -1] as const) {
      const x = x0 + (x1 - x0) * (u + (side === 1 ? 0 : 0.5 / n))
      const { p, n: nrm } = hitSurface(f, [x, 2, side * 0.008], [0, -1, 0], 2)
      const yaw = (rand() - 0.5) * 0.6
      out[dominant(weights(p))]!.push({
        p: add(p, nrm, -0.018),
        n: norm([Math.sin(yaw), 0.5, side * Math.cos(yaw)]),
        dir: norm(add(nrm, [-1.6, 0, 0])),
        lift: 0.1 + rand() * 0.2,
        color: tint(pal.colors.mane, 0.94 + rand() * 0.12),
        scale: (0.85 + rand() * 0.3) * (0.7 + 0.45 * Math.sin(Math.PI * u)),
      })
    }
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Hormiguero {
  variant: HormigueroVariant
  /** the whole body, skinned to BONES; `ink` (the mouth and nostrils) and `shade` (nostrils, ear cups) */
  body: THREE.BufferGeometry
  /** the tongue, skinned to the tongue chain */
  tongue: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  eyeScale: number
  flaps: Flap[][]
  cards: Flap[][]
  rig: HormigueroRig
  /** the eat clip's reach (the neck lowered, the head nodded) */
  reach: { neck: number; nod: number }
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
  return { min, max }
}

/** `variant`: the shape × colours pairing (AA … BC). `simplify`: null keeps the mesher's full grid (?mesh=full). */
export function buildHormiguero(
  variant: HormigueroVariant,
  flapSettings: OutlineFlapSettings,
  simplify: SimplifySettings | null,
): Hormiguero {
  const s = SHAPES[shapeOf(variant)] ?? SHAPE_A
  const pal = PALETTES[coloursOf(variant)] ?? PALETTES.A
  const ears = [earPart(s, 1), earPart(s, -1)]
  const core = bodyParts(s, ears)
  const coreField = fieldOf(core)
  const parts = s.mane > 0 ? [...core, manePart(s, coreField)] : core
  const plain = fieldOf(parts)
  const { eyes, carve, jawShare, inkAt, shadeAt, inMouth } = face(s, plain)
  const f = carve(plain)
  const b = bounds(parts, 0.04)
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  const weights = skinner(s, parts, jawShare)
  const pos = body.attributes.position as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const shade = new Float32Array(pos.count)
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    ink[i] = inkAt(p)
    let sh = shadeAt(p)
    for (const e of ears) {
      if (Math.hypot(...sub(p, e.cup.bc)) > e.cup.br + 0.02) continue
      const k = Math.min(1, Math.max(0, -e.cup.dist(...p) / EAR_CUP_SHADE.depth + 0.6))
      sh = Math.min(sh, 1 - EAR_CUP_SHADE.dark * k)
    }
    shade[i] = sh
    // the O's rim and the nostrils keep the fine mesh
    lock[i] = ink[i]! < 0.012 && ink[i]! > -0.012 ? 1 : 0
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  addSkin(body, weights)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(s, pal, parts, b.min, dims, coreField)
  const rig = rigOf(s, ears)
  const H = headFrame(s)
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * s.eye.scale + 0.03 })), { p: H.hat(H.tip), r: 0.12 }]
  const flaps = bodyFlaps(s, pal, body, tiles, flapSettings, weights, avoid, inMouth)
  return {
    variant,
    body: simplify ? simplifyMesh(body, simplify, lock) : body,
    tongue: tongueGeometry(rig, s.tongue.r),
    tiles,
    eyes,
    eyeScale: s.eye.scale,
    flaps,
    cards: maneCards(s, pal, f, weights),
    rig,
    reach: s.reach,
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface HormigueroPose {
  /** whole-body bob (model units), breath (a tiny swell), and pitch about the hind hips (rad, + = nose up: rearing) */
  bob: number
  breath: number
  pitch: number
  /** neck raise and head nod (rad, + = up), head turn (+ = toward the anteater's left) and roll */
  neck: number
  nod: number
  headYaw: number
  headRoll: number
  /** each ear's flick back (rad) */
  ears: [number, number]
  /** the tail: lift at its root (rad, + = up), lift spread over the chain, a side sway wave (rad per bone) and its
   * phase, an extra curl (+ = under) */
  tailRoot: number
  tailLift: number
  tailSway: number
  tailPhase: number
  tailCurl: number
  /** per leg FL, FR, BL, BR: hip swing (+ = forward), knee bend (+ = foot back), splay outward (rad) */
  hip: [number, number, number, number]
  knee: [number, number, number, number]
  splay: [number, number, number, number]
  /** each fore hand's turn at the wrist (+ = the fist rolls forward and the claws come out and up) */
  hand: [number, number]
  /** the jaw (rad, + = the lower lip drops), the tongue's reach (0 in … 1 all out) and its bend (+ = down) */
  jaw: number
  tongue: number
  tongueBend: number
}

/** A clean standing pose: square on its legs, the head a little low, the tail in its rest curl. */
export const FROZEN: HormigueroPose = {
  bob: 0,
  breath: 1,
  pitch: 0,
  neck: 0,
  nod: 0,
  headYaw: 0,
  headRoll: 0,
  ears: [0, 0],
  tailRoot: 0,
  tailLift: 0,
  tailSway: 0,
  tailPhase: 0,
  tailCurl: 0,
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
  splay: [0, 0, 0, 0],
  hand: [0, 0],
  jaw: 0,
  tongue: 0,
  tongueBend: 0,
}

/** How much of each motion (1 = as designed) and the clip's rate. */
export interface HormigueroAmount {
  legs: number
  head: number
  tail: number
  bob: number
  tongue: number
  rate: number
}
export const AMOUNT: HormigueroAmount = { legs: 1, head: 1, tail: 1, bob: 1, tongue: 1, rate: 1 }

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

/** one stride (s) */
const STRIDE = 1.35
/** a lateral-sequence walk: left hind, left fore, right hind, right fore, a quarter stride apart */
const LEG_PHASE = [Math.PI / 2, (3 * Math.PI) / 2, 0, Math.PI]

/** The knuckle walk on the spot: the head low and swinging side to side, the tail held level and swaying, the fore
 * fists rolling up as they lift. */
export function walkPose(t: number, headYaw = 0, a: HormigueroAmount = AMOUNT): HormigueroPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const hip = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.3 : 0.34) * Math.sin(ph + o)) as HormigueroPose['hip']
  const lift = LEG_PHASE.map((o) => Math.max(0, Math.cos(ph + o)) ** 1.3)
  const knee = lift.map((k, i) => a.legs * (i < 2 ? 0.75 : 0.85) * k) as HormigueroPose['knee']
  return {
    ...FROZEN,
    bob: -a.bob * 0.012 * (1 - Math.cos(2 * ph)),
    breath: 1 + 0.006 * Math.sin((2 * Math.PI * t) / 3.4),
    neck: a.head * (-0.1 + 0.035 * Math.sin(2 * ph + 1)),
    nod: a.head * (-0.08 + 0.05 * Math.sin(2 * ph + 0.3)),
    headYaw: headYaw + a.head * 0.2 * Math.sin(ph + 0.6),
    ears: [0.05 * Math.sin(2 * ph), 0.05 * Math.sin(2 * ph + 1)],
    tailLift: a.tail * 0.02 * Math.sin(2 * ph),
    tailSway: a.tail * 0.07,
    tailPhase: ph,
    hip,
    knee,
    hand: [-a.legs * 0.35 * lift[0]!, -a.legs * 0.35 * lift[1]!],
  }
}

/** Standing about: sniffing the ground (head down, quick little nods), the tail fanning slowly, and every few seconds
 * a scratch with the left fore claw. */
export function idlePose(t: number, headYaw = 0, a: HormigueroAmount = AMOUNT): HormigueroPose {
  const T = 8
  const u = t % T
  const sniffDown = keyed(
    [
      [0, 0],
      [0.7, 1],
      [3.2, 1],
      [3.8, 0.35],
      [6.6, 0.35],
      [7.4, 0],
    ],
    u,
  )
  const twitch = Math.sin(2 * Math.PI * 5.5 * t) * Math.max(0, Math.sin(2 * Math.PI * 0.6 * t)) ** 2
  // the scratch: the left fore lifts, rakes three times, sets down
  const sc = smooth(4.0, 4.3, u) * (1 - smooth(6.2, 6.5, u))
  const rake = Math.sin(2 * Math.PI * 1.6 * (u - 4.3))
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  const look = Math.sin(2 * Math.PI * 0.11 * t)
  return {
    ...FROZEN,
    bob: a.bob * -0.005 * (1 - breath),
    breath: 1 + a.bob * 0.01 * breath,
    neck: a.head * (-0.32 * sniffDown + 0.05 * sc),
    nod: a.head * (-0.3 * sniffDown + 0.025 * twitch - 0.15 * sc),
    headYaw: headYaw + a.head * (0.25 * look * (1 - sniffDown * 0.6) - 0.12 * sc),
    ears: [0.15 * Math.max(0, Math.sin(t * 1.3)) ** 8, 0.15 * Math.max(0, Math.sin(t * 1.1 + 2)) ** 8],
    // the flag fans: lifted a little, swung slowly side to side in a wave
    tailLift: a.tail * (0.06 + 0.05 * Math.sin(2 * Math.PI * 0.25 * t)),
    tailSway: a.tail * 0.1,
    tailPhase: 2 * Math.PI * 0.3 * t,
    hip: [a.legs * sc * (0.28 + 0.16 * rake), 0, 0, 0],
    knee: [a.legs * sc * (0.55 - 0.3 * rake), 0, 0, 0],
    hand: [-a.legs * sc * (0.5 + 0.35 * rake), 0],
  }
}

/** one meal (s): head down, the claw rips the anthill open, the snout pushes in, tongue flicks, back up */
export const EAT = 10
/** the moment the snout is deepest in the anthill (the stage places the anthill where the mouth is then) */
export const EAT_REACH_AT = 5.2
/** how wide the O opens (rad of the jaw) */
const JAW_OPEN = 0.24

/**
 * Eating at a paper anthill: the head lowers toward it (–0.8 s), the left fore claw rips it open with two hard rakes
 * (–2.8 s), the snout pushes into the hole (–3.4 s), the mouth opens to a dark O and the long thin tongue flicks in and
 * out five times (–7.4 s), the mouth shuts and the head comes back up.
 */
export function eatPose(t: number, headYaw = 0, a: HormigueroAmount = AMOUNT, reach = SHAPE_A.reach): HormigueroPose {
  const u = (t * a.rate) % EAT
  const down = keyed(
    [
      [0, 0],
      [0.8, 0.55],
      [2.8, 0.55],
      [3.4, 1],
      [7.6, 1],
      [8.4, 0],
    ],
    u,
  )
  // the rip: the left fore reaches forward and up with the claws curled, strikes down onto the mound's edge with them
  // out, and drags back through it, twice
  const rip = smooth(0.7, 0.95, u) * (1 - smooth(2.7, 3.0, u))
  const phase = (at: number) => {
    const x = u - at
    if (x < 0 || x > 0.9) return { raise: 0, hook: 0 }
    return { raise: x < 0.35 ? smooth(0, 0.35, x) : 1 - smooth(0.35, 0.5, x), hook: smooth(0.4, 0.5, x) * (1 - smooth(0.7, 0.9, x)) }
  }
  const r1 = phase(0.9)
  const r2 = phase(1.8)
  const raise = Math.max(r1.raise, r2.raise)
  const hook = Math.max(r1.hook, r2.hook)
  // the tongue: five flicks out and back while the mouth is open
  const open = smooth(3.3, 3.6, u) * (1 - smooth(7.2, 7.5, u))
  const fl = (u - 3.6) / 0.72
  const flick = fl > 0 && fl < 5 ? Math.sin(Math.PI * (fl % 1)) ** 1.5 : 0
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  return {
    ...FROZEN,
    bob: a.bob * -0.005 * (1 - breath),
    breath: 1 + a.bob * 0.01 * breath,
    neck: a.head * (reach.neck * down),
    nod: a.head * (reach.nod * down + 0.03 * flick * open),
    headYaw: headYaw * (1 - down) + a.head * 0.04 * Math.sin(2 * Math.PI * 0.7 * u) * open,
    ears: [0.12 * open, 0.12 * open],
    tailLift: a.tail * 0.04 * rip,
    tailSway: a.tail * 0.05,
    tailPhase: 2 * Math.PI * 0.4 * t,
    hip: [a.legs * rip * (0.45 + 0.3 * raise - 0.2 * hook), 0, 0, 0],
    knee: [a.legs * rip * (0.08 + 0.5 * raise), 0, 0, 0],
    splay: [0, 0, 0, 0],
    hand: [a.legs * rip * (0.55 * (1 - raise) - 0.5 * raise - 0.6 * hook), 0],
    jaw: JAW_OPEN * open,
    tongue: a.tongue * open * flick,
    tongueBend: 0.05 * Math.sin(2 * Math.PI * 1.4 * u),
  }
}

/** one defensive stand (s) */
export const STAND = 6.4
/**
 * The defensive stand: the anteater rears up on its hind legs, braced on its tail, the fore legs spread wide with the
 * claws open, sways and swipes, then drops back down onto its knuckles.
 */
export function standPose(t: number, headYaw = 0, a: HormigueroAmount = AMOUNT): HormigueroPose {
  const u = (t * a.rate) % STAND
  const up = keyed(
    [
      [0, 0],
      [0.25, -0.05],
      [1.1, 1],
      [4.3, 1],
      [5.2, 0],
    ],
    u,
  )
  const hold = smooth(1.0, 1.3, u) * (1 - smooth(4.1, 4.4, u))
  const sway = Math.sin(2 * Math.PI * 0.9 * (u - 1.1)) * hold
  const swipe = Math.max(0, Math.sin(2 * Math.PI * 0.75 * (u - 1.3))) * hold
  const pitch = 0.95 * up
  return {
    ...FROZEN,
    pitch,
    bob: 0,
    neck: a.head * (-0.55 * up + 0.05 * sway),
    nod: a.head * (-0.25 * up),
    headYaw: headYaw * (1 - up) + a.head * 0.18 * sway,
    ears: [0.3 * up, 0.3 * up],
    // the tail lifts at its root back toward level (the body pitched, it would point down into the ground) and lies
    // along the ground behind, propping it
    tailRoot: 0.82 * pitch,
    tailLift: a.tail * 0.1 * up,
    tailSway: a.tail * 0.02,
    tailPhase: u,
    tailCurl: 0,
    hip: [
      a.legs * (0.95 * up + 0.25 * swipe),
      a.legs * (0.95 * up + 0.25 * Math.max(0, -Math.sin(2 * Math.PI * 0.75 * (u - 1.3))) * hold),
      -pitch + a.legs * 0.08 * up,
      -pitch + a.legs * 0.08 * up,
    ],
    knee: [a.legs * 0.55 * up, a.legs * 0.55 * up, a.legs * 0.12 * up, a.legs * 0.12 * up],
    splay: [a.legs * (0.5 * up + 0.12 * sway), a.legs * (0.5 * up - 0.12 * sway), 0.06 * up, 0.06 * up],
    hand: [a.legs * 1.3 * up, a.legs * 1.3 * up],
  }
}

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: HormigueroPose, rig: HormigueroRig) {
  const root = bones[0]!
  // pitched about the hind hips: the hips stay put as the body rears
  const [hx, hy] = rig.hindHip
  const c = Math.cos(pose.pitch)
  const sn = Math.sin(pose.pitch)
  root.rotation.set(0, 0, pose.pitch)
  root.position.set(hx - (hx * c - hy * sn), hy - (hx * sn + hy * c) + pose.bob, 0)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  bones[1]!.rotation.set(0, -pose.headYaw * 0.35, pose.neck, 'YZX')
  bones[HEAD_BONE]!.rotation.set(pose.headRoll, -pose.headYaw * 0.65, pose.nod, 'YZX')
  bones[3]!.rotation.set(0, 0, pose.ears[0])
  bones[4]!.rotation.set(0, 0, pose.ears[1])
  // the tail runs back along −x: − about z lifts it, + bends it down and under
  for (let i = 0; i < TAIL_N; i++) {
    const f = i / (TAIL_N - 1)
    const lift = pose.tailLift * (i === 0 ? 0.5 : 0.5 / (TAIL_N - 1)) + (i === 0 ? pose.tailRoot : 0)
    const curl = pose.tailCurl * f * f
    const sway = pose.tailSway * Math.sin(pose.tailPhase - i * 0.55) * (0.5 + f)
    bones[TAIL_BONE + i]!.rotation.set(0, sway, rig.tailRest[i]! - lift + curl, 'YZX')
  }
  for (let i = 0; i < 4; i++) {
    const side = i % 2 === 0 ? 1 : -1
    bones[UP_BONE + i]!.rotation.set(-pose.splay[i]! * side, 0, pose.hip[i]!, 'ZXY')
    bones[LOW_BONE + i]!.rotation.set(0, 0, -pose.knee[i]!)
  }
  bones[HAND_BONE]!.rotation.set(0, 0, pose.hand[0])
  bones[HAND_BONE + 1]!.rotation.set(0, 0, pose.hand[1])
  bones[JAW_BONE]!.rotation.set(0, 0, -pose.jaw)
  // the tongue: each link slides out along the mouth's axis by its share of the reach, bending a little down
  const ext = Math.max(0.0001, Math.min(1.2, pose.tongue))
  const d = rig.tongueDir
  for (let i = 1; i < TONGUE_N; i++) {
    bones[TONGUE_BONE + i]!.position.set(d[0] * rig.tongueSeg * ext, d[1] * rig.tongueSeg * ext, d[2] * rig.tongueSeg * ext)
    bones[TONGUE_BONE + i]!.rotation.set(0, 0, -pose.tongueBend)
  }
}
