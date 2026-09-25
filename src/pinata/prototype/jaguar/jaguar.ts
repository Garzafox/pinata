// PROTOTYPE — el jaguar, a powerful low-slung piñata jaguar with a snarl, built procedurally once, standing, then posed
// by bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a long barrel carried a little higher at the shoulders, a
//             moderate chest running back into a belly that tucks up toward the hind legs, shoulder and haunch masses
//             of about the same bulk round a slightly narrower waist, a thick muscular neck, a broad head about 30% of
//             the body's length (a low domed skull, flared cheek ruffs, a heavy brow ridge over each eye slanting down
//             to a short broad nose bridge, a short square muzzle of two tall whisker pads under the nose, the lower
//             jaw with a strong chin, a domed nose), small round cupped ears set wide, four sturdy legs (the front ones
//             long and thick under the lifted shoulders, set inboard of them, with an elbow and a wrist; the hind ones
//             with a stifle and an angled hock) ending in big round paws (flat soles, three toe lobes) and a long thick
//             tail curving up and back in a gentle S,
//             all blended with smooth-min. Eye sockets, the snarling mouth (a cavity cut between the upper lip, drawn
//             up and back over the fangs, and the lower jaw, with a tongue on its floor and the throat's back wall), the
//             philtrum, whisker-dot pits, the pocket under the nose piece and the pocket under the collar are carved
//             into it; the brows are added over the sockets so they overhang the eyes. Ink (tileMaterial's `ink` and
//             `line`) draws the dark lip line round the mouth, its rose walls and tongue, the philtrum, the tear marks
//             and the whisker dots.
//             Jaguar space: +x forward (muzzle), +y up (the ground is y = 0), +z the jaguar's left.
//   nose    — a separately meshed domed nose pad (a rounded triangle, dusty rose, nostrils sculpted into it), riding the
//             head; the body is cut back under it, as the fox's nose.
//   teeth   — the four fangs (two upper, two lower), one separately meshed cream-white piece rooted in the cavity's
//             roof and floor, riding the head.
//   collar  — the one festive accent, a ring of three stepped bands round the base of the neck: its own paper piece
//             in its own frame, so its tile rows run round the ring (the body's rows run along the model's axes, and a
//             slanted band across them steps like a staircase); skinned to the same bones, the body cut back under it.
//   regions — a 3D grid of band regions painted per part: golden orange coat, cream muzzle, chin, throat, belly, inner
//             legs and paw fronts, and the signature rosettes (broken rings of small dark spots round a deeper orange
//             disc) over the flanks, shoulders and haunches, solid oval spots of mixed sizes on the flanks, back, legs
//             and the back of the head, small spots scattered toward the tail's dark tip, dark ear backs with a cream
//             spot, cream-pink ear cups. Marks are laid on the tiles' rows (see Mark), so at tile size they read as
//             ovals; spots, never stripes or bars.
//             ../paper/tileMaterial.ts lays paper tiles over it, one region per tile, so every edge steps like cut
//             paper.
//   skin    — body vertices are weighted to 17 bones (root, neck, head, both ears, a chain of four tail bones, and an
//             upper and a lower bone per leg) by how near they are to each group of parts; only the nearest leg counts.
//   flaps   — a sparse paper fringe at the silhouette only (../paper/flaps.ts outline mode): along the back line and
//             the cheek ruffs (the two mirrored).
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps, seeded } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (the jaguar is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** cells this near the surface take the region at their projection onto it (see paint) */
const LIFT_BAND = 0.035
/** Region grid cell: half a tile row, its cells centred on multiples of it (see paint), so every tile's centre — on
 * a row's middle — samples the cell centred exactly there, and a mark's rows come out as drawn (symmetric) */
export const VOX = TILE_H / 2
/** Mesher cell size. */
const MESH_H = 0.0105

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
/** smooth max: the intersection of two fields, its crease rounded over k */
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)
const lerpTable = (tab: [number, number][], t: number) => {
  for (let i = 1; i < tab.length; i++) {
    const [t1, v1] = tab[i]!
    const [t0, v0] = tab[i - 1]!
    if (t <= t1) return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0)
  }
  return tab[tab.length - 1]![1]
}

// ── shape ───────────────────────────────────────────────────────────────────
/** the barrel: shoulders → waist → rump, the front carried a little higher than the back (the withers the highest
 * point, the back line level behind them); a moderate chest under its front, between the front legs (never hanging
 * below their elbows), and strong shoulder and haunch masses of about the same bulk at both ends */
const TORSO_PTS: V3[] = [
  [0.28, 0.63, 0],
  [-0.1, 0.628, 0],
  [-0.38, 0.625, 0],
]
const TORSO_R = [0.222, 0.182, 0.19]
/** the chest and belly: one tapering tube under the barrel from between the front legs back to the waist, so the
 * underline runs in one smooth line from the deep chest and tucks up toward the hind legs (no lump behind the elbows) */
const BELLY_PTS: V3[] = [
  [0.19, 0.51, 0],
  [-0.16, 0.575, 0],
]
const BELLY_R = [0.168, 0.118]
/** the thick muscular neck, rising forward from the withers into the back of the head */
const NECK_PTS: V3[] = [
  [0.4, 0.68, 0],
  [0.665, 0.885, 0],
]
const NECK_R = [0.18, 0.16]
/** the breast: the front of the chest, forward of the front legs and up under the neck, no deeper than the barrel */
const BREAST_C: V3 = [0.51, 0.65, 0]
const BREAST_R: V3 = [0.13, 0.155, 0.13]

/** The head's frame: its centre (the cranium) and pitch (+ = muzzle up). */
export const HEAD_C: V3 = [0.835, 0.94, 0]
const HEAD_PITCH = -0.1
/** the whole head is drawn this much bigger than its head-local numbers (a toy's head, but not a kitten's) */
const HEAD_K = 0.86
const HC = Math.cos(HEAD_PITCH)
const HS = Math.sin(HEAD_PITCH)
/** head-local (x forward along the muzzle, y up, z left) → jaguar space */
const hdir = (l: V3): V3 => [l[0] * HC - l[1] * HS, l[0] * HS + l[1] * HC, l[2]]
const hat = (l: V3): V3 => add(HEAD_C, hdir(l), HEAD_K)
const hr = (r: V3): V3 => mul(r, HEAD_K)
/** jaguar space → head-local */
const hlocal = (p: V3): V3 => {
  const q = mul(sub(p, HEAD_C), 1 / HEAD_K)
  return [q[0] * HC + q[1] * HS, -q[0] * HS + q[1] * HC, q[2]]
}
const HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
/** the skull: broad and fairly low (a big cat's, not a kitten's dome), one round dome from the forehead over the
 * crown into the sides (a flat top cut into it left a brim across the forehead) */
const CRANIUM_R: V3 = [0.215, 0.172, 0.21]
/** the whisker pads (head-local centre, z per side, and radii): broad, tall and square in front, a big cat's blunt
 * upper lip hanging below the nose (their fronts flush with the nose pad, so the muzzle ends in a near-vertical plane,
 * not a wedge) */
const PAD_C: V3 = [0.252, -0.088, 0.064]
const PAD_R: V3 = [0.074, 0.08, 0.086]
/** the lower jaw, open only a little (the snarl is the upper lip drawn up off the fangs), and the strong square chin at
 * its front, set back behind the upper lip (a jaw hanging forward read as a yawn) */
const JAW_C: V3 = [0.12, -0.165, 0]
const JAW_R: V3 = [0.16, 0.056, 0.118]
const CHIN_C: V3 = [0.215, -0.2, 0]
const CHIN_R: V3 = [0.07, 0.048, 0.074]
/** the jaw's lower edge: a firm ridge per side from the jaw's angle to the chin (head-local, z per side), so in
 * profile the lower jaw has a line under it instead of one soft bulb */
const MANDIBLE = { pts: [[-0.04, -0.19, 0.11], [0.11, -0.21, 0.085], [0.215, -0.218, 0.04]] as V3[], r: [0.034, 0.03, 0.028], blend: 0.03 }
/** the cheek ruffs: the jowl, and the ruff flaring out and back behind the jaw's corners (head-local centre, z per
 * side, radii), so head-on the head is widest low and angular rather than a round ball */
const JOWL = { c: [-0.04, -0.08, 0.135] as V3, r: [0.14, 0.12, 0.1] as V3 }
const RUFF = { c: [-0.105, -0.13, 0.188] as V3, r: [0.085, 0.08, 0.062] as V3, blend: 0.05 }
/** the nose dome, on top of the muzzle's tip between the pads' tops */
const NOSE_DOME_C: V3 = [0.238, -0.012, 0]
const NOSE_DOME_R: V3 = [0.05, 0.042, 0.07]
/** the heavy brow: a ridge over each eye from the temple down to the top of the nose bridge (head-local, z per
 * side: outer end, middle, inner end, and their radii), so it slants down toward the nose in a frown and juts out
 * over the eye (it is added after the eye sockets are carved, see BROW_OVER, so the socket doesn't cut it away) */
const BROW = {
  pts: [
    [0.13, 0.11, 0.195],
    [0.215, 0.068, 0.115],
    [0.262, 0.045, 0.035],
  ] as V3[],
  r: [0.028, 0.036, 0.026],
  blend: 0.04,
}
/** the brow ridge's middle line head-on (head-local |z| → y), for the shadow under it */
const BROW_LINE: [number, number][] = [...BROW.pts].reverse().map((p) => [p[2], p[1]])
/** the shadow under the brows: how dark, how far down under the ridge's middle line it reaches (head-local), and
 * over what head-local x it fades in (the front of the face only) */
const BROW_SHADE = { dark: 0.42, reach: 0.06, x: [0.08, 0.14] as [number, number] }
/** the brow's overhang is blended over the carved socket this softly */
const BROW_OVER = 0.03
/** the forehead: a low dome between the brows and the ears, rising above the nose bridge (so there is a stop where the
 * bridge meets it, as in a big cat) */
const FOREHEAD_C: V3 = [0.075, 0.105, 0]
const FOREHEAD_R: V3 = [0.12, 0.065, 0.12]
/** the short, broad, nearly level nose bridge, from the stop down to the nose */
const BRIDGE = { from: [0.17, 0.035, 0] as V3, to: [0.258, 0.03, 0] as V3, r: [0.058, 0.054] as [number, number], blend: 0.04 }

/** the face plate: the broad front of the face round the eyes (head-local centre and radii), flatter than the cranium
 * so the eyes on it look forward */
const FACE_C: V3 = [0.06, 0.02, 0]
const FACE_R: V3 = [0.15, 0.09, 0.22]
/** blended wide, so the face runs into the cranium as one dome with no crease along its top */
const FACE_BLEND = 0.12

/**
 * The snarl: the mouth cut open between the upper lip (the pads' lower edge) and the dropped lower jaw, as a cavity
 * carved into the head (head-local ellipsoids: its middle, and a lobe at each side, higher, where the upper lip is
 * drawn up off the fangs, and a slit back along each side, the gape). Its walls are inked dark rose (MOUTH_INK).
 */
const MOUTH_CUT: { c: V3; r: V3; side?: boolean }[] = [
  // the middle, deepest at the front (the lower jaw dropped), so head-on the opening is taller between the fangs than
  // at its corners
  { c: [0.28, -0.152, 0], r: [0.1, 0.032, 0.07] },
  // the snarl's lift: the upper lip drawn up highest right over each upper fang (head-on an 'M', not a grin's 'D')…
  { c: [0.275, -0.112, 0.05], r: [0.07, 0.046, 0.036], side: true },
  // …peeling up and back behind it, so in profile the lip's line arcs up behind the fang
  { c: [0.225, -0.116, 0.098], r: [0.062, 0.038, 0.042], side: true },
  // the corners: a slit back along each side, a little lower than the middle (drawn back and down, never up)
  { c: [0.19, -0.158, 0.085], r: [0.1, 0.02, 0.042], side: true },
]
const MOUTH_BLEND = 0.03
/** the tongue, lying on the cavity's floor between the lower fangs (head-local centre and radii), inked a lighter rose */
const TONGUE_C: V3 = [0.215, -0.186, 0]
const TONGUE_R: V3 = [0.08, 0.02, 0.04]
/** the four fangs (head-local, z per side): where along the cavity's roof (upper) or floor (lower) each roots, how
 * long it is and its root radius (world units); they curve a little inward and back toward the tip */
const FANGS: { at: [number, number]; upper: boolean; len: number; r: number }[] = [
  { at: [0.29, 0.056], upper: true, len: 0.09, r: 0.023 },
  // (the lower ones about 60% of the uppers' showing length: longer, they read as tusks)
  { at: [0.27, 0.03], upper: false, len: 0.034, r: 0.014 },
]

/** leg keys, and each leg's hip → knee (elbow, hock) → ankle (left legs at +z) */
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const LEG_Z = 0.185
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
/** the front legs long under the lifted shoulders, set a little inboard of the shoulders' outer bulge: the upper arm
 * back to an elbow standing a touch out and back at the chest's floor, the forearm forward down to a narrower wrist,
 * then the short pastern to the paw (a cat's leg with joints, not a toy's straight post); the hind legs from the
 * haunches forward to the stifle, back down to an angled hock, then nearly straight down to the paw. The last point
 * is the ankle, over the paw. */
const legPts = (k: LegKey): V3[] => {
  const z = LEG_Z * legSide(k)
  return k[0] === 'F'
    ? [
        [0.325, 0.6, z * 0.88],
        [0.25, 0.37, z * 0.98],
        [0.34, 0.16, z * 0.86],
        [0.35, 0.095, z * 0.89],
      ]
    : [
        [-0.4, 0.57, z * 0.76],
        [-0.34, 0.4, z * 0.82],
        [-0.5, 0.215, z * 0.86],
        [-0.45, 0.095, z * 0.88],
      ]
}
/** which of legPts is the knee (where the leg's upper and lower bones meet): the elbow in front, the hock behind */
const kneeIdx = (k: LegKey) => (k[0] === 'F' ? 1 : 2)
const kneeY = (k: LegKey) => legPts(k)[kneeIdx(k)]![1]
/** the ankle (the paw sits under it) */
const ankle = (k: LegKey) => legPts(k)[3]!
/** a sturdy taper from the thigh to the ankle: the front legs thick all the way down (they carry the chest), a little
 * narrower at the wrist; the hind legs thicker at the thigh and stifle, lean at the hock */
