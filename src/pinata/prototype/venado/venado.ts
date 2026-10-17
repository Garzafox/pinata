// PROTOTYPE — el venado, the piñata white-tailed deer (venado cola blanca), built procedurally once, standing, then
// posed by bones. Two deer from one builder, by sex (a build argument; each baked separately):
//   macho   'Venado'  — the buck: a compact barrel on long legs, a rutting buck's thick muscled neck (a crest along its
//                      top, a swollen throat) into deep wide shoulders, a male head (small eyes under a heavy brow, a
//                      broad dark forehead, a long deep muzzle with a square jaw, a wide nose pad), a festive open-basket
//                      rack with paper ribbons tied to the tines, bold bands (a wide collar, a girth band, triple cuffs)
//                      and a big white flag tail fringed in band colours.
//   hembra  'Cierva'  — the doe: toy-like, a bigger rounder head, huge ears and eyes, shorter legs, no antlers (the crown
//                      smooth, in the coat), fawn spots in rows along the back and flanks, the tail half raised.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a short, compact, deep-chested barrel on long thin legs, a
//             slim neck rising ~58° from the chest, a small wedge head carried high (a round cranium, a narrow face
//             tapering to a domed black nose), big oval ears cupped forward and set out sideways behind the eyes,
//             the buck's antlers rising from the crown (only the burr blended into the skull), a short flat tail from the croup,
//             hind legs with a thigh to the stifle and a hock angled back, small pointed hooves cut flat on the ground.
//             Eye sockets, the mouth (the vaca's slit recipe: a slit right through the muzzle in front of the corners,
//             rolled lips, a tongue, the jaw pressed shut at rest) and two comma nostrils are carved into it.
//             Venado space: +x forward (the nose), +y up (the ground is y = 0), +z the venado's left; world units (the
//             fox's), built at its real size: no scale, so tiles, region cells and mesher cells are the fox's.
//   regions — a 3D grid of regions painted per part (tawny coat, a greyer brow and bridge, cream belly, inner legs,
//             throat, muzzle band, chin, eye rings, ear hollows, tail flag and rump patch; the collar and cuffs in
//             rosa mexicano, turquesa and cempasúchil); ../paper/tileMaterial.ts lays paper tiles over it, one region
//             per tile. Hooves, nose and antlers stay bare; the nose pad and nostrils are ink.
//   skin    — 15 bones (root, neck, head, both ears, tail, an upper and a lower bone per leg, the jaw), weighted by
//             nearness to each group of parts, the neck/body and neck/head splits by how far along the neck.
//   flaps   — sparse outline flaps where one bone holds ≥ 95% of the skin; the buck's ribbons and tail fringe are paper
//             cards.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps, seeded } from '../paper/flaps'
import { addLods, LODS } from '../paper/lods'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

export type VenadoSex = 'hembra' | 'macho'

/** Paper tile size — the fox's paper (world units; the venado stands on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size: fine enough for the thin legs (a cannon ~6 cells across) and the antlers (≥ 3.5 cells). */
const MESH_H = 0.01
/** The body's simplification: about half a mesher cell, the normals weighed 3 (the cerdo's and the vaca's rule). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.005, weights: { normal: 3, planeBias: 4 } }
/** Vertices this close to an ink feature (the nose pad, nostrils, the mouth's ink line) keep the fine mesh. */
const INK_KEEP = 0.02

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
const dist3 = (x: number, y: number, z: number, c: V3) => Math.hypot(x - c[0], y - c[1], z - c[2])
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

// ── the two deer ─────────────────────────────────────────────────────────────
interface Look {
  /** the body's height change (the doe stands on shorter legs: everything above them is this much lower) */
  lift: number
  /** the head's size (head-local units → world), its cranium's roundness and its face's length */
  head: number
  round: number
  snout: number
  /** the ears' size and their width (× the radius only), the eyes' scale (world, EyeStyle.scale) */
  ears: number
  earW: number
  eye: number
  /** the pale ring round the eyes, this wide past the eyeball (world) */
  ring: number
  antlers: boolean
  /** the tail's carriage at rest */
  tail: 'half' | 'flag'
  spots: boolean
  /** the buck: bolder, more numerous bands */
  fiesta: boolean
  /** the male head: the muzzle, jaw and chin this much deeper and wider, the nose pad this much wider, the forehead
   * this much broader, a brow roll over the eyes, the forehead patch in `crown` (see regionOf) */
  muzzle: number
  nose: number
  forehead: number
  brow: boolean
  /** the male neck: radii root → poll, the side-to-side squeeze, and the crest and throat on it; the chest, withers
   * and shoulders this much wider (z) and the brisket deeper (y) */
  neck: { r: number[]; squeeze: number; crest: boolean }
  chest: { wide: number; deep: number }
}
const LOOKS: Record<VenadoSex, Look> = {
  hembra: {
    lift: -0.06,
    head: 0.8,
    round: 1.08,
    snout: 0.84,
    ears: 1.45,
    earW: 1,
    eye: 1.26,
    ring: 0.03,
    antlers: false,
    tail: 'half',
    spots: true,
    fiesta: false,
    muzzle: 1,
    nose: 1,
    forehead: 1,
    brow: false,
    neck: { r: [0.16, 0.112, 0.095], squeeze: 0.84, crest: false },
    chest: { wide: 1, deep: 0 },
  },
  macho: {
    lift: 0.05,
    head: 0.7,
    round: 1,
    snout: 1.12,
    ears: 1.08,
    earW: 0.86,
    eye: 0.9,
    ring: 0.016,
    antlers: true,
    tail: 'flag',
    spots: false,
    fiesta: true,
    muzzle: 1.28,
    nose: 1.28,
    forehead: 1.22,
    brow: true,
    neck: { r: [0.255, 0.17, 0.118], squeeze: 0.94, crest: true },
    chest: { wide: 1.22, deep: 0.035 },
  },
}
let LOOK: Look = LOOKS.macho
/** a body height (the buck's numbers) for the current deer */
const Y = (y: number) => y + LOOK.lift
/** a leg height: from the pastern (y 0.1) up, squeezed so the hip lands LOOK.lift lower */
const legY = (y: number) => (y < 0.1 ? y : 0.1 + (y - 0.1) * (1 + LOOK.lift / 0.95))

// ── shape ───────────────────────────────────────────────────────────────────
/**
 * The barrel, short and compact: a deep chest (brisket at y ≈ 0.8, withers 1.4), a barrel tucking up to the flank and
 * a round rump; narrow side to side (a deer is slim head-on). The legs are longer than the body is deep (elbow ≈ 0.82
 * off the ground against a depth of ≈ 0.6), which is what reads as a deer rather than a calf or a goat.
 */
const CHEST = { c: [0.32, 1.08, 0] as V3, r: [0.34, 0.33, 0.19] as V3 }
const BARREL = { c: [-0.08, 1.11, 0] as V3, r: [0.42, 0.28, 0.2] as V3, k: 0.14 }
const RUMP = { c: [-0.47, 1.15, 0] as V3, r: [0.27, 0.24, 0.18] as V3, k: 0.12 }
const WITHERS = { c: [0.26, 1.3, 0] as V3, r: [0.24, 0.1, 0.1] as V3, k: 0.1 }
/** the shoulder and upper arm: a soft mass per side above the fore leg */
const SHOULDER = { c: [0.45, 1.02, 0.09] as V3, r: [0.14, 0.2, 0.085] as V3, k: 0.07 }
/** the neck: rising ~58° from the chest to the back of the head (its radii and squeeze per deer: slim and a little
 * deeper than wide on the doe, a thick rutting neck on the buck, see Look.neck) */
const NECK_PTS0: V3[] = [
  [0.48, 1.2, 0],
  [0.64, 1.47, 0],
  [0.8, 1.72, 0],
]
/**
 * The buck's neck muscle: the crest, a tube along the neck's top from over the withers toward the poll ([distance
 * along the neck, offset up and back off its axis, radius]), and the swollen throat, a soft mass low on the neck's
 * front (distance along the neck, offset forward and down, radii along / across / side).
 */
const CREST: [number, number, number][] = [
  [0.02, 0.15, 0.13],
  [0.2, 0.125, 0.11],
  [0.4, 0.085, 0.08],
  [0.56, 0.05, 0.06],
]
const CREST_SQUEEZE = 0.78
const THROAT = { s: 0.3, out: 0.1, r: [0.17, 0.1, 0.12] as V3, k: 0.08 }
let NECK_PTS: V3[] = NECK_PTS0
let NECK_DIR: V3 = norm(sub(NECK_PTS0[2]!, NECK_PTS0[0]!))
/** how far along the neck (from its root, along its axis) */
const neckS = (p: V3) => dot(sub(p, NECK_PTS[0]!), NECK_DIR)

/** The head's frame: its centre (the cranium) and pitch (+ = nose up): the face ~29° down from level, alert. */
const HEAD_PITCH = -0.5
const HC = Math.cos(HEAD_PITCH)
const HS = Math.sin(HEAD_PITCH)
let HEAD_C: V3 = [0.94, 1.87, 0]
let HEAD_K = 0.63
let FACE_F = 1
const FACE_X0 = 0.05
/** head-local (x forward along the face, y up off the face, z left) → venado space */
const hdir = (l: V3): V3 => [l[0] * HC - l[1] * HS, l[0] * HS + l[1] * HC, l[2]]
const hat = (l: V3): V3 => add(HEAD_C, hdir([l[0] > FACE_X0 ? FACE_X0 + (l[0] - FACE_X0) * FACE_F : l[0], l[1], l[2]]), HEAD_K)
const hr = (r: V3): V3 => mul(r, HEAD_K)
/** venado space → head-local */
const hlocal = (p: V3): V3 => {
  const q = mul(sub(p, HEAD_C), 1 / HEAD_K)
  const x = q[0] * HC + q[1] * HS
  return [x > FACE_X0 ? FACE_X0 + (x - FACE_X0) / FACE_F : x, -q[0] * HS + q[1] * HC, q[2]]
}
const HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]

/** the muzzle's end and the domed nose on its tip (head-local centre, radii) */
const MUZZLE_END = { c: [0.46, -0.065, 0] as V3, r: [0.085, 0.075, 0.064] as V3, k: 0.06 }
const NOSE = { c: [0.528, -0.035, 0] as V3, r: [0.046, 0.05, 0.054] as V3, k: 0.022 }
/** the lower jaw: a tapering tube under the face to a small chin behind the nose ([head-local x, y, radius]) */
const JAW_TUBE: [number, number, number][] = [
  [0.0, -0.12, 0.085],
  [0.44, -0.132, 0.047],
]
const CHIN = { c: [0.455, -0.152, 0] as V3, r: [0.05, 0.034, 0.042] as V3, k: 0.04 }
/** the cheeks (under and behind the eyes) and the forehead that carries the cranium into the face */
const CHEEK = { c: [0.05, -0.07, 0.085] as V3, r: [0.14, 0.1, 0.07] as V3, k: 0.07 }
const FOREHEAD = { c: [0.1, 0.05, 0] as V3, r: [0.16, 0.12, 0.13] as V3, k: 0.07 }
/** The buck's brow: a soft level roll over each eye, in the face's coat (not a visor), and the jowl, a mass along the
 * back of the lower jaw that squares its line (head-local centre, z per side, radii, blend) */
const BROW = { c: [0.095, 0.148, 0.15] as V3, r: [0.095, 0.032, 0.048] as V3, k: 0.03 }
const JOWL = { c: [0.07, -0.165, 0.07] as V3, r: [0.16, 0.07, 0.055] as V3, k: 0.05 }
/** the nose pad's ink reaches this far past the nose's ellipsoid (world) */
const PAD_GROW = 0.003
/** the pale band round the muzzle behind the nose: within this distance of the nose's ellipsoid (world) */
const NOSE_BAND = 0.042