const legR = (k: LegKey) => (k[0] === 'B' ? [0.13, 0.105, 0.072, 0.078] : [0.112, 0.1, 0.078, 0.084])
/** the z of a leg's axis at height y (its inner side is measured from there: the legs' joints step in and out) */
const legAxisZ = (k: LegKey, y: number) => {
  const pts = legPts(k)
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1]!, pts[i]!]
    if (y >= b[1]) return a[2] + ((b[2] - a[2]) * (a[1] - y)) / (a[1] - b[1] || 1)
  }
  return pts[pts.length - 1]![2]
}
/** a point along a leg's polyline, t 0 (hip) … 1 (ankle), evenly by segment */
const legAt = (k: LegKey, t: number): V3 => {
  const pts = legPts(k)
  const g = Math.min(pts.length - 1.001, Math.max(0, t * (pts.length - 1)))
  const i = Math.floor(g)
  return add(mul(pts[i]!, 1 - (g - i)), pts[i + 1]!, g - i)
}
/** the paw: a big soft dome a little forward of the ankle, its sole cut flat on the ground; below `top` is paw. The
 * ankle is thick and the blend wide, so the paw swells out of the leg rather than hanging off it like a bulb. */
const PAW = { fwd: 0.025, y: 0.06, r: [0.088, 0.07, 0.09] as V3, top: 0.125, blend: 0.065 }
/** three soft toe lobes along the paw's front edge, standing a little out of the paw's dome so its front is scalloped
 * in profile too: how far forward of the paw's centre, their height, spacing (z), radius and blend (gentle bumps,
 * not beads) */
const TOES = { fwd: 0.08, y: 0.046, dz: 0.05, r: 0.038, back: 0.022, blend: 0.014 }
/** legs are unioned with each other this softly (enough to close slivers, far too little to grow a web between
 * them), and only then blended onto the body with their own fillet */
const LEG_UNION_K = 0.008
const LEG_BLEND = 0.07

/** the ears: short round tubes, fullest low, with a soft round tip */
const EAR_LEN = 0.1
const EAR_R: [number, number][] = [
  [0, 0.054],
  [0.3, 0.06],
  [0.6, 0.055],
  [0.85, 0.04],
  [1, 0.023],
]
/** front-to-back thickness as a fraction of the width: only a little flattened */
const EAR_FLAT = 0.72
/** how softly the ear blends into the skull */
const EAR_BLEND = 0.07
/** the cupped front (see the burro): a narrower tube just in front of the face, sunk in (fractions of the ear's radius) */
const EAR_CUP = { r: 0.62, depth: 0.6 }
const EAR_CUP_SHADE = { dark: 0.45, depth: 0.03 }
/** how far the cupped face turns outward from straight ahead (rad) */
const EAR_FACE = 0.35
/** the cup's depth along the ear (0 root … 1 tip): none at the root and the tip */
const earCupEnv = (u: number) => smooth(0.05, 0.35, u) * (1 - smooth(0.75, 0.97, u))

/** the tail: long and thick, a gentle S — out of the top of the rump going back and a little down, then curving up,
 * the tip turning back again. These are the control points of a Catmull-Rom curve, sampled densely (TAIL_PTS) so the
 * tube bends smoothly: a few long straight cones kink where they meet. */
const TAIL_CTRL: V3[] = [
  [-0.54, 0.71, 0],
  [-0.72, 0.73, 0],
  [-0.92, 0.65, 0],
  [-1.08, 0.66, 0],
  [-1.18, 0.78, 0],
  [-1.21, 0.94, 0],
  [-1.16, 1.06, 0],
]
/** the tail's radius along its length (0 root … 1 tip): thick, tapering gently, and narrowing at the end into a round
 * tip (a round cone's end is a sphere) */
const TAIL_PROFILE: [number, number][] = [
  [0, 0.088],
  [0.15, 0.077],
  [0.5, 0.068],
  [0.8, 0.06],
  [0.93, 0.051],
  [1, 0.038],
]
const TAIL_SAMPLES = 24
export const TAIL_PTS: V3[] = (() => {
  const c = TAIL_CTRL
  const at = (i: number) => c[Math.min(c.length - 1, Math.max(0, i))]!
  const out: V3[] = []
  for (let s = 0; s <= TAIL_SAMPLES; s++) {
    const g = (s / TAIL_SAMPLES) * (c.length - 1)
    const i = Math.min(c.length - 2, Math.floor(g))
    const u = g - i
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    // uniform Catmull-Rom (end tangents from the neighbouring point)
    const w0 = -0.5 * u ** 3 + u * u - 0.5 * u
    const w1 = 1.5 * u ** 3 - 2.5 * u * u + 1
    const w2 = -1.5 * u ** 3 + 2 * u * u + 0.5 * u
    const w3 = 0.5 * u ** 3 - 0.5 * u * u
    out.push([0, 1, 2].map((a) => p0[a]! * w0 + p1[a]! * w1 + p2[a]! * w2 + p3[a]! * w3) as V3)
  }
  return out
})()
/** the tail's arc length (0 … 1) at each of TAIL_PTS */
const TAIL_U = (() => {
  const cum = [0]
  for (let i = 1; i < TAIL_PTS.length; i++) cum.push(cum[i - 1]! + len(sub(TAIL_PTS[i]!, TAIL_PTS[i - 1]!)))
  return cum.map((c) => c / cum[cum.length - 1]!)
})()
const TAIL_R = TAIL_U.map((u) => lerpTable(TAIL_PROFILE, u))
/** the tail bones' pivots: which of TAIL_PTS each of the chain's four bones starts at */
const TAIL_JOINTS = [0, 7, 13, 18]

/** bone pivots */
export const NECK_PIVOT: V3 = [0.42, 0.75, 0]
export const POLL: V3 = [0.69, 0.925, 0]

interface Ear {
  part: Part
  /** the ear before its cup is carved, and the cup itself */
  solid: Part
  cup: Part
  base: V3
  /** its first direction (up the ear) */
  dir: V3
}

/** One round cat ear: a short round cone chain, flattened front to back, its face cupped. */
function earPart(side: 1 | -1): Ear {
  // on the top corners of the broad skull, well apart
  const base = hat([-0.07, 0.15, 0.18 * side])
  const d = norm([-0.15, 1, 0.62 * side])
  // the cupped face looks forward and a little outward
  const fv = norm(tangent(norm([Math.cos(EAR_FACE), 0, Math.sin(EAR_FACE) * side]), d))
  const n = 8
  const pts: V3[] = []
  const radii: number[] = []
  for (let s = 0; s <= n; s++) {
    const u = s / n
    // the tip leans back a touch
    pts.push(add(add(base, d, EAR_LEN * u), fv, -0.012 * u * u))
    radii.push(lerpTable(EAR_R, u))
  }
  // blended wide into the skull, so the ear grows out of it with no ring where they meet
  const solid = squashed(tube(side === 1 ? 'earL' : 'earR', pts, radii, EAR_BLEND, fv), base, fv, EAR_FLAT)
  const cupR = radii.map((R) => R * EAR_CUP.r)
  const cupPts = pts.map((p, s): V3 => add(p, fv, radii[s]! * EAR_FLAT + cupR[s]! - radii[s]! * EAR_CUP.depth * earCupEnv(s / n)))
  const cup = tube('cup', cupPts, cupR, 0)
  return { part: { ...solid, dist: (x, y, z) => -smin(-solid.dist(x, y, z), cup.dist(x, y, z), 0.012) }, solid, cup, base, dir: d }
}

export const EARS = [earPart(1), earPart(-1)] as const

/** A leg: the tapered tube with its paw blended on (one part, so the union between legs stays tiny). */
function legPart(k: LegKey): Part {
  const pts = legPts(k)
  const leg = tube(`leg${k}`, pts, legR(k), LEG_BLEND)
  const [x, , z] = pts[pts.length - 1]!
  const paw = ellipsoid('paw', [x + PAW.fwd, PAW.y, z], PAW.r, 0)
  // (the outer toes set back a little behind the middle one, so the front steps in profile)
  const toes = [-1, 0, 1].map((i) => ellipsoid('toe', [x + PAW.fwd + TOES.fwd - Math.abs(i) * TOES.back, TOES.y, z + i * TOES.dz], [TOES.r, TOES.r * 0.9, TOES.r * 0.95], 0))
  const pawDist = (px: number, py: number, pz: number) => {
    let d = paw.dist(px, py, pz)
    for (const t of toes) d = smin(d, t.dist(px, py, pz), TOES.blend)
    return d
  }
  // the bounding sphere takes in the whole leg, hip to sole (one too small cut the leg off abruptly where the field's
  // culling skipped it, and the mesh folded there: a seam along the flank at that height)
  const bc: V3 = [(pts[0]![0] + x) / 2, 0.33, z]
  const br = Math.max(...pts.map((q, i) => len(sub(q, bc)) + legR(k)[i]!), len(sub([x + PAW.fwd, PAW.y, z], bc)) + PAW.r[0] + TOES.fwd) + 0.01
  return {
    ...leg,
    bc,
    br,
    // the paw swells out of the ankle, its sole cut flat on the ground with a rounded edge
    dist: (px, py, pz) => smax(smin(leg.dist(px, py, pz), pawDist(px, py, pz), PAW.blend), -py, 0.014),
  }
}

export function bodyParts(): Part[] {
  const parts: Part[] = []
  parts.push(tube('torso', TORSO_PTS, TORSO_R, 0))
  // the deep chest between the front legs (its floor at the elbows) running back into the belly, and the breast
  // forward of the legs, up under the neck
  parts.push(tube('chest', BELLY_PTS, BELLY_R, 0.1))
  parts.push(ellipsoid('breast', BREAST_C, BREAST_R, 0.1))
  // the flanks fill out the waist's sides a little (the waist stays narrower than the shoulders and haunches)
  parts.push(ellipsoid('flank', [-0.08, 0.6, 0], [0.34, 0.16, 0.22], 0.1))
  for (const side of [1, -1]) {
    // shoulder blades standing up at the withers (the back line's high point), broad enough that the body isn't
    // narrower than the head head-on, and strong round haunches of about the same mass at the back
    // (blended wide, so head-on their tops slope into the neck instead of standing up as square shoulder pads)
    // (wider than the legs under them and than the cheeks, so head-on the body isn't a box with the legs down its
    // sides, and the elbows show under the shoulders' bulge)
    parts.push(ellipsoid('shoulder', [0.29, 0.67, 0.158 * side], [0.17, 0.19, 0.15], 0.12))
    // the shoulder blades: a long, low ridge under the skin at the withers, sloping back into the back line (the front
    // lifted), blended wide so it has no notch behind it (a round dome read as a ball stuck on the back)
    parts.push(ellipsoid('blade', [0.2, 0.785, 0.09 * side], [0.21, 0.075, 0.08], 0.13))
    // (a little narrower than the shoulders: head-on the hips don't show round the forelegs as a box)
    parts.push(ellipsoid('haunch', [-0.42, 0.6, 0.1 * side], [0.22, 0.225, 0.15], 0.08))
  }
  parts.push(tube('neck', NECK_PTS, NECK_R, 0.12))
  // the broad, low cranium, blended wide into the neck
  parts.push(ellipsoid('cranium', HEAD_C, hr(CRANIUM_R), 0.13, HEAD_AXES))
  // the cheek ruffs make the lower head wide, flaring back behind the jaw
  for (const side of [1, -1]) {
    parts.push(ellipsoid('cheek', hat([JOWL.c[0], JOWL.c[1], JOWL.c[2] * side]), hr(JOWL.r), 0.1, HEAD_AXES))
    parts.push(ellipsoid('cheek', hat([RUFF.c[0], RUFF.c[1], RUFF.c[2] * side]), hr(RUFF.r), RUFF.blend, HEAD_AXES))
  }
  // the face's broad front, where the eyes sit looking forward, and the domed forehead above it
  parts.push(ellipsoid('face', hat(FACE_C), hr(FACE_R), FACE_BLEND, HEAD_AXES))
  parts.push(ellipsoid('forehead', hat(FOREHEAD_C), hr(FOREHEAD_R), 0.11, HEAD_AXES))
  // the short broad nose bridge (the heavy brows are added over the carved sockets: see browParts)
  parts.push(tube('bridge', [hat(BRIDGE.from), hat(BRIDGE.to)], [BRIDGE.r[0] * HEAD_K, BRIDGE.r[1] * HEAD_K], BRIDGE.blend))
  // the short square muzzle, two tall whisker pads, the lower jaw with its strong chin, and the nose dome
  parts.push(ellipsoid('muzzle', hat([0.17, -0.06, 0]), hr([0.15, 0.1, 0.15]), 0.08, HEAD_AXES))
  for (const side of [1, -1]) parts.push(ellipsoid('pad', hat([PAD_C[0], PAD_C[1], PAD_C[2] * side]), hr(PAD_R), 0.035, HEAD_AXES))
  parts.push(ellipsoid('jaw', hat(JAW_C), hr(JAW_R), 0.08, HEAD_AXES))
  parts.push(ellipsoid('chin', hat(CHIN_C), hr(CHIN_R), 0.04, HEAD_AXES))
  for (const side of [1, -1])
    parts.push(
      tube(
        'jaw',
        MANDIBLE.pts.map((v) => hat([v[0], v[1], v[2] * side])),
        MANDIBLE.r.map((r) => r * HEAD_K),
        MANDIBLE.blend,
      ),
    )
  parts.push(ellipsoid('noseDome', hat(NOSE_DOME_C), hr(NOSE_DOME_R), 0.03, HEAD_AXES))
  for (const e of EARS) parts.push(e.part)
  // a soft swell under the tail's root, so it grows out of the rump without a notch
  parts.push(ellipsoid('tailRoot', [-0.56, 0.68, 0], [0.11, 0.095, 0.085], 0.07))
  parts.push(tube('tail', TAIL_PTS, TAIL_R, 0.06))
  for (const k of LEGS) parts.push(legPart(k))
  return parts
}

/** The heavy frowning brows, one per side (added over the carved eye sockets, see face's carve). */
const browParts = (): Part[] =>
  [1, -1].map((side) =>
    tube(
      'brow',
      BROW.pts.map((v) => hat([v[0], v[1], v[2] * side])),
      BROW.r.map((r) => r * HEAD_K),
      0,
    ),
  )

/** The body's field: everything but the legs blended in order, the legs unioned with each other (LEG_UNION_K), then
 * that blended onto the body with the legs' own fillet. */
export function jaguarField(parts: Part[]): Field {
  const legs = parts.filter((p) => p.name.startsWith('leg'))
  const body = fieldOf(parts.filter((p) => !p.name.startsWith('leg')))
  return (x, y, z) => {
    const b = body(x, y, z)
    let l = Infinity
    for (const p of legs) {
      if (Math.hypot(x - p.bc[0], y - p.bc[1], z - p.bc[2]) - p.br > Math.min(l, b + LEG_BLEND)) continue
      l = smin(l, p.dist(x, y, z), LEG_UNION_K)
    }
    return smin(b, l, LEG_BLEND)
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['body', 'deep', 'rosette', 'cream', 'pink', 'magenta', 'turquoise', 'yellow'] as const
export type Region = (typeof REGIONS)[number]
export const PALETTE: Record<Region, Rgb> = {
  // a warm golden orange, and the deeper orange inside the rosettes
  body: [0xf0, 0xa0, 0x2a],
  deep: [0xcc, 0x6c, 0x14],
  rosette: [0x2a, 0x1c, 0x14],
  cream: [0xfb, 0xef, 0xd6],
  pink: [0xf4, 0xc4, 0xb8],
  magenta: [0xe3, 0x30, 0x8a],
  turquoise: [0x1f, 0xb5, 0xa8],
  yellow: [0xf7, 0xc6, 0x2b],
}
/** regions without paper (plain colour): none on the body (the nose is its own piece, the mouth is ink) */
export const BARE_REGIONS: Region[] = []
export const JAGUAR_PAPER = (tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTE[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/**
 * The collar: its own paper piece, a ring round the neck (like the nose, a separately meshed piece lying on the body,
 * which is cut back under it). The paper's tile rows run along the model's axes, so any band slanting across them
 * steps like a staircase; the collar is built in its own frame instead (collar-local y along the ring's axis `dir`,
 * z the jaguar's z), so its rows run round the ring and each of its three bands is whole tile rows: magenta next to
 * the head, turquoise, yellow next to the body. It stands a little proud of the coat, fullest along its middle, so
 * it reads as a real band round the neck, its edges dipping under the coat so it lies flush (no rim). `from`:
 * where its body-side edge crosses the neck (along `dir`); `reach`: how far from its axis it goes (the whole neck,
 * never the jaw); the pocket under it, as the nose's.
 */
const COLLAR = {
  dir: norm([0.88, 0.47, 0]),
  // (low enough on the neck that head-on a little throat shows between the chin and the collar)
  from: 0.765,
  /** tile rows per band, body side first */
  rows: [2, 2, 2],
  // (well past the neck's surface all round, so the ring closes on the neck and the breast and is never cut off
  // short over the shoulder)
  reach: 0.34,
  // a band of paper lying flush on the neck, not a hoop standing off it: along its edges it dips `dip` under the coat
  // and rises over `edge` to `proud` above it (a hair more, `bulge`, along its middle), so the coat closes over its
  // edges in one clean line — no rim, no side face, and no coat tiles poking through a band that only just covers
  // them (a sawtooth along both edges)
  dip: 0.003,
  edge: 0.01,
  proud: 0.0015,
  bulge: 0.001,
  round: 0.03,
  tuck: 0.014,
  pocket: 0.02,
  depth: 0.03,
}
/** the collar's height along its axis: three bands of whole tile rows */
const COLLAR_H = COLLAR.rows.reduce((a, b) => a + b, 0) * TILE_H
const COLLAR_BANDS: Region[] = ['yellow', 'turquoise', 'magenta']
/** the collar's frame: its origin on the neck's axis at the body-side edge, x (forward, square to the axis), y (the
 * axis), z (the jaguar's left) */
const COLLAR_FRAME = (() => {
  const [n0, n1] = [NECK_PTS[0]!, NECK_PTS[1]!]
  const t = (COLLAR.from - dot(n0, COLLAR.dir)) / dot(sub(n1, n0), COLLAR.dir)
  const o = add(n0, sub(n1, n0), t)
  const z: V3 = [0, 0, 1]
  return { o, x: cross(COLLAR.dir, z), y: COLLAR.dir, z }
})()
const collarLocal = (p: V3): V3 => {
  const q = sub(p, COLLAR_FRAME.o)
  return [dot(q, COLLAR_FRAME.x), dot(q, COLLAR_FRAME.y), dot(q, COLLAR_FRAME.z)]
}
const collarWorld = (l: V3): V3 => add(add(add(COLLAR_FRAME.o, COLLAR_FRAME.x, l[0]), COLLAR_FRAME.y, l[1]), COLLAR_FRAME.z, l[2])
/** how far p is outside the collar's slab (negative inside), and outside its reach round the axis */
const collarSlab = (l: V3) => Math.abs(l[1] - COLLAR_H / 2) - COLLAR_H / 2
const collarRadial = (l: V3) => Math.hypot(l[0], l[2]) - COLLAR.reach
/** coat marks keep this far clear of the collar's edges */
const COLLAR_CLEAR = 0.03
/** how far p is past the collar's head-side edge along its axis (negative = on the collar, then the body) */
const collarS = (p: V3) => collarLocal(p)[1] - COLLAR_H
/** the cream belly: this high above the underline (the barrel's lowest point at each x, see underline()), with a
 * slow wave along it so its edge isn't ruler-straight */
const BELLY_H = 0.085
const bellyWave = (x: number) => 0.022 * Math.sin(x * 17 + 0.6) + 0.01 * Math.sin(x * 41 + 2.1)
/** the tail: plain coat along its root and middle, then round spots scattered over its last part (where along it,
 * 0 root … 1 tip, and how many) and a dark tip past TAIL_TIP */
const TAIL_TIP = 0.915
const TAIL_SPOTS = { from: 0.5, to: 0.87, n: 9 }

/**
 * A mark on the coat: a solid spot (one or two overlapping ovals), laid in the surface's tangent plane at `c`, dark
 * (or the rosettes' deeper orange: a rosette is a disc of it with small dark spots round it, see markSites). Its frame
 * follows the paper's tile rows there: `u` along a row, `v` up the stack of rows, and its centre sits on a row edge
 * (see snapToRows), so at tile size a spot fills whole rows symmetrically — a soft oval, never a '+' or a 'T' of four
 * tiles.
 */
interface Mark {
  c: V3
  n: V3
  u: V3
  v: V3
  /** the tile plane it lies on (0 x, 1 y, 2 z) */
  plane: 0 | 1 | 2
  /** the region it paints (the near-black, or the rosettes' deeper orange) */
  region: Region
  /** its ovals: offset (u, v) and semi-axes (u, v) */
  lobes: [number, number, number, number][]
}

/** how far off its tangent plane a mark still paints: enough for its ovals to wrap a leg's curve */
const MARK_DEPTH = 0.035
/** how far a mark reaches from its centre */
const markReach = (m: Mark) => Math.max(...m.lobes.map(([a, b, A, B]) => Math.hypot(a, b) + Math.max(A, B)))

/** The region a mark paints at p, or null. */
function markRegion(marks: Mark[], p: V3): Region | null {
  for (const m of marks) {
    const o0 = sub(p, m.c)
    const reach = markReach(m) + 0.01
    if (Math.abs(o0[0]) > reach || Math.abs(o0[1]) > reach || Math.abs(o0[2]) > reach) continue
    // measured after sliding p along its tile plane's axis onto the mark's tangent plane, as the paper lifts a tile's
    // centre (see tileMaterial's paperLift): so the mark is the same at every depth along that axis, and a tile whose
    // lifted centre wobbles across a grid cell by a hair never splits between two regions
    // only near its own surface: this side of a thin part (not the far side of a leg or the tail), and not a
    // neighbouring surface facing another way that its ellipse's extrusion would cut (a mark on the rump's back,
    // extruded along x, would paint a band down the side of the hind leg)
    const off = dot(o0, m.n)
    if (Math.abs(off) > MARK_DEPTH) continue
    const o = o0.slice() as V3
    o[m.plane] -= off / m.n[m.plane]!
    const a = dot(o, m.u)
    const b = dot(o, m.v)
    if (m.lobes.some(([du, dv, A, B]) => ((a - du) / A) ** 2 + ((b - dv) / B) ** 2 < 1)) return m.region
  }
  return null
}

/** Which tile plane a surface facing n takes (the one it faces most), the direction its rows run on that plane (u)
 * and the axis its rows stack along (see tileMaterial's planeUv: x → (z, y), y → (z, x), z → (x, y)). */
function rowFrame(n: V3): { u: V3; v: V3; stack: 0 | 1; plane: 0 | 1 | 2 } {
  const an = n.map(Math.abs)
  const plane = an[0]! >= an[1]! && an[0]! >= an[2]! ? 0 : an[1]! >= an[2]! ? 1 : 2
  const row: V3 = plane === 2 ? [1, 0, 0] : [0, 0, 1]
  const stackDir: V3 = plane === 1 ? [1, 0, 0] : [0, 1, 0]
  const u = norm(tangent(row, n))
  // v square to u in the tangent plane, pointing up the stack
  let v = cross(n, u)
  if (dot(v, stackDir) < 0) v = mul(v, -1)
  return { u, v, stack: plane === 1 ? 0 : 1, plane }
}

/** p moved onto the nearest tile-row edge (rows are TILE_H tall from 0 along their stack axis), or with `mid` the
 * nearest row's middle, and back onto the surface of f: an oval centred on an edge fills an even number of rows, one
 * centred on a row's middle an odd number, both symmetric */
function snapToRows(f: Field, p: V3, stack: 0 | 1, mid = false): V3 {
  const q: V3 = [...p]
  const o = mid ? 0.5 : 0
  q[stack] = (Math.round(q[stack]! / TILE_H - o) + o) * TILE_H
  // back onto the surface along the gradient, keeping the snapped coordinate
  for (let it = 0; it < 6; it++) {
    const g = gradient(f, ...q)
    const d = f(...q)
    const gs = g[stack] ?? 0
    const k = Math.hypot(g[0], g[1], g[2]) ** 2 - gs * gs
    if (k < 1e-6) break
    for (let a = 0; a < 3; a++) if (a !== stack) q[a] = q[a]! - (d * g[a]!) / k
  }
  return q
}

/** the barrel's lowest point (y) at each x, on the centre line: the cream belly follows it */
function underline(f: Field) {
  const x0 = -0.8
  const step = 0.02
  const ys: number[] = []
  for (let x = x0; x <= 0.8; x += step) ys.push(hitSurface(f, [x, 0.55, 0], [0, -1, 0], 0.5).p[1])
  return (x: number) => {
    const g = Math.min(ys.length - 1.001, Math.max(0, (x - x0) / step))
    const i = Math.floor(g)
    return ys[i]! + (ys[i + 1]! - ys[i]!) * (g - i)
  }
}

/** The rosettes: where along the body (x), how far round from the spine (rad; π/2 = straight out to the side) and
 * the ring's radius. Per side (+z; the other side mirrors them, shifted a little): four big ones along the flank —
 * shoulder, mid-flank high, mid-flank low, haunch — staggered in height and spaced so their rings never touch (none
 * on the spine: seen from the side, a ring or a spot on top foreshortens into dashes). */
const ROSETTES: [number, number, number][] = [
  [0.2, 1.64, 0.098],
  [-0.04, 1.04, 0.1],
  [-0.27, 1.62, 0.1],
  [-0.52, 1.08, 0.098],
]
/** the other side's rosettes sit this much further back */
const ROSETTE_SHIFT = -0.025
/** a rosette's fragments: ROSETTE_BLOBS small dark marks right round the ring (so from every side it reads as a
 * broken ring, never a lone bar or a 'T'), a gap of about a tile between them, each lying along the ring (half-widths
 * of those over and under the centre, between, and at its sides; see rosette); hw: how far in from the ring the
 * deeper centre stops, so it fills right up to the fragments */
const BLOB = { hw: 0.016, top: 0.03, diag: 0.027, side: 0.021 }
const ROSETTE_BLOBS = 6

/**
 * The coat's marks: the big rosettes (ROSETTES) and, round them, solid spots of mixed sizes scattered on the flanks,
 * the legs and the head. Every mark is big enough to read as a shape at tile size (a spot is two to four rows tall
 * and two to four tiles wide), dart-thrown on the plain field so none touch, off the paper's plane seams, and all
 * keep clear of the collar. `skip` rules out places (the face, the eyes, the ears).
 */
function markSites(f: Field, skip: (p: V3) => boolean, under: (x: number) => number): Mark[] {
  const rand = seeded(43)
  const marks: Mark[] = []
  const far = (p: V3, d: number) => marks.every((m) => len(sub(m.c, p)) > d + markReach(m))
  /** keeps a mark only if snapping it onto its rows left it near where it was thrown (on a crease the snap can slide
   * it along the surface, and several would pile up there) and still clear of the others by `d` */
  const keep = (m: Mark, p: V3, d: number) => {
    if (len(sub(m.c, p)) < 0.03 && far(m.c, d)) marks.push(m)
  }
  // clear of the collar, by the mark's whole reach
  const offCollar = (p: V3, r: number) => {
    const l = collarLocal(p)
    return collarRadial(l) > r || collarSlab(l) > COLLAR_CLEAR + r
  }
  /** the surface faces one tile plane clearly (a mark across a seam between two breaks up) */
  const onPlane = (n: V3, k = 0.8) => Math.max(...n.map(Math.abs)) > k
  const frame = (p0: V3, mid = false) => {
    const n0 = gradient(f, ...p0)
    const { stack } = rowFrame(n0)
    const c = snapToRows(f, p0, stack, mid)
    const n = gradient(f, ...c)
    return { c, n, ...rowFrame(n) }
  }
  /** a solid spot of `rows` tile rows (2, 3 or 4) and about A wide (wide enough that even its outer rows are two
   * tiles, so it never steps into a '+'): one plain oval (a second oval overlapping one end, a bean, read as a bar) */
  const spot = (p0: V3, rows: 2 | 3 | 4, A: number): Mark => {
    const { c, n, u, v, plane } = frame(p0, rows === 3)
    // tall enough to take in its outer rows' middles well inside the oval
    const B = rows * TILE_H * 0.5 + 0.008
    const lobes: Mark['lobes'] = [[0, 0, A, B]]
    return { c, n, u, v, plane, region: 'rosette', lobes }
  }
  /** a rosette: ROSETTE_BLOBS small dark fragments right round a deeper orange disc, and often a dot inside. Each
   * fragment is its own small mark, dropped onto the surface where it lies and laid on the rows there: a ring drawn
   * in one tangent plane leaves the surface as the barrel curves away, and lost its top or bottom arcs */
  const rosette = (p0: V3, r: number): Mark[] => {
    const { c, n, u, v, plane } = frame(p0)
    const out: Mark[] = []
    const start = (rand() - 0.5) * 0.5
    for (let i = 0; i < ROSETTE_BLOBS; i++) {
      const th = start + (i * Math.PI * 2) / ROSETTE_BLOBS + (rand() - 0.5) * 0.25
      const rr = r * (0.96 + rand() * 0.08)
      const q = add(add(c, u, rr * Math.cos(th)), v, rr * Math.sin(th))
      const { p } = hitSurface(f, add(q, n, 0.12), mul(n, -1), 0.3)
      // each lies along the ring: over and under the centre two rows tall and wide, at its sides three rows tall and
      // narrow, between them two rows and a little narrower
      const side = Math.abs(Math.cos(th))
      if (side > 0.8) out.push(spot(p, 3, BLOB.side + rand() * 0.004))
      else out.push(spot(p, 2, (side > 0.45 ? BLOB.diag : BLOB.top) + rand() * 0.005))
    }
    // many jaguar rosettes hold a dot, a little off centre
    if (rand() < 0.6) out.push(spot(add(c, u, (rand() - 0.5) * 0.03), 2, 0.026))
    const R = r - BLOB.hw
    out.push({ c, n, u, v, plane, region: 'deep', lobes: [[0, 0, R, R * 0.92]] })
    return out
  }
  const axisY = 0.55
  for (const side of [1, -1])
    for (const [x0, th, r] of ROSETTES) {
      const x = x0 + (side < 0 ? ROSETTE_SHIFT : 0)
      const { p } = hitSurface(f, [x, axisY, 0], [0, Math.cos(th), Math.sin(th) * side], 0.6)
      const reach = r + BLOB.top
      // (clear of the rosettes already placed by their centres: the fixed list keeps them apart)
      if (!offCollar(p, reach) || marks.some((m) => m.region === 'deep' && len(sub(m.c, p)) < 2 * (r + 0.025))) continue
      marks.push(...rosette(p, r))
    }
  // spots of mixed sizes scattered over the flanks, the back between the rosettes, the shoulders and the rump, down
  // to the belly's cream
  for (let i = 0; i < 2500; i++) {
    const x = -0.72 + rand() * 1.25
    const th = rand() * Math.PI * 0.72
    const { p, n } = hitSurface(f, [x, axisY, 0], [0, Math.cos(th), Math.sin(th) * (rand() < 0.5 ? 1 : -1)], 0.6)
    const u = rand()
    const rows = u < 0.3 ? 4 : u < 0.9 ? 3 : 2
    // about as wide as tall, so none reads as a bar
    const A = rows === 4 ? 0.05 + rand() * 0.006 : rows === 3 ? 0.042 + rand() * 0.005 : 0.032 + rand() * 0.004
    // (none on the back's top face: seen from the side it foreshortens them into bars)
    if (p[1] < under(p[0]) + BELLY_H + 0.04 || n[1] > 0.7 || !onPlane(n) || skip(p) || !offCollar(p, A * 1.5) || !far(p, 0.028 + A)) continue
    keep(spot(p, rows, A), p, 0.028 + A)
  }
  // the legs' outer, front and back faces: spots from the thigh down to above the paw, smaller toward the paw
  for (const k of LEGS) {
    for (let i = 0; i < 300; i++) {
      const t = 0.05 + rand() * 0.8
      const q = legAt(k, t)
      // outward, forward or back, never the inner (cream) side
      const th = (rand() - 0.5) * 2.6
      const { p, n } = hitSurface(f, q, [Math.sin(th), 0, Math.cos(th) * legSide(k)], 0.3)
      const rows = t < 0.45 && rand() < 0.6 ? 3 : 2
      const A = rows === 3 ? 0.044 + rand() * 0.004 : 0.034 + rand() * 0.004
      if (p[1] < PAW.top + 0.05 || !onPlane(n, 0.75) || skip(p) || !offCollar(p, A * 1.5) || !far(p, 0.035 + A)) continue
      keep(spot(p, rows, A), p, 0.035 + A)
    }
  }
  // the tail: round spots scattered along its last part, each turned round it from the last by the golden angle (so
  // they never line up into rings, which read as a tiger's bands)
  for (let j = 0; j < TAIL_SPOTS.n; j++) {
    const u = TAIL_SPOTS.from + ((TAIL_SPOTS.to - TAIL_SPOTS.from) * j) / (TAIL_SPOTS.n - 1)
    let i = 1
    while (i < TAIL_U.length - 1 && TAIL_U[i]! < u) i++
    const k = (u - TAIL_U[i - 1]!) / (TAIL_U[i]! - TAIL_U[i - 1]!)
    const q = add(mul(TAIL_PTS[i - 1]!, 1 - k), TAIL_PTS[i]!, k)
    const t = norm(sub(TAIL_PTS[i]!, TAIL_PTS[i - 1]!))
    const side: V3 = [0, 0, 1]
    const out = norm(cross(t, side))
    const a = 0.6 + j * 2.4
    const { p } = hitSurface(f, q, add(mul(side, Math.cos(a)), out, Math.sin(a)), 0.2)
    // (small: on a thin tail a wider spot spans all of it that shows, and reads as a band)
    if (far(p, 0.02)) marks.push(spot(p, 2, 0.026))
  }
  // the head: small round dark dots, two tile rows tall and about two tiles wide (at that size a dot can't step into a
  // 'T', a '+' or a dash) — the jaguar's signature, as in the photos — only where no view sees them at a grazing angle
  // (there a dot foreshortens into a thin sliver, and a line of them reads as a tiger's stripe): on the forehead above
  // the brows, which faces forward, and on the sides of the head and the cheek ruffs where they turn back a little from
  // the face (hidden head-on, square to the camera in profile and in three-quarter). None on the crown (seen at a
  // slant from every side), across the forehead's seam (see FOREHEAD_SEAM), on the brows, down the bridge or on the
  // cream.
  const headUp = hdir([0, 1, 0])
  const headFwd = hdir([1, 0, 0])
  for (let i = 0; i < 5000; i++) {
    const dl = norm([rand() * 1.7 - 0.7, rand() * 1.5 - 0.35, (rand() * 2 - 1) * 1.3])
    const { p, n } = hitSurface(f, HEAD_C, hdir(dl), 0.6)
    const A = HEAD_DOT[0] + rand() * (HEAD_DOT[1] - HEAD_DOT[0])
    const l = hlocal(p)
    const nf = dot(n, headFwd)
    const front = nf > HEAD_FRONT && l[1] > FOREHEAD_SEAM.y - 0.07
    const side = nf < HEAD_SIDE
    // (and not on the back of the head behind the cheeks, where the side turns into the neck: seen in three-quarter
    // they line up down that curve like a stripe)
    if (l[0] < -0.12 || dot(n, headUp) > 0.5 || !(front || side) || Math.abs(l[1] - FOREHEAD_SEAM.y) < 0.03) continue
    if (!onPlane(n, 0.75) || skip(p) || !offCollar(p, 0.05) || !far(p, HEAD_GAP * (front ? 1.4 : 1))) continue
    keep(spot(p, 2, A), p, HEAD_GAP * (front ? 1.4 : 1))
  }
  return marks
}

/** the head's dots: half-width along their row (a tile is TILE_W wide: about a tile and a half to two), and how far
 * apart they keep (past their own reach) */
const HEAD_DOT: [number, number] = [0.03, 0.034]
const HEAD_GAP = 0.04
/** where the head takes dots (its normal · the head's forward): above this, the forehead facing forward; below the
 * other, the sides turning back from the face */
const HEAD_FRONT = 0.55
const HEAD_SIDE = -0.03

const HEAD_PARTS = new Set(['cranium', 'cheek', 'brow', 'bridge', 'face', 'forehead', 'muzzle', 'pad', 'jaw', 'chin', 'noseDome'])
const BODY_PARTS = new Set(['torso', 'chest', 'breast', 'flank', 'shoulder', 'blade', 'haunch', 'neck', 'tailRoot'])

interface PaintCtx {
  marks: Mark[]
  under: (x: number) => number
}

/** The cream on the lower cheeks and under the jaw (head-local): below a line that follows the jaw's curve, from
 * the mouth's corners back and down round the cheek, tapering into the throat (no ruler-straight top or back edge). */
// (nearly level along the jowls and the ruffs, where the head's side is seen edge-on head-on: a sloping edge there
// steps across its rows into diagonal stripes; it drops toward the throat only well down the neck)
const creamJaw = (l: V3, jit: number) =>
  l[1] < -0.12 + 0.012 * Math.exp(-(((l[0] + 0.02) / 0.08) ** 2)) - 0.1 * smooth(-0.2, -0.34, l[0]) + jit * 0.4

/** The cream muzzle (head-local): an ellipsoid round the whisker pads and the nose's lower half, clear of the eyes. */
const MUZZLE_CREAM = { c: [0.27, -0.09, 0] as V3, r: [0.15, 0.09, 0.16] as V3 }
const creamMuzzle = (l: V3, jit: number) => {
  const { c, r } = MUZZLE_CREAM
  return ((l[0] - c[0]) / r[0]) ** 2 + ((l[1] - c[1]) / r[1]) ** 2 + ((l[2] - c[2]) / r[2]) ** 2 < 1 + jit * 8
}

/** The belly's underside, between the legs, its edge following the underline (thinning out toward the hind legs,
 * where the underline rises into the thighs, so no cream tooth pokes up there). */
const bellyCream = (x: number, y: number, jit: number, ctx: PaintCtx) =>
  y < ctx.under(x) + (BELLY_H + bellyWave(x)) * (1 - smooth(-0.12, -0.34, x)) + jit * 0.6

/**
 * Band layout. `jit` is ±half a tile (model units) per region cell, so edges step; ring bands (the collar, the tail's
 * rings) take none. Body, neck and head are painted as one piece by position; ears, tail and legs by their own
 * coordinates.
 */
function regionOf(name: string, info: PartInfo, jit: number, p: V3, ctx: PaintCtx): Region {
  const [x, y, z] = p
  if (name.startsWith('leg')) {
    const k = name.slice(3) as LegKey
    const [ax] = ankle(k)
    const side = legSide(k)
    // the paw's front, a cream toe cap
    if (y < PAW.top + jit * 0.3 && x > ax - 0.005 + jit * 0.5) return 'cream'
    // the inner side (toward the other leg of the pair), up into the belly's cream (the hind legs only up to the
    // underline, so the thigh's cream doesn't poke up over the belly line as a tooth)
    if ((z - legAxisZ(k, y)) * side < -0.045 + jit * 0.6 && (k[0] === 'F' || y < ctx.under(x) + 0.02)) return 'cream'
    // the belly's cream where the leg's top runs into it: the body's own rule, so a cell whose nearest part is the leg
    // and the one beside it whose nearest part is the belly agree (else a tile's centre, lifted a hair deeper, can pick
    // up the other's colour)
    if ((z - legAxisZ(k, y)) * side < 0 && y > ctx.under(x) - 0.03 && bellyCream(x, y, jit, ctx)) return 'cream'
    return markRegion(ctx.marks, p) ?? 'body'
  }
  if (name === 'tail') {
    const t = info.t
    if (t > TAIL_TIP) return 'rosette'
    return markRegion(ctx.marks, p) ?? 'body'
  }
  if (name === 'earL' || name === 'earR') {
    const R = lerpTable(EAR_R, info.t)
    const e = earCupEnv(info.t)
    const halfWidth = R * Math.sqrt(Math.max(0, 2 * EAR_CUP.r * EAR_CUP.depth * e - (EAR_CUP.depth * e) ** 2))
    const front = info.r * Math.cos(info.a)
    const lateral = info.r * Math.sin(info.a)
    // the cup's hollow is cream-pink; the raised rim round it stays golden
    if (front > -0.3 * R && Math.abs(lateral) < halfWidth * 0.95) return 'pink'
    // the back: dark all over (round to the golden rim of the cup), with the jaguar's cream ear spot in its middle
    if (front < 0.05 * R && info.t > 0.12) {
      if (info.t > 0.3 && info.t < 0.72 && Math.abs(lateral) < R * 0.5 && front < -0.35 * R) return 'cream'
      return 'rosette'
    }
    return 'body'
  }
  if (HEAD_PARTS.has(name)) {
    const l = hlocal(p)
    // the cream muzzle: inside one smooth mask round the whisker pads, up round the nose piece's lower half (so no
    // coat shows between it and the pads) and back along the jowls, and under the jaw. (The pads painted whole put the
    // edge on the crease where they meet the jowls, which runs along the side tiles' columns: head-on it stepped into
    // diagonal stripes; so did the jaw's parts painted whole, along the mandibles' ridge.)
    if (creamMuzzle(l, jit) || creamJaw(l, jit)) return 'cream'
    return markRegion(ctx.marks, p) ?? 'body'
  }
  if (BODY_PARTS.has(name)) {
    const s = collarS(p)
    // the throat, between the collar and the jaw (the jaw's cream runs on down the neck's sides under the cheek ruffs,
    // so head-on the ruffs' cream lower halves aren't thin slivers between orange)
    if (s > 0 && creamJaw(hlocal(p), jit)) return 'cream'
    // the chest front, under the collar
    if (s < -COLLAR_H && x > 0.44 && y < 0.6 && Math.abs(z) < 0.13 + jit) return 'cream'
    // (a mark reaching the belly's edge keeps its tiles there: the edge's jitter would drop a lone cream tile into it)
    const m = markRegion(ctx.marks, p)
    if (bellyCream(x, y, m ? 0 : jit, ctx)) return 'cream'
    return m ?? 'body'
  }
  return 'body'
}

/**
 * The region grid. Each cell takes the region of its nearest part there; but a cell near the surface takes the
 * region at its projection onto the surface along the tile plane's axis there (the axis the surface faces most),
 * which is how the paper lifts a tile's centre (see tileMaterial's paperLift): so the regions are the same all along
 * that axis near the surface, and a tile whose lifted centre lands a hair deeper or shallower never picks up another
 * region (where two parts' rules or a mark's edge change with depth, that showed as stray slivers inside a tile).
 */
function paint(parts: Part[], f: Field, min: V3, dims: V3, ctx: PaintCtx): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  const nearestPart = (p: V3) => {
    let best = 0.06
    let part: Part | null = null
    for (const q of parts) {
      if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > best) continue
      const d = q.dist(...p)
      if (d < best) {
        best = d
        part = q
      }
    }
    return part
  }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        let p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        let part = nearestPart(p)
        if (!part) continue
        let jit = (hash(i, j, k, 1) - 0.5) * TILE_H
        const d = f(...p)
        if (Math.abs(d) < LIFT_BAND) {
          // onto the surface along the axis it faces most (two Newton steps along that axis)
          const g = gradient(f, ...p)
          const ax = Math.abs(g[0]) >= Math.abs(g[1]) && Math.abs(g[0]) >= Math.abs(g[2]) ? 0 : Math.abs(g[1]) >= Math.abs(g[2]) ? 1 : 2
          const q: V3 = [...p]
          q[ax] = q[ax]! - d / g[ax]!
          q[ax] = q[ax]! - f(...q) / g[ax]!
          const qp = nearestPart(q)
          if (qp && Math.abs(q[ax]! - p[ax]!) < 2 * LIFT_BAND) {
            p = q
            part = qp
            // the same jitter all along the axis
            const c = [0, 1, 2].filter((a) => a !== ax).map((a) => Math.round(q[a]! / VOX))
            jit = (hash(c[0]!, c[1]!, ax, 1) - 0.5) * TILE_H
          }
        }
        part.info(...p, info)
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(part.name, info, jit, p, ctx))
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
/** root · neck · head · ears · a chain of four tail bones · upper legs (at the hips) · lower legs (at the knees) */
export const BONES = [
  'root',
  'neck',
  'head',
  'earL',
  'earR',
  'tail0',
  'tail1',
  'tail2',
  'tail3',
  'upFL',
  'upFR',
  'upBL',
  'upBR',
  'lowFL',
  'lowFR',
  'lowBL',
  'lowBR',
] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 2, 0, 5, 6, 7, 0, 0, 0, 0, 9, 10, 11, 12]
export const HEAD_BONE = 2
export const TAIL_BONE = 5
const UP_BONE = 9
const LOW_BONE = 13
/** each bone's pivot, in rest-pose jaguar space */
export const BONE_PIVOT: V3[] = [
  [0, 0, 0],
  NECK_PIVOT,
  POLL,
  EARS[0].base,
  EARS[1].base,
  ...TAIL_JOINTS.map((i) => TAIL_PTS[i]!),
  ...LEGS.map((k) => legPts(k)[0]!),
  ...LEGS.map((k) => legPts(k)[kneeIdx(k)]!),
]

/** how far along the tail (0 … 1) each tail bone's pivot sits */
const TAIL_T = (() => {
  const cum = [0]
  for (let i = 1; i < TAIL_PTS.length; i++) cum.push(cum[i - 1]! + len(sub(TAIL_PTS[i]!, TAIL_PTS[i - 1]!)))
  return TAIL_JOINTS.map((i) => cum[i]! / cum[cum.length - 1]!)
})()

/** skinning groups: parts that move together; the tail and legs are split further between their bones */
const GROUP_OF: Record<string, number> = {
  torso: 0,
  chest: 0,
  breast: 0,
  flank: 0,
  shoulder: 0,
  blade: 0,
  haunch: 0,
  tailRoot: 0,
  neck: 1,
  cranium: 2,
  cheek: 2,
  brow: 2,
  muzzle: 2,
  pad: 2,
  chin: 2,
  jaw: 2,
  bridge: 2,
  face: 2,
  forehead: 2,
  noseDome: 2,
  earL: 3,
  earR: 4,
  tail: 5,
  ...Object.fromEntries(LEGS.map((k, i) => [`leg${k}`, 6 + i] as const)),
}
const GROUPS = 10
/** how much of the shoulder blades' weight their foreleg's upper bone takes (the rest stays on the body) */
const BLADE_RIDE = 0.5
/** how quickly a vertex's weight falls off with its distance to a group, past the nearest one */
const SKIN_TAU = 0.03

/** Bone weights (all 17) for a rest-pose point on the body. */
function skinner(parts: Part[]) {
  const tail = parts.find((p) => p.name === 'tail')!
  const blades = parts.filter((p) => p.name === 'blade')
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    // only the nearest leg counts, so no vertex between two legs is pulled by both (no web when they swing apart)
    let leg = 6
    for (let g = 7; g < 10; g++) if (d[g]! < d[leg]!) leg = g
    for (let g = 6; g < 10; g++) if (g !== leg) d[g] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    for (let g = 0; g < 5; g++) w[g] = e[g]! / sum
    // the tail splits along its chain, blending across each joint
    const tw = e[5]! / sum
    if (tw > 1e-6) {
      tail.info(...p, info)
      // bone j takes what is past its joint and not yet past the next one's (these telescope to the whole)
      const past = (j: number) => (j === 0 ? 1 : j > 3 ? 0 : smooth(TAIL_T[j]! - 0.05, TAIL_T[j]! + 0.05, info.t))
      for (let j = 0; j < 4; j++) w[TAIL_BONE + j] = tw * (past(j) - past(j + 1))
    }
    // each leg splits between its upper and lower bone at the knee
    for (let i = 0; i < 4; i++) {
      const lw = e[6 + i]! / sum
      const ky = kneeY(LEGS[i]!)
      const low = smooth(ky + 0.05, ky - 0.05, p[1])
      w[UP_BONE + i] = lw * (1 - low)
      w[LOW_BONE + i] = lw * low
    }
    // the shoulder blades ride partly on their foreleg's upper bone (it turns about the elbow's hip pivot below them),
    // so their tops roll back and forth above the back line as the legs swing
    for (const b of blades) {
      const k = BLADE_RIDE * (1 - smooth(-0.02, 0.05, b.dist(...p))) * smooth(0.68, 0.76, p[1])
      if (k <= 0) continue
      const up = UP_BONE + (b.bc[2] > 0 ? 0 : 1)
      const moved = w[0]! * k
      w[0] = w[0]! - moved
      w[up] = w[up]! + moved
    }
    return w
  }
}