/** leg keys, and each leg's hip → … → pastern (left legs at +z) */
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const LEG_X: Record<LegKey, number> = { FL: 0.48, FR: 0.48, BL: -0.47, BR: -0.47 }
const LEG_Z = { F: 0.1, B: 0.105 }
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
/** where the knee (the hind leg's hock) and the fetlock are in legPts */
const KNEE_I = 3
const FETLOCK_I = 5
/**
 * [x offset, y, radius]: the fore leg straight under the chest (forearm → knee → a long slim cannon → fetlock →
 * pastern); the hind leg from the hip through the gaskin angled clearly back to the hock (y ≈ 0.52), then the cannon
 * slanting a little forward to the fetlock, as in side-doe-fawn.jpg.
 */
const LEG_SHAPE: Record<'F' | 'B', [number, number, number][]> = {
  F: [
    [0, 1.02, 0.095],
    [0.005, 0.84, 0.07],
    [0.012, 0.64, 0.05],
    [0.018, 0.47, 0.037],
    [0.018, 0.3, 0.031],
    [0.02, 0.14, 0.03],
    [0.034, 0.085, 0.029],
  ],
  B: [
    [0, 1.1, 0.11],
    [0.04, 0.92, 0.088],
    [0.0, 0.74, 0.06],
    [-0.1, 0.52, 0.038],
    [-0.085, 0.32, 0.031],
    [-0.07, 0.14, 0.03],
    [-0.056, 0.085, 0.029],
  ],
}
const legPts = (k: LegKey): V3[] => LEG_SHAPE[k[0] as 'F' | 'B'].map(([dx, y]): V3 => [LEG_X[k] + dx, legY(y), LEG_Z[k[0] as 'F' | 'B'] * legSide(k)])
const legR = (k: LegKey) => LEG_SHAPE[k[0] as 'F' | 'B'].map(([, , r]) => r)
/** the knee's round front / the point of the hock behind (offset from the joint point, radii, blend) */
const JOINT: Record<'F' | 'B', { at: V3; r: V3; k: number }> = {
  F: { at: [0.008, 0, 0], r: [0.04, 0.045, 0.036], k: 0.02 },
  B: { at: [-0.022, 0.015, 0], r: [0.022, 0.04, 0.02], k: 0.02 },
}
const FETLOCK = { r: [0.036, 0.03, 0.032] as V3, k: 0.015 }
/** the hind leg's thigh (offset from the hip, z outward) down to the stifle's round front under the flank */
const THIGH = { at: [-0.03, -0.15, 0.01] as V3, r: [0.15, 0.2, 0.095] as V3, k: 0.07 }
const STIFLE = { at: [0.08, -0.26, 0.02] as V3, r: [0.06, 0.07, 0.06] as V3, k: 0.05 }
/** the hoof: small, dark and pointed, its sole cut flat on the ground; its top is where the bare hoof starts */
const HOOF = { top: 0.075, rTop: 0.029, rSole: 0.033, toe: 0.02 }
/** legs are unioned with each other this softly (no webs), then blended onto the body by LEG_K */
const LEG_UNION_K = 0.008
const LEG_K = 0.06

/** the ears: big ovals with pointed tips, out sideways and up behind the eyes, cupped forward */
const EAR_LEN = 0.25
/** radius along the ear (world, × LOOK.ears × LOOK.earW): a narrow root, fullest past half-way, tapering to a point */
const EAR_R: [number, number][] = [
  [0, 0.026],
  [0.14, 0.042],
  [0.38, 0.066],
  [0.6, 0.07],
  [0.8, 0.05],
  [0.93, 0.024],
  [1, 0.009],
]
const EAR_FLAT = 0.55
/** the cup: a narrower tube just in front of the ear's face, sunk in (fractions of the ear's radius) */
const EAR_CUP = { r: 0.66, depth: 0.66 }
const EAR_CUP_SHADE = { dark: 0.28, depth: 0.022 }
const EAR_PALE = { margin: 0.002, near: 0.01 }
const earCupEnv = (u: number) => smooth(0.1, 0.32, u) * (1 - smooth(0.8, 0.97, u))

interface Ear {
  part: Part
  solid: Part
  cup: Part
  base: V3
  dir: V3
  /** the cup's facing and the ear's flat width direction */
  fv: V3
  lat: V3
  len: number
}
const inHollow = (e: Ear, p: V3) => {
  const c = e.cup.dist(...p)
  return c < EAR_PALE.near && c + e.solid.dist(...p) < -EAR_PALE.margin
}

function earPart(side: 1 | -1): Ear {
  const S = LOOK.ears
  const W = LOOK.earW
  const base = hat([-0.16, 0.03, 0.12 * side])
  const d = norm([-0.5, 0.34, 0.8 * side])
  // the cupped face looks forward and a little out
  const fv = norm(tangent([1, 0.1, 0.35 * side], d))
  const len = EAR_LEN * S
  const n = 12
  const pts: V3[] = []
  const radii: number[] = []
  for (let s = 0; s <= n; s++) {
    const u = s / n
    pts.push(add(base, d, len * u))
    radii.push(lerpTable(EAR_R, u) * S * W)
  }
  const solid = squashed(tube(side === 1 ? 'earL' : 'earR', pts, radii, 0.03, fv), base, fv, EAR_FLAT)
  const cupR = radii.map((R) => R * EAR_CUP.r)
  const cupPts = pts.map((p, s): V3 => add(p, fv, radii[s]! * EAR_FLAT + cupR[s]! - radii[s]! * EAR_CUP.depth * earCupEnv(s / n)))
  const cup = tube('cup', cupPts, cupR, 0)
  return { part: { ...solid, dist: (x, y, z) => -smin(-solid.dist(x, y, z), cup.dist(x, y, z), 0.01) }, solid, cup, base, dir: d, fv, lat: norm(cross(d, fv)), len }
}
let EARS: [Ear, Ear] = [earPart(1), earPart(-1)]

// ── antlers (the buck) ─────────────────────────────────────────────────────────
/** The rack's pieces: the main beam and the tines, each [offset from the pedicle (z per side), radius] (world). */
interface Rack {
  beam: [V3, number][]
  /** each tine: the beam point it grows from, the direction and length off it, root and tip radius */
  tines: { from: number; v: V3; r: [number, number] }[]
  /** the tips' region colours (by tine; the beam's own tip takes the last) */
  tips: Region[]
  /** the shaft's colour */
  shaft: Region
}
/**
 * A bold festive rack: the main beam leaves the pedicle up and back, sweeps out and round, then forward and in (an open
 * basket head-on, front-buck-antlers.jpg; the classic adult beam grown 1.15×) with a brow tine and four tines standing
 * up off it, their tips in the band colours. Round in section, ≥ 0.019 thick everywhere (≥ 3.8 mesher cells), soft
 * points.
 */
const BEAM: [V3, number][] = [
  [[0, -0.015, 0], 0.028],
  [[-0.012, 0.055, 0.03], 0.027],
  [[-0.035, 0.13, 0.085], 0.025],
  [[-0.045, 0.2, 0.16], 0.024],
  [[-0.01, 0.26, 0.235], 0.023],
  [[0.07, 0.295, 0.26], 0.022],
  [[0.16, 0.315, 0.225], 0.021],
  [[0.225, 0.335, 0.16], 0.019],
  [[0.255, 0.37, 0.1], 0.018],
  [[0.265, 0.415, 0.07], 0.017],
]
const RACK: Rack = {
  beam: BEAM.map(([o, r]) => [mul(o, 1.15), r + 0.004]),
  tines: [
    { from: 1, v: [0.05, 0.095, -0.01], r: [0.024, 0.02] },
    { from: 4, v: [0.0, 0.23, -0.035], r: [0.025, 0.02] },
    { from: 5, v: [0.035, 0.24, -0.045], r: [0.024, 0.02] },
    { from: 6, v: [0.035, 0.2, -0.04], r: [0.023, 0.02] },
    { from: 7, v: [0.03, 0.14, -0.035], r: [0.022, 0.019] },
  ],
  tips: ['tipTurq', 'tipRosa', 'tipGold', 'tipTurq', 'tipRosa', 'tipGold'],
  shaft: 'antler',
}
/** the antlers grow from the crown, in front of the ears' roots (head-local) */
const PEDICLE: V3 = [-0.02, 0.16, 0.085]
/** the burr is blended into the skull with this little k; the tines onto the beam with ANTLER_UNION_K */
const ANTLER_K = 0.012
const ANTLER_UNION_K = 0.01
/** only what stands this far off the antler-less skull is painted as antler (the fillet keeps the skull's paper) */
const ANTLER_OFF = 0.018
/** a tine's tip colour from this far along it (t, 0 root … 1 tip); the beam's own tip from BEAM_TIP */
const TINE_TIP = 0.55
const BEAM_TIP = 0.86

interface Antler {
  part: Part
  /** the pieces in world space, for painting: [0] the beam, then the tines */
  pieces: Part[]
  root: V3
  /** each tine's centre line (world: root, middle, tip) and radii, for the ribbons tied round them */
  tines: { pts: V3[]; r: number[] }[]
}
function antlerPart(side: 1 | -1): Antler {
  const R = RACK
  const root = hat([PEDICLE[0], PEDICLE[1], PEDICLE[2] * side])
  const beamPts = R.beam.map(([o]) => add(root, [o[0], o[1], o[2] * side]))
  const beam = tube('beam', beamPts, R.beam.map(([, r]) => r), 0)
  const lines = R.tines.map((t) => {
    const a = beamPts[t.from]!
    const b = add(a, [t.v[0], t.v[1], t.v[2] * side])
    // (a mid point, so the tine curves a little inward as it rises)
    const m = add(add(a, sub(b, a), 0.5), [0, 0, -0.01 * side])
    return { pts: [a, m, b], r: [t.r[0], (t.r[0] + t.r[1]) / 2, t.r[1]] }
  })
  const tines = lines.map((l) => tube('tine', l.pts, l.r, 0))
  const pieces = [beam, ...tines]
  let bc: V3 = [0, 0, 0]
  for (const p of beamPts) bc = add(bc, p, 1 / beamPts.length)
  const br = Math.max(...pieces.map((q) => dist3(...q.bc, bc) + q.br))
  return {
    part: {
      name: side === 1 ? 'antlerL' : 'antlerR',
      k: ANTLER_K,
      bc,
      br,
      dist(x, y, z) {
        let d = beam.dist(x, y, z)
        for (const t of tines) if (dist3(x, y, z, t.bc) - t.br < d + ANTLER_UNION_K) d = smin(d, t.dist(x, y, z), ANTLER_UNION_K)
        return d
      },
      info(x, y, z, out) {
        beam.info(x, y, z, out)
      },
    },
    pieces,
    root,
    tines: lines,
  }
}
/** the buck's two antlers; none on the doe */
let ANTLERS: Antler[] = []

// ── tail ───────────────────────────────────────────────────────────────────────
/** the tail: short and flat, from the croup; [points], [half-widths], the axis it is flattened along (its flat face's
 * normal) and the direction its white underside faces, per carriage */
interface TailShape {
  pts: V3[]
  r: number[]
  axis: V3
  under: V3
}
const TAILS: Record<Look['tail'], TailShape> = {
  // the doe: half raised, out behind, rising, the white underside facing down and back
  half: {
    pts: [
      [-0.64, 1.31, 0],
      [-0.72, 1.335, 0],
      [-0.8, 1.37, 0],
      [-0.865, 1.405, 0],
      [-0.91, 1.43, 0],
    ],
    r: [0.042, 0.056, 0.064, 0.058, 0.038],
    axis: norm([0.47, 1, 0]),
    under: norm([-0.47, -1, 0]),
  },
  // the buck: a big flag raised straight up, its white face turned back
  flag: {
    pts: [
      [-0.64, 1.31, 0],
      [-0.715, 1.37, 0],
      [-0.765, 1.46, 0],
      [-0.788, 1.56, 0],
      [-0.795, 1.655, 0],
    ],
    r: [0.046, 0.068, 0.086, 0.088, 0.062],
    axis: norm([-1, -0.22, 0]),
    under: norm([-1, -0.22, 0]),
  },
}
const TAIL_FLAT = 0.4
const TAIL_K = 0.02
let TAIL: TailShape = TAILS.flag
/** the tail's centre line, densely (for painting) */
let TAIL_LINE: { p: V3; r: number }[] = []
function tailPart(): Part {
  const pts = TAIL.pts.map((p) => [p[0], Y(p[1]), p[2]] as V3)
  const t = tube('tail', pts, TAIL.r, TAIL_K)
  TAIL_LINE = []
  for (let i = 0; i < pts.length - 1; i++)
    for (let s = 0; s < 8; s++) TAIL_LINE.push({ p: add(pts[i]!, sub(pts[i + 1]!, pts[i]!), s / 8), r: TAIL.r[i]! + ((TAIL.r[i + 1]! - TAIL.r[i]!) * s) / 8 })
  TAIL_LINE.push({ p: pts[pts.length - 1]!, r: TAIL.r[TAIL.r.length - 1]! })
  return squashed(t, pts[2]!, TAIL.axis, TAIL_FLAT)
}

/** A leg: the tapered tube with its knee (hock), the hind leg's thigh and stifle, the fetlock and the hoof, the sole
 * cut flat (one part, so the union between legs stays tiny). */
function legPart(k: LegKey): Part {
  const pts = legPts(k)
  const leg = tube(`leg${k}`, pts, legR(k), LEG_K)
  const j = JOINT[k[0] as 'F' | 'B']
  const knee = ellipsoid('knee', add(pts[KNEE_I]!, j.at), j.r, 0)
  const hind = k[0] === 'B'
  const side = legSide(k)
  const thigh = hind ? ellipsoid('thigh', add(pts[0]!, [THIGH.at[0], THIGH.at[1] * (1 + LOOK.lift / 0.95), THIGH.at[2] * side]), THIGH.r, 0) : null
  const stifle = hind ? ellipsoid('stifle', add(pts[0]!, [STIFLE.at[0], STIFLE.at[1] * (1 + LOOK.lift / 0.95), STIFLE.at[2] * side]), STIFLE.r, 0) : null
  const fetlock = ellipsoid('fetlock', pts[FETLOCK_I]!, FETLOCK.r, 0)
  const [x, , z] = pts[pts.length - 1]!
  const hoof = tube('hoof', [[x + HOOF.toe, 0.012, z], [x, HOOF.top, z]], [HOOF.rSole, HOOF.rTop], 0)
  return {
    ...leg,
    br: leg.br + 0.12,
    dist: (px, py, pz) => {
      let d = smin(leg.dist(px, py, pz), knee.dist(px, py, pz), j.k)
      if (thigh) d = smin(d, thigh.dist(px, py, pz), THIGH.k)
      if (stifle) d = smin(d, stifle.dist(px, py, pz), STIFLE.k)
      d = smin(d, fetlock.dist(px, py, pz), FETLOCK.k)
      d = smin(d, hoof.dist(px, py, pz), 0.015)
      return -smin(-d, py, 0.006)
    },
  }
}

/** The head's parts (the antlers and ears are added after). */
function headParts(): Part[] {
  const parts: Part[] = []
  const R = LOOK.round
  // (the buck: a broader forehead and cranium between the antler bases, a deeper, heavier muzzle, jaw and chin)
  const F = LOOK.forehead
  const M = LOOK.muzzle
  parts.push(ellipsoid('cranium', HEAD_C, hr([0.2, 0.18 * R, 0.17 * R * (1 + (F - 1) * 0.4)]), 0.1, HEAD_AXES))
  parts.push(ellipsoid('forehead', hat(FOREHEAD.c), hr([FOREHEAD.r[0], FOREHEAD.r[1], FOREHEAD.r[2] * F]), FOREHEAD.k, HEAD_AXES))
  for (const side of [1, -1]) parts.push(ellipsoid('cheek', hat([CHEEK.c[0], CHEEK.c[1], CHEEK.c[2] * side]), hr(CHEEK.r), CHEEK.k, HEAD_AXES))
  // the face narrows toward the nose (a round tube squeezed side to side): the deer's wedge
  const faceTube = tube('face', [hat([0.08, -0.02, 0]), hat([0.4, -0.055, 0])], [0.13 * HEAD_K, 0.078 * HEAD_K * M], 0.07, hdir([0, 1, 0]))
  parts.push(squashed(faceTube, HEAD_C, [0, 0, 1], 0.8))
  parts.push(ellipsoid('muzzleEnd', hat(MUZZLE_END.c), hr([MUZZLE_END.r[0], MUZZLE_END.r[1] * M, MUZZLE_END.r[2] * M]), MUZZLE_END.k, HEAD_AXES))
  parts.push(NOSE_PART)
  const jaw = tube('chin', JAW_TUBE.map(([x, y]) => hat([x, y - (M - 1) * 0.05, 0])), JAW_TUBE.map(([, , r]) => r * HEAD_K * M), 0.07, hdir([0, 1, 0]))
  parts.push(squashed(jaw, HEAD_C, [0, 0, 1], 0.85))
  parts.push(ellipsoid('chin', hat([CHIN.c[0], CHIN.c[1] - (M - 1) * 0.05, 0]), hr([CHIN.r[0], CHIN.r[1] * M, CHIN.r[2] * M]), CHIN.k, HEAD_AXES))
  if (LOOK.brow)
    for (const side of [1, -1]) {
      parts.push(ellipsoid('cheek', hat([BROW.c[0], BROW.c[1], BROW.c[2] * side]), hr(BROW.r), BROW.k, HEAD_AXES))
      parts.push(ellipsoid('cheek', hat([JOWL.c[0], JOWL.c[1], JOWL.c[2] * side]), hr(JOWL.r), JOWL.k, HEAD_AXES))
    }
  return parts
}
let NOSE_PART = ellipsoid('nose', hat(NOSE.c), hr(NOSE.r), NOSE.k, HEAD_AXES)

/** Everything but the legs and the tail (blended on after, see deerField). */
function bodyParts(): Part[] {
  const parts: Part[] = []
  const y = (c: V3): V3 => [c[0], Y(c[1]), c[2]]
  // (the buck's chest, withers and shoulders wider and his brisket deeper, under the thick neck)
  const { wide, deep } = LOOK.chest
  parts.push(ellipsoid('chest', y([CHEST.c[0], CHEST.c[1] - deep, 0]), [CHEST.r[0] + deep * 0.5, CHEST.r[1] + deep, CHEST.r[2] * wide], 0))
  parts.push(ellipsoid('barrel', y(BARREL.c), BARREL.r, BARREL.k))
  parts.push(ellipsoid('rump', y(RUMP.c), RUMP.r, RUMP.k))
  parts.push(ellipsoid('withers', y(WITHERS.c), [WITHERS.r[0], WITHERS.r[1], WITHERS.r[2] * wide], WITHERS.k))
  for (const s of [1, -1]) parts.push(ellipsoid('chest', y([SHOULDER.c[0], SHOULDER.c[1], SHOULDER.c[2] * s * wide]), [SHOULDER.r[0], SHOULDER.r[1], SHOULDER.r[2] * wide], SHOULDER.k))
  parts.push(squashed(tube('neck', NECK_PTS, LOOK.neck.r, 0.1), NECK_PTS[1]!, [0, 0, 1], LOOK.neck.squeeze))
  if (LOOK.neck.crest) {
    // up and back off the neck's axis (its top line), and forward and down (its throat)
    const top: V3 = [-NECK_DIR[1], NECK_DIR[0], 0]
    const at = (s: number, o: number): V3 => add(add(NECK_PTS[0]!, NECK_DIR, s), top, o)
    parts.push(squashed(tube('crest', CREST.map(([s, o]) => at(s, o)), CREST.map(([, , r]) => r), 0.09), at(0.2, 0.1), [0, 0, 1], CREST_SQUEEZE))
    parts.push(ellipsoid('crest', at(THROAT.s, -THROAT.out), THROAT.r, THROAT.k, [NECK_DIR, [-top[0], -top[1], 0], [0, 0, 1]]))
  }
  parts.push(...headParts())
  for (const a of ANTLERS) parts.push(a.part)
  for (const e of EARS) parts.push(e.part)
  return parts
}

/** The body's field: the body parts blended in order, the legs unioned with each other (LEG_UNION_K), then that union
 * blended onto the body (LEG_K), then the tail (TAIL_K). */