/** The four biggest weights, renormalised, as skinIndex / skinWeight (`toRest`: the geometry's positions to rest-pose
 * jaguar space, for a piece built in its own frame). */
function addSkin(geo: THREE.BufferGeometry, weights: (p: V3) => Float64Array, toRest: (p: V3) => V3 = (p) => p) {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const idx = new Uint16Array(pos.count * 4)
  const wt = new Float32Array(pos.count * 4)
  const order = BONES.map((_, i) => i)
  for (let v = 0; v < pos.count; v++) {
    const w = weights(toRest([pos.getX(v), pos.getY(v), pos.getZ(v)]))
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
/** where the eyes sit: rays from inside the head (head-local) out to the face plate, just under the heavy brow and
 * above the muzzle, turned forward enough that both show head-on and set in from the head's outline in every view */
const EYE_FROM: V3 = [0.02, 0.04, 0]
const EYE_DIR: V3 = [0.8, -0.04, 0.52]
/** each eye looks this much further forward than the face's surface there (head-local x added to the normal): a big
 * cat's eyes look ahead, so from the front both pupils look at you rather than off to the sides */
const EYE_FWD = 0.42
/** how deep the eye sits in its socket (× eye scale) */
const EYE_SINK = 0.034
/** the crater: its sphere's centre sits this far out from the surface and its radius (× eye scale); it is a little
 * narrower than the lids (EyeStyle.lid in JaguarStage, radius ≈ 0.06 × scale), so the face's surface closes over the
 * lids' outer edge and the eye reads as an almond opening in the face, not a ball sitting in a crater */
const SOCKET_OUT = 0.0294
const SOCKET_R = 0.06
/** the orbit: a low disc of face round each eye, square to its gaze (× eye scale: how far out along it its centre
 * sits, and its radii across, up and along the gaze), so where the face curves back behind the forward-looking eye
 * the surface still closes flush round the lids instead of the eye standing out of the head like a ball */
const ORBIT = { out: 0.015, r: [0.1, 0.085, 0.0375] as V3, blend: 0.025 }
/** a soft baked shadow in each eye's socket round the rim, deeper under the brow (top), so the eyes sit in the face */
const SOCKET_SHADE = { dark: 0.55, width: 0.05, lid: 0.7 }
/** the whole eye, socket and all, sits this much deeper in the head (the rim and eyeball keep their fit, see EYE_SINK),
 * so the eyes sit in the face under the brow instead of standing out of it */
const EYE_DEEP = 0.022

/** The nose pad: a broad rounded triangle (point down) in the plane across NOSE_AXIS, on the nose dome. Corners
 * (across, up) before rounding, and the rounding. */
// (facing nearly straight ahead, so the pad lies on the muzzle's front plane and doesn't stand up over the bridge like
// a bulb in profile)
const NOSE_AXIS = norm(hdir([1, 0.08, 0]))
const NOSE_TRI: [number, number][] = [
  [-0.045, 0.0135],
  [0.045, 0.0135],
  [0, -0.0235],
]
const NOSE_ROUND = 0.0155
/** the nose piece stands this far proud of the body at its edge, domed up by NOSE_DOME more over its middle
 * (NOSE_DOME_W in from the edge), so it reads as a plump pad in profile; the body is cut back under it from NOSE_TUCK
 * inside its edge, NOSE_POCKET deep (the piece itself reaches NOSE_DEPTH down, below the pocket's floor) */
const NOSE_PROUD = 0.0015
const NOSE_DOME = 0.005
const NOSE_DOME_W = 0.03
const NOSE_TUCK = 0.008
const NOSE_POCKET = 0.02
const NOSE_DEPTH = 0.03
/** the nose piece's mesh cell (much finer than the body's, for the nostrils and a clean edge) */
const NOSE_H = 0.0028
/** sRGB: the nose (a dusty dark rose), and the inside of its nostrils */
const NOSE_RGB: Rgb = [0x8e, 0x3a, 0x44]
const NOSTRIL_RGB: Rgb = [0x2e, 0x0e, 0x14]
/** the nostrils: small commas at the pad's lower corners, [across, up] in the nose's plane, and radii along / across / deep */
const NOSTRIL_AT: [number, number] = [0.018, -0.011]
const NOSTRIL_R: V3 = [0.012, 0.005, 0.006]

/** the philtrum groove from under the nose's point down to the upper lip */
const PHILTRUM_R = 0.008
const PHILTRUM_LINE = -0.0055
/** the mouth's ink (see inkAt): outside the cavity a dark lip line round its rim, LIP_W wide, and inside it the
 * cavity's walls a plain dark rose; the whisker dots and the tear lines take the lip's dark */
const LIP_W = 0.014
const LIP_ROLL = 0.01
export const MOUTH_INK: Ink = [
  { below: 0, color: [0x2a, 0x12, 0x0e] },
  { below: -0.009, color: [0x8a, 0x2c, 0x3c] },
  { below: -0.035, color: [0xc4, 0x52, 0x68] },
]
/** a dark ink mark never reaches the cavity's rose band */
const DARK_FLOOR = -0.006
/** whisker-dot pits on each pad: directions from the pad's centre (head-local, z per side), their pit and ink radii */
const WHISKER_DOTS: V3[] = [
  [0.62, 0.5, 0.62],
  [0.48, 0.28, 0.84],
  [0.74, 0.18, 0.66],
]
const WHISKER_PIT = 0.004
const WHISKER_INK = 0.0048
/** the tear lines: from each eye's inner corner down the side of the muzzle to the top of the whisker pad (head-local
 * x, y: each point is where a ray out from the middle of the muzzle, sideways and a little forward, meets the
 * surface), their half-width tapering along them */
const TEAR = { pts: [[0.203, -0.006], [0.214, -0.028], [0.226, -0.05]] as [number, number][], w: [0.0085, 0.0015] as [number, number] }
/** the back of the throat: a soft wall closing the cavity behind the fangs (head-local centre and radii), so the open
 * mouth is never a hole right through the head in profile; it is shaded dark (MOUTH_BACK_SHADE) for depth */
const PALATE_C: V3 = [0.18, -0.155, 0]
const PALATE_R: V3 = [0.075, 0.05, 0.04]
const MOUTH_BACK_SHADE = 0.7
/** the paw's toe creases: radii along the crease, and how far outside the surface its centre runs (a soft shallow
 * groove: sharp narrow ones shattered the tiles on the paw fronts) */
const TOE = { r: [0.01, 0.012, 0.01], out: -0.002 }

/** the teeth's mesh cell, and their colour (sRGB): cream-white, a little warmer at the root */
const TEETH_H = 0.0024
const FANG_RGB: Rgb = [0xfb, 0xf4, 0xe2]
const FANG_ROOT_RGB: Rgb = [0xe8, 0xd8, 0xb8]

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

/** A separately meshed, vertex-coloured piece riding the head (the nose pad, the fangs). */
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

/** Eyes, nose, snarl, fangs, tear lines and whisker dots, placed on the plain body field `f`; `carve` cuts them in,
 * `inkAt`, `lineAt` and `shadeAt` colour them. */
export function face(f: Field, eyeScale: number) {
  const S = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    // on the front of the broad face, under the brow: both show head-on
    const hit = hitSurface(f, hat(EYE_FROM), hdir(norm([EYE_DIR[0], EYE_DIR[1], EYE_DIR[2] * side])))
    const n = norm(add(hit.n, hdir([1, 0, 0]), EYE_FWD))
    return { p: add(hit.p, n, -EYE_SINK * S - EYE_DEEP), n, up: hdir([0, 1, 0]), fwd: hdir([1, 0, 0]) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * S), r: SOCKET_R * S }))
  const orbits = eyes.map((e) => {
    const ax = norm(cross(e.up, e.n))
    return ellipsoid('orbit', add(e.p, e.n, ORBIT.out * S), mul(ORBIT.r, S), 0, [ax, cross(e.n, ax), e.n])
  })
  const brows = browParts()

  // the snarl's cavity, and the head with it cut open (for the fangs' roots and the philtrum's end)
  const mouthParts = MOUTH_CUT.flatMap(({ c, r, side }) => (side ? [1, -1] : [1]).map((sd) => ellipsoid('mouth', hat([c[0], c[1], c[2] * sd]), hr(r), 0, HEAD_AXES)))
  const mouthC = hat([0.25, -0.16, 0])
  const MOUTH_REACH = 0.26
  const mouthCut = (x: number, y: number, z: number) => {
    let d = Infinity
    for (const m of mouthParts) d = smin(d, m.dist(x, y, z), 0.028)
    return d
  }
  const open: Field = (x, y, z) => {
    const d = f(x, y, z)
    return Math.hypot(x - mouthC[0], y - mouthC[1], z - mouthC[2]) > MOUTH_REACH ? d : smax(d, -mouthCut(x, y, z), MOUTH_BLEND)
  }
  const up = hdir([0, 1, 0])
  const fwd = hdir([1, 0, 0])
  const tongue = ellipsoid('tongue', hat(TONGUE_C), hr(TONGUE_R), 0, HEAD_AXES)
  const palate = ellipsoid('palate', hat(PALATE_C), hr(PALATE_R), 0, HEAD_AXES)

  // nose: a broad rounded triangle on the dome, in its own frame (across, up, out along NOSE_AXIS)
  const nc = hitSurface(f, hat([0.12, -0.04, 0]), NOSE_AXIS).p
  const across: V3 = [0, 0, 1]
  const nup = norm(cross(across, NOSE_AXIS))
  const ahead = (q: V3) => dot(sub(q, nc), NOSE_AXIS)
  const tri = (q: V3) => {
    const o = sub(q, nc)
    return sdTri([dot(o, across), dot(o, nup)], NOSE_TRI) - NOSE_ROUND
  }
  const noseAt = (a: number, u: number) => hitSurface(f, add(add(add(nc, across, a), nup, u), NOSE_AXIS, -0.06), NOSE_AXIS, 0.2)
  const nostrils: Part[] = [1, -1].map((side) => {
    const { p, n } = noseAt(NOSTRIL_AT[0] * side, NOSTRIL_AT[1])
    // slits along the pad's lower edges, slanting up and outward
    const along = norm(tangent(add(mul(across, side), nup, 0.55), n))
    return ellipsoid('nostril', add(p, n, 0.002), NOSTRIL_R, 0, [along, cross(n, along), n])
  })

  const snap = (g: Field, p: V3): V3 => {
    let q = p
    for (let it = 0; it < 6; it++) q = add(q, gradient(g, ...q), -g(...q))
    return q
  }
  // the philtrum: down the muzzle's front from under the nose's point to the upper lip's edge (found by stepping
  // down the front until the rays fall into the mouth)
  const top = noseAt(0, NOSE_TRI[2]![1] - NOSE_ROUND - 0.006).p
  const lt = hlocal(top)
  let lip = top
  for (let y = lt[1]; y > -0.2; y -= 0.004) {
    const h = hitSurface(open, hat([0.15, y, 0]), fwd, 0.4).p
    if (hlocal(h)[0] < hlocal(lip)[0] - 0.02) break
    lip = h
  }
  const philtrum = resample([top, add(lip, up, 0.006)], 12).map((q) => snap(f, q))
  const philR = philtrum.map(() => PHILTRUM_R)
  const grooves: Part[] = [tube('groove', philtrum.map((q) => add(q, gradient(f, ...q), -PHILTRUM_R * 0.3)), philR, 0)]
  // the fangs: each roots in the cavity's roof (upper) or floor (lower), found by a ray from the cavity's middle, and
  // hangs (or rises) from there, curving a little back and in toward its point
  const fangs: Part[] = []
  for (const g of FANGS)
    for (const side of [1, -1]) {
      const dir = g.upper ? up : mul(up, -1)
      const root = hitSurface(open, hat([g.at[0], -0.165, g.at[1] * side]), dir, 0.2).p
      const inward: V3 = [0, 0, -side]
      const tip = add(add(add(root, dir, -g.len), fwd, -0.008), inward, 0.004)
      const mid = add(add(root, dir, -g.len * 0.5), fwd, 0.001)
      fangs.push(tube('fang', [add(root, dir, 0.014), mid, tip], [g.r, g.r * 0.72, 0.0022], 0))
    }
  const teethField: Field = (x, y, z) => {
    let d = Infinity
    for (const t of fangs) d = Math.min(d, t.dist(x, y, z))
    return d
  }
  const tb = bounds(fangs, 0.01)
  const teethGeo = surfaceNets(teethField, tb.min, tb.max, TEETH_H)
  {
    const tp = teethGeo.attributes.position as THREE.BufferAttribute
    const col = new Float32Array(tp.count * 3)
    const [cw, cr] = [srgb(FANG_RGB), srgb(FANG_ROOT_RGB)]
    const c = new THREE.Color()
    for (let i = 0; i < tp.count; i++) {
      // warmer where it sinks into the gum
      const q: V3 = [tp.getX(i), tp.getY(i), tp.getZ(i)]
      c.copy(cw).lerp(cr, smooth(0.004, -0.006, open(...q))).toArray(col, i * 3)
    }
    teethGeo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  }
  const teeth: Nose = { p: mouthC, geometry: teethGeo }

  // the tear lines: from each eye's inner corner down the side of the muzzle, dropped onto the surface
  // (on the surface with the eye sockets cut, so the line runs down into the socket's edge under the eye)
  const socketed: Field = (x, y, z) => {
    let d = f(x, y, z)
    for (const o of orbits) d = smin(d, o.dist(x, y, z), ORBIT.blend)
    for (const s of sockets) d = -smin(-d, Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) - s.r, 0.02)
    for (const b of brows) d = smin(d, b.dist(x, y, z), BROW_OVER)
    return d
  }
  const tears = [1, -1].map((side) => {
    const onto = ([x, y]: [number, number]) => hitSurface(socketed, hat([x, y, 0]), hdir([0.35, 0, side]), 0.4).p
    let line = resample(TEAR.pts.map(onto), 16)
    for (let pass = 0; pass < 3; pass++) line = line.map((q, j) => (j === 0 || j === line.length - 1 ? q : snap(socketed, add(mul(q, 0.5), add(line[j - 1]!, line[j + 1]!), 0.25))))
    return line
  })


  /** the inked lines (see tileMaterial's `line`): the philtrum and the tear marks, each a polyline on the surface with
   * its half-width along it (0 … 1). (No furrow or inked creases between the brows: at tile size they read as cracked,
   * broken tiles; the frown is the brows' sculpted V.) */
  const inkLines = [
    // the philtrum stops just short of the nose
    { pts: philtrum, w: (u: number) => -PHILTRUM_LINE - 0.004 * (1 - smooth(0, 0.2, u)) },
    // the tear marks: bold at the eye's inner corner, tapering to a point at the top of the whisker pad
    ...tears.map((pts) => ({ pts, w: (u: number) => TEAR.w[0] + (TEAR.w[1] - TEAR.w[0]) * smooth(0, 1, u) })),
  ].map((l) => ({ ...l, n: l.pts.map((q) => gradient(f, ...q)), c: l.pts[Math.floor(l.pts.length / 2)]! }))
  /** the offset along the surface from p to the nearest inked line, and that line's half-width there (negated) */
  const lineAt = (p: V3): [number, number, number, number] => {
    let best: [number, number, number, number] = [0.1, 0, 0, 0]
    let bd = Infinity
    for (const l of inkLines) {
      if (len(sub(p, l.c)) > 0.15) continue
      for (let i = 0; i < l.pts.length - 1; i++) {
        const a = l.pts[i]!
        const ab = sub(l.pts[i + 1]!, a)
        const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
        const off = sub(add(a, ab, k), p)
        const dd = dot(off, off)
        if (dd >= bd) continue
        bd = dd
        const n = norm(add(mul(l.n[i]!, 1 - k), l.n[i + 1]!, k))
        const t = tangent(off, n)
        best = [t[0], t[1], t[2], -l.w((i + k) / (l.pts.length - 1))]
      }
    }
    return best
  }

  // whisker dots: tiny pits on the upper outer part of each pad
  const dots: V3[] = []
  for (const side of [1, -1])
    for (const d of WHISKER_DOTS) dots.push(hitSurface(f, hat([PAD_C[0], PAD_C[1], PAD_C[2] * side]), hdir(norm([d[0], d[1], d[2] * side])), 0.3).p)

  // paw toe creases: two short soft grooves down the front of each paw
  const toes: Part[] = []
  for (const k of LEGS) {
    const [x, , z] = ankle(k)
    for (const o of [-TOES.dz / 2, TOES.dz / 2]) {
      // from the top of the paw (on its cream, below the ankle) down its front
      // (starting below the ankle's orange, so the crease never crumples its tiles)
      const a = hitSurface(f, [x + PAW.fwd, 0.075, z + o], [1, 0.6, 0], 0.2).p
      const b = hitSurface(f, [x + PAW.fwd, 0.04, z + o], [1, 0.15, 0], 0.2).p
      // a soft, shallow crease: a wide tube centred a little outside the surface
      const out = (q: V3) => add(q, gradient(f, ...q), TOE.out)
      toes.push(tube('toe', [out(a), out(add(mul(a, 0.5), b, 0.5)), out(b)], TOE.r, 0))
    }
  }

  const near = (g: Part, p: V3, m: number) => Math.hypot(p[0] - g.bc[0], p[1] - g.bc[1], p[2] - g.bc[2]) - g.br < m
  const nearest = (list: Part[], p: V3, m: number) => {
    let d = 1
    for (const g of list) if (near(g, p, m)) d = Math.min(d, g.dist(...p))
    return d
  }

  /** the face carved into a field */
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      const p: V3 = [x, y, z]
      let d = base(x, y, z)
      for (const o of orbits) if (near(o, p, ORBIT.blend)) d = smin(d, o.dist(x, y, z), ORBIT.blend)
      for (const s of sockets) d = -smin(-d, Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) - s.r, 0.02)
      // the heavy brows over the sockets, jutting out over the tops of the eyes
      for (const b of brows) if (near(b, p, BROW_OVER)) d = smin(d, b.dist(x, y, z), BROW_OVER)
      if (Math.hypot(x - mouthC[0], y - mouthC[1], z - mouthC[2]) < MOUTH_REACH)
        d = smin(smin(smax(d, -mouthCut(x, y, z), MOUTH_BLEND), tongue.dist(x, y, z), 0.01), palate.dist(x, y, z), 0.02)
      for (const g of grooves) if (near(g, p, 0.05)) d = -smin(-d, g.dist(x, y, z), 0.008)
      for (const q of dots) {
        const r = len(sub(p, q))
        if (r < 0.03) d = -smin(-d, r - WHISKER_PIT, 0.004)
      }
      for (const t of toes) if (near(t, p, 0.03)) d = -smin(-d, t.dist(x, y, z), 0.007)
      // the pocket under the nose piece
      if (len(sub(p, nc)) < 0.12) d = Math.max(d, -Math.max(tri(p) + NOSE_TUCK, -base(x, y, z) - NOSE_POCKET, -ahead(p) - 0.06))
      return d
    }

  // the nose piece: the dome's surface a little proud (more over the middle), inside the triangle, a slab down into the
  // body, nostrils sunk in
  const proud = (p: V3) => NOSE_PROUD + NOSE_DOME * smooth(0, NOSE_DOME_W, -tri(p)) ** 0.7
  const noseField: Field = (x, y, z) => {
    const p: V3 = [x, y, z]
    const b = f(x, y, z)
    let d = b - proud(p)
    for (const o of nostrils) d = -smin(-d, o.dist(x, y, z), 0.004)
    return Math.max(d, tri(p), -b - NOSE_DEPTH, -ahead(p) - 0.06)
  }
  const box = 0.085
  const geometry = surfaceNets(noseField, sub(nc, [box, box, box]), add(nc, [box, box, box]), NOSE_H)
  const npos = geometry.attributes.position as THREE.BufferAttribute
  const colors = new Float32Array(npos.count * 3)
  const [cn, cd] = [srgb(NOSE_RGB), srgb(NOSTRIL_RGB)]
  const c = new THREE.Color()
  for (let i = 0; i < npos.count; i++) {
    const [x, y, z] = [npos.getX(i), npos.getY(i), npos.getZ(i)]
    const depth = proud([x, y, z]) - f(x, y, z)
    const t = nostrils.some((o) => o.dist(x, y, z) < 0.004) ? Math.min(1, Math.max(0, (depth - 0.0008) / 0.004)) : 0
    c.copy(cn).lerp(cd, t).toArray(colors, i * 3)
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const nose: Nose = { p: nc, geometry }

  /** the ink at p (see MOUTH_INK): the whisker dots, the tear lines, and round the mouth its dark lip line (the
   * cavity's distance, less its width) turning to the rose of its walls (the depth below the uncut surface) */
  const inkAt = (p: V3) => {
    let d = 1
    for (const q of dots) d = Math.min(d, len(sub(p, q)) - WHISKER_INK)
    d = Math.max(d, DARK_FLOOR)
    const mc = len(sub(p, mouthC)) < MOUTH_REACH ? mouthCut(...p) : 1
    // (gated well outside the lip line's edge, so the ink is continuous where it crosses zero: a gate just past LIP_W
    // made it jump from 1 to ~0 between neighbouring vertices, and the line's edge snapped to the mesh — a sawtooth)
    if (mc < 0.045) {
      // (the depth term only near the cavity: the carved eye sockets are below the uncut surface too)
      // (the depth counted from a little under the uncut surface: the lip's rounded edge dips under it, and stays dark)
      d = Math.min(d, Math.max(-0.03, mc - LIP_W + 2 * Math.min(0, f(...p) + LIP_ROLL)))
      // the tongue's top, lighter
      const td = tongue.dist(...p)
      if (td < 0.01) d = Math.min(d, -0.035 + (td - 0.002) * 3)
    }
    return d < 0.05 ? d : 1
  }
  /** a baked darkening in the toe creases, round the eyes in their sockets, and deep in the mouth */
  const shadeAt = (p: V3) => {
    const d = nearest(toes, p, 0.02)
    let sh = d > 0.01 ? 1 : 1 - 0.5 * (1 - smooth(-0.004, 0.01, d))
    sockets.forEach((so, i) => {
      const r = len(sub(p, so.c))
      if (r > so.r + SOCKET_SHADE.width) return
      const e = eyes[i]!
      const lid = Math.min(1, Math.max(0, dot(sub(p, e.p), e.up) / (0.06 * S)))
      const k = 1 - smooth(so.r - 0.004, so.r + SOCKET_SHADE.width, r)
      sh = Math.min(sh, 1 - SOCKET_SHADE.dark * k * (1 - SOCKET_SHADE.lid + SOCKET_SHADE.lid * lid))
    })
    if (len(sub(p, mouthC)) < MOUTH_REACH && mouthCut(...p) < 0.04) sh = Math.min(sh, 1 - MOUTH_BACK_SHADE * smooth(0.01, 0.06, -f(...p)))
    // the shadow under each heavy brow, over the eye: the frown's 'V' reads head-on in any light
    const l = hlocal(p)
    const az = Math.abs(l[2])
    if (l[0] > BROW_SHADE.x[0] && az > 0.02 && az < 0.21) {
      const below = lerpTable(BROW_LINE, az) - l[1]
      const k = smooth(0, 0.014, below) * (1 - smooth(BROW_SHADE.reach * 0.5, BROW_SHADE.reach, below)) * smooth(BROW_SHADE.x[0], BROW_SHADE.x[1], l[0])
      sh = Math.min(sh, 1 - BROW_SHADE.dark * k)
    }
    return sh
  }
  const mouth = [...philtrum, ...resample([hat([0.36, -0.165, 0]), hat([0.2, -0.165, 0.12])], 8), ...resample([hat([0.36, -0.165, 0]), hat([0.2, -0.165, -0.12])], 8)]
  return { eyes, nose, teeth, mouth, tears, carve, inkAt, lineAt, shadeAt }
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept, per bone (BONES order): a sparse fringe on the back line and the cheek ruffs; none on
 * the ears, legs or tail (single flat tiles along the round tail read as debris) */
const FLAP_KEEP = [0.5, 0.5, 0.1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]

/** the back's fringe: a tab every this far along the spine (x), an even run rather than a few loose tiles */
const SPINE_FLAPS = 0.07

/**
 * Silhouette flaps, grouped by the bone they ride on, thinned per bone (FLAP_KEEP). Only on the back line (body and
 * neck tops) and the cheek ruffs (the head's sides behind the eyes), and only on plain coat: none on the face, muzzle,
 * eyes, marks, cream (belly, throat), collar, tail or paws, so those outlines stay calm. Flaps lie back along the body.
 */
function bodyFlaps(body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[]): Flap[][] {
  const toward = norm([-1, -0.4, 0])
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => len(sub(p, a.p)) < a.r)) return null
      const r = regionAt(tiles, p)
      // plain coat only: none out of a dark mark (they read as torn paper) or off the cream and the collar
      if (r !== 'body') return null
      // nothing hanging over the collar
      const cl = collarLocal(p)
      if (collarSlab(cl) < 0.1 && collarRadial(cl) < 0.05) return null
      const b = dominant(weights(p))
      const l = hlocal(p)
      if (b === HEAD_BONE) {
        // the cheek ruffs only, framing the face: their outer sides, behind the eyes (so none stick out of the face
        // head-on), below the ears and in front of the back of the skull; sampled on the left cheek only and
        // mirrored (below), so the two ruffs match
        if (p[2] < 0 || l[2] < 0.2 || l[0] > -0.07 || l[0] < -0.17 || l[1] > -0.02 || l[1] < -0.2) return null
      } else if (len(l) < 0.34) return null
      // the back's fringe: a sparse run right along the spine (a few tiles off to its sides read as damage)
      else if ((b === 0 || b === 1) && (Math.abs(p[2]) > 0.025 || ((p[0] / SPINE_FLAPS) % 1 + 1) % 1 > 0.22)) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? PALETTE[r] : null
    },
    (p) => {
      const b = dominant(weights(p))
      if (b === HEAD_BONE) return norm([-0.6, -1, 0])
      return toward
    },
    23,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    // the body's and neck's: only along the top line
    if ((b === 0 || b === 1) && f.n[1] < 0.45) continue
    if (b === HEAD_BONE) {
      // the cheek ruffs' fringe small and lying back, so it frames the face without sticking out of it as tabs
      f.scale *= 0.75
      f.lift *= 0.6
    }
    if (f.n[1] > 0.6) {
      // small and nearly flat on top, so the back line stays smooth
      f.scale *= 0.6
      f.lift *= 0.4
    }
    out[b]!.push(f)
    // the right cheek's ruff mirrors the left's
    if (b === HEAD_BONE) {
      const m = (v: V3): V3 => [v[0], v[1], -v[2]]
      out[b]!.push({ ...f, p: m(f.p), n: m(f.n), dir: m(f.dir), spin: -(f.spin ?? 0), tilt: -(f.tilt ?? 0) })
    }
  }
  return out
}