function deerField(body: Part[], legs: Part[], tail: Part): Field {
  const b0 = fieldOf(body)
  return (x, y, z) => {
    const b = b0(x, y, z)
    let l = Infinity
    for (const p of legs) {
      if (dist3(x, y, z, p.bc) - p.br > Math.min(l, b + LEG_K)) continue
      l = smin(l, p.dist(x, y, z), LEG_UNION_K)
    }
    let d = smin(b, l, LEG_K)
    if (dist3(x, y, z, tail.bc) - tail.br < d + tail.k) d = smin(d, tail.dist(x, y, z), tail.k)
    return d
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = [
  'coat',
  'crown',
  'crownDark',
  'cream',
  'earRim',
  'rosa',
  'turquesa',
  'marigold',
  'hoof',
  'nose',
  'antler',
  'burr',
  'tipRosa',
  'tipTurq',
  'tipGold',
] as const
export type Region = (typeof REGIONS)[number]
export const PALETTE: Record<Region, Rgb> = {
  // the summer coat, warm tawny canela; a greyer brown on the brow and the bridge of the nose
  coat: [0xc8, 0x76, 0x3a],
  crown: [0xa2, 0x70, 0x4c],
  // the buck's darker grey-brown forehead
  crownDark: [0x7c, 0x5c, 0x4a],
  cream: [0xf8, 0xf1, 0xe3],
  earRim: [0x4a, 0x30, 0x26],
  rosa: [0xee, 0x2a, 0x8a],
  turquesa: [0x1c, 0xbd, 0xbd],
  marigold: [0xfb, 0xa0, 0x1a],
  hoof: [0x3a, 0x2a, 0x26],
  nose: [0x2e, 0x26, 0x28],
  antler: [0xea, 0xd8, 0xb0],
  burr: [0xb0, 0x8c, 0x62],
  tipRosa: [0xee, 0x2a, 0x8a],
  tipTurq: [0x1c, 0xbd, 0xbd],
  tipGold: [0xfb, 0xa0, 0x1a],
}
/** regions without paper (plain colour) */
export const BARE_REGIONS: Region[] = ['hoof', 'nose', 'antler', 'burr', 'tipRosa', 'tipTurq', 'tipGold']
export const VENADO_PAPER = (tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTE[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})
const BANDS: Region[] = ['rosa', 'turquesa', 'marigold']

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** the collar: bands across the neck's axis, `band` wide each (two tile rows and a little), starting `from` along it
 * from the neck's root */
const COLLAR = { from: 0.19, band: 0.052 }
let COLLAR_BANDS: Region[] = ['turquesa', 'rosa', 'marigold']
/** the hoof cuffs: whole rings on tile rows (TILE_H from y = 0), two rows each, from the hoof's top up */
let CUFFS: Region[] = ['rosa', 'turquesa']
/** the buck's girth band: rings round the barrel just behind the elbows, each two tile columns wide (x from `from`) */
const GIRTH = { from: 0.08, band: 0.064, regions: ['turquesa', 'rosa', 'marigold'] as Region[] }
/** the doe's fawn spots: 2×2-tile spots (radius, world) at these centres, set on the surface at build */
const SPOT_R = 0.034
let SPOTS: V3[] = []
/** the white rump patch under the tail: an oval (centre y, half-height, half-width) behind this x */
const RUMP_PATCH = { x: -0.6, cy: 1.18, ry: 0.15, rz: 0.1 }

const HEAD_PARTS = new Set(['cranium', 'forehead', 'cheek', 'face', 'muzzleEnd', 'nose', 'chin'])
const BODY_PARTS = new Set(['chest', 'barrel', 'rump', 'withers'])
/** eye centres (world), for the pale rings round them, and the rings' radius */
let EYE_RING: { c: V3; r: number }[] = []

function antlerRegion(a: Antler, p: V3, info: PartInfo): Region {
  const R = RACK
  let best = 0
  let bd = Infinity
  a.pieces.forEach((q, i) => {
    const d = q.dist(...p)
    if (d < bd) (bd = d), (best = i)
  })
  const q = a.pieces[best]!
  q.info(...p, info)
  if (best === 0) {
    if (info.t < 0.08) return 'burr'
    return info.t > BEAM_TIP ? R.tips[R.tips.length - 1]! : R.shaft
  }
  return info.t > TINE_TIP ? R.tips[best - 1]! : R.shaft
}

function tailRegion(p: V3): Region {
  let best = TAIL_LINE[0]!
  let bd = Infinity
  for (const q of TAIL_LINE) {
    const d = dist3(...p, q.p)
    if (d < bd) (bd = d), (best = q)
  }
  const o = sub(p, best.p)
  // the underside (the flag) white; the top tawny, with a white edge all round
  if (LOOK.tail === 'flag' || dot(o, TAIL.under) > -0.004) return 'cream'
  // (the tail is flattened in the x–y plane: its width runs along z)
  return Math.abs(o[2]) > best.r * 0.72 ? 'cream' : 'coat'
}

/** Region layout. `jit` is ±half a tile (world) per region cell, so plain edges step. */
function regionOf(name: string, info: PartInfo, jit: number, p: V3): Region {
  const [, y] = p
  if (name.startsWith('leg')) {
    if (y < HOOF.top) return 'hoof'
    // the cuffs: whole rings, two tile rows each, no jitter
    const c = Math.floor((y - HOOF.top) / (2 * TILE_H))
    if (c < CUFFS.length) return CUFFS[c]!
    // the inner legs cream, down to the cuffs
    const k = name.slice(3) as LegKey
    const pts = legPts(k)
    if ((p[2] - pts[0]![2]) * legSide(k) < -0.014 && y < legY(k[0] === 'F' ? 0.92 : 0.95)) return 'cream'
    return 'coat'
  }
  if (name === 'antlerL' || name === 'antlerR') return antlerRegion(ANTLERS[name === 'antlerL' ? 0 : 1]!, p, info)
  if (name === 'tail') return tailRegion(p)
  if (name === 'earL' || name === 'earR') {
    const e = EARS[name === 'earL' ? 0 : 1]
    // the rim: the leaf's edge round its sides and tip (dark, or rosa on the buck)
    const u = dot(sub(p, e.base), e.dir) / e.len
    const o = sub(p, add(e.base, e.dir, u * e.len))
    const side = Math.abs(dot(o, e.lat))
    const R = lerpTable(EAR_R, Math.min(1, Math.max(0, u))) * LOOK.ears * LOOK.earW
    // (only the outer lip: the hollow's walls up to it stay pale)
    if (u > 0.2 && (side > R * 0.86 || u > 0.95)) return LOOK.fiesta ? 'rosa' : 'earRim'
    // the pale inside: the hollow, and the whole front half of the leaf out from the root (the hollow's floor sinks just
    // behind the leaf's middle: the threshold sits halfway from there to the back)
    if (inHollow(e, p) || (u > 0.12 && dot(o, e.fv) > -0.3 * R)) return 'cream'
    return 'coat'
  }
  if (HEAD_PARTS.has(name)) {
    const l = hlocal(p)
    if (name === 'nose' || NOSE_PART.dist(...p) < PAD_GROW) return 'nose'
    for (const e of EYE_RING) if (dist3(...p, e.c) + jit * 0.3 < e.r) return 'cream'
    // the pale band round the muzzle behind the nose, following the nose's own dome
    if (l[0] > 0.3 && NOSE_PART.dist(...p) + jit * 0.2 < NOSE_BAND) return 'cream'
    // the chin and the lower jaw's front
    if (name === 'chin' && l[0] + jit > 0.3) return 'cream'
    // the greyer brow and bridge: the face's top down to the muzzle band; on the buck a darker grey-brown from between
    // the antler bases, on the doe only from the brow forward (her crown behind stays in the coat, not a cap)
    const back = LOOK.antlers ? -0.04 : 0.05
    if (l[0] > back + jit && l[1] > -0.01 + 0.05 * Math.abs(l[2]) / 0.12 && Math.abs(l[2]) < (LOOK.antlers ? 0.085 : 0.11)) return LOOK.antlers ? 'crownDark' : 'crown'
    return 'coat'
  }
  if (name === 'neck' || name === 'crest') {
    const s = neckS(p)
    const c = Math.floor((s - COLLAR.from) / COLLAR.band)
    if (s >= COLLAR.from && c < COLLAR_BANDS.length) return COLLAR_BANDS[c]!
    // the white throat patch, high on the neck's front under the jaw
    if (name === 'neck' && info.t > 0.74 + jit && Math.abs(info.a) < 1.0) return 'cream'
    return 'coat'
  }
  if (BODY_PARTS.has(name)) {
    // (the collar's rings run on where the neck's root blends into the withers and chest)
    const s = neckS(p)
    const side = dot(sub(p, NECK_PTS[0]!), [NECK_DIR[1], -NECK_DIR[0], 0])
    if (s >= COLLAR.from && s < COLLAR.from + COLLAR_BANDS.length * COLLAR.band && Math.abs(side) < LOOK.neck.r[0]! + 0.04) return COLLAR_BANDS[Math.floor((s - COLLAR.from) / COLLAR.band)]!
    // the rump patch, under the tail
    if (p[0] < RUMP_PATCH.x && ((p[1] - Y(RUMP_PATCH.cy)) / RUMP_PATCH.ry) ** 2 + (p[2] / RUMP_PATCH.rz) ** 2 < 1 + jit * 2) return 'cream'
    // the belly: the barrel's and the rump's underside, and the chest's behind the elbows
    if ((name === 'barrel' && Math.abs(info.a) > 2.35 + jit) || (name === 'rump' && Math.abs(info.a) > 2.5 + jit) || (name === 'chest' && p[0] < 0.3 && p[1] < Y(0.82) + jit * 0.5)) return 'cream'
    if (LOOK.fiesta && name !== 'withers' && p[0] > GIRTH.from - 0.3 && p[0] < GIRTH.from + GIRTH.regions.length * GIRTH.band - 0.3)
      return GIRTH.regions[Math.floor((p[0] - GIRTH.from + 0.3) / GIRTH.band)]!
    if (LOOK.spots) for (const s of SPOTS) if (dist3(...p, s) < SPOT_R) return 'cream'
    return 'coat'
  }
  return 'coat'
}

/** `bare` is the body's field without the antlers: only what stands off it is antler. */
function paint(parts: Part[], min: V3, dims: V3, bare: Field): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        let best = VOX * 5
        let part: Part | null = null
        for (const q of parts) {
          if (dist3(...p, q.bc) - q.br > best) continue
          if ((q.name === 'antlerL' || q.name === 'antlerR') && bare(...p) < ANTLER_OFF) continue
          const d = q.dist(...p)
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part) continue
        // (the air over an ear's hollow is the hollow's, whatever part is nearest)
        const ear = EARS.find((e) => dist3(...p, e.solid.bc) < e.solid.br + 0.02 && e.part.dist(...p) < 0.02 && inHollow(e, p))
        if (ear) {
          data[i + ni * (j + nj * k)] = REGIONS.indexOf('cream')
          continue
        }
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

// ── bones ───────────────────────────────────────────────────────────────────
/** the jaw's hinge (head-local): partway back along the jaw, a little above the slit, so the front of the mouth opens
 * and the corners stay near shut */
const JAW_HINGE: V3 = [0.26, -0.1, 0]
/** root · neck · head · ears · tail · upper legs (at the hips) · lower legs (at the knees / hocks) · jaw */
export const BONES = ['root', 'neck', 'head', 'earL', 'earR', 'tail', 'upFL', 'upFR', 'upBL', 'upBR', 'lowFL', 'lowFR', 'lowBL', 'lowBR', 'jaw'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 2, 0, 0, 0, 0, 0, 6, 7, 8, 9, 2]
export const NECK_BONE = 1
export const HEAD_BONE = 2
export const TAIL_BONE = 5
export const JAW_BONE = 14
const pivotsNow = (): V3[] => [
  [0, 0, 0],
  [0.5, Y(1.26), 0],
  hat([-0.16, -0.08, 0]),
  EARS[0].base,
  EARS[1].base,
  [TAIL.pts[0]![0] - 0.01, Y(TAIL.pts[0]![1]), 0],
  ...LEGS.map((k) => legPts(k)[0]!),
  ...LEGS.map((k) => legPts(k)[KNEE_I]!),
  hat(JAW_HINGE),
]

const GROUP_OF: Record<string, number> = {
  chest: 0,
  barrel: 0,
  rump: 0,
  withers: 0,
  neck: 1,
  crest: 1,
  cranium: 2,
  forehead: 2,
  cheek: 2,
  face: 2,
  muzzleEnd: 2,
  nose: 2,
  chin: 2,
  antlerL: 2,
  antlerR: 2,
  earL: 3,
  earR: 4,
  tail: 5,
  ...Object.fromEntries(LEGS.map((k, i) => [`leg${k}`, 6 + i] as const)),
}
const GROUPS = 10
const SKIN_TAU = 0.03
/** along the neck (neckS): the neck's share over the body's rises over `body`, the head's over the neck's over `head` */
const NECK_RAMP = { body: [-0.02, 0.2] as [number, number], head: [0.5, 0.68] as [number, number] }

function skinner(parts: Part[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const e = new Float64Array(GROUPS)
  const knees = LEGS.map((k) => legPts(k)[KNEE_I]![1])
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (dist3(...p, q.bc) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    // only the nearest leg counts (no webs between legs)
    let leg = 6
    for (let g = 7; g < 10; g++) if (d[g]! < d[leg]!) leg = g
    for (let g = 6; g < 10; g++) if (g !== leg) d[g] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    // the body/neck and the neck/head shares by how far along the neck, so the neck bends evenly along its length
    const s = neckS(p)
    const bn = e[0]! + e[1]!
    const a0 = smooth(NECK_RAMP.body[0], NECK_RAMP.body[1], s)
    e[0] = bn * (1 - a0)
    e[1] = bn * a0
    const hn = e[1]! + e[2]!
    const a1 = smooth(NECK_RAMP.head[0], NECK_RAMP.head[1], s)
    e[1] = hn * (1 - a1)
    e[2] = hn * a1
    w.fill(0)
    for (let g = 0; g < 6; g++) w[g] = e[g]! / sum
    for (let i = 0; i < 4; i++) {
      const lw = e[6 + i]! / sum
      const ky = knees[i]!
      const low = smooth(ky + 0.04, ky - 0.04, p[1])
      w[6 + i] = lw * (1 - low)
      w[10 + i] = lw * low
    }
    if (w[HEAD_BONE]! > 1e-4) {
      const j = jawShare(p)
      w[JAW_BONE] = w[HEAD_BONE]! * j
      w[HEAD_BONE] = w[HEAD_BONE]! * (1 - j)
    }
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
/** how deep the eye sits in its socket (× eye scale) */
const EYE_SINK = 0.034
/** the socket: a round crater round the eye (the vaca's seating: the rim just proud of its lip) */
const SOCKET = { out: -0.0045, r: 0.0588, k: 0.008 }
/** where the eyes sit: rays from inside the head (head-local) out to its sides, turned forward just enough that both
 * show head-on over the narrow face */
const EYE_FROM: V3 = [0.0, 0.03, 0]
const EYE_DIR: V3 = [0.32, 0.22, 0.9]
/**
 * The mouth, per side: [head-local x, angle below the side direction (rad), groove radius] from the corner forward
 * along the muzzle's lower sides, low under the nose: a small mouth.
 */
const MOUTH_CTRL: [number, number, number][] = [
  [0.41, -0.66, 0.0075],
  [0.425, -0.72, 0.0085],
  [0.445, -0.72, 0.009],
  [0.465, -0.66, 0.009],
  [0.485, -0.58, 0.0085],
  [0.5, -0.5, 0.008],
]
/** the front arc under the nose: [x of the centre the rays leave from, turn each way (rad), ray drop] */
const MOUTH_FRONT = { x: 0.47, th: 1.0, drop: -0.35, steps: 10, r: 0.008 }
const MOUTH_Y = -0.09
const MOUTH_STEPS = 72
/** the mouth details at this scale of the vaca's drawn numbers (world) */
const ML = 0.8
const MOUTH_LINE = { side: -0.0185 * ML, front: -0.019 * ML }
const LIP = 0.0105 * ML
const LOWER_LIP = { r: 0.0115 * ML, drop: 0.004 * ML }
const ROLL = { r: 0.0125 * ML, up: 0.0145 * ML, in: 0.0065 * ML, k: 0.007 * ML }
const LOW_ROLL = { r: 0.0135 * ML, over: 0.001 * ML, in: 0.0065 * ML, k: 0.008 * ML }
/** the slit's half-height at least (mesher cells) */
const SLIT_CELLS = 1.6
/** The mouth opens (the vaca's slit, in world units; x values head-local): see vaca.ts's SLIT. */
const SLIT = {
  h: Math.max(0.0105 * ML, SLIT_CELLS * MESH_H),
  corner: 0.75,
  grow: 0.32,
  hMax: 0.034 * ML,
  depth: 0.045,
  depthCorner: 0.35,
  deepen: 0.08,
  back: 0.41,
  round: 0.025,
  k: 0.012 * ML,
  taper: 0.06,
  bowl: 0.45,
  front: 0.22,
  frontZ: [0.02, 0.07] as [number, number],
  through: [0.015, 0.05] as [number, number],
}
SLIT.hMax = Math.max(SLIT.hMax, SLIT.h * 1.6)
ROLL.up = SLIT.h + (0.0145 - 0.0105) * ML
const SLIT_THROUGH = 1
/** the jaw's rest turn: slid up by the slit's whole gap, so the lips press shut */
const JAW_SHUT = 2 * SLIT.h
const JAW = {
  ramp: 0.004,
  rampBack: 0.06,
  fade: [0.24, 0.35] as [number, number],
  deep: { ramp: 0.014, from: 0.02, to: 0.036 },
}
/** The ink: the lips, the mouth's walls, the tongue, then the nose pad and the nostrils inside it. */
export const MOUTH_INK: Ink = [
  // the lips dark, as a deer's are (shut, the mouth is one dark line under the nose, not a pink smile)
  { below: 0.008, color: [0x4e, 0x38, 0x36] },
  { below: 0.0028, color: [0x3a, 0x1a, 0x22] },
  { below: -0.0045, color: [0x2a, 0x0e, 0x18] },
  { below: -0.02, color: [0x1c, 0x05, 0x0b] },
  { below: -0.06, color: [0xd8, 0x5a, 0x78] },
  // the nose pad: a charcoal black, and the nostrils darker inside it
  { below: -0.1, color: [0x2e, 0x26, 0x28] },
  { below: -0.14, color: [0x08, 0x05, 0x05] },
]
const PAD_INK = -0.12
const NOSTRIL_INK = -0.16
const WALL_INK_MIN = -0.045
const WALL_INK = { lip: 0.005, lipTo: [0.003, 0.006] as [number, number], rim: 0.001, dark: [0.35, 0.6] as [number, number] }
const POCKET_NORMAL = norm(hdir([1, -0.4, 0]))
const LIP_INK = { value: 0.005, bead: 0.003, lower: 0.018 }
const TONGUE_INK = -0.075
const TONGUE = { from: 0.016, drop: 0.009, back: 0.445, k: 0.011 }
/** The nostrils: commas on the nose's front corners, splayed outward: [direction from the nose's centre (head-local,
 * z per side), radii along / across / deep (world)] */
const NOSTRIL_AT: V3 = [0.7, 0.25, 0.62]
const NOSTRIL_HEAD: V3 = [0.014, 0.011, 0.014]
const NOSTRIL_TAIL: V3 = [0.02, 0.008, 0.011]
const NOSTRIL_SHADE = { dark: 0.5, depth: 0.01 }

/** Eyes, nostrils and mouth, placed on the plain body field `f`; `carve` cuts them in, `inkAt` and `shadeAt` colour them. */
function face(f: Field, eyeScale: number) {
  const S = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, hat(EYE_FROM), hdir([EYE_DIR[0], EYE_DIR[1], EYE_DIR[2] * side]))
    return { p: add(p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: norm([1, -0.2, 0]) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET.out) * S), r: SOCKET.r * S }))

  const up = hdir([0, 1, 0])
  const nostrils: Part[] = []
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, hat(NOSE.c), hdir(norm([NOSTRIL_AT[0], NOSTRIL_AT[1], NOSTRIL_AT[2] * side])))
    const along = norm(tangent(add(up, [0, 0, side], 0.8), n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.002), NOSTRIL_HEAD, 0, [along, across, n]))
    nostrils.push(ellipsoid('nostril', add(add(p, along, 0.018), n, 0.0015), NOSTRIL_TAIL, 0, [along, across, n]))
  }

  // the mouth: one narrow groove from one corner forward along the muzzle's lower side, round under the nose and back
  const ctrl = (k: number, t: number) => {
    const u = t * (MOUTH_CTRL.length - 1)
    const i = Math.min(MOUTH_CTRL.length - 2, Math.floor(u))
    return MOUTH_CTRL[i]![k]! + (MOUTH_CTRL[i + 1]![k]! - MOUTH_CTRL[i]![k]!) * (u - i)
  }
  const rough: { p: V3; r: number }[] = []
  const sideLine = (side: number) => {
    const out: { p: V3; r: number }[] = []
    for (let i = 0; i <= 12; i++) {
      const t = i / 12
      const ang = ctrl(1, t)
      const { p } = hitSurface(f, hat([ctrl(0, t), MOUTH_Y, 0]), hdir([0, Math.sin(ang), Math.cos(ang) * side]), 0.4)
      out.push({ p, r: ctrl(2, t) })
    }
    return out
  }
  rough.push(...sideLine(1))
  for (let i = 1; i < MOUTH_FRONT.steps; i++) {
    const th = MOUTH_FRONT.th * (1 - (2 * i) / MOUTH_FRONT.steps)
    const { p } = hitSurface(f, hat([MOUTH_FRONT.x, MOUTH_Y, 0]), hdir(norm([Math.cos(th), MOUTH_FRONT.drop, Math.sin(th)])), 0.4)
    rough.push({ p, r: MOUTH_FRONT.r })
  }
  rough.push(...sideLine(-1).reverse())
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
  const lineLocal = line.map(hlocal)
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
  const upper: V3[] = []
  const lower: V3[] = []
  const roll: V3[] = []
  const lowRoll: V3[] = []
  const normals = line.map((p) => gradient(f, ...p))
  line.forEach((p, i) => {
    const n = normals[i]!
    const r = radii[i]!
    const u = norm(tangent(up, n))
    const P = add(p, n, -r * 0.3)
    upper.push(add(add(P, u, r * 0.95), n, r * 0.25 - LIP * 0.3))
    roll.push(add(add(p, u, ROLL.up), n, -ROLL.in))
    lowRoll.push(add(add(p, u, -(SLIT.h + LOW_ROLL.r - LOW_ROLL.over)), n, -LOW_ROLL.in))
    lower.push(add(add(P, u, -(SLIT.h + LOWER_LIP.drop)), n, r * 0.25 - LIP * 0.3))
    line[i] = add(p, u, -r * 0.45)
  })
  const lips: Part[] = [tube('lip', upper, radii.map((r) => Math.max(LIP, r * 0.8)), 0), tube('lip', lower, radii.map(() => LOWER_LIP.r), 0)]
  const rollLip = tube('lip', roll, roll.map((_, i) => ROLL.r * (0.55 + 0.45 * Math.sin((Math.PI * i) / (roll.length - 1)))), 0)
  const lowRollLip = tube('lip', lowRoll, lowRoll.map((_, i) => LOW_ROLL.r * (0.5 + 0.5 * Math.sin((Math.PI * i) / (lowRoll.length - 1)))), 0)
  const lineTaper = (t: number) => {
    const mid = Math.abs(t - 0.5) * 2
    return MOUTH_LINE.side + (MOUTH_LINE.front - MOUTH_LINE.side) * (1 - smooth(0.12, 0.34, mid)) + 0.004 * smooth(0.94, 1, mid)
  }
  const mouthC: V3 = mul(line.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / line.length)
  const mouthR = Math.max(...line.map((q) => Math.hypot(...sub(q, mouthC)))) + 0.05
  const reachAt = (l: V3) => {
    const pocket =
      SLIT.depth *
      (SLIT.front + (1 - SLIT.front) * smooth(SLIT.frontZ[0], SLIT.frontZ[1], Math.abs(l[2]))) *
      (SLIT.depthCorner + (1 - SLIT.depthCorner) * smooth(SLIT.back, SLIT.back + SLIT.deepen, l[0]))
    const t = smooth(SLIT.back + SLIT.through[0], SLIT.back + SLIT.through[1], l[0])
    return pocket + (SLIT_THROUGH - pocket) * t
  }
  const inkReachAt = (l: V3) => Math.min(SLIT.depth, reachAt(l))
  /** the slit and its pocket: negative inside */
  const slit = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 1
    const l = hlocal(p)
    const depth = -f(...p)
    const h = Math.min(SLIT.hMax, SLIT.h * (SLIT.corner + (1 - SLIT.corner) * smooth(SLIT.back, SLIT.back + SLIT.taper, l[0])) + SLIT.grow * Math.max(0, depth))
    const off = Math.abs(l[1] - slitY(l[0], l[2])) * HEAD_K
    const dy = off - h
    const bowl = 1 - SLIT.bowl * Math.min(1, off / SLIT.hMax) ** 2
    const reach = bowl * reachAt(l)
    const back = SLIT.back + SLIT.round * (off / SLIT.hMax) ** 2
    return -smin(smin(-dy, reach - depth, SLIT.k), -(back - l[0]) * HEAD_K, SLIT.k)
  }
  const tongue = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 1
    const l = hlocal(p)
    const below = (slitY(l[0], l[2]) - l[1]) * HEAD_K
    const smax = (a: number, b: number) => -smin(-a, -b, TONGUE.k)
    return smax(smax(TONGUE.drop - below, TONGUE.from + f(...p)), (TONGUE.back - l[0]) * HEAD_K)
  }
  /** how much of the head's weight at p the jaw takes: all of it under the slit, none over it */
  const jawShare = (p: V3) => {
    const l = hlocal(p)
    const ramp = JAW.ramp + (JAW.rampBack - JAW.ramp) * (1 - smooth(SLIT.back - 0.03, SLIT.back + 0.02, l[0]))
    const upR = ramp + JAW.deep.ramp * smooth(JAW.deep.from, JAW.deep.to, -f(...p))
    return smooth(-upR, ramp, (slitY(l[0], l[2]) - l[1]) * HEAD_K) * smooth(JAW.fade[0], JAW.fade[1], l[0])
  }
  const lineDist = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 1
    let bd = Infinity
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i]!
      const ab = sub(line[i + 1]!, a)
      const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
      const o = sub(add(a, ab, k), p)
      bd = Math.min(bd, dot(o, o))
    }
    return Math.sqrt(bd)
  }
  const lineAt = (p: V3): [number, number, number, number] => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR || jawShare(p) > 0.5) return [0.1, 0, 0, 0]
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

  const near = (g: Part, p: V3, m: number) => dist3(...p, g.bc) - g.br < m
  const nearest = (list: Part[], p: V3, m: number) => {
    let d = 1
    for (const g of list) if (near(g, p, m)) d = Math.min(d, g.dist(...p))
    return d
  }

  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      const p: V3 = [x, y, z]
      let d = base(x, y, z)
      for (const s of sockets) d = -smin(-d, dist3(x, y, z, s.c) - s.r, SOCKET.k)
      if (Math.hypot(...sub(p, mouthC)) > mouthR + 0.05) {
        for (const o of nostrils) if (near(o, p, 0.02)) d = -smin(-d, o.dist(x, y, z), 0.005)
        return d
      }
      for (const l of lips) if (near(l, p, 0.04)) d = smin(d, l.dist(x, y, z), 0.012)
      d = -smin(-d, slit(p), 0.005)
      if (near(rollLip, p, 0.02)) d = smin(d, rollLip.dist(x, y, z), ROLL.k)
      if (near(lowRollLip, p, 0.02)) d = smin(d, lowRollLip.dist(x, y, z), LOW_ROLL.k)
      if (d > -0.01) d = smin(d, tongue(p), 0.005)
      for (const o of nostrils) if (near(o, p, 0.02)) d = -smin(-d, o.dist(x, y, z), 0.005)
      return d
    }
  /** the nose pad and its nostrils, the lips and the slit's walls */
  const inkAt = (p: V3) => {
    const depth = Math.max(0, -f(...p))
    // the pad: charcoal inside the nose's ellipsoid (a steep ramp: its edge crosses the mouth's bands in a hair)
    const padD = NOSE_PART.dist(...p) - PAD_GROW
    let nose = padD < 0.03 ? Math.min(1, Math.max(PAD_INK, PAD_INK + padD * 60)) : 1
    const o = nearest(nostrils, p, 0.02)
    if (o < 0.03) {
      const n0 = o + 0.004 - 1.5 * depth
      nose = Math.min(nose, PAD_INK + (NOSTRIL_INK - PAD_INK) * smooth(0.002, -0.002, n0))
    }
    if (slit(p) >= 0.008) {
      const low = near(lowRollLip, p, 0.02) ? lowRollLip.dist(...p) : 1
      const upD = near(rollLip, p, 0.02) ? rollLip.dist(...p) : 1
      const lowRim = lineDist(p) < LIP_INK.lower && jawShare(p) > 0.5
      return Math.min(low, upD) < LIP_INK.bead || lowRim ? Math.min(nose, LIP_INK.value) : nose
    }
    const low = near(lowRollLip, p, 0.02) ? lowRollLip.dist(...p) : 1
    const upD = near(rollLip, p, 0.02) ? rollLip.dist(...p) : 1
    const into = depth / inkReachAt(hlocal(p))
    let wall = Math.min(nose, WALL_INK.lip + (WALL_INK.rim - WALL_INK.lip) * smooth(WALL_INK.lipTo[0], WALL_INK.lipTo[1], depth))
    wall = wall + (WALL_INK_MIN - wall) * smooth(WALL_INK.dark[0], WALL_INK.dark[1], into)
    const lipD = Math.min(upD, low)
    wall = wall + (Math.max(wall, LIP_INK.value) - wall) * smooth(0.008, 0.0015, lipD)
    const l = hlocal(p)
    const below = (slitY(l[0], l[2]) - l[1]) * HEAD_K
    const onTongue = smooth(0.003, 0, tongue(p)) * smooth(0.9, 0.99, jawShare(p)) * smooth(0.003, 0.007, below)
    return Math.min(wall, WALL_INK_MIN + (TONGUE_INK - WALL_INK_MIN) * onTongue)
  }
  const shadeAt = (p: V3) => {
    if (nearest(nostrils, p, 0.02) > 0.008) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / NOSTRIL_SHADE.depth))
    return 1 - NOSTRIL_SHADE.dark * k * k * (3 - 2 * k)
  }
  const pocketAt = (p: V3) => {
    if (slit(p) >= 0.008) return 0
    const into = -f(...p) / inkReachAt(hlocal(p))
    return smooth(WALL_INK.dark[0] - 0.15, WALL_INK.dark[0], into) * smooth(-0.002, 0.004, tongue(p))
  }
  const nose = hitSurface(f, hat(NOSE.c), hdir([1, 0.1, 0])).p
  return { eyes, nose, mouth: line, carve, inkAt, lineAt, shadeAt, jawShare, pocketAt, mouthC }
}

// ── flaps ───────────────────────────────────────────────────────────────────
const tint = (rgb: Rgb, k: number): Rgb => [rgb[0] * k, rgb[1] * k, rgb[2] * k]
/** the share of sampled flaps kept, per bone (BONES order): a sparse fringe on the back, rump and upper legs, small
 * flat ones on the ear rims and the tail; none on the head, jaw or neck */
const FLAP_KEEP = [0.06, 0, 0, 0.12, 0.12, 0.35, 0.03, 0.03, 0.03, 0.03, 0, 0, 0, 0, 0]
/** a flap only where one bone holds this much of the skin (shared skin stretches under a rigid flap) */
const FLAP_DOMINANT = 0.95
const NO_FLAP: Region[] = ['hoof', 'nose', 'antler', 'burr', 'tipRosa', 'tipTurq', 'tipGold', ...BANDS]

function bodyFlaps(body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[]): Flap[][] {
  const toward = norm([-1, -0.35, 0])
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => dist3(...p, a.p) < a.r)) return null
      const r = regionAt(tiles, p)
      if (NO_FLAP.includes(r)) return null
      const w = weights(p)
      const b = dominant(w)
      if (w[b]! < FLAP_DOMINANT) return null
      // ears: only the rims; the tail: only its white edge
      if ((b === 3 || b === 4) && r !== 'earRim') return null
      if (b === TAIL_BONE && r !== 'cream') return null
      // the belly's cream: none
      if (b === 0 && r === 'cream') return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? PALETTE[r] : null
    },
    (p) => {
      const b = dominant(weights(p))
      if (b === 3 || b === 4) return EARS[b - 3]!.dir
      if (b === TAIL_BONE) return norm(sub(TAIL.pts[TAIL.pts.length - 1]!, TAIL.pts[0]!))
      return b >= 6 ? [0, -1, 0] : toward
    },
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    if (b === 0 && f.n[1] < -0.4) continue
    if (b === 0 && f.n[1] > 0.7) {
      if (hash(Math.round(f.p[0] * 991), Math.round(f.p[2] * 991), 3, 11) > 0.5) continue
      f.scale *= 0.55
      f.lift *= 0.3
    } else if (b === 3 || b === 4 || b === TAIL_BONE) {
      f.scale *= 0.6
      f.lift *= 0.4
    }
    out[b]!.push(f)
  }
  return out
}