// ── collar ──────────────────────────────────────────────────────────────────
/** the collar piece's mesh cell, and its region grid's cell: half a tile row, with the grid's rows starting on a band
 * edge, so every band is exactly its tile rows */
const COLLAR_MESH_H = 0.005
const COLLAR_VOX = TILE_H / 2

/** The collar, in its own frame (see COLLAR): skinned like the body, painted by band, its tile rows round the ring. */
export interface Collar {
  geometry: THREE.BufferGeometry
  tiles: Tiles
  /** collar-local → rest-pose jaguar space (a column-major 4×4, THREE.Matrix4.fromArray) */
  frame: number[]
}
export const COLLAR_PAPER = (): Paper => ({ ...JAGUAR_PAPER(), vox: COLLAR_VOX })

/** the body cut back under the collar, from COLLAR.tuck inside its edges, COLLAR.pocket deep */
const collarPocket =
  (base: Field): Field =>
  (x, y, z) => {
    const d = base(x, y, z)
    const l = collarLocal([x, y, z])
    if (collarRadial(l) > 0.02 || collarSlab(l) > 0.02) return d
    return Math.max(d, -Math.max(collarSlab(l) + COLLAR.tuck, -d - COLLAR.pocket))
  }

function collarPiece(plain: Field, weights: (p: V3) => Float64Array): Collar {
  // the coat's surface a little proud (fuller along the band's middle, dipping under the coat at its edges), inside the
  // slab and the reach, a slab down into the body
  const field: Field = (x, y, z) => {
    const l: V3 = [x, y, z]
    const sl = collarSlab(l)
    const out = Math.max(sl, collarRadial(l))
    if (out > 0.02) return out
    const b = plain(...collarWorld(l))
    const proud = -COLLAR.dip + (COLLAR.dip + COLLAR.proud) * smooth(0, COLLAR.edge, -sl) + COLLAR.bulge * smooth(0, COLLAR.round, -sl) ** 0.7
    return Math.max(b - proud, sl, -b - COLLAR.depth, collarRadial(l))
  }
  const R = COLLAR.reach + 0.02
  const geometry = surfaceNets(field, [-R, -0.02, -R], [R, COLLAR_H + 0.02, R], COLLAR_MESH_H)
  const pos = geometry.attributes.position as THREE.BufferAttribute
  // its tiles keep to the planes square to the ring's axis (never the one looking along it), so the rows run round
  const bias = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) bias.set([0.35, 0, 0.35], i * 3)
  geometry.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  addSkin(geometry, weights, collarWorld)
  // the bands, by collar-local y (the grid's cells centred on multiples of its cell, as the body's)
  const min: V3 = [-R, -1.5 * COLLAR_VOX, -R]
  const dims: V3 = [Math.ceil((2 * R) / COLLAR_VOX), Math.ceil((COLLAR_H + 0.05) / COLLAR_VOX), Math.ceil((2 * R) / COLLAR_VOX)]
  const data = new Uint8Array(dims[0] * dims[1] * dims[2])
  for (let j = 0; j < dims[1]; j++) {
    const y = min[1] + (j + 0.5) * COLLAR_VOX
    const row = Math.floor(y / TILE_H)
    const band = COLLAR_BANDS[row < COLLAR.rows[0]! ? 0 : row < COLLAR.rows[0]! + COLLAR.rows[1]! ? 1 : 2]!
    const r = REGIONS.indexOf(band)
    for (let k = 0; k < dims[2]; k++) for (let i = 0; i < dims[0]; i++) data[i + dims[0] * (j + dims[1] * k)] = r
  }
  const { o, x, y, z } = COLLAR_FRAME
  const frame = new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z)).setPosition(...o)
  return { geometry, tiles: { data, min, dims }, frame: frame.toArray() }
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Jaguar {
  /** the whole body, skinned to BONES; it carries `ink` (the whisker dots), `inkLine` (the mouth), `shade` (the ear
   * cups' and toe creases' baked shadow) and `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  nose: Nose
  /** the four fangs, one vertex-coloured piece riding the head */
  teeth: Nose
  collar: Collar
  /** silhouette flaps per bone */
  flaps: Flap[][]
}