/** The buck's paper ribbons: a short strand of cards tied round a tine (on these tines, this far up each, t 0 root … 1
 * tip), hanging down and a little out so it clears the beam below; and the flag's fringe. */
const RIBBON = { tines: [1, 3, 4], t: 0.32, cards: 2, step: 0.044, out: 0.45 }
const RIBBON_COLORS: Region[] = ['rosa', 'turquesa', 'marigold']

function paperCards(): Flap[][] {
  const out: Flap[][] = BONES.map(() => [])
  if (!LOOK.fiesta) return out
  const rand = seeded(31)
  ANTLERS.forEach((a, ai) => {
    const side = ai === 0 ? 1 : -1
    RIBBON.tines.forEach((ti, ri) => {
      const t = a.tines[ti]!
      // the tie: a point up the tine, on its outer face (turned half toward the front, so a strand reads head-on as
      // well as from the side); the first card's root sits just inside the tine's skin, so the strand grows out of it
      const u = RIBBON.t * 2
      const c = add(t.pts[0]!, sub(t.pts[1]!, t.pts[0]!), u)
      const r = t.r[0]! + (t.r[1]! - t.r[0]!) * u
      const outward = norm([0.6, 0, side])
      const dir = norm(add([0, -1, 0], outward, RIBBON.out))
      const color = PALETTE[RIBBON_COLORS[(ri + ai) % RIBBON_COLORS.length]!]
      for (let k = 0; k < RIBBON.cards; k++) {
        const p = add(add(c, outward, r * 0.85), dir, k * RIBBON.step)
        out[HEAD_BONE]!.push({ p, n: outward, dir, lift: 0, color: tint(color, 0.97 + rand() * 0.06), scale: 1 })
      }
    })
  })
  // the flag's fringe: cards round the tail's edge, pointing out from its centre line
  const n = TAIL.under
  const lat = norm(cross(TAIL.axis, [0, 0, 1]))
  const pts = TAIL.pts.map((p) => [p[0], Y(p[1]), p[2]] as V3)
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i]!
    const r = TAIL.r[i]!
    for (const s of [1, -1]) {
      const dir: V3 = [0, 0, s]
      for (const back of [0.35, 0.7]) {
        const q = add(add(p, [0, 0, s * r * 0.92], 1), sub(pts[i - 1]!, p), back)
        const color = PALETTE[BANDS[(i + (s > 0 ? 0 : 1) + (back > 0.5 ? 1 : 0)) % BANDS.length]!]
        out[TAIL_BONE]!.push({ p: q, n, dir: add(dir, lat, 0.1), lift: 0.1 + rand() * 0.15, color: tint(color, 0.95 + rand() * 0.1), scale: 0.9 })
      }
    }
  }
  // and its tip
  const tip = pts[pts.length - 1]!
  const along = norm(sub(tip, pts[pts.length - 2]!))
  for (let i = -2; i <= 2; i++)
    out[TAIL_BONE]!.push({ p: add(tip, [0, 0, i * 0.02]), n, dir: add(along, [0, 0, i * 0.3]), lift: 0.12, color: PALETTE[BANDS[(i + 3) % 3]!], scale: 0.9 })
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Venado {
  /** the whole body, skinned to BONES; `ink` (nose pad, nostrils, mouth), `inkLine` (the mouth), `shade` (ear cups,
   * nostrils) and `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  /** the eyes' scale (EyeStyle.scale) */
  eyeScale: number
  flaps: Flap[][]
  cards: Flap[][]
  /** each bone's pivot, rest pose (world) */
  pivots: V3[]
  /** the jaw bone's rest offset from the head bone (slid up by JAW_SHUT) */
  jawRest: V3
  /** how far the tail bone turns to flag the tail fully up (rad) */
  tailFlag: number
  /** the eat clip's grass: its centre x and height */
  grass: { x: number; h: number }
  /** the body's centre, for the bound's pitch */
  centre: V3
  mouth: V3[]
}

function bounds(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  min[1] = Math.max(min[1]!, -0.02)
  min[2] = Math.max(min[2]!, -0.5)
  max[2] = Math.min(max[2]!, 0.5)
  return { min, max }
}

/** the face's tiles prefer the forward plane (the face slopes ~30°, where up and forward tie) from the brow down to
 * the nose (head-local x FACE_SPAN) */
const FACE_BIAS = 0.7
const FACE_SPAN: [number, number, number, number] = [-0.2, -0.08, 0.56, 0.64]
const FACE_SIDE = 0.7
const BELLY_BIAS = 0.3
const EAR_BIAS = 0.4
const NECK_BIAS = 0.25

/** Sets the module's numbers for a deer (the builder is synchronous; the stage only reads what the build returns). */
function configure(v: VenadoSex) {
  LOOK = LOOKS[v]
  NECK_PTS = NECK_PTS0.map((p) => [p[0], Y(p[1]), p[2]] as V3)
  NECK_DIR = norm(sub(NECK_PTS[2]!, NECK_PTS[0]!))
  HEAD_K = LOOK.head
  FACE_F = LOOK.snout
  // the head's centre over the neck's end, further up and forward as it grows (so its back stays on the neck)
  const g = HEAD_K / 0.63
  HEAD_C = add(NECK_PTS[2]!, [0.14 * g, 0.15 * g, 0])
  // (the buck's nose pad wider, and a little taller)
  NOSE_PART = ellipsoid('nose', hat(NOSE.c), hr([NOSE.r[0], NOSE.r[1] * (1 + (LOOK.nose - 1) * 0.35), NOSE.r[2] * LOOK.nose]), NOSE.k, HEAD_AXES)
  EARS = [earPart(1), earPart(-1)]
  ANTLERS = LOOK.antlers ? [antlerPart(1), antlerPart(-1)] : []
  TAIL = TAILS[LOOK.tail]
  COLLAR_BANDS = LOOK.fiesta ? ['turquesa', 'rosa', 'marigold', 'rosa'] : ['turquesa', 'rosa', 'marigold']
  CUFFS = LOOK.fiesta ? ['rosa', 'turquesa', 'marigold'] : ['rosa', 'turquesa']
}

/** the doe's spots: rows along the back and flanks, laid on the plain field's surface */
function placeSpots(f: Field): V3[] {
  const out: V3[] = []
  const rows: { y: number; x0: number; x1: number; off: number }[] = [
    { y: 1.3, x0: -0.6, x1: 0.28, off: 0 },
    { y: 1.21, x0: -0.62, x1: 0.22, off: 0.5 },
    { y: 1.12, x0: -0.55, x1: 0.12, off: 0 },
  ]
  for (const side of [1, -1])
    for (const r of rows)
      for (let x = r.x0 + r.off * 0.105; x <= r.x1; x += 0.105) out.push(hitSurface(f, [x, Y(r.y), 0], [0, 0, side], 0.5).p)
  // and a row either side of the spine
  for (const side of [1, -1]) for (let x = -0.55; x <= 0.2; x += 0.1) out.push(hitSurface(f, [x, Y(1.15), 0.06 * side], [0, 1, 0.35 * side], 0.5).p)
  return out
}

/** Where the eat clip's tall grass stands: the mouth's front carried down by the graze's neck and nod (forward
 * kinematics on the pivots, as the skinned mesh moves), the tuft's top just inside it. */
function grassAt(mouth: V3[], pivots: V3[]) {
  const rot = (p: V3, c: V3, a: number): V3 => {
    const x = p[0] - c[0]
    const y = p[1] - c[1]
    return [c[0] + x * Math.cos(a) - y * Math.sin(a), c[1] + x * Math.sin(a) + y * Math.cos(a), p[2]]
  }
  const neck = pivots[NECK_BONE]!
  const head = rot(pivots[HEAD_BONE]!, neck, GRAZE.neck)
  const front = rot(rot(mouth[Math.floor(mouth.length / 2)]!, neck, GRAZE.neck), head, GRAZE.nod)
  // (the tuft's blades are mostly ~0.85 of its height: its tallest in the middle)
  return { x: front[0] + GRASS.ahead, h: (front[1] + GRASS.into) / 0.85 }
}

/** The simplified body with its mid and far levels (see paper/lods.ts). The mid level pins what buildVenado's `lock` did
 * (the ink features and the shaded nostrils), read back from the body's own attributes. */
function withLods(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const { ink, inkLine, shade } = geo.attributes as Record<string, THREE.BufferAttribute>
  const lock = new Uint8Array(geo.attributes.position!.count)
  for (let i = 0; i < lock.length; i++)
    lock[i] = ink!.getX(i) < INK_KEEP || Math.hypot(inkLine!.getX(i), inkLine!.getY(i), inkLine!.getZ(i)) < INK_KEEP || shade!.getX(i) < 0.999 ? 1 : 0
  return addLods(geo, LODS, lock)
}

/** `simplify`: null keeps the mesher's full grid (?mesh=full). */
export function buildVenado(sex: VenadoSex, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Venado {
  configure(sex)
  const eyeScale = LOOK.eye
  const core = bodyParts()
  const legs = LEGS.map(legPart)
  const tail = tailPart()
  const parts = [...core, ...legs, tail]
  const plain = deerField(core, legs, tail)
  const antlerless = deerField(
    core.filter((q) => q.name !== 'antlerL' && q.name !== 'antlerR'),
    legs,
    tail,
  )
  const { eyes, nose, mouth, carve, inkAt, lineAt, shadeAt, jawShare, pocketAt } = face(plain, eyeScale)
  EYE_RING = eyes.map((e) => ({ c: add(e.p, e.n, 0), r: 0.058 * eyeScale + LOOK.ring }))
  SPOTS = LOOK.spots ? placeSpots(plain) : []
  const f = carve(plain)
  const b = bounds(parts, 0.03)
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  const weights = skinner(parts, jawShare)
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const bias = new Float32Array(pos.count * 3)
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    ink[i] = inkAt(p)
    inkLine.set(lineAt(p), i * 4)
    let sh = shadeAt(p)
    for (const e of EARS) {
      if (dist3(...p, e.solid.bc) > e.solid.br) continue
      const k = Math.min(1, Math.max(0, -e.solid.dist(...p) / EAR_CUP_SHADE.depth))
      sh = Math.min(sh, 1 - EAR_CUP_SHADE.dark * k * k * (3 - 2 * k))
    }
    const locked = sh < 0.999
    shade[i] = sh
    const w = weights(p)
    const hx = hlocal(p)[0]
    const n: V3 = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]
    const upF = dot(n, HEAD_AXES[1])
    const faceB = FACE_BIAS * (w[HEAD_BONE]! + w[JAW_BONE]!) * smooth(FACE_SPAN[0], FACE_SPAN[1], hx) * (1 - smooth(FACE_SPAN[2], FACE_SPAN[3], hx)) * smooth(-0.35, 0.05, upF)
    bias[i * 3] = faceB
    for (const [k, e] of EARS.entries()) {
      if (dist3(...p, e.solid.bc) > e.solid.br) continue
      const along = smooth(0.1, 0.28, dot(sub(p, e.base), e.dir) / e.len)
      bias[i * 3] = bias[i * 3]! + along * EAR_BIAS * w[3 + k]! * smooth(-0.1, 0.3, dot(n, e.fv))
    }
    bias[i * 3 + 2] = FACE_SIDE * faceB + BELLY_BIAS * w[0]! * smooth(Y(0.95), Y(0.88), p[1]) + NECK_BIAS * w[1]!
    const pk = pocketAt(p)
    if (pk > 0) {
      const q = norm(add(mul(n, 1 - pk), POCKET_NORMAL, pk))
      nrm.setXYZ(i, q[0], q[1], q[2])
    }
    const line = inkLine.subarray(i * 4, i * 4 + 3)
    lock[i] = ink[i]! < INK_KEEP || Math.hypot(line[0]!, line[1]!, line[2]!) < INK_KEEP || locked ? 1 : 0
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  addSkin(body, weights)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(parts, b.min, dims, antlerless)
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), { p: nose, r: 0.1 }, ...mouth.map((p) => ({ p, r: 0.04 }))]
  const flaps = bodyFlaps(body, tiles, flapSettings, weights, avoid)
  const pivots = pivotsNow()
  return {
    body: simplify ? withLods(simplifyMesh(body, simplify, lock)) : body,
    tiles,
    eyes,
    eyeScale,
    flaps,
    cards: paperCards(),
    pivots,
    jawRest: add(sub(pivots[JAW_BONE]!, pivots[HEAD_BONE]!), hdir([0, 1, 0]), JAW_SHUT),
    tailFlag: LOOK.tail === 'half' ? 1.3 : 0.35,
    grass: grassAt(mouth, pivots),
    centre: [-0.05, Y(1.12), 0],
    mouth,
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface VenadoPose {
  /** whole-body bob (world) and breath (a tiny swell about the ground); the bound's lift off the ground and pitch
   * (rad, + = nose up) about the body's centre; roll (rad, + = toward the venado's left) */
  bob: number
  breath: number
  lift: number
  pitch: number
  roll: number
  /** neck raise and head nod (rad, + = up), head turn (+ = toward the venado's left) */
  neck: number
  nod: number
  headYaw: number
  /** per ear [left, right]: swing back (rad) and droop (rad, + = the tip down) */
  earBack: [number, number]
  earDroop: [number, number]
  /** tail: swing to the side, lift back (rad), and the flag (0 … 1: fully up, its white showing) */
  tailSwing: number
  tailLift: number
  flag: number
  /** per leg FL, FR, BL, BR: hip swing (+ = forward) and knee bend (+ = hoof back; a hind hock flexes with −) */
  hip: [number, number, number, number]
  knee: [number, number, number, number]
  /** the jaw: open (rad) and a sideways grind (rad) */
  jaw: number
  jawSide: number
}

export const FROZEN: VenadoPose = {
  bob: 0,
  breath: 1,
  lift: 0,
  pitch: 0,
  roll: 0,
  neck: 0,
  nod: 0,
  headYaw: 0,
  earBack: [0, 0],
  earDroop: [0, 0],
  tailSwing: 0,
  tailLift: 0,
  flag: 0,
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
  jaw: 0,
  jawSide: 0,
}

/** How much of each motion (1 = as designed, 0 = still) and the rate (× the clip's). */
export interface VenadoAmount {
  legs: number
  head: number
  ears: number
  tail: number
  bob: number
  rate: number
}
export const VENADO_AMOUNT: VenadoAmount = { legs: 1, head: 1, ears: 1, tail: 1, bob: 1, rate: 1 }

/** The blinks: every 3–4 s at uneven gaps with the odd double blink, over one BLINK_PERIOD (s, repeating); quick down,
 * a little slower up. */
const BLINKS = [0.9, 4.3, 7.6, 7.92, 11.4]
const BLINK_PERIOD = 14.2
const BLINK = { close: 0.07, hold: 0.04, open: 0.13 }
/** How shut the eyes are at time t (0 open, 1 shut), for every clip. */
export function blinkAt(t: number): number {
  const u = ((t % BLINK_PERIOD) + BLINK_PERIOD) % BLINK_PERIOD
  let shut = 0
  for (const b of BLINKS) {
    const d = u - b
    if (d < 0 || d > BLINK.close + BLINK.hold + BLINK.open) continue
    const k = d < BLINK.close ? d / BLINK.close : d < BLINK.close + BLINK.hold ? 1 : 1 - (d - BLINK.close - BLINK.hold) / BLINK.open
    shut = Math.max(shut, k * k * (3 - 2 * k))
  }
  return shut
}

/** one stride (s): light and quick */
const STRIDE = 1.1
/** a lateral-sequence walk (left hind, left fore, right hind, right fore): diagonal pairs a quarter apart */
const LEG_PHASE = [-Math.PI / 2, Math.PI / 2, 0, Math.PI]

/** The walk on the spot: high-stepping (the knees fold well up on the forward swing), the head bobbing with each step,
 * the ears swivelling, a slow breath. */
export function walkPose(t: number, headYaw = 0, a: VenadoAmount = VENADO_AMOUNT): VenadoPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const hip = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.34 : 0.3) * Math.sin(ph + o)) as VenadoPose['hip']
  // the fore knee folds high while the leg swings forward (a prancing step); the hind hock flexes the other way
  const knee = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 1.25 : -0.85) * Math.max(0, Math.cos(ph + o)) ** 1.5) as VenadoPose['knee']
  const slow = Math.sin(2 * Math.PI * 0.21 * t)
  return {
    ...FROZEN,
    bob: -a.bob * 0.012 * (1 - Math.cos(2 * ph)),
    breath: 1 + 0.008 * Math.sin((2 * Math.PI * t) / 3.4),
    roll: -a.bob * 0.018 * Math.sin(ph + Math.PI / 4),
    neck: a.head * (0.03 * Math.sin(2 * ph + 1.1)),
    nod: a.head * 0.1 * Math.sin(2 * ph + 0.3),
    headYaw: headYaw + a.head * 0.06 * Math.sin(ph),
    // the ears swivel, each on its own beat
    earBack: [a.ears * (0.12 * Math.sin(ph * 0.5 + 0.4) + 0.08 * slow), a.ears * (0.12 * Math.sin(ph * 0.5 + 2.1) - 0.08 * slow)],
    earDroop: [a.ears * 0.05 * Math.sin(2 * ph - 1.2), a.ears * 0.05 * Math.sin(2 * ph - 0.9)],
    tailSwing: a.tail * 0.12 * Math.sin(ph + 0.9),
    tailLift: a.tail * 0.04 * (1 + Math.sin(2 * ph)),
    hip,
    knee,
  }
}