function bounds(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  // nothing reaches below the ground or past the cheeks
  min[1] = Math.max(min[1]!, -0.03)
  min[2] = Math.max(min[2]!, -0.42)
  max[2] = Math.min(max[2]!, 0.42)
  return { min, max }
}

/**
 * Plane bias: the face's front keeps its tiles on the forward plane (x) down to the chin, so the rows run straight
 * across the muzzle head-on rather than seaming where it turns up (FACE_BIAS over head-local x FACE_SPAN) — but not
 * where the surface turns up to the forehead (FACE_UP), where the forward plane stretches the tiles; the paw fronts
 * likewise (PAW_BIAS), so the toe creases don't shatter them into three planes. The neck's sides keep theirs on the
 * side plane (z), so the collar's stepped edges aren't cut by a seam (NECK_BIAS); the belly's sides likewise down to
 * where it turns under (BELLY_BIAS); the flanks up toward the spine (BACK_BIAS), so the seam where the back's tiles
 * turn flat runs high along the back, near the outline from the side; the tail's sides too (TAIL_BIAS).
 */
const FACE_BIAS = 0.35
const FACE_SPAN: [number, number] = [0.1, 0.16]
const FACE_UP: [number, number] = [0.66, 0.84]
/** …and further back over the forehead above the eyes (FOREHEAD_SPAN, from head-local y FOREHEAD_Y up), so the
 * face's rows run on up the forehead and the seam where they turn onto the crown lies high on the dome, not across
 * the brow (the cheeks keep FACE_SPAN: forward-plane tiles on their sides stretch) */