/** a quick flick: up fast, a slower settle, once every `period` s at phase `at` */
const flick = (t: number, period: number, at: number) => {
  const x = ((t % period) / period - at) * period
  return x > 0 ? Math.exp(-x * 5) * Math.min(1, x * 18) : 0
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

/** one idle loop (s) */
const IDLE = 7.2
/**
 * Alert: head up, looking round in small quick turns, the ears turning independently, a tail flick that flashes the
 * white, and a stamp of the left fore hoof.
 */
export function idlePose(t: number, headYaw = 0, a: VenadoAmount = VENADO_AMOUNT): VenadoPose {
  const u = (t * a.rate) % IDLE
  const looks: [number, number][] = [
    [0, 0.04],
    [0.35, 0.08],
    [0.35, 0.02],
    [-0.3, 0.06],
    [-0.1, 0.1],
  ]
  const hold = IDLE / looks.length
  const i = Math.floor(u / hold)
  const k = Math.min(1, (u - i * hold) / 0.3)
  const ease = k * k * (3 - 2 * k)
  const from = looks[(i + looks.length - 1) % looks.length]!
  const to = looks[i % looks.length]!
  const look = [from[0] + (to[0] - from[0]) * ease, from[1] + (to[1] - from[1]) * ease]
  const breath = Math.sin((2 * Math.PI * t) / 3.4)
  // the ears on their own clocks: turning back and out, then forward
  const eL = Math.sin(2 * Math.PI * u / 2.4) * 0.5 + 0.5 * flick(u, IDLE, 0.3)
  const eR = Math.sin(2 * Math.PI * u / 3.1 + 1.7) * 0.5 + 0.5 * flick(u, IDLE, 0.62)
  // the tail flick (flashing the white), twice a loop
  const tf = Math.max(flick(u, IDLE, 0.18), flick(u, IDLE, 0.7))
  // the stamp: the left fore lifts, then strikes down
  const stamp = keyed(
    [
      [4.2, 0],
      [4.45, 1],
      [4.6, 1],
      [4.7, 0],
    ],
    u,
  )
  return {
    ...FROZEN,
    bob: a.bob * -0.004 * (1 - breath),
    breath: 1 + a.bob * 0.01 * breath,
    neck: a.head * (0.06 + 0.02 * breath + look[1]!),
    nod: a.head * (0.04 + 0.5 * look[1]!),
    headYaw: headYaw + a.head * look[0]!,
    earBack: [a.ears * 0.35 * eL, a.ears * 0.35 * eR],
    earDroop: [a.ears * -0.08 * eL, a.ears * -0.08 * eR],
    tailSwing: a.tail * 0.1 * Math.sin(2 * Math.PI * u * 3) * tf,
    tailLift: 0,
    flag: a.tail * 0.75 * tf,
    hip: [a.legs * 0.35 * stamp, 0, 0, 0],
    knee: [a.legs * 1.1 * stamp, 0, 0, 0],
  }
}

/** one graze (s): down, three nibbling bites, back up, chewing, a pause */
const EAT = 6.6
/** the grazing reach: the neck lowered and the head nodded back up against it, so the front of the mouth meets the
 * top of the tall grass (set from forward kinematics on the pivots; see GRASS) */
const GRAZE = { neck: -1.3, nod: 0.75, hipF: [0.06, -0.04] as [number, number] }
/** the grass tuft reaches this far into the lowered mouth, and stands this far ahead of the mouth's front (world) */
const GRASS = { into: 0.025, ahead: 0.015 }
const JAW_OPEN = { bite: 0.62, chew: 0.15 }

/**
 * Eating: the neck lowers and the head angles so the front of the mouth meets the tall grass (–0.9 s), three bites
 * (the jaw open wide, a snap shut, a small tug), the head comes back up (–3.4 s) and chews with a sideways grind.
 */
export function eatPose(t: number, headYaw = 0, a: VenadoAmount = VENADO_AMOUNT): VenadoPose {
  const u = (t * a.rate) % EAT
  const down = keyed(
    [
      [0, 0],
      [0.9, 1],
      [2.85, 1],
      [3.5, 0],
    ],
    u,
  )
  let bite = 0
  let tug = 0
  for (const at of [0.75, 1.4, 2.05]) {
    const x = u - at
    if (x < 0 || x > 0.65) continue
    bite = Math.max(bite, x < 0.28 ? smooth(0, 0.28, x) : 1 - smooth(0.28, 0.38, x))
    tug = Math.max(tug, smooth(0.33, 0.42, x) * (1 - smooth(0.42, 0.65, x)))
  }
  const chewOn = smooth(3.3, 3.6, u) * (1 - smooth(5.6, 5.9, u))
  const cp = 2 * Math.PI * 2 * (u - 3.3)
  const chewOpen = chewOn * (0.5 - 0.5 * Math.cos(cp))
  const grind = chewOn * Math.sin(cp - 0.8)
  const breath = Math.sin((2 * Math.PI * t) / 3.4)
  return {
    ...FROZEN,
    bob: a.bob * -0.004 * (1 - breath),
    breath: 1 + a.bob * 0.01 * breath,
    neck: a.head * (GRAZE.neck * down + 0.06 * tug),
    nod: a.head * (GRAZE.nod * down + 0.08 * tug + 0.04 * chewOn),
    headYaw: headYaw * (1 - down) + a.head * 0.05 * grind,
    earBack: [a.ears * (0.15 * down + 0.2 * tug), a.ears * (0.15 * down + 0.25 * tug)],
    earDroop: [a.ears * 0.15 * down, a.ears * 0.15 * down],
    tailSwing: a.tail * 0.15 * Math.sin(2 * Math.PI * 1.5 * u) * down,
    hip: [a.legs * GRAZE.hipF[0] * down, a.legs * GRAZE.hipF[1] * down, 0, 0],
    jaw: a.head * (JAW_OPEN.bite * bite + JAW_OPEN.chew * chewOpen),
    jawSide: a.head * 0.06 * grind,
  }
}

/** one bound (s): crouch, spring, all four legs tucked in the air, thrown down for the landing, and a moment standing */
const BOUND = 1.5
/**
 * The bound (a stott): a crouch, a spring straight up off all four hooves, the legs tucked tight under the body at
 * the top, thrown out again for the landing, and a short settle; the tail flagged up and white the whole time, the ears
 * back, the head held high.
 */
export function boundPose(t: number, headYaw = 0, a: VenadoAmount = VENADO_AMOUNT): VenadoPose {
  const u = (t * a.rate) % BOUND
  // height off the ground: a ballistic arc from 0.25 s to 0.95 s
  const air = u > 0.25 && u < 0.95 ? (u - 0.25) / 0.7 : -1
  const lift = air >= 0 ? 4 * air * (1 - air) * 0.42 : 0
  const crouch = keyed(
    [
      [0, 0],
      [0.18, 1],
      [0.27, 0],
      [0.95, 0],
      [1.03, 0.7],
      [1.25, 0],
    ],
    u,
  )
  // the tuck: the legs fold up under the body in the air, then are thrown out straight for the landing
  const tuck = air >= 0 ? smooth(0.0, 0.3, air) * (1 - smooth(0.62, 0.92, air)) : 0
  const throwOut = air >= 0 ? smooth(0.6, 0.85, air) * (1 - smooth(0.9, 1, air)) : 0
  const flag = keyed(
    [
      [0, 0.6],
      [0.2, 1],
      [1.2, 1],
      [1.5, 0.6],
    ],
    u,
  )
  return {
    ...FROZEN,
    bob: -a.bob * 0.07 * crouch,
    lift: a.legs * lift,
    pitch: a.legs * (0.1 * smooth(0.18, 0.4, u) * (1 - smooth(0.5, 0.95, u)) - 0.08 * smooth(0.7, 0.95, u) * (1 - smooth(0.95, 1.2, u))),
    breath: 1,
    neck: a.head * (0.12 - 0.1 * crouch),
    nod: a.head * (0.08 - 0.12 * crouch + 0.06 * tuck),
    headYaw,
    earBack: [a.ears * 0.5 * (0.4 + tuck), a.ears * 0.5 * (0.4 + tuck)],
    earDroop: [a.ears * -0.1, a.ears * -0.1],
    tailSwing: a.tail * 0.1 * Math.sin(2 * Math.PI * 4 * u),
    tailLift: 0,
    flag: a.tail * flag,
    // crouched, the knees flex a little; tucked, the fore legs fold back at the knee and forward at the shoulder, the
    // hind legs forward at the hip with the hock folded; thrown, the fore legs reach forward and the hind back
    hip: [
      a.legs * (0.55 * tuck + 0.2 * throwOut - 0.1 * crouch),
      a.legs * (0.55 * tuck + 0.2 * throwOut - 0.1 * crouch),
      a.legs * (0.5 * tuck - 0.25 * throwOut + 0.12 * crouch),
      a.legs * (0.5 * tuck - 0.25 * throwOut + 0.12 * crouch),
    ],
    knee: [a.legs * (1.9 * tuck + 0.3 * crouch), a.legs * (1.9 * tuck + 0.3 * crouch), a.legs * (-1.5 * tuck - 0.25 * crouch), a.legs * (-1.5 * tuck - 0.25 * crouch)],
  }
}

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: VenadoPose, model: Pick<Venado, 'jawRest' | 'tailFlag' | 'centre'>) {
  const [root, neck, head, earL, earR, tail] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  // pitched about the body's centre (so the bound rocks about its middle, not the ground under the nose)
  const [cx, cy] = model.centre
  const c = Math.cos(pose.pitch)
  const s = Math.sin(pose.pitch)
  root.position.set(cx - (cx * c - cy * s), cy - (cx * s + cy * c) + pose.bob + pose.lift, 0)
  root.rotation.set(pose.roll, 0, pose.pitch)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  neck.rotation.set(0, 0, pose.neck)
  head.rotation.set(0, -pose.headYaw, pose.nod, 'YZX')
  // the ears stand out sideways: about y swings one forward or back, about x tips it up or down
  earL.rotation.set(pose.earDroop[0], -pose.earBack[0], 0)
  earR.rotation.set(-pose.earDroop[1], pose.earBack[1], 0)
  // − about z lifts the tail back and up (the flag: fully up by tailFlag)
  tail.rotation.set(pose.tailSwing, 0, -(pose.tailLift + pose.flag * model.tailFlag))
  for (let i = 0; i < 4; i++) {
    bones[6 + i]!.rotation.set(0, 0, pose.hip[i]!)
    bones[10 + i]!.rotation.set(0, 0, -pose.knee[i]!)
  }
  bones[JAW_BONE]!.position.set(...model.jawRest)
  bones[JAW_BONE]!.rotation.set(0, pose.jawSide, -pose.jaw, 'YZX')
}