const FOREHEAD_SPAN: [number, number] = [0.02, 0.1]
const FOREHEAD_Y: [number, number] = [0.03, 0.08]
const faceSpan = (hx: number, hy: number) => {
  const k = smooth(FOREHEAD_Y[0], FOREHEAD_Y[1], hy)
  return smooth(FACE_SPAN[0], FACE_SPAN[1], hx) * (1 - k) + smooth(FOREHEAD_SPAN[0], FOREHEAD_SPAN[1], hx) * k
}
/** …except on the muzzle (head-local x past MUZZLE_ZONE[0], y below MUZZLE_ZONE[1]): the whisker pads' tops beside
 * the nose keep the forward plane while they face it at all (BIAS_FACING), so their tiles lie in the rows of the
 * muzzle's front instead of standing up there in a tie between the forward and the upward plane */
const MUZZLE_ZONE: [number, number] = [0.14, 0.0]
/** the forehead's one seam: below this head-local height the face's tiles (the forward plane), above it the crown's
 * (the upward plane), pinned by a strong bias with a sharp step (w) across the front of the head (head-local |z| under
 * z[0], fading out by z[1]), so the two fields of rows meet on one clean line instead of flipping tile by tile over
 * the lumpy brows */
const FOREHEAD_SEAM = { y: 0.135, w: 0.006, k: 0.45, z: [0.13, 0.19] as [number, number] }
/** the seam's bias counts where the surface faces its plane at least this much (so the temples, facing the side, keep
 * the side plane: forward-plane tiles there stretch into glassy smears) */
const SEAM_FACING: [number, number] = [0.4, 0.6]
const PAW_BIAS = 0.4
const NECK_BIAS = 0.25
const BELLY_BIAS = 0.25
const BACK_BIAS = 0.22
const TAIL_BIAS = 0.18

/** a plane's bias only counts where the surface faces that plane at least this much (|n| component, faded over the
 * range), so no bias ever lays tiles on a plane the surface runs nearly edge-on to: those stretch into glassy shards */
const BIAS_FACING: [number, number] = [0.42, 0.62]
/** the jaw's and throat's undersides (head or neck, facing down past JAW_DOWN) keep their tiles on the side plane */
const JAW_BIAS = 0.4
const JAW_DOWN: [number, number] = [0.3, 0.5]
/** …where they face the side at least this much (|n.z|, faded): nearer the middle they keep their natural plane,
 * since side-plane tiles on a surface facing mostly down stretch into slivers under the chin */
const JAW_SIDE: [number, number] = [0.38, 0.55]
const CHIN_BIAS = 0.25
const CHIN_DOWN: [number, number] = [0.45, 0.65]
/** the face's bias fades where the surface turns down (the chin's and pads' undersides, n · head-up below −these) */
const FACE_DOWN: [number, number] = [0.3, 0.55]

export function buildJaguar(eyeScale: number, flapSettings: OutlineFlapSettings): Jaguar {
  const parts = bodyParts()
  const plain = jaguarField(parts)
  const { eyes, nose, teeth, mouth, tears, carve, inkAt, lineAt, shadeAt } = face(plain, eyeScale)
  const f = collarPocket(carve(plain))
  const b = bounds(parts, 0.04)
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  const weights = skinner(parts)
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute
  const under = underline(plain)
  const headUp = hdir([0, 1, 0])
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const bias = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    ink[i] = inkAt(p)
    inkLine.set(lineAt(p), i * 4)
    // the ear cups darken toward their deepest point, and the toe creases
    let sh = shadeAt(p)
    for (const e of EARS) {
      if (len(sub(p, e.solid.bc)) > e.solid.br) continue
      const k = Math.min(1, Math.max(0, -e.solid.dist(...p) / EAR_CUP_SHADE.depth))
      sh = Math.min(sh, 1 - EAR_CUP_SHADE.dark * k * k * (3 - 2 * k))
    }
    shade[i] = sh
    const w = weights(p)
    const n: V3 = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]
    const [hx, hy, hz] = hlocal(p)
    let legs = 0
    for (let j = 0; j < 4; j++) legs += w[UP_BONE + j]! + w[LOW_BONE + j]!
    const tail = w[TAIL_BONE]! + w[TAIL_BONE + 1]! + w[TAIL_BONE + 2]! + w[TAIL_BONE + 3]!
    const u = under(p[0])
    const facing = (a: number) => smooth(BIAS_FACING[0], BIAS_FACING[1], Math.abs(n[a]!))
    const nu = dot(n, headUp)
    bias[i * 3] =
      facing(0) *
      (FACE_BIAS *
        w[HEAD_BONE]! *
        faceSpan(hx, hy) *
        (1 - smooth(FACE_UP[0], FACE_UP[1], nu) * (1 - smooth(MUZZLE_ZONE[0] - 0.02, MUZZLE_ZONE[0] + 0.02, hx) * smooth(MUZZLE_ZONE[1] + 0.02, MUZZLE_ZONE[1] - 0.02, hy))) *
        (1 - smooth(FACE_DOWN[0], FACE_DOWN[1], -nu)) +
        PAW_BIAS * legs * smooth(PAW.top + 0.03, PAW.top - 0.01, p[1]) * smooth(0, 0.3, n[0]))
    // the underside of the jaw and the throat: on the side plane (z) down to near the bottom, so the big, gently
    // curving surface there isn't a field where the side and ground planes tie tile by tile, and the seam between
    // them runs along the underside, out of sight from the side and the front
    const jaw = (w[HEAD_BONE]! + w[1]!) * smooth(JAW_DOWN[0], JAW_DOWN[1], -n[1]!)
    bias[i * 3 + 2] =
      facing(2) *
      (w[0]! * (BELLY_BIAS * smooth(u + 0.2, u + 0.1, p[1]) + BACK_BIAS * smooth(u + 0.15, u + 0.25, p[1])) + NECK_BIAS * w[1]! + TAIL_BIAS * tail) +
      JAW_BIAS * jaw * smooth(JAW_SIDE[0], JAW_SIDE[1], Math.abs(n[2]!))
    // …and the chin's underside, nearer the middle, on the ground plane (y): one calm field of rows under the chin
    // rather than a tie with the forward plane
    bias[i * 3 + 1] = CHIN_BIAS * w[HEAD_BONE]! * smooth(CHIN_DOWN[0], CHIN_DOWN[1], -n[1]!) * smooth(JAW_SIDE[1], JAW_SIDE[0], Math.abs(n[2]!))
    // the forehead's seam: the face's plane below the line, the crown's above
    const seam = FOREHEAD_SEAM.k * w[HEAD_BONE]! * smooth(FOREHEAD_SEAM.z[1], FOREHEAD_SEAM.z[0], Math.abs(hz)) * smooth(-0.04, 0.02, hx)
    const above = smooth(FOREHEAD_SEAM.y - FOREHEAD_SEAM.w, FOREHEAD_SEAM.y + FOREHEAD_SEAM.w, hy)
    bias[i * 3] = bias[i * 3]! + seam * (1 - above) * smooth(SEAM_FACING[0], SEAM_FACING[1], Math.abs(n[0]))
    bias[i * 3 + 1] = bias[i * 3 + 1]! + seam * above * smooth(SEAM_FACING[0], SEAM_FACING[1], Math.abs(n[1]))
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  addSkin(body, weights)
  // marks keep off the face's features and the ears
  // (well clear of the eyes: on the brow ledge over them a spot foreshortens into an eyebrow-like dash)
  const brows = browParts()
  const keepOff = [...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), { p: nose.p, r: 0.09 }, ...tears.flat().map((p) => ({ p, r: 0.03 }))]
  const skip = (p: V3) => {
    if (keepOff.some((a) => len(sub(p, a.p)) < a.r)) return true
    const l = hlocal(p)
    // the head's marks: not on the cream muzzle, the lower cheeks or the ears
    // (nor between the eyes, where the brick grid's stagger turns a small spot into a 'T' right in the face, nor down
    // the nose bridge)
    // (the crown and forehead take the head's small dots: see markSites)
    if (len(sub(p, HEAD_C)) < 0.42 && (l[1] < -0.04 || l[0] > 0.24 || (l[0] > 0.12 && l[1] < 0.02) || (l[0] > 0.1 && Math.abs(l[2]) < 0.06 && l[1] < 0.16)))
      return true
    // (nor on the heavy brows, where a dot reads as an eyebrow)
    if (brows.some((b) => b.dist(...p) < 0.022)) return true
    return EARS.some((e) => e.solid.dist(...p) < 0.02)
  }
  const marks = markSites(plain, skip, under)
  // the grid's cells centred on multiples of VOX
  const gmin = b.min.map((v) => (Math.floor(v / VOX) - 0.5) * VOX) as V3
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - gmin[i]!) / VOX) + 1) as V3
  const tiles = paint(parts, plain, gmin, dims, { marks, under })
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), { p: nose.p, r: 0.12 }, ...mouth.map((p) => ({ p, r: 0.05 }))]
  return { body, tiles, eyes, nose, teeth, collar: collarPiece(plain, weights), flaps: bodyFlaps(body, tiles, flapSettings, weights, avoid) }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface JaguarPose {
  /** whole-body bob (model units), breath (a tiny vertical swell, about the ground) and shoulder roll (rad) */
  bob: number
  breath: number
  roll: number
  /** neck raise and head nod (rad, + = up), head turn (+ = toward the jaguar's left) */
  neck: number
  nod: number
  headYaw: number
  /** per ear [left, right]: lean back (rad) and splay outward (rad) */
  earBack: [number, number]
  earOut: [number, number]
  /** per tail bone (root → tip): swing to the side and lift (rad) */
  tailSwing: [number, number, number, number]
  tailLift: [number, number, number, number]
  /** per leg FL, FR, BL, BR: hip swing (+ = forward) and knee bend (+ = paw back) */
  hip: [number, number, number, number]
  knee: [number, number, number, number]
}

/** A clean standing pose: square on its paws, ears up, the tail curved up behind. */
export const FROZEN: JaguarPose = {
  bob: 0,
  breath: 1,
  roll: 0,
  neck: 0,
  nod: 0,
  headYaw: 0,
  earBack: [0, 0],
  earOut: [0, 0],
  tailSwing: [0, 0, 0, 0],
  tailLift: [0, 0, 0, 0],
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
}

/** one stride (s) */
export const STRIDE = 1.2
/** leg phases: diagonal pairs (FL with BR, FR with BL) move together */
const LEG_PHASE = [0, Math.PI, Math.PI, 0]

/** How much of each motion (1 = as designed), for the animation panel. */
export interface WalkAmount {
  breathe: number
  head: number
  ears: number
  tail: number
  legs: number
  knees: number
  stride: number
}
export const WALK_AMOUNT: WalkAmount = { breathe: 1, head: 1, ears: 1, tail: 1, legs: 1, knees: 1, stride: STRIDE }

/** a quick flick (0 → 1 → 0 over `w` s) every `period` s, starting at `at` */
const twitch = (t: number, period: number, at: number, w = 0.28) => {
  const u = (((t - at) % period) + period) % period
  return u < w ? Math.sin((Math.PI * u) / w) ** 2 : 0
}

/** The relaxed prowl on the spot, with a slow breath, twitching ears and a slow S-swinging tail. */
export function walkPose(t: number, headYaw = 0, a: WalkAmount = WALK_AMOUNT): JaguarPose {
  const ph = (2 * Math.PI * t) / a.stride
  const hip = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.4 : 0.36) * Math.sin(ph + o)) as JaguarPose['hip']
  // the knee folds while the leg swings forward, lifting the paw clear
  const knee = LEG_PHASE.map((o) => a.knees * 0.8 * Math.max(0, Math.cos(ph + o)) ** 1.3) as JaguarPose['knee']
  // the tail swings in a slow S (one swing per two strides), each bone lagging the one before
  const tp = ph / 2
  const tailSwing = [0, 1, 2, 3].map((j) => a.tail * (0.15 + 0.07 * j) * Math.sin(tp - 0.8 * j)) as JaguarPose['tailSwing']
  const tailLift = [0, 1, 2, 3].map((j) => a.tail * 0.06 * Math.sin(ph - 0.6 * j)) as JaguarPose['tailLift']
  return {
    // lowest when the legs are spread (twice a stride), so the planted paws stay on the ground
    bob: -0.012 * a.legs * (1 - Math.cos(2 * ph)),
    breath: 1 + a.breathe * 0.01 * Math.sin((2 * Math.PI * t) / 3.6),
    // the shoulders roll a little with each step
    roll: a.legs * 0.08 * Math.sin(ph),
    // the head low and steady, a slight nod
    neck: a.head * 0.03 * Math.sin(2 * ph + 1.1),
    nod: a.head * 0.075 * Math.sin(2 * ph + 0.4),
    headYaw,
    // the ears flick now and then, each on its own clock
    earBack: [a.ears * (0.04 + 0.28 * twitch(t, 2.9, 0.6)), a.ears * (0.04 + 0.28 * twitch(t, 3.7, 2.1))],
    earOut: [a.ears * (0.03 + 0.12 * twitch(t, 2.9, 0.62)), a.ears * (0.03 + 0.12 * twitch(t, 3.7, 2.12))],
    tailSwing,
    tailLift,
    hip,
    knee,
  }
}

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: JaguarPose) {
  const [root, neck, head, earL, earR] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  root.position.y = pose.bob
  root.rotation.set(pose.roll, 0, 0)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  neck.rotation.set(0, 0, pose.neck)
  head.rotation.set(0, -pose.headYaw, pose.nod, 'YZX')
  // + about x swings a left (+z) ear outward; + about z leans it back
  earL.rotation.set(pose.earOut[0], 0, pose.earBack[0])
  earR.rotation.set(-pose.earOut[1], 0, pose.earBack[1])
  // the tail runs back (−x): + about y swings it toward +z, − about z lifts it
  for (let j = 0; j < 4; j++) bones[TAIL_BONE + j]!.rotation.set(0, pose.tailSwing[j]!, -pose.tailLift[j]!, 'YZX')
  for (let i = 0; i < 4; i++) {
    bones[UP_BONE + i]!.rotation.set(0, 0, pose.hip[i]!)
    bones[LOW_BONE + i]!.rotation.set(0, 0, -pose.knee[i]!)
  }
}
