// PROTOTYPE — el jaguar, a powerful low-slung piñata jaguar, calm and proud at rest, snarling in its attack, built
// procedurally once, standing, then posed by bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a long barrel carried a little higher at the shoulders, a
//             moderate chest running back into a belly that tucks up toward the hind legs, shoulder and haunch masses
//             of about the same bulk round a slightly narrower waist, a thick muscular neck, a broad head about 30% of
//             the body's length (a low domed skull, flared cheek ruffs, a slim brow over each eye, a straight broad
//             nose bridge, a big cat's square muzzle of two tall whisker pads under the nose, the lower jaw with a
//             strong chin, a domed nose), small round cupped ears set wide, four sturdy legs (the front ones
//             long and thick under the lifted shoulders, set inboard of them, with an elbow and a wrist; the hind ones
//             with a stifle and an angled hock) ending in big round paws (flat soles, three toe lobes) and a long thick
//             tail curving up and back in a gentle S,
//             all blended with smooth-min. Eye sockets, the mouth (a slit between the lips, closed at rest, opened by
//             the jaw bone onto a cavity with the teeth, a tongue on its floor and the throat's back wall), the
//             philtrum's shallow crease, the throat's tuck under the jaw, the pocket under the nose piece and the pocket
//             under the collar are carved
//             into it; the brows are added over the sockets so they overhang the eyes. Ink (tileMaterial's `ink` and
//             `line`) draws the lips' dark rims round the front of the mouth, the cavity's dark and rose walls and
//             tongue, the philtrum, the tear marks and the ear cups' two pinks.
//             Jaguar space: +x forward (muzzle), +y up (the ground is y = 0), +z the jaguar's left.
//   nose    — a separately meshed domed nose pad (a rounded triangle, dusty rose, nostrils sculpted into it), riding the
//             head; the body is cut back under it, as the fox's nose.
//   teeth   — a full set (canines, incisors, small blunt upper premolars) on rose gums, two separately meshed pieces
//             rooted in the lips, the upper riding the head, the lower the jaw (see TEETH, GUM).
//   collar  — the one festive accent, a ring of three stepped bands round the base of the neck: its own paper piece
//             in its own frame, so its tile rows run round the ring (the body's rows run along the model's axes, and a
//             slanted band across them steps like a staircase); skinned to the same bones, the body cut back under it.
//   regions — a 3D grid of band regions painted per part: golden orange coat, cream muzzle, chin, throat, belly, inner
//             legs and paw fronts, and the signature rosettes (broken rings of small dark spots round a deeper orange
//             disc) over the flanks, shoulders and haunches, solid oval spots of mixed sizes on the flanks, back and
//             neck, small round spots down the legs, dense single-tile dots over the face, crown and cheeks, small
//             spots scattered toward the tail's dark tip, dark ear backs with a cream spot, pink ear cups. Marks are
//             laid on the tiles' rows (see Mark), so at tile size they read as ovals, and kept only where every frozen
//             view sees their tiles as tiles (see MARK_CAMS): spots, never stripes, slivers or bars.
//             ../paper/tileMaterial.ts lays paper tiles over it, one region per tile, so every edge steps like cut
//             paper.
//   skin    — body vertices are weighted to 17 bones (root, neck, head, both ears, a chain of four tail bones, and an
//             upper and a lower bone per leg) by how near they are to each group of parts; only the nearest leg counts.
//   flaps   — a sparse paper fringe at the silhouette only (../paper/flaps.ts outline mode): a few on the cheek ruffs
//             (the two mirrored) and along the tail's middle.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps, seeded } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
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
/**
 * The body's simplification (../paper/simplify.ts): the surface moves at most 0.006 (about half a mesher cell) with
 * the normals weighed 3, like the other animals', 115k → 21k triangles; the plane bias (the face's, breast's, jaw's
 * and forehead's tile planes), the baked shade (ear cups, toe creases) and the ink weigh too. At 0.005 with the
 * normals at 8 and every shaded vertex pinned it kept 30k and looked the same; without the plane bias it would
 * keep 3k fewer, but the tuned plane seams need it.
 */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.006, weights: { normal: 3, planeBias: 4, shade: 6, ink: 3, inkLine: 20 } }
/** the separately meshed pieces, on their own finer grids: the collar (COLLAR_MESH_H, 48k → 4k), the nose (NOSE_H,
 * 9k → 2k) and the teeth (TEETH_H, 19k → 5k: they only show in the open mouth), the last two weighing their vertex
 * colours. (At 0.003, 0.0012 and 0.0015 with the normals at 8 they kept 16k between them and looked the same.) */
const PIECE_SIMPLIFY: Record<'collar' | 'nose' | 'teeth', SimplifySettings> = {
  collar: { error: 0.005, weights: { normal: 3, planeBias: 4 } },
  nose: { error: 0.002, weights: { normal: 4, color: 8 } },
  teeth: { error: 0.003, weights: { normal: 4, color: 8 } },
}
/** Vertices this close to an ink feature (the mouth's lip line, the whisker dots, the tears, the ear cups' edge) keep
 * the fine mesh's spacing: their looks are interpolated between vertices. So do the toe creases' (shadeAt), which
 * went ragged unpinned; the ear cups' shade is only weighed (pinned, they kept ~1.4k more triangles for nothing). */
const INK_KEEP = 0.015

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
export const hat = (l: V3): V3 => add(HEAD_C, hdir(l), HEAD_K)
const hr = (r: V3): V3 => mul(r, HEAD_K)
/** jaguar space → head-local */
export const hlocal = (p: V3): V3 => {
  const q = mul(sub(p, HEAD_C), 1 / HEAD_K)
  return [q[0] * HC + q[1] * HS, -q[0] * HS + q[1] * HC, q[2]]
}
const HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
/** the skull: broad and fairly low (a big cat's, not a kitten's dome), one round dome from the forehead over the
 * crown into the sides (a flat top cut into it left a brim across the forehead) */
const CRANIUM_R: V3 = [0.215, 0.172, 0.19]
/** the whisker pads (head-local centre, z per side, and radii): broad, tall and square in front, a big cat's blunt
 * upper lip hanging below the nose (their fronts flush with the nose pad, so the muzzle ends in a near-vertical plane,
 * not a wedge); a big cat's muzzle, set well forward of the eyes (v2's read as a pug's) */
const PAD_C: V3 = [0.282, -0.09, 0.064]
const PAD_R: V3 = [0.076, 0.078, 0.088]
/** the lower jaw, closed (the lower lip meets the upper along the mouth slit, see MOUTH; the jaw bone opens it), and
 * the strong, deep, square chin at its front, set back a little behind the upper lip */
const JAW_C: V3 = [0.13, -0.172, 0]
const JAW_R: V3 = [0.172, 0.056, 0.12]
const CHIN_C: V3 = [0.245, -0.207, 0]
const CHIN_R: V3 = [0.068, 0.052, 0.08]
/** the jaw's lower edge: a firm ridge per side from the jaw's angle to the chin (head-local, z per side), so in
 * profile the lower jaw has a line under it instead of one soft bulb */
const MANDIBLE = { pts: [[-0.04, -0.188, 0.11], [0.12, -0.211, 0.085], [0.245, -0.228, 0.045]] as V3[], r: [0.034, 0.03, 0.028], blend: 0.03 }
/** the cheek ruffs: the jowl, and the ruff flaring out and back behind the jaw's corners (head-local centre, z per
 * side, radii), so head-on the head is widest low and angular rather than a round ball */
const JOWL = { c: [-0.04, -0.08, 0.125] as V3, r: [0.14, 0.12, 0.1] as V3 }
const RUFF = { c: [-0.085, -0.12, 0.192] as V3, r: [0.095, 0.098, 0.066] as V3, blend: 0.05 }
/** the nose dome, on top of the muzzle's tip between the pads' tops */
const NOSE_DOME_C: V3 = [0.268, -0.027, 0]
const NOSE_DOME_R: V3 = [0.05, 0.042, 0.07]
/** the brow: a slim, soft ridge over each eye from the temple to the top of the nose bridge (head-local, z per side:
 * outer end, middle, inner end, and their radii), just enough to shade the eye (a thick brow ledge read as a silly
 * scowl); nearly level, so the resting face is calm. It is added after the eye sockets are carved (BROW_OVER), so the
 * socket doesn't cut it away; in the attack its skin is drawn down by the brow bones. */
const BROW = {
  pts: [
    [0.14, 0.098, 0.19],
    [0.215, 0.078, 0.115],
    [0.252, 0.066, 0.045],
  ] as V3[],
  r: [0.012, 0.016, 0.011],
  blend: 0.04,
}
/** the brow ridge's middle line head-on (head-local |z| → y), for the shadow under it */
const BROW_LINE: [number, number][] = [...BROW.pts].reverse().map((p) => [p[2], p[1]])
/** the shadow under the brows: how dark, how far down under the ridge's middle line it reaches (head-local), and
 * over what head-local x it fades in (the front of the face only) */
const BROW_SHADE = { dark: 0.16, reach: 0.04, x: [0.08, 0.14] as [number, number] }
/** the brow's overhang is blended over the carved socket this softly */
const BROW_OVER = 0.03
/** the forehead: a low dome between the brows and the ears, rising above the nose bridge (so there is a stop where the
 * bridge meets it, as in a big cat) */
const FOREHEAD_C: V3 = [0.075, 0.105, 0]
const FOREHEAD_R: V3 = [0.12, 0.065, 0.12]
/** the broad, straight nose bridge, from the stop between the brows down to the nose pad */
const BRIDGE = { from: [0.15, 0.045, 0] as V3, to: [0.272, 0.028, 0] as V3, r: [0.058, 0.052] as [number, number], blend: 0.04 }

/** the face plate: the broad front of the face round the eyes (head-local centre and radii), flatter than the cranium
 * so the eyes on it look forward */
const FACE_C: V3 = [0.06, 0.02, 0]
const FACE_R: V3 = [0.15, 0.09, 0.22]
/** blended wide, so the face runs into the cranium as one dome with no crease along its top */
const FACE_BLEND = 0.12

/**
 * The mouth, closed at rest (the calm default face): the lips meet along a thin slit (head-local: its height at the
 * front `y`, rising `rise` toward the corners; half its gap `gap`, about a mesh cell each side so the mesher keeps the
 * lips apart), cut round the front of the muzzle and back along the jaw to the corners, inside the footprint ellipse
 * `foot` (x, z centre and radii). Behind the lips a flat cavity (POCKET) holds the teeth, the tongue on its floor and
 * the throat's back wall. The jaw bone (JAW_HINGE) opens it for the attack's snarl: everything under the slit rides
 * the jaw, the cavity's periphery stretches between (inked dark rose, so it never shows stretched tiles).
 */
const MOUTH = { y: -0.168, rise: -0.022, gap: 0.0135, foot: { c: [0.2, 0] as [number, number], r: [0.168, 0.138] as [number, number] }, blend: 0.008 }
/** the slit's height (head-local) along the muzzle and across it: head-on a soft 'ω' — up a little under the philtrum,
 * down round each whisker pad's lower curve — and dropping a touch toward the corners (never curling up: a smile) */
const mouthY = (x: number, z = 0) =>
  MOUTH.y + MOUTH.rise * smooth(0.24, 0.08, x) + (0.008 * Math.exp(-((z / 0.022) ** 2)) - 0.0035 * Math.exp(-(((Math.abs(z) - 0.07) / 0.03) ** 2))) * smooth(0.18, 0.27, x)
/** the slit's half-gap: narrower toward the corners, where the jaw's small turn at rest (JAW_SHUT) closes it less */
const mouthGap = (x: number) => MOUTH.gap * (0.36 + 0.64 * smooth(0.12, 0.3, x))
/** the cavity behind the lips (head-local ellipsoids): the front, between the canines, and the wider back, where the
 * back teeth are */
const POCKET: { c: V3; r: V3 }[] = [
  { c: [0.24, mouthY(0.24), 0], r: [0.05, 0.024, 0.075] },
  { c: [0.15, mouthY(0.15), 0], r: [0.11, 0.03, 0.095] },
]
/** the jaw's hinge (head-local), well back under the eye: the lower jaw turns about it */
const JAW_HINGE: [number, number] = [-0.02, -0.125]
/** the tongue, lying on the cavity's floor (head-local centre and radii), inked a lighter rose */
const TONGUE_C: V3 = [0.19, -0.197, 0]
const TONGUE_R: V3 = [0.075, 0.016, 0.042]
/**
 * The full set of teeth (head-local root → tip, z per side, and root radius in world units): the upper canines hang
 * from inside the upper lip so only their tips peek below it at rest (the lip bones lift it off them in the snarl);
 * six small upper incisors between them, hidden in the lip; the lower canines and six incisors stand in the lower lip,
 * uncovered as it is drawn down; two back teeth a side above (the premolars / carnassials), in the upper lip's edge
 * behind the canine (lower ones, standing in the cavity's floor beside the tongue, read as loose).
 * Each is meshed rooted in its gum, so none looks stuck on.
 */
export interface Tooth {
  root: V3
  tip: V3
  r: number
  upper: boolean
  /** a blunt, rounded crown (the back teeth: small premolars, not a second pair of fangs) */
  blunt?: boolean
}
export const TEETH: Tooth[] = (() => {
  const out: Tooth[] = []
  const both = (t: Tooth) => {
    out.push(t)
    out.push({ ...t, root: [t.root[0], t.root[1], -t.root[2]], tip: [t.tip[0], t.tip[1], -t.tip[2]] })
  }
  // the canines: the uppers long and curving back, the lowers about 60% of their showing length
  // (right behind the lips' front, so the snarl bares them there, not deep in the mouth)
  // (their tips only just into the slit: longer, the shut lower lip closed over them and they poked through its skin
  // as two bumps on the chin)
  both({ root: [0.304, -0.11, 0.057], tip: [0.298, -0.174, 0.053], r: 0.017, upper: true })
  both({ root: [0.282, -0.218, 0.047], tip: [0.288, -0.19, 0.044], r: 0.013, upper: false })
  // the incisors, in a shallow arc between the canines, their tips just inside the lips (hidden at rest)
  for (const z of [0.011, 0.023, 0.035]) {
    both({ root: [0.318 - 4 * z * z, -0.13, z], tip: [0.319 - 4 * z * z, -0.151, z], r: 0.0058, upper: true })
    both({ root: [0.297 - 4 * z * z, -0.206, z * 0.92], tip: [0.299 - 4 * z * z, -0.187, z * 0.92], r: 0.0052, upper: false })
  }
  // the back teeth, in the cavity behind the canines: small blunt premolars, a little shorter each further back
  // (the upper ones in the lip's edge just behind the canine, bared with it as the lip lifts: hung from the cavity's
  // deep roof, lost in its shadow, they read as loose; long pointed ones there read as a second pair of fangs)
  for (const [x, z, drop] of [
    [0.268, 0.063, 0.001],
    [0.25, 0.067, -0.001],
    [0.233, 0.07, -0.003],
  ] as [number, number, number][])
    both({ root: [x, -0.14, z], tip: [x, mouthY(x, z) + mouthGap(x) - drop, z - 0.001], r: 0.0068, upper: true, blunt: true })
  return out
})()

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
/** the cream toe cap's top: a tile row's edge (6 rows) */
const PAW_CAP = 0.15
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
/** the cupped front (see the burro): a narrower tube just in front of the face, sunk in (fractions of the ear's radius),
 * carved with a soft round lip (blend); its pink ink reaches a little past the hollow's edge (ink, × its half-width),
 * over the lip's inner curve, and pink tiles further, over the lip's crest (tiles) */
const EAR_CUP = { r: 0.62, depth: 0.74, blend: 0.02, ink: 1.08, tiles: 1.3 }
const EAR_CUP_SHADE = { dark: 0.62, depth: 0.028 }
/** how far the cupped face turns outward from straight ahead (rad) */
const EAR_FACE = 0.35
/** the cup's depth along the ear (0 root … 1 tip): none at the root and the tip */
const earCupEnv = (u: number) => smooth(0.05, 0.35, u) * (1 - smooth(0.75, 0.97, u))
/** how far outside the cup's hollow (by the ear tube's PartInfo; negative inside), inside the raised golden rim round
 * it (`k` < 1: a little inside its edge) */
function earCupOut(info: PartInfo, k = 1) {
  const R = lerpTable(EAR_R, info.t)
  const e = earCupEnv(info.t)
  const halfWidth = R * Math.sqrt(Math.max(0, 2 * EAR_CUP.r * EAR_CUP.depth * e - (EAR_CUP.depth * e) ** 2))
  return Math.max(-0.3 * R * k - info.r * Math.cos(info.a), Math.abs(info.r * Math.sin(info.a)) - halfWidth * 0.95 * k)
}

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
  const base = hat([-0.07, 0.15, 0.165 * side])
  const d = norm([-0.15, 1, 0.46 * side])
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
  return { part: { ...solid, dist: (x, y, z) => -smin(-solid.dist(x, y, z), cup.dist(x, y, z), EAR_CUP.blend) }, solid, cup, base, dir: d }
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
  parts.push(ellipsoid('forehead', hat(FOREHEAD_C), hr(FOREHEAD_R), 0.14, HEAD_AXES))
  // the short broad nose bridge (the heavy brows are added over the carved sockets: see browParts)
  parts.push(tube('bridge', [hat(BRIDGE.from), hat(BRIDGE.to)], [BRIDGE.r[0] * HEAD_K, BRIDGE.r[1] * HEAD_K], BRIDGE.blend))
  // the short square muzzle, two tall whisker pads, the lower jaw with its strong chin, and the nose dome
  parts.push(ellipsoid('muzzle', hat([0.195, -0.06, 0]), hr([0.165, 0.1, 0.15]), 0.08, HEAD_AXES))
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

/** the throat's tuck (head-local centre and radii, and its blend): carved up from under the jaw behind the chin, so in
 * profile the underline rises from the chin's square end back to the throat before it drops into the neck (the neck's
 * blend filled it in flat from the chin back, a pelican's pouch) */
const THROAT = { c: [0.03, -0.3, 0] as V3, r: [0.17, 0.085, 0.16] as V3, blend: 0.03 }

/** The body's field: everything but the legs blended in order, the legs unioned with each other (LEG_UNION_K), then
 * that blended onto the body with the legs' own fillet. */
export function jaguarField(parts: Part[]): Field {
  const legs = parts.filter((p) => p.name.startsWith('leg'))
  const body = fieldOf(parts.filter((p) => !p.name.startsWith('leg')))
  const tuck = ellipsoid('throat', hat(THROAT.c), hr(THROAT.r), 0, HEAD_AXES)
  return (x, y, z) => {
    let b = body(x, y, z)
    if (Math.hypot(x - tuck.bc[0], y - tuck.bc[1], z - tuck.bc[2]) - tuck.br < THROAT.blend) b = smax(b, -tuck.dist(x, y, z), THROAT.blend)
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
  proud: 0.001,
  bulge: 0.0005,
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
  /** how far off its tangent plane it paints (default MARK_DEPTH) */
  depth?: number
  /** paints only the tiles of its own plane (see paint's lift axis): a head dot never spills onto the next plane's
   * tile across a seam, which read as a two-tile dash or an 'L' */
  strict?: boolean
}

/** how far off its tangent plane a mark still paints: enough for its ovals to wrap a leg's curve */
const MARK_DEPTH = 0.035
/** how far a mark reaches from its centre */
const markReach = (m: Mark) => Math.max(...m.lobes.map(([a, b, A, B]) => Math.hypot(a, b) + Math.max(A, B)))

/** The region a mark paints at p, or null. */
function markRegion(marks: Mark[], p: V3, ax = -1): Region | null {
  for (const m of marks) {
    if (m.strict && ax !== m.plane) continue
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
    if (Math.abs(off) > (m.depth ?? MARK_DEPTH)) continue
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
function rowFrame(n: V3, forced?: 0 | 1 | 2): { u: V3; v: V3; stack: 0 | 1; plane: 0 | 1 | 2 } {
  const an = n.map(Math.abs)
  const plane = forced ?? (an[0]! >= an[1]! && an[0]! >= an[2]! ? 0 : an[1]! >= an[2]! ? 1 : 2)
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
/** a head dot's tile must pick its plane by at least this much over the next (tileMaterial's per-tile nudge is ±0.15),
 * on a plane the surface faces at least this much (a dot across a seam splits into an 'L'; on stretched tiles it draws
 * out into a dash) */
const PLANE_MARGIN = 0.18
const PLANE_FACING = 0.55

/**
 * The frozen views' cameras (JaguarStage's VIEWS: front, side, three-quarter, rear) and the head's turn in each: a
 * mark is kept only where each of them either doesn't see it (turned away, or behind the body) or sees its tile as a
 * tile — at least SEEN.thin of a tile's height thick and at most SEEN.stretch times longer than thick. A tile the
 * camera sees at a slant near the outline is a thin sliver, and a few dark ones read as tiger stripes down the head's
 * or the shoulders' edge; one stretched over a slant (a plane the surface is steeply turned from) reads as a dash.
 */
const MARK_CAMS: { p: V3; yaw: number; thin: number; aspect: number; shear: number }[] = [
  { p: [5.4, 0.92, 0], yaw: 0, thin: 0.2, aspect: 3.6, shear: 0.55 },
  { p: [-0.08, 0.82, 4.8], yaw: 0.32, thin: 0.15, aspect: 4, shear: 0.75 },
  { p: [3.05, 1.72, -2.9], yaw: -0.15, thin: 0.15, aspect: 4, shear: 0.75 },
]
const SEEN = { stretch: 1.5 }
/** a head dot the front camera sees at a slant (thinner than `thin` of a tile, or drawn out past `aspect`) is foreshortened
 * toward the head's outline: those keep well apart across the front view (screen x ≈ z, y ≈ y: an ellipse of these
 * radii), since a column of them one over the other reads as a tiger's stripe down the cheek */
const SLANT = { thin: 0.6, aspect: 1.8, z: 0.045, y: 0.075 }
/** see viewClear */
const VIEW_GAP = 0.036
/** the back's top spots (see markSites): from the rump (x) to the withers, how far apart (past their widths), and how
 * thin, drawn out and sheared the three-quarter view may see one (see tileSeen) */
const BACK_SPOTS = { from: -0.66, to: 0.4, gap: 0.022, thin: 0.12, aspect: 5, shear: 0.9 }
/** the two big solid spots (see markSites): on the top of the upper back behind the collar (x, rows, half-width), and
 * on the crown between the ears (head-local direction from the head's centre, rows, half-width, the dots' clearance) */
const BIG_SPOTS = {
  back: { x: 0.28, rows: 4 as const, A: 0.06 },
  crown: { dir: [0.12, 1, 0] as V3, rows: 3 as const, A: 0.045, gap: 0.03 },
}
function markSites(
  f: Field,
  skip: (p: V3) => boolean,
  under: (x: number) => number,
  planeOf: (p: V3, n: V3, margin?: number, facing?: number) => number,
  eyes: V3[],
): Mark[] {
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
  // (on the plane the paper picks there, if given: where a bias turns the tiles onto another plane than the one the
  // surface faces most, a mark laid on that one has its rows the wrong way)
  const frame = (p0: V3, mid = false, plane?: 0 | 1 | 2) => {
    const n0 = gradient(f, ...p0)
    const { stack } = rowFrame(n0, plane)
    const c = snapToRows(f, p0, stack, mid)
    const n = gradient(f, ...c)
    return { c, n, ...rowFrame(n, plane) }
  }
  /** a solid spot of `rows` tile rows (2, 3 or 4) and about A wide (wide enough that even its outer rows are two
   * tiles, so it never steps into a '+'): one plain oval (a second oval overlapping one end, a bean, read as a bar) */
  const spot = (p0: V3, rows: 1 | 2 | 3 | 4, A: number, onPlane?: 0 | 1 | 2): Mark => {
    const { c, n, u, v, plane } = frame(p0, rows % 2 === 1, onPlane)
    // tall enough to take in its outer rows' middles well inside the oval
    const B = rows * TILE_H * 0.5 + 0.008
    const lobes: Mark['lobes'] = [[0, 0, A, B]]
    return { c, n, u, v, plane, region: 'rosette', lobes }
  }
  /** a single dot's centre moved onto a region cell's edge along its row (its half-width, HEAD_DOTS.A, just over half a
   * cell): it paints exactly the two cells either side (a bit under a tile's width), so it takes one tile, never two
   * (centred on a cell, it took three cells, often two tiles: a dash); then back onto the surface along its plane */
  const oneTile = (m: Mark) => {
    const ra = m.plane === 2 ? 0 : 2
    m.c[ra] = (Math.round(m.c[ra]! / VOX - 0.5) + 0.5) * VOX
    for (let it = 0; it < 4; it++) m.c[m.plane] = m.c[m.plane]! - f(...m.c) / (gradient(f, ...m.c)[m.plane]! || 1)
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
      const b = side > 0.8 ? spot(p, 3, BLOB.side + rand() * 0.004) : spot(p, 2, (side > 0.45 ? BLOB.diag : BLOB.top) + rand() * 0.005)
      // (a fragment a view sees edge-on, at the body's outline, is left out: there it read as a stripe)
      if (seenWell(b.c, b.n, b.plane, false, false, extent(b))) out.push(b)
    }
    // many jaguar rosettes hold a dot, a little off centre
    if (rand() < 0.6) {
      const d = spot(add(c, u, (rand() - 0.5) * 0.03), 2, 0.026)
      if (seenWell(d.c, d.n, d.plane, false, false, extent(d))) out.push(d)
    }
    const R = r - BLOB.hw
    out.push({ c, n, u, v, plane, region: 'deep', lobes: [[0, 0, R, R * 0.92]] })
    return out
  }
  /** does the camera at `cam` (rest space) see the tile of `plane` at surface point p (normal n) as a tile (or not at
   * all)? The tile's two edges, lifted from its plane onto the tangent plane as the paper lays it: hidden if the
   * surface faces away at all four of its corners (one turned away at its middle can still straddle the outline, a
   * sliver there); else, seen from the camera, at least `thin` of a tile's height thick, drawn out no more than
   * `aspect` and not stretched (SEEN.stretch), unless the body hides it (sphere-traced toward the camera). */
  const tileSeen = (p: V3, n: V3, plane: 0 | 1 | 2, cam: V3, thin: number, aspect: number, ext: [number, number] = [TILE_W / 2, TILE_H / 2], shearMax = 0.75) => {
    const d = norm(sub(cam, p))
    // the plane's in-plane axes (tileMaterial's planeUv: x → (z, y), y → (z, x), z → (x, y))
    const U: V3 = plane === 2 ? [1, 0, 0] : [0, 0, 1]
    const V: V3 = plane === 1 ? [1, 0, 0] : [0, 1, 0]
    const lift = (a: V3, k: number): V3 => {
      const t: V3 = [...a]
      t[plane] = t[plane]! - dot(a, n) / n[plane]!
      return mul(t, k)
    }
    const eu = lift(U, TILE_W / 2)
    const ev = lift(V, TILE_H / 2)
    // (the corners of the whole mark, for a spot bigger than a tile: one centred just past the outline wraps round it)
    const [cu, cv] = [lift(U, Math.max(ext[0], TILE_W / 2)), lift(V, Math.max(ext[1], TILE_H / 2))]
    const corners = [add(add(p, cu), cv), add(add(p, cu), cv, -1), add(add(p, cu, -1), cv), add(add(p, cu, -1), cv, -1)]
    if (dot(n, d) < 0 && corners.every((q) => dot(gradient(f, ...q), d) < 0)) return true
    const pu = tangent(eu, d)
    const pv = tangent(ev, d)
    const long = 2 * Math.max(len(pu), len(pv))
    const thick = (4 * len(cross(pu, pv))) / long
    // (and a spot bigger than a tile, drawn out as a whole: four rows seen at a slant are a bar)
    const [su, sv] = [tangent(cu, d), tangent(cv, d)]
    const sLong = 2 * Math.max(len(su), len(sv))
    const sAspect = sLong / ((4 * len(cross(su, sv))) / sLong)
    // (nor sheared: a tile on a slope turned from the camera both ways, its edges seen at a sharp angle, is a slash)
    const shear = Math.abs(dot(pu, pv)) / (len(pu) * len(pv) || 1)
    if (dot(n, d) > 0 && thick > thin * TILE_H && long < SEEN.stretch * TILE_W && long < aspect * thick && sAspect < aspect && shear < shearMax) return true
    // a sliver or a smear, unless the body hides it from the camera
    for (let t = 0.012; t < 1.2; ) {
      const v = f(...add(p, d, t))
      if (v < -0.002) return true
      t += Math.max(v, 0.006)
    }
    return false
  }
  /** a mark's reach along its rows and up the stack (its first oval) */
  const extent = (m: Mark): [number, number] => [m.lobes[0]![2], m.lobes[0]![3]]
  /** every frozen view sees p's tile well (see MARK_CAMS); on the head, with its turn in each view; `mirrored`: the
   * same for its mirror image across the middle (the views seen mirrored) */
  const seenWell = (p: V3, n: V3, plane: 0 | 1 | 2, head: boolean, mirrored = false, ext?: [number, number]) =>
    MARK_CAMS.every(({ p: cam, yaw, thin, aspect, shear }) =>
      [1, ...(mirrored ? [-1] : [])].every((s) => {
        const c: V3 = [cam[0], cam[1], cam[2] * s]
        // (the coat's spots, two to four rows tall and wider, stricter: a bigger mark reaches further round toward the
        // outline from its centre)
        if (!head) return tileSeen(p, n, plane, c, Math.max(thin, 0.3), Math.min(aspect, 1.8), ext, shear)
        // the camera in the head's rest frame: the head turns by −yaw about y at the poll (see applyPose)
        const y = yaw * s
        const q = sub(c, POLL)
        return tileSeen(p, n, plane, add(POLL, [q[0] * Math.cos(y) + q[2] * Math.sin(y), q[1], -q[0] * Math.sin(y) + q[2] * Math.cos(y)]), thin, aspect, undefined, shear)
      }),
    )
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
  // one big spot on the top of the upper back, just behind the collar: seen from above and behind, the withers
  // otherwise read as a plain orange yoke under the collar (placed before the scattered spots, which keep clear of it)
  {
    const { p } = hitSurface(f, [BIG_SPOTS.back.x, axisY, 0], [0, 1, 0], 0.6)
    const m = spot(p, BIG_SPOTS.back.rows, BIG_SPOTS.back.A, 1)
    m.strict = true
    if (offCollar(m.c, BIG_SPOTS.back.A)) marks.push(m)
  }
  // spots of mixed sizes scattered over the flanks, the back between the rosettes, the shoulders and the rump, down
  // to the belly's cream
  for (let i = 0; i < 3000; i++) {
    // (on up the neck to behind the ears: the collar keeps them off it)
    const x = -0.72 + rand() * 1.38
    const th = rand() * Math.PI * 0.72
    const { p, n } = hitSurface(f, [x, axisY, 0], [0, Math.cos(th), Math.sin(th) * (rand() < 0.5 ? 1 : -1)], 0.6)
    const u = rand()
    const rows = u < 0.3 ? 4 : u < 0.9 ? 3 : 2
    // about as wide as tall, so none reads as a bar
    const A = rows === 4 ? 0.05 + rand() * 0.006 : rows === 3 ? 0.042 + rand() * 0.005 : 0.032 + rand() * 0.004
    // (none on the back's top face: seen from the side it foreshortens them into bars)
    if (p[1] < under(p[0]) + BELLY_H + 0.04 || n[1] > 0.7 || !onPlane(n) || skip(p) || !offCollar(p, A * 1.5) || !far(p, 0.028 + A)) continue
    const m = spot(p, rows, A)
    // (none a view sees edge-on at the body's outline: head-on, a column of those down the shoulder read as stripes)
    if (seenWell(m.c, m.n, m.plane, false, false, extent(m))) keep(m, p, 0.028 + A)
  }
  // the back's top, withers to rump: round spots of mixed sizes on the top plane's tiles (a jaguar's back is as spotted
  // as its flanks; bare, it read as a plain orange saddle from above and behind). The side view sees the top face
  // edge-on, so it is left out of the test: there they show only as the odd dark tick along the back line. The
  // three-quarter view sees the top face low (about 12° up), so there it allows a spot drawn out and sheared
  // (flattened, as a real cat's back is from that angle), only not a sliver (BACK_SPOTS).
  const seenFromAbove = (m: Mark) =>
    [MARK_CAMS[0]!, MARK_CAMS[2]!].every(({ p: cam }) =>
      [1, -1].every((s) => tileSeen(m.c, m.n, m.plane, [cam[0], cam[1], cam[2] * s], BACK_SPOTS.thin, BACK_SPOTS.aspect, extent(m), BACK_SPOTS.shear)),
    )
  for (let i = 0; i < 2000; i++) {
    const x = BACK_SPOTS.from + rand() * (BACK_SPOTS.to - BACK_SPOTS.from)
    const th = rand() * Math.PI * 0.3
    const { p, n } = hitSurface(f, [x, axisY, 0], [0, Math.cos(th), Math.sin(th) * (rand() < 0.5 ? 1 : -1)], 0.6)
    const u = rand()
    const rows = u < 0.2 ? 3 : 2
    const A = rows === 3 ? 0.038 + rand() * 0.005 : 0.027 + rand() * 0.004
    // (where the paper picks the top plane clearly, and on its tiles only: across the seam down to the flank a spot
    // split into an 'L')
    const plane = planeOf(p, n, HEAD_DOTS.margin, 0.55)
    if (n[1] <= 0.7 || plane !== 1 || skip(p) || !offCollar(p, A * 1.5) || !far(p, BACK_SPOTS.gap + A)) continue
    const m = spot(p, rows, A, 1)
    m.strict = true
    if (seenFromAbove(m)) keep(m, p, BACK_SPOTS.gap + A)
  }
  // the legs' outer, front and back faces: small round spots from the thigh down to above the paw — two rows and
  // about two tiles on the upper leg, single tiles below the knee — thinning out toward the cream paw
  for (const k of LEGS) {
    for (let i = 0; i < 900; i++) {
      const t = 0.05 + rand() * 0.8
      if (rand() > 1 - 0.55 * t) continue
      const q = legAt(k, t)
      // outward, forward or back, never the inner (cream) side
      const th = (rand() - 0.5) * 2.6
      const { p, n } = hitSurface(f, q, [Math.sin(th), 0, Math.cos(th) * legSide(k)], 0.3)
      const small = t > 0.45 || rand() < 0.3
      const A = small ? HEAD_DOTS.A : 0.03 + rand() * 0.004
      const gap = small ? 0.034 : 0.03 + A
      // (and where the paper, bias and all, picks one plane clearly: a spot across a seam left a dark sliver)
      const plane = planeOf(p, n, HEAD_DOTS.margin, 0.55)
      if (p[1] < PAW.top + 0.04 || !onPlane(n, 0.7) || plane < 0 || skip(p) || !offCollar(p, A * 1.5) || !far(p, gap)) continue
      // (on its own plane's tiles only: where the leg turns onto the next plane the spot stops at the seam, rather than
      // leaving a dark sliver of the next plane's tile beside it)
      const m = spot(p, small ? 1 : 2, A, plane as 0 | 1 | 2)
      if (small) oneTile(m)
      m.strict = true
      if (seenWell(m.c, m.n, m.plane, false, false, extent(m))) keep(m, p, gap)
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
  // the head: the jaguar's dense small round dark dots, as in the photo — clusters over the forehead and between the
  // eyes, a ring round each eye (clear of the lids by a tile, so none reads as a brow), rows across the cheeks under
  // and behind the eyes and down the jaw's side to the cream, the crown and the sides of the head: single tiles, a
  // share of them mirrored across the middle (HEAD_DOTS.twin: enough for the face to feel balanced, not so many that it
  // reads as a stamped pattern), round one big crown spot, scattered with an
  // uneven spacing (a fixed one lined up into a crossword grid) and staggered (never two on a row close together;
  // across the rows at most a diagonal pair, never one over the other, which reads as a bar). None on the cream, the
  // nose bridge's lower middle, the tear marks, right on the forehead's seam (see FOREHEAD_SEAM) or the ears. Each is
  // laid on the tile plane the paper picks there (bias and all), takes exactly one tile (see below), paints only that
  // plane's tiles (strict: see paint), and only where every frozen view that sees it sees its tile as a tile (seenWell:
  // not a sliver at the outline, which read as tiger stripes head-on, nor a smear on a tile stretched over a slant).
  const dots: { m: Mark; rows: number; gap: [number, number]; slant: boolean }[] = []
  const slantClear = (m: Mark) => dots.every((o) => !o.slant || ((o.m.c[2] - m.c[2]) / SLANT.z) ** 2 + ((o.m.c[1] - m.c[1]) / SLANT.y) ** 2 > 1)
  /** the frozen views' cameras in the head's rest frame (see seenWell) */
  const headCams = MARK_CAMS.map(({ p: c, yaw }) => {
    const q = sub(c, POLL)
    return add(POLL, [q[0] * Math.cos(yaw) + q[2] * Math.sin(yaw), q[1], -q[0] * Math.sin(yaw) + q[2] * Math.cos(yaw)])
  })
  /** as each frozen view sees them, a dot keeps VIEW_GAP clear of every other it sees (measured square to the view):
   * two on neighbouring rows of the side plane, a diagonal pair on the paper, are one over the other head-on, a bar */
  const viewClear = (m: Mark) =>
    headCams.every((c) => {
      const d = norm(sub(c, m.c))
      if (dot(m.n, d) <= 0) return true
      return dots.every((o) => dot(o.m.n, d) <= 0 || len(sub(o.m.c, m.c)) > 0.1 || len(tangent(sub(o.m.c, m.c), d)) > VIEW_GAP)
    })
  /** a dot's row on its tile plane (counting up the stack) and where it sits along it */
  const onRow = (m: Mark) => ({ row: Math.round(m.c[m.plane === 1 ? 0 : 1]! / TILE_H - 0.5), u: m.c[m.plane === 2 ? 0 : 2]! })
  /** a dot keeps clear of the others on the rows of its tile plane: on a row it shares, at least `gap[0]` apart along
   * it (centre to centre); on the next row, `gap[1]` (a diagonal pair at the closest, never one over the other), the
   * larger of the two dots' gaps. One on another plane keeps `cross` apart. */
  const rowClear = (m: Mark, gap: [number, number], others: typeof dots) => {
    const a = onRow(m)
    return others.every((o) => {
      if (len(sub(o.m.c, m.c)) > 0.2) return true
      if (o.m.plane !== m.plane) return len(sub(o.m.c, m.c)) > HEAD_DOTS.cross
      const b = onRow(o.m)
      const du = Math.abs(a.u - b.u)
      const between = Math.abs(a.row - b.row)
      return between >= 2 || (between === 1 ? du > Math.max(gap[1], o.gap[1]) : du > Math.max(gap[0], o.gap[0]))
    })
  }
  const eyesL = eyes.map(hlocal)
  const dotOk = (p: V3, n: V3) => {
    const l = hlocal(p)
    if (l[0] < -0.24 || Math.abs(l[1] - FOREHEAD_SEAM.y) < 0.01) return null
    // (the bridge's lower middle stays plain down to the nose; between the eyes it takes dots)
    if (l[0] > 0.2 && Math.abs(l[2]) < 0.05 && l[1] < 0.01) return null
    for (const e of eyesL) {
      const dx = l[0] - e[0]
      const dz = l[2] - e[2]
      const dy = l[1] - e[1]
      // (a tile's clearance of coat over each lid: the brow is the coat's own gold, a dot on it reads as a thick brow)
      // (over the eye and out toward the temple, not on in between the eyes, where the photo's dots cluster)
      if (dy > -0.01 && dy < HEAD_DOTS.brow[1] && Math.hypot(dx, dz) < HEAD_DOTS.brow[0] && dz * Math.sign(e[2]) > -0.03) return null
      // (nor right at the eye's inner corner, where the tear mark starts: a dot there joins the lid's line into a dash)
      if (Math.abs(dy) < 0.03 && Math.hypot(dx, dz, dy) < HEAD_DOTS.inner && dz * Math.sign(e[2]) < 0) return null
    }
    const plane = planeOf(p, n, HEAD_DOTS.margin, HEAD_DOTS.facing)
    if (plane < 0) return null
    return !skip(p) && offCollar(p, 0.05) ? (plane as 0 | 1 | 2) : null
  }
  const mirror = (m: Mark): Mark => ({ ...m, c: [m.c[0], m.c[1], -m.c[2]], n: [m.n[0], m.n[1], -m.n[2]], u: [m.u[0], m.u[1], -m.u[2]], v: [m.v[0], m.v[1], -m.v[2]] })
  // one big spot on the crown, between the ears (seen from above and in front, the crown was bare); the dots keep clear
  // of it
  const big: Mark[] = []
  {
    const { p, n } = hitSurface(f, HEAD_C, hdir(norm(BIG_SPOTS.crown.dir)), 0.6)
    const plane = planeOf(p, n, HEAD_DOTS.margin, 0.55)
    if (plane >= 0 && !skip(p)) {
      const m = spot(p, BIG_SPOTS.crown.rows, BIG_SPOTS.crown.A, plane as 0 | 1 | 2)
      m.depth = HEAD_MARK_DEPTH
      m.strict = true
      marks.push(m)
      big.push(m)
    }
  }
  const bigClear = (m: Mark) => big.every((b) => len(sub(b.c, m.c)) > markReach(b) + BIG_SPOTS.crown.gap)
  for (let i = 0; i < 40000; i++) {
    // (the face first, sampled densely: every view sees it; then all round the head) — on either side, only some
    // mirrored onto the other (HEAD_DOTS.twin: all mirrored, the face read as a stamped pattern, too neat for a cat)
    const dl = i < 20000 ? norm([1, rand() * 1.1 - 0.45, rand() * 1.2]) : norm([rand() * 1.8 - 0.8, rand() * 1.6 - 0.5, rand() * 1.3])
    if (rand() < 0.5) dl[2] = -dl[2]
    const { p, n } = hitSurface(f, HEAD_C, hdir(dl), 0.6)
    const plane = dotOk(p, n)
    if (plane === null) continue
    const m = spot(p, 1, HEAD_DOTS.A, plane)
    oneTile(m)
    // (painted only close to its own surface and only on its own plane's tiles, so where the forehead turns onto the
    // crown it doesn't reach the tiles of the other plane and step into an 'L')
    m.depth = HEAD_MARK_DEPTH
    m.strict = true
    // (and still fine where the snap moved it)
    if (len(sub(m.c, p)) > 0.03 || dotOk(m.c, m.n) !== m.plane) continue
    // an uneven spacing, a new one per dot: some close pairs, some wide gaps
    const r = rand()
    const gap: [number, number] = [HEAD_DOTS.row[0] + (HEAD_DOTS.row[1] - HEAD_DOTS.row[0]) * r * r, HEAD_DOTS.next[0] + (HEAD_DOTS.next[1] - HEAD_DOTS.next[0]) * rand()]
    const slant = !tileSeen(m.c, m.n, m.plane, MARK_CAMS[0]!.p, SLANT.thin, SLANT.aspect)
    const d = { m, rows: 1, gap, slant }
    if (!bigClear(m) || !rowClear(m, gap, dots) || (slant && !slantClear(m)) || !viewClear(m)) continue
    // its mirror image, for some, unless it sits on the middle line
    const mm = Math.abs(m.c[2]) < 0.02 || rand() > HEAD_DOTS.twin ? null : mirror(m)
    if (mm && (dotOk(mm.c, mm.n) !== m.plane || !bigClear(mm) || !rowClear(mm, gap, [...dots, d]) || !viewClear(mm))) continue
    // (last, the costly part: every frozen view sees it as a tile, from either side: a lone dot can be seen from
    // both, like a mirrored pair)
    if (!seenWell(m.c, m.n, m.plane, true, true)) continue
    marks.push(m)
    dots.push(d)
    if (mm) {
      marks.push(mm)
      dots.push({ ...d, m: mm })
    }
  }
  return marks
}

/** the head's dots: a single tile (half-width along the row under one tile's width, so it never takes two); along the
 * rows how far apart two keep on one row and on the next row (centre to centre: on the next row a diagonal pair at the
 * closest, never one over the other); on different planes `cross` apart; the plane's pick (see planeOf: its margin and
 * facing; the frozen views' test does the rest); the band of coat kept clear over each eye (across, up); `twin`: the
 * share of dots that get a mirror image on the other side (the rest are placed on either side on their own) */
const HEAD_DOTS = {
  twin: 0.35,
  A: 0.0125,
  row: [0.04, 0.068] as [number, number],
  next: [0.026, 0.038] as [number, number],
  cross: 0.05,
  margin: 0.16,
  facing: 0.62,
  brow: [0.078, 0.062] as [number, number],
  inner: 0.07,
}
const HEAD_MARK_DEPTH = 0.012

const HEAD_PARTS = new Set(['cranium', 'cheek', 'brow', 'bridge', 'face', 'forehead', 'muzzle', 'pad', 'jaw', 'chin', 'noseDome'])
const BODY_PARTS = new Set(['torso', 'chest', 'breast', 'flank', 'shoulder', 'blade', 'haunch', 'neck', 'tailRoot'])

interface PaintCtx {
  marks: Mark[]
  under: (x: number) => number
  /** the tile plane the paper picks at surface point p (normal n), plane bias included: the axis it lifts a tile's
   * centre along (see tileMaterial's paperLift) */
  axisAt: (p: V3, n: V3) => 0 | 1 | 2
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
function regionOf(name: string, info: PartInfo, jit: number, p: V3, ctx: PaintCtx, ax = -1): Region {
  const [x, y, z] = p
  if (name.startsWith('leg')) {
    const k = name.slice(3) as LegKey
    // (the ankle's x: not `ax`, the lift axis, which strict marks need)
    const [ankleX] = ankle(k)
    const side = legSide(k)
    // the paw's front, a cream toe cap
    // (its top on a tile row's edge, unjittered, a row up the ankle's upright front above the paw's rounded top: there
    // the paw's top turns onto the ground plane, whose tiles, lifted up and down, and the jitter, which differed
    // between planes' lifts, left orange shards over the cream)
    if (y < PAW_CAP && x > ankleX - 0.005 + jit * 0.5) return 'cream'
    // the inner side (toward the other leg of the pair), up into the belly's cream (the hind legs only up to the
    // underline, so the thigh's cream doesn't poke up over the belly line as a tooth)
    // (a straight edge, little jitter: seen head-on it runs down the legs' fronts, where a jittered edge breaks into
    // shards)
    if ((z - legAxisZ(k, y)) * side < -0.045 + jit * 0.15 && (k[0] === 'F' || y < ctx.under(x) + 0.02)) return 'cream'
    // the belly's cream where the leg's top runs into it: the body's own rule, so a cell whose nearest part is the leg
    // and the one beside it whose nearest part is the belly agree (else a tile's centre, lifted a hair deeper, can pick
    // up the other's colour)
    if ((z - legAxisZ(k, y)) * side < 0 && y > ctx.under(x) - 0.03 && bellyCream(x, y, jit, ctx)) return 'cream'
    return markRegion(ctx.marks, p, ax) ?? 'body'
  }
  if (name === 'tail') {
    const t = info.t
    if (t > TAIL_TIP) return 'rosette'
    return markRegion(ctx.marks, p, ax) ?? 'body'
  }
  if (name === 'earL' || name === 'earR') {
    const R = lerpTable(EAR_R, info.t)
    const front = info.r * Math.cos(info.a)
    const lateral = info.r * Math.sin(info.a)
    // the cup's hollow is cream-pink under its ink (see EAR_INK), and pink paper runs on past the ink over the lip's
    // crest (EAR_CUP.tiles): the ink's edge there, drawn over the crest's crumpled triangles, is pink on pink, and the
    // cup's visible border is the pink tiles' stepped edge on the ear's smooth front
    if (earCupOut(info, EAR_CUP.tiles) < 0) return 'pink'
    // the back: dark all over (round to the golden rim of the cup), with the jaguar's big cream ear spot in its middle
    if (front < 0.05 * R && info.t > 0.12) {
      if (info.t > 0.24 && info.t < 0.8 && Math.abs(lateral) < R * 0.62 && front < -0.2 * R) return 'cream'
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
    // (and the throat's lower front down to the collar, as the neck's: see below)
    if (creamMuzzle(l, jit) || creamJaw(l, jit) || (l[1] < -0.14 && collarS(p) > -0.03 && collarLocal(p)[0] > 0.1 + jit)) return 'cream'
    return markRegion(ctx.marks, p, ax) ?? 'body'
  }
  if (BODY_PARTS.has(name)) {
    const s = collarS(p)
    // the throat, between the collar and the jaw (the jaw's cream runs on down the neck's sides under the cheek ruffs,
    // so head-on the ruffs' cream lower halves aren't thin slivers between orange)
    // (and all the throat's lower front, right up to the collar's edge: a strip of coat left there broke into shards)
    // (from under the collar's edge, where the coat it dips under can peek out: an orange shard there)
    if (s > -0.03 && (creamJaw(hlocal(p), jit) || collarLocal(p)[0] > 0.1 + jit)) return 'cream'
    // the chest front, under the collar
    if (s < -COLLAR_H && x > 0.44 && y < 0.6 && Math.abs(z) < 0.13 + jit) return 'cream'
    // (a mark reaching the belly's edge keeps its tiles there: the edge's jitter would drop a lone cream tile into it)
    const m = markRegion(ctx.marks, p, ax)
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
        let lifted = -1
        if (Math.abs(d) < LIFT_BAND) {
          // onto the surface along the axis the paper lifts a tile's centre along there: the plane it picks, bias and
          // all (two Newton steps along that axis). Along the axis the surface faces most instead, where a bias turns
          // the tiles onto another plane (the forehead, the jaw), a tile's lifted centre fell in cells painted from
          // another point of the surface, a row off: slivers of a dot inside a tile.
          const g = gradient(f, ...p)
          const dom = Math.abs(g[0]) >= Math.abs(g[1]) && Math.abs(g[0]) >= Math.abs(g[2]) ? 0 : Math.abs(g[1]) >= Math.abs(g[2]) ? 1 : 2
          let ax: 0 | 1 | 2 = dom
          // (the gradient is unit length: one step along it lands about on the surface)
          const a = ctx.axisAt(sub(p, mul(g, d)), g)
          if (Math.abs(g[a]!) > 0.3) ax = a
          const q: V3 = [...p]
          q[ax] = q[ax]! - d / g[ax]!
          q[ax] = q[ax]! - f(...q) / g[ax]!
          const qp = nearestPart(q)
          if (qp && Math.abs(q[ax]! - p[ax]!) < 2 * LIFT_BAND) {
            p = q
            part = qp
            lifted = ax
            // the same jitter all along the axis
            const c = [0, 1, 2].filter((a) => a !== ax).map((a) => Math.round(q[a]! / VOX))
            jit = (hash(c[0]!, c[1]!, ax, 1) - 0.5) * TILE_H
          }
        }
        part.info(...p, info)
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(part.name, info, jit, p, ctx, lifted))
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
/** root · neck · head · ears · a chain of four tail bones · upper legs (at the hips) · lower legs (at the knees) · the
 * face's: the lower jaw (at its hinge), the upper lip's sides, the lower lip (on the jaw) and the brows */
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
  'jaw',
  'lipL',
  'lipR',
  'lipLow',
  'browL',
  'browR',
] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 2, 0, 5, 6, 7, 0, 0, 0, 0, 9, 10, 11, 12, 2, 2, 2, 17, 2, 2]
export const HEAD_BONE = 2
export const TAIL_BONE = 5
const UP_BONE = 9
const LOW_BONE = 13
export const JAW_BONE = 17
const LIP_BONE = 18
const LIP_LOW_BONE = 20
const BROW_BONE = 21
/** the face bones' pivots (head-local): each lip side over its canine, the lower lip's middle, each brow's middle */
const LIP_AT: V3 = [0.28, -0.12, 0.06]
const LIP_LOW_AT: V3 = [0.27, -0.2, 0]
const BROW_AT: V3 = [0.215, 0.078, 0.115]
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
  hat([JAW_HINGE[0], JAW_HINGE[1], 0]),
  hat(LIP_AT),
  hat([LIP_AT[0], LIP_AT[1], -LIP_AT[2]]),
  hat(LIP_LOW_AT),
  hat(BROW_AT),
  hat([BROW_AT[0], BROW_AT[1], -BROW_AT[2]]),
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

/** the split under the jaw's hinge: the mouth slit's height, running on from the corners back up to the hinge */
const jawSplitY = (x: number, z = 0) => (x >= 0.06 ? mouthY(x, z) : mouthY(0.06) + (JAW_HINGE[1] - mouthY(0.06)) * Math.min(1, (0.06 - x) / (0.06 - JAW_HINGE[0])))
/** how far (head-local) outside the mouth slit's footprint (negative inside) */
const mouthFoot = (x: number, z: number) => {
  const { c, r } = MOUTH.foot
  return (Math.hypot((x - c[0]) / r[0], z / r[1]) - 1) * Math.min(r[0], r[1])
}
/** the cavity's half-height at (x, z) (head-local): the slit's, or the pocket's where it is taller */
const cavityHalf = (x: number, z: number) => {
  let h = mouthFoot(x, z) < 0 ? mouthGap(x) : 0
  for (const { c, r } of POCKET) h = Math.max(h, r[1] * Math.sqrt(Math.max(0, 1 - ((x - c[0]) / r[0]) ** 2 - (z / r[2]) ** 2)) + (c[1] - mouthY(x, z)))
  return h
}
/** the upper lip's lift per side (u = z toward that side): full over its canine, a quarter in the middle (both sides
 * together lift the middle half as much: the snarl's 'M'), none past the other canine */
const lipSide = (u: number) => 0.5 * smooth(-0.07, 0, u) + 0.5 * smooth(0, 0.05, u)

/**
 * How a head vertex (head-local) splits between the head and its face bones. Under the mouth's split (the slit, then
 * a line back to the hinge) it rides the jaw: sharply across the slit and the cavity's roof and floor (so the lips part
 * cleanly), softly round the cavity's rim and behind the mouth's corners (where the skin stretches), fading out behind
 * the hinge. Just above the slit the upper lip's skin rides its side's lip bone, fading up the pads; just under it,
 * at the front, the lower lip's rides the lower-lip bone; round each brow, its brow bone.
 */
export function faceWeights(l: V3) {
  const [x, y, z] = l
  const s = y - jawSplitY(x, z)
  // the blend's half-width: the cavity's half-height inside its footprint (roof and floor sharp, the rim soft), wider
  // behind the corners
  const h = Math.max(0.004, cavityHalf(x, z)) + 0.003
  const hw = h + (0.02 - h) * smooth(-0.004, 0.02, mouthFoot(x, z))
  const jawAll = smooth(hw, -hw, s) * smooth(-0.1, 0, x)
  const lipLow = jawAll * smooth(0.004, -0.004, s) * (1 - smooth(0.012, 0.05, -s)) * smooth(0.19, 0.24, x)
  // (full over the canines and forward, less back toward the corners, so the back teeth are only just bared)
  const up = (1 - jawAll) * smooth(-0.004, 0.004, s) * (1 - smooth(0.012, 0.08, s)) * smooth(0.22, 0.3, x)
  const lip: [number, number] = [up * lipSide(z), up * lipSide(-z)]
  const browAt = (side: number) => {
    const d = Math.hypot((x - BROW_AT[0]) / 0.07, (y - BROW_AT[1] - 0.005) / 0.045, (z - BROW_AT[2] * side) / 0.075)
    return (1 - jawAll) * Math.exp(-d * d * 1.5)
  }
  const brow: [number, number] = [browAt(1), browAt(-1)]
  return { jaw: jawAll - lipLow, lipLow, lip, brow, head: 1 - jawAll - lip[0] - lip[1] - brow[0] - brow[1] }
}

/** Bone weights (all of BONES) for a rest-pose point on the body. */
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
    // the face: the head's share split between the head, the jaw (and the lower lip on it), the upper lip's sides and
    // the brows (see faceWeights)
    if (w[HEAD_BONE]! > 1e-6) {
      const wh = w[HEAD_BONE]!
      const fw = faceWeights(hlocal(p))
      w[HEAD_BONE] = wh * fw.head
      w[JAW_BONE] = wh * fw.jaw
      w[LIP_LOW_BONE] = wh * fw.lipLow
      w[LIP_BONE] = wh * fw.lip[0]
      w[LIP_BONE + 1] = wh * fw.lip[1]
      w[BROW_BONE] = wh * fw.brow[0]
      w[BROW_BONE + 1] = wh * fw.brow[1]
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
const NOSE_AXIS = norm(hdir([1, 0.18, 0]))
const NOSE_TRI: [number, number][] = [
  [-0.045, 0.0135],
  [0.045, 0.0135],
  [0, -0.0235],
]
const NOSE_ROUND = 0.0155
/** the nose piece stands this far proud of the body at its edge, domed up by NOSE_DOME more over its middle
 * (NOSE_DOME_W in from the edge), so it reads as a plump pad in profile; the body is cut back under it from NOSE_TUCK
 * inside its edge, NOSE_POCKET deep (the piece itself reaches NOSE_DEPTH down, below the pocket's floor) */
const NOSE_PROUD = 0.003
const NOSE_DOME = 0.009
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

/** the philtrum: a shallow crease from under the nose's point down to the upper lip (its tube's radius, and how far
 * out of the surface its centre runs), inked with a thin dark line (half-width, a hair wider under the nose) */
const PHILTRUM_R = 0.005
const PHILTRUM_OUT = 0.002
const PHILTRUM_W = [0.0026, 0.0017] as [number, number]
/** the mouth's ink (see inkAt): the cavity's walls dark just inside the lips (from LIP_ROLL under the uncut surface,
 * so neither the lips' outer skin nor their rounded edges take it: closed, the slit's sides show no line, and no rose
 * sliver between the lips), then a plain dark rose; the whisker
 * dots, the tear lines and the lips' rims (LIP_LINE) take the lip's dark */
const LIP_ROLL = 0.008
/**
 * The lips' rims: an ink line along the upper lip's edge and one along the lower's, `off` outside the slit, round the
 * front of the muzzle only (out to head-local |z| `z`, about two thirds of the muzzle's width), half-width `w`
 * tapering to a point at each end. At rest the lips meet on one short, level line under the nose (the slit's line
 * running on back along the jaw to under the eye read as a pout, and head-on as a moustache); opened, each lip has a
 * smooth dark rim (drawn per fragment, see tileMaterial's `line`: a scalar ink band narrower than the mesh stepped).
 */
const LIP_LINE = { z: 0.13, ph: 1.2, phLow: 0.85, off: 0.003, w: 0.0042, taper: 0.22, back: 0.35 }
export const MOUTH_INK: Ink = [
  { below: 0, color: [0x2a, 0x12, 0x0e] },
  { below: -0.005, color: [0x8a, 0x2c, 0x3c] },
  { below: -0.035, color: [0xc4, 0x52, 0x68] },
  // the ear cups' soft pink, and the deeper rose of their hollows (see EAR_INK)
  { below: -0.1, color: [0xf0, 0xbc, 0xb0] },
  { below: -0.2, color: [0xd6, 0x8e, 0x8c] },
]
/**
 * The ear cups are inked plain pink, not papered: tiles in the deep, tightly curving hollow broke into shards of
 * three planes with glossy edges. The ink there is EAR_INK.at (the last band's threshold) plus EAR_INK.slope × how far
 * outside the cup (earCupOut): linear across the edge, so the cup's edge is a smooth curve, and so steep that the
 * other bands between it and bare paper are a hair wide. Inside, it steps to a deeper rose over the hollow's deeper
 * part (EAR_INK.deep: the depth under the uncarved ear, as a share of EAR_CUP_SHADE.depth; ink takes no baked shade),
 * so the cup reads as a hollow, not a flat pink disc.
 */
const EAR_INK = { at: -0.1, slope: 400, deep: [0.35, 0.75] as [number, number] }
/** past head-local |z| CORNER_Z the cavity's rim skips the dark band, straight to rose (see inkAt) */
const CORNER_Z: [number, number] = [0.05, 0.08]
const CORNER_ROSE = -0.012
/** a dark ink mark never reaches the cavity's rose band */
const DARK_FLOOR = -0.0035
/** …nor an ink line's middle (see lineAt) */
const LINE_CORE = 0.0035
/** the tear lines: from each eye's inner corner down the side of the muzzle to the top of the whisker pad (head-local
 * x, y: each point is where a ray out from the middle of the muzzle, sideways and a little forward, meets the
 * surface), their half-width tapering along them */
const TEAR = { pts: [[0.203, -0.006], [0.212, -0.024], [0.222, -0.041], [0.232, -0.057]] as [number, number][], w: [0.0085, 0.0065] as [number, number] }
/** the cavity's depths are shaded this dark (the throat), so the open mouth has depth */
const MOUTH_BACK_SHADE = 0.45
/** the paw's toe creases: radii along the crease, and how far outside the surface its centre runs (a soft shallow
 * groove: sharp narrow ones shattered the tiles on the paw fronts) */
const TOE = { r: [0.01, 0.012, 0.01], out: -0.002 }

/** the teeth's mesh cell, and their colour (sRGB): cream-white, a little warmer at the root */
const TEETH_H = 0.0024
const FANG_RGB: Rgb = [0xfb, 0xf4, 0xe2]
const FANG_ROOT_RGB: Rgb = [0xe8, 0xd8, 0xb8]
/** the gums (head-local): an arc behind the incisors' roots (its front x at the middle, height, half-span across,
 * radius), the upper one running back along the back teeth; their colour, a rose between the cavity's and the tongue's */
const GUM = {
  upper: { x: 0.311, y: -0.127, z: 0.058, r: 0.0105 },
  lower: { x: 0.29, y: -0.203, z: 0.05, r: 0.009 },
  back: [
    [0.272, -0.133, 0.062],
    [0.25, -0.136, 0.066],
    [0.228, -0.138, 0.069],
  ] as V3[],
}
const GUM_RGB: Rgb = [0xa8, 0x3e, 0x52]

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

/** Eyes, nose, snarl, teeth and tear lines, placed on the plain body field `f`; `carve` cuts them in,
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

  // the mouth's cavity (the slit between the lips and the pocket behind them), and the head with it cut open (for the
  // philtrum's end)
  const slitCut = (x: number, y: number, z: number) => {
    const l = hlocal([x, y, z])
    return smax(Math.abs(l[1] - mouthY(l[0], l[2])) - mouthGap(l[0]), mouthFoot(l[0], l[2]), 0.01) * HEAD_K
  }
  const pocketParts = POCKET.map(({ c, r }) => ellipsoid('mouth', hat(c), hr(r), 0, HEAD_AXES))
  const mouthC = hat([0.2, mouthY(0.2), 0])
  const MOUTH_REACH = 0.24
  const mouthCut = (x: number, y: number, z: number) => {
    let d = slitCut(x, y, z)
    for (const m of pocketParts) d = smin(d, m.dist(x, y, z), 0.015)
    return d
  }
  const open: Field = (x, y, z) => {
    const d = f(x, y, z)
    return Math.hypot(x - mouthC[0], y - mouthC[1], z - mouthC[2]) > MOUTH_REACH ? d : smax(d, -mouthCut(x, y, z), MOUTH.blend)
  }
  const up = hdir([0, 1, 0])
  const fwd = hdir([1, 0, 0])
  const tongue = ellipsoid('tongue', hat(TONGUE_C), hr(TONGUE_R), 0, HEAD_AXES)

  // nose: a broad rounded triangle on the dome, in its own frame (across, up, out along NOSE_AXIS)
  const nc = hitSurface(f, hat([0.12, -0.058, 0]), NOSE_AXIS).p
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
  const grooves: Part[] = [tube('groove', philtrum.map((q) => add(q, gradient(f, ...q), PHILTRUM_OUT)), philR, 0)]
  // the teeth: tapering round cones from the root (well inside the gum) to a rounded point, the upper ones riding the
  // head, the lower ones the jaw; warmer toward the root
  const toothMesh = (upper: boolean): Nose => {
    const list = TEETH.filter((t) => t.upper === upper).map((t) => {
      const [a, b] = [hat(t.root), hat(t.tip)]
      const m = add(mul(add(a, b), 0.5), fwd, 0.002)
      return { part: tube('tooth', [a, m, b], t.blunt ? [t.r, t.r, t.r * 0.8] : [t.r, t.r * 0.75, Math.min(0.0024, t.r * 0.3)], 0), a, b }
    })
    // the gum: a rose ridge along the teeth's roots, just behind them, so bared by the lifted lip (or the dropped lower
    // lip) they grow out of it rather than hanging in the dark cavity as a loose row
    const g = upper ? GUM.upper : GUM.lower
    const arc: V3[] = []
    for (let i = 0; i <= 8; i++) {
      const z = -g.z + (2 * g.z * i) / 8
      arc.push(hat([g.x - 4 * z * z, g.y, z]))
    }
    const back = (s: number): V3[] => (upper ? GUM.back.map(([x, y, z]) => hat([x, y, z * s])) : [])
    const gumPts = [...back(-1).reverse(), ...arc, ...back(1)]
    const gum = tube('gum', gumPts, gumPts.map(() => g.r), 0)
    const field: Field = (x, y, z) => {
      let d = gum.dist(x, y, z)
      for (const t of list) d = Math.min(d, t.part.dist(x, y, z))
      return d
    }
    const tb = bounds([...list.map((t) => t.part), gum], 0.01)
    const geo = surfaceNets(field, tb.min, tb.max, TEETH_H)
    const tp = geo.attributes.position as THREE.BufferAttribute
    const col = new Float32Array(tp.count * 3)
    const [cw, cr, cg] = [srgb(FANG_RGB), srgb(FANG_ROOT_RGB), srgb(GUM_RGB)]
    const c = new THREE.Color()
    for (let i = 0; i < tp.count; i++) {
      const q: V3 = [tp.getX(i), tp.getY(i), tp.getZ(i)]
      if (gum.dist(...q) < 0.0015 && list.every((t) => t.part.dist(...q) > 0.0015)) {
        cg.toArray(col, i * 3)
        continue
      }
      // how far from its root toward its tip (0 … 1), on the nearest tooth
      let best = Infinity
      let u = 1
      for (const t of list) {
        const d = t.part.dist(...q)
        if (d >= best) continue
        best = d
        const ab = sub(t.b, t.a)
        u = dot(sub(q, t.a), ab) / dot(ab, ab)
      }
      c.copy(cw).lerp(cr, smooth(0.55, 0.15, u)).toArray(col, i * 3)
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    return { p: mouthC, geometry: geo }
  }
  const teeth = toothMesh(true)
  const lowerTeeth = toothMesh(false)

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


  // the lips' rims (see LIP_LINE): on the lips' outer skin just outside the slit, found by rays in from outside the
  // muzzle square to the slit's footprint, at the lip's edge's height there
  const rim = (upper: boolean, reach = LIP_LINE.ph): V3[] => {
    const { c, r } = MOUTH.foot
    const pts: V3[] = []
    for (let i = 0; i <= 48; i++) {
      const ph = -reach + (2 * reach * i) / 48
      const out = norm([Math.cos(ph) / r[0], 0, Math.sin(ph) / r[1]])
      let [x, z] = [c[0] + r[0] * Math.cos(ph), r[1] * Math.sin(ph)]
      let q: V3 = [0, 0, 0]
      // (twice: the edge's height from where the first ray landed)
      for (let it = 0; it < 2; it++) {
        const y = mouthY(x, z) + (upper ? 1 : -1) * (mouthGap(x) + LIP_LINE.off)
        q = hitSurface(open, hat([x + out[0] * 0.12, y, z + out[2] * 0.12]), hdir(mul(out, -1)), 0.3).p
        ;[x, , z] = hlocal(q)
      }
      // (round the front and back along the muzzle's sides to LIP_LINE.ph round the footprint, about 40% of the
      // muzzle's length from the nose: so in profile the shut mouth shows as a line back from the nose, not a dot)
      if (Math.abs(ph) <= reach) pts.push(q)
    }
    let line = resample(pts, 32)
    for (let pass = 0; pass < 2; pass++) line = line.map((q, j) => (j === 0 || j === line.length - 1 ? q : snap(open, add(mul(q, 0.5), add(line[j - 1]!, line[j + 1]!), 0.25))))
    return line
  }
  // (full over the front, thinning back along the sides, to a point at each corner)
  const lipW = (u: number) => {
    const e = Math.min(u, 1 - u)
    return LIP_LINE.w * smooth(0, LIP_LINE.taper * 0.6, e) * (0.55 + 0.45 * smooth(LIP_LINE.taper * 0.6, LIP_LINE.back, e))
  }

  /** the inked lines (see tileMaterial's `line`): the philtrum, the tear marks and the lips' rims, each a polyline on
   * the surface with its half-width along it (0 … 1). (No furrow or inked creases between the brows: at tile size they
   * read as cracked, broken tiles; the frown is the brows' sculpted V.) */
  const inkLines = [
    // the philtrum stops just short of the nose
    { pts: philtrum, w: (u: number) => (PHILTRUM_W[1] + (PHILTRUM_W[0] - PHILTRUM_W[1]) * (1 - smooth(0, 0.3, u))) * smooth(0.98, 0.9, u), g: f },
    // the tear marks: bold at the eye's inner corner, tapering to a point at the top of the whisker pad
    ...tears.map((pts) => ({ pts, w: (u: number) => (TEAR.w[0] + (TEAR.w[1] - TEAR.w[0]) * smooth(0, 1, u)) * smooth(1, 0.82, u), g: f })),
    { pts: rim(true), w: lipW, g: open },
    // (the lower one shorter: opened, its back ran on along the jaw's stretched side, a ragged black sliver there)
    { pts: rim(false, LIP_LINE.phLow), w: lipW, g: open },
  ].map((l) => {
    const c = l.pts[Math.floor(l.pts.length / 2)]!
    return { ...l, n: l.pts.map((q) => gradient(l.g, ...q)), c, reach: Math.max(...l.pts.map((q) => len(sub(q, c)))) + 0.03 }
  })
  /** the offset along the surface from p to the nearest inked line, and that line's half-width there (negated) */
  const lineAt = (p: V3): [number, number, number, number] => {
    let best: [number, number, number, number] = [0.1, 0, 0, 0]
    let bd = Infinity
    for (const l of inkLines) {
      if (len(sub(p, l.c)) > l.reach) continue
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
        // (a wide line's offset and width scaled down alike: the same edge, but its middle never sinks past the next
        // ink band's threshold, which drew a rose core down the tear marks and the philtrum)
        const w = l.w((i + k) / (l.pts.length - 1))
        const sc = Math.min(1, LINE_CORE / Math.max(w, 1e-6))
        best = [t[0] * sc, t[1] * sc, t[2] * sc, -w * sc]
      }
    }
    return best
  }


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
        d = smin(smax(d, -mouthCut(x, y, z), MOUTH.blend), tongue.dist(x, y, z), 0.008)
      for (const g of grooves) if (near(g, p, 0.05)) d = -smin(-d, g.dist(x, y, z), 0.008)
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

  /** the ink at p (see MOUTH_INK): round the mouth its dark lip line (the
   * cavity's distance, less its width) turning to the rose of its walls (the depth below the uncut surface) */
  const inkAt = (p: V3) => {
    let d = 1
    const mc = len(sub(p, mouthC)) < MOUTH_REACH ? mouthCut(...p) : 1
    // (gated well outside the lip line's edge, so the ink is continuous where it crosses zero: a gate just past LIP_W
    // made it jump from 1 to ~0 between neighbouring vertices, and the line's edge snapped to the mesh — a sawtooth)
    if (mc < 0.045) {
      // (the depth term only near the cavity: the carved eye sockets are below the uncut surface too)
      // (the depth counted from a little under the uncut surface: the lips' outer skin, the uncut surface, stays clear)
      // (round the front, where the rims' ink lines run, from just under the surface: the lip's rounded edge dark too,
      // so opened there is no strip of tiles between the rim's line and the dark wall)
      const az = Math.abs(hlocal(p)[2])
      const roll = LIP_ROLL * (0.2 + 0.8 * smooth(LIP_LINE.z - 0.018, LIP_LINE.z + 0.008, az))
      let v = Math.max(-0.03, mc + 2 * Math.min(0, f(...p) + roll))
      // (back at the corners, where the opened jaw stretches the skin between the cheek's tiles and the cavity, straight
      // from coat to rose: the dark band there, drawn over a few stretched triangles, was a ragged black sliver)
      // (and with no small positive values outside it there: interpolated across a stretched triangle, a vertex's
      // small positive ink and its neighbour's rose passed through the dark band between them)
      const corner = smooth(CORNER_Z[0], CORNER_Z[1], az)
      if (v < 0) v = Math.min(v, CORNER_ROSE * corner)
      else if (corner > 0.5) v = 1
      d = Math.min(d, v)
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
  const mouth = [...philtrum, ...resample([hat([0.33, MOUTH.y, 0]), hat([0.12, mouthY(0.12), 0.12])], 8), ...resample([hat([0.33, MOUTH.y, 0]), hat([0.12, mouthY(0.12), -0.12])], 8)]
  return { eyes, nose, teeth, lowerTeeth, mouth, tears, carve, inkAt, lineAt, shadeAt }
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept, per bone (BONES order): a sparse fringe on the cheek ruffs and a few tabs along the
 * tail's outer half, lying back along it toward the tip (the back line's are dropped, see bodyFlaps); none on the ears
 * or legs */
const FLAP_KEEP = [1, 1, 0.22, 0, 0, 0, 0.04, 0.06, 0.07, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]

/** the back's fringe: a tab every this far along the spine (x), close enough that they overlap like shingles, laid
 * back along it (a tab every 0.08 stood up alone and read as a loose cube) */
const SPINE_FLAPS = 0.034

/**
 * Silhouette flaps, grouped by the bone they ride on, thinned per bone (FLAP_KEEP). Only on the cheek ruffs (the head's
 * sides behind the eyes, out to the jowls) and the tail's middle, and only on plain coat: none on the face, muzzle,
 * eyes, marks, cream (belly, throat), collar, back or paws, so those outlines stay calm. Flaps lie back along the body.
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
        // (reaching forward to the jowls' widest, their outline head-on and in three-quarter)
        if (p[2] < 0 || l[2] < 0.2 || l[0] > -0.03 || l[0] < -0.18 || l[1] > -0.02 || l[1] < -0.2) return null
      } else if (len(l) < 0.34) return null
      // none on the back: at the outline a run of tabs along the spine stood up as loose cubes or a comb
      else if (b === 0 || b === 1) return null
      // on the tail, along its middle stretch only, clear of the dark tip (an orange tab off it read as a loose chip)
      else if (b >= TAIL_BONE && b < TAIL_BONE + 4) {
        let i = 0
        for (let k = 1; k < TAIL_PTS.length; k++) if (len(sub(TAIL_PTS[k]!, p)) < len(sub(TAIL_PTS[i]!, p))) i = k
        if (TAIL_U[i]! < 0.35 || TAIL_U[i]! > 0.8) return null
      }
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? PALETTE[r] : null
    },
    (p) => {
      const b = dominant(weights(p))
      if (b === HEAD_BONE) return norm([-0.6, -1, 0])
      // (on the tail, along it toward the tip)
      if (b >= TAIL_BONE && b < TAIL_BONE + 4) {
        let i = 1
        let bd = Infinity
        for (let k = 1; k < TAIL_PTS.length; k++) {
          const d = len(sub(TAIL_PTS[k]!, p))
          if (d < bd) [bd, i] = [d, k]
        }
        return norm(sub(TAIL_PTS[i]!, TAIL_PTS[i - 1]!))
      }
      return toward
    },
    23,
  )
  const out: Flap[][] = BONES.map(() => [])
  // the back's run: one tab per SPINE_FLAPS along the spine, the sample nearest the middle of its stretch (sampled at
  // random, a few loose ones read as stray chips)
  const spine = new Map<number, Flap>()
  const offMid = (f: Flap) => Math.abs((f.p[0] / SPINE_FLAPS) - Math.floor(f.p[0] / SPINE_FLAPS) - 0.5) + Math.abs(f.p[2]) * 4
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    if ((b !== 0 && b !== 1) || f.n[1] < 0.45) continue
    const k = Math.floor(f.p[0] / SPINE_FLAPS)
    const o = spine.get(k)
    if (!o || offMid(f) < offMid(o)) spine.set(k, f)
  }
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    // the body's and neck's: only along the top line, one per stretch
    if ((b === 0 || b === 1) && (f.n[1] < 0.45 || spine.get(Math.floor(f.p[0] / SPINE_FLAPS)) !== f)) continue
    if (b === HEAD_BONE) {
      // the cheek ruffs' fringe small and lying back, so it frames the face without sticking out of it as tabs
      f.scale *= 0.75
      f.lift *= 0.6
    }
    if (b >= TAIL_BONE && b < TAIL_BONE + 4) {
      // the tail's few, small and lying close along it (standing out, a lone tab read as a loose chip)
      f.scale *= 0.8
      f.lift *= 0.25
      f.tilt = (f.tilt ?? 0) * 0.4
    }
    if (f.n[1] > 0.6) {
      // lying nearly flat on top, overlapping the next one back, so the back line reads as a shingled edge of paper
      f.scale *= 0.85
      f.lift *= 0.07
      f.tilt = (f.tilt ?? 0) * 0.3
      f.spin = 0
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
export const collarPocket =
  (base: Field): Field =>
  (x, y, z) => {
    const d = base(x, y, z)
    const l = collarLocal([x, y, z])
    if (collarRadial(l) > 0.02 || collarSlab(l) > 0.02) return d
    return Math.max(d, -Math.max(collarSlab(l) + COLLAR.tuck, -d - COLLAR.pocket))
  }

/** The collar's field in its own frame (see COLLAR): the coat's surface a hair proud, inside its slab and reach. */
export function collarField(plain: Field): Field {
  // the coat's surface a little proud (fuller along the band's middle, dipping under the coat at its edges), inside the
  // slab and the reach, a slab down into the body
  return (x, y, z) => {
    const l: V3 = [x, y, z]
    const sl = collarSlab(l)
    const out = Math.max(sl, collarRadial(l))
    if (out > 0.02) return out
    // the coat's surface as a true distance: where the neck blends into the shoulders and the breast (wide smooth-min
    // fillets) the field's slope is well under 1, and an offset counted in field units stood the band off the neck
    // several times too far there, a raised ring with shadowed edges
    const w = collarWorld(l)
    const b0 = plain(...w)
    const e = 0.003
    const slope = Math.abs(b0) > 0.05 ? 1 : Math.hypot(plain(w[0] + e, w[1], w[2]) - plain(w[0] - e, w[1], w[2]), plain(w[0], w[1] + e, w[2]) - plain(w[0], w[1] - e, w[2]), plain(w[0], w[1], w[2] + e) - plain(w[0], w[1], w[2] - e)) / (2 * e)
    const b = b0 / Math.max(0.2, slope)
    const proud = -COLLAR.dip + (COLLAR.dip + COLLAR.proud) * smooth(0, COLLAR.edge, -sl) + COLLAR.bulge * smooth(0, COLLAR.round, -sl) ** 0.7
    return Math.max(b - proud, sl, -b - COLLAR.depth, collarRadial(l))
  }
}

function collarPiece(plain: Field, weights: (p: V3) => Float64Array): Collar {
  const field = collarField(plain)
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
  /** the upper teeth, one vertex-coloured piece riding the head, and the lower ones, riding the jaw */
  teeth: Nose
  lowerTeeth: Nose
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
const FOREHEAD_SEAM = { y: 0.165, w: 0.006, k: 0.45, z: [0.13, 0.19] as [number, number] }
/** the seam's bias counts where the surface faces its plane at least this much (so the temples, facing the side, keep
 * the side plane: forward-plane tiles there stretch into glassy smears) */
const SEAM_FACING: [number, number] = [0.4, 0.6]
const PAW_BIAS = 0.4
/** the breast's front below the collar, between the forelegs (x from, y below, |z| under, facing forward at least n: all
 * faded; by place, since the skin there is weighted to the legs) */
const BREAST_BIAS = { k: 1.2, x: [0.34, 0.42] as [number, number], y: [0.7, 0.62] as [number, number], z: [0.1, 0.15] as [number, number], n: [0.04, 0.18] as [number, number] }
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

/** the model's revision, passed to the bake as an argument (see JaguarStage's useBaked): bumped with each edit, it
 * gives the dev server's bake cache a new key even when its source hash misses an edit (it has served stale builds) */
export const JAGUAR_REV = 73

/** `simplify`: null keeps the mesher's full grids (for comparison, ?mesh=full). */
export function buildJaguar(eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null, rev = JAGUAR_REV): Jaguar {
  void rev
  const parts = bodyParts()
  const plain = jaguarField(parts)
  const { eyes, nose, teeth, lowerTeeth, mouth, tears, carve, inkAt, lineAt, shadeAt } = face(plain, eyeScale)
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
  /** the plane bias at rest-pose p (normal n, bone weights w): see the notes above buildJaguar */
  const biasAt = (p: V3, n: V3, w: Float64Array): V3 => {
    const [hx, hy, hz] = hlocal(p)
    // the head's whole share, its face bones included
    const hw = w[HEAD_BONE]! + w[JAW_BONE]! + w[LIP_BONE]! + w[LIP_BONE + 1]! + w[LIP_LOW_BONE]! + w[BROW_BONE]! + w[BROW_BONE + 1]!
    let legs = 0
    for (let j = 0; j < 4; j++) legs += w[UP_BONE + j]! + w[LOW_BONE + j]!
    const tail = w[TAIL_BONE]! + w[TAIL_BONE + 1]! + w[TAIL_BONE + 2]! + w[TAIL_BONE + 3]!
    const u = under(p[0])
    const facing = (a: number) => smooth(BIAS_FACING[0], BIAS_FACING[1], Math.abs(n[a]!))
    const nu = dot(n, headUp)
    let bx =
      facing(0) *
      (FACE_BIAS *
        hw *
        faceSpan(hx, hy) *
        (1 - smooth(FACE_UP[0], FACE_UP[1], nu) * (1 - smooth(MUZZLE_ZONE[0] - 0.02, MUZZLE_ZONE[0] + 0.02, hx) * smooth(MUZZLE_ZONE[1] + 0.02, MUZZLE_ZONE[1] - 0.02, hy))) *
        (1 - smooth(FACE_DOWN[0], FACE_DOWN[1], -nu)) +
        PAW_BIAS * legs * smooth(PAW.top + 0.03, PAW.top - 0.01, p[1]) * smooth(0, 0.3, n[0])) +
      // (the breast's cream front down between the forelegs, on the forward plane while it faces forward at all, even
      // turning under: head-on its rows run straight across instead of tying with the ground plane there, which
      // crushed and smeared its tiles into a fan)
      BREAST_BIAS.k * (1 - hw) * smooth(BREAST_BIAS.z[1], BREAST_BIAS.z[0], Math.abs(p[2])) * smooth(BREAST_BIAS.x[0], BREAST_BIAS.x[1], p[0]) * smooth(BREAST_BIAS.y[0], BREAST_BIAS.y[1], p[1]) * smooth(BREAST_BIAS.n[0], BREAST_BIAS.n[1], n[0])
    // the underside of the jaw and the throat: on the side plane (z) down to near the bottom, so the big, gently
    // curving surface there isn't a field where the side and ground planes tie tile by tile, and the seam between
    // them runs along the underside, out of sight from the side and the front
    const jaw = (hw + w[1]!) * smooth(JAW_DOWN[0], JAW_DOWN[1], -n[1]!)
    const bz =
      facing(2) *
      (w[0]! * (BELLY_BIAS * smooth(u + 0.2, u + 0.1, p[1]) + BACK_BIAS * smooth(u + 0.15, u + 0.25, p[1])) + NECK_BIAS * w[1]! + TAIL_BIAS * tail) +
      JAW_BIAS * jaw * smooth(JAW_SIDE[0], JAW_SIDE[1], Math.abs(n[2]!))
    // …and the chin's underside, nearer the middle, on the ground plane (y): one calm field of rows under the chin
    // rather than a tie with the forward plane
    let by = CHIN_BIAS * hw * smooth(CHIN_DOWN[0], CHIN_DOWN[1], -n[1]!) * smooth(JAW_SIDE[1], JAW_SIDE[0], Math.abs(n[2]!))
    // the forehead's seam: the face's plane below the line, the crown's above
    const seam = FOREHEAD_SEAM.k * hw * smooth(FOREHEAD_SEAM.z[1], FOREHEAD_SEAM.z[0], Math.abs(hz)) * smooth(-0.04, 0.02, hx)
    const above = smooth(FOREHEAD_SEAM.y - FOREHEAD_SEAM.w, FOREHEAD_SEAM.y + FOREHEAD_SEAM.w, hy)
    bx += seam * (1 - above) * smooth(SEAM_FACING[0], SEAM_FACING[1], Math.abs(n[0]))
    by += seam * above * smooth(SEAM_FACING[0], SEAM_FACING[1], Math.abs(n[1]))
    return [bx, by, bz]
  }
  const bias = new Float32Array(pos.count * 3)
  const lock = new Uint8Array(pos.count)
  const earInfo: PartInfo = { t: 0, a: 0, r: 0 }
  // (unclamped, so it stays linear across the edge: near the ears there is no other ink)
  const earInk = (p: V3) => {
    let d = Infinity
    for (const e of EARS) {
      if (len(sub(p, e.solid.bc)) > e.solid.br || Math.abs(e.part.dist(...p)) > 0.012) continue
      e.part.info(...p, earInfo)
      const deep = smooth(EAR_INK.deep[0], EAR_INK.deep[1], -e.solid.dist(...p) / EAR_CUP_SHADE.depth)
      d = Math.min(d, Math.max(EAR_INK.at + EAR_INK.slope * earCupOut(earInfo, EAR_CUP.ink), EAR_INK.at - 0.001 - 0.2 * deep))
    }
    return d
  }
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const ei = earInk(p)
    ink[i] = ei < Infinity ? ei : inkAt(p)
    inkLine.set(lineAt(p), i * 4)
    // the ear cups darken toward their deepest point, and the toe creases
    let sh = shadeAt(p)
    // (the toe creases: pinned, see INK_KEEP)
    const toe = sh < 0.999
    for (const e of EARS) {
      if (len(sub(p, e.solid.bc)) > e.solid.br) continue
      const k = Math.min(1, Math.max(0, -e.solid.dist(...p) / EAR_CUP_SHADE.depth))
      sh = Math.min(sh, 1 - EAR_CUP_SHADE.dark * k * k * (3 - 2 * k))
    }
    shade[i] = sh
    bias.set(biasAt(p, [nrm.getX(i), nrm.getY(i), nrm.getZ(i)], weights(p)), i * 3)
    const line = inkLine.subarray(i * 4, i * 4 + 3)
    lock[i] = ink[i]! < INK_KEEP || Math.hypot(line[0]!, line[1]!, line[2]!) < INK_KEEP || toe ? 1 : 0
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  addSkin(body, weights)
  // marks keep off the face's features and the ears (the head's dots ring the eyes' rims, just clear of them)
  const keepOff = [...eyes.map((e) => ({ p: e.p, r: 0.078 * eyeScale })), { p: nose.p, r: 0.07 }, ...tears.flat().map((p) => ({ p, r: 0.024 }))]
  const skip = (p: V3) => {
    if (keepOff.some((a) => len(sub(p, a.p)) < a.r)) return true
    const l = hlocal(p)
    // the head's marks: not on the cream (muzzle, lower cheeks, under the jaw; with a margin, so no dot is cut by its
    // edge) nor on the muzzle's front round the nose
    // (the face's front between and over the eyes takes them)
    if (len(sub(p, HEAD_C)) < 0.42 && ((l[0] > 0.24 && l[1] < 0.02) || creamMuzzle(l, 0.004) || creamJaw(l, 0.014))) return true
    return EARS.some((e) => e.solid.dist(...p) < 0.02)
  }
  // a mark only where its tiles all lie on one plane the surface clearly faces (the plane the paper picks, bias and
  // all, beats the next by more than its per-tile coin flip, and isn't stretched): a mark across a seam breaks up, and
  // on stretched tiles a dot draws out into a dash
  const planeOf = (p: V3, n: V3, margin = PLANE_MARGIN, facing = PLANE_FACING) => {
    const bs = biasAt(p, n, weights(p))
    const sc = [0, 1, 2].map((a) => Math.abs(n[a]!) + bs[a]!).sort((x, y) => y - x)
    const best = [0, 1, 2].reduce((m, a) => (Math.abs(n[a]!) + bs[a]! > Math.abs(n[m]!) + bs[m]! ? a : m), 0)
    return sc[0]! - sc[1]! > margin && Math.abs(n[best]!) > facing ? best : -1
  }
  // (on the carved field, as meshed: the sockets and brows turn the surface, and a dot laid on the uncarved one there
  // took a tile stretched over the socket's slant, a dash)
  // (each eye by where it opens on the face, not its centre deep in the socket)
  const marks = markSites(f, skip, under, planeOf, eyes.map((e) => add(e.p, e.n, EYE_SINK * eyeScale + EYE_DEEP)))

  // the grid's cells centred on multiples of VOX
  const gmin = b.min.map((v) => (Math.floor(v / VOX) - 0.5) * VOX) as V3
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - gmin[i]!) / VOX) + 1) as V3
  const axisAt = (p: V3, n: V3): 0 | 1 | 2 => {
    const bs = biasAt(p, n, weights(p))
    const sc = [0, 1, 2].map((a) => Math.abs(n[a]!) + bs[a]!)
    return sc[0]! >= sc[1]! && sc[0]! >= sc[2]! ? 0 : sc[1]! >= sc[2]! ? 1 : 2
  }
  const tiles = paint(parts, f, gmin, dims, { marks, under, axisAt })
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), { p: nose.p, r: 0.12 }, ...mouth.map((p) => ({ p, r: 0.05 }))]
  // the flaps are scattered over the full mesh, so they sit the same with or without simplification
  const flaps = bodyFlaps(body, tiles, flapSettings, weights, avoid)
  const collar = collarPiece(plain, weights)
  if (!simplify) return { body, tiles, eyes, nose, teeth, lowerTeeth, collar, flaps }
  const thin = (piece: Nose, s: SimplifySettings): Nose => ({ ...piece, geometry: simplifyMesh(piece.geometry, s) })
  return {
    body: simplifyMesh(body, simplify, lock),
    tiles,
    eyes,
    nose: thin(nose, PIECE_SIMPLIFY.nose),
    teeth: thin(teeth, PIECE_SIMPLIFY.teeth),
    lowerTeeth: thin(lowerTeeth, PIECE_SIMPLIFY.teeth),
    collar: { ...collar, geometry: simplifyMesh(collar.geometry, PIECE_SIMPLIFY.collar) },
    flaps,
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface JaguarPose {
  /** whole-body bob (model units), breath (a tiny vertical swell, about the ground), shoulder roll (rad), the body's
   * surge forward (model units) and pitch (rad, + = front up, about the ground under the middle) */
  bob: number
  breath: number
  roll: number
  surge: number
  pitch: number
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
  /** per leg: the whole leg swung out to its side from the hip (rad, + = the paw outward; optional, default 0) */
  hipOut?: [number, number, number, number]
  /** the face (0 = the calm resting face, 1 = the attack's snarl): the jaw's opening (rad), the upper lip lifted off
   * the canines and the lower lip drawn down, the brows drawn down, the eyes' lids narrowed; and a blink (1 = shut) */
  jaw: number
  lipUp: number
  lipLow: number
  brow: number
  lid: number
  blink: number
}

/** A clean standing pose: square on its paws, ears up, the tail curved up behind, the calm closed-mouth face. */
export const FROZEN: JaguarPose = {
  bob: 0,
  breath: 1,
  roll: 0,
  surge: 0,
  pitch: 0,
  neck: 0,
  nod: 0,
  headYaw: 0,
  earBack: [0, 0],
  earOut: [0, 0],
  tailSwing: [0, 0, 0, 0],
  tailLift: [0, 0, 0, 0],
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
  jaw: 0,
  lipUp: 0,
  lipLow: 0,
  brow: 0,
  lid: 0,
  blink: 0,
}
const CALM_FACE = { jaw: 0, lipUp: 0, lipLow: 0, brow: 0, lid: 0, blink: 0 }

/** one stride (s) */
export const STRIDE = 1.2
/** leg phases: diagonal pairs (FL with BR, FR with BL) move together */
const LEG_PHASE = [0, Math.PI, Math.PI, 0]

/** How much of each motion (1 = as designed), for the animation panel; `rate` speeds a clip up (the walk takes its
 * pace from `stride` instead). */
export interface WalkAmount {
  breathe: number
  head: number
  ears: number
  tail: number
  legs: number
  knees: number
  stride: number
  face: number
  rate: number
}
export const WALK_AMOUNT: WalkAmount = { breathe: 1, head: 1, ears: 1, tail: 1, legs: 1, knees: 1, stride: STRIDE, face: 1, rate: 1 }

/** a quick flick (0 → 1 → 0 over `w` s) every `period` s, starting at `at` */
const twitch = (t: number, period: number, at: number, w = 0.28) => {
  const u = (((t - at) % period) + period) % period
  return u < w ? Math.sin((Math.PI * u) / w) ** 2 : 0
}

/** The relaxed prowl on the spot, with a slow breath, twitching ears and a slow S-swinging tail; the calm face. */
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
    surge: 0,
    pitch: 0,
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
    ...CALM_FACE,
    blink: a.face * twitch(t, 4.3, 1.7, 0.22),
  }
}

/** Standing at ease: a slow breath, a look round, an ear flick now and then, a slow blink, the tail's tip twitching. */
export function idlePose(t: number, headYaw = 0, a: WalkAmount = WALK_AMOUNT): JaguarPose {
  const r = t * a.rate
  const tipTwitch = twitch(r, 2.6, 0.9, 0.5)
  return {
    ...FROZEN,
    breath: 1 + a.breathe * 0.014 * Math.sin((2 * Math.PI * r) / 3.4),
    bob: -a.breathe * 0.004 * (1 + Math.sin((2 * Math.PI * r) / 3.4)),
    neck: a.head * 0.03 * Math.sin((2 * Math.PI * r) / 7.1),
    nod: a.head * 0.04 * Math.sin((2 * Math.PI * r) / 5.3 + 1),
    // (a look round, quick enough to read in a second's glance)
    headYaw: headYaw + a.head * 0.28 * Math.sin((2 * Math.PI * r) / 4.6),
    earBack: [a.ears * (0.03 + 0.3 * twitch(r, 3.3, 0.4)), a.ears * (0.03 + 0.3 * twitch(r, 4.7, 2.6))],
    earOut: [a.ears * (0.02 + 0.14 * twitch(r, 3.3, 0.42)), a.ears * (0.02 + 0.14 * twitch(r, 4.7, 2.62))],
    // a slow sway of the whole tail, the tip flicking on its own
    tailSwing: [0, 1, 2, 3].map((j) => a.tail * (0.06 + 0.03 * j) * Math.sin((2 * Math.PI * r) / 4.4 - 0.7 * j) + (j === 3 ? a.tail * 0.35 * tipTwitch : 0)) as JaguarPose['tailSwing'],
    tailLift: [0, 0, 0.04 * a.tail * tipTwitch, 0.12 * a.tail * tipTwitch],
    // a slow blink (shut for a moment)
    blink: a.face * Math.min(1, 1.6 * twitch(r, 5.2, 3.1, 0.55)),
  }
}

/** Two-bone leg IK in the body's side plane: the hip swing and knee bend (JaguarPose's) that put leg k's ankle at
 * `target` (rest-pose jaguar space, x and y) with the body surged, bobbed and pitched as given; the knee keeps bending
 * the way it does at rest. */
function legIK(k: LegKey, target: [number, number], body: { surge: number; bob: number; pitch: number }): [number, number] {
  const pts = legPts(k)
  const hip = pts[0]!
  const knee = pts[kneeIdx(k)]!
  const ank = pts[3]!
  // the target in the body's frame (undo its pitch about the origin, then its shift)
  const [tx, ty] = [target[0] - body.surge, target[1] - body.bob]
  const [c, sn] = [Math.cos(-body.pitch), Math.sin(-body.pitch)]
  const D: [number, number] = [tx * c - ty * sn - hip[0], tx * sn + ty * c - hip[1]]
  const u0: [number, number] = [knee[0] - hip[0], knee[1] - hip[1]]
  const l0: [number, number] = [ank[0] - knee[0], ank[1] - knee[1]]
  const L1 = Math.hypot(...u0)
  const L2 = Math.hypot(...l0)
  const bend = Math.sign(u0[0] * l0[1] - u0[1] * l0[0]) || 1
  const d = Math.min(L1 + L2 - 1e-4, Math.max(Math.abs(L1 - L2) + 1e-4, Math.hypot(...D)))
  const al = Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))))
  const up = Math.atan2(D[1], D[0]) - bend * al
  const ux: [number, number] = [L1 * Math.cos(up), L1 * Math.sin(up)]
  const low = Math.atan2(D[1] * (d / Math.hypot(...D)) - ux[1], D[0] * (d / Math.hypot(...D)) - ux[0])
  const dUp = up - Math.atan2(u0[1], u0[0])
  const dLow = low - Math.atan2(l0[1], l0[0])
  const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
  return [wrap(dUp), -wrap(dLow - dUp)]
}

/** the attack's length (s), and where in it (0 … 1) the snarl peaks (?view=attack freezes there) */
export const ATTACK_T = 1.6
export const ATTACK_PEAK = 0.52

/** 0 → 1 over [a, b], held, back to 0 over [c, d] */
const bump = (u: number, a: number, b: number, c: number, d: number) => smooth(a, b, u) * (1 - smooth(c, d, u))

/**
 * The attack: a crouch and wind-up (body low and back, head low, ears going back, the tail starting to lash), a lunge
 * (the body surging forward and rising at the front) with a swipe of the near forepaw (raised high and forward, then
 * striking down), the snarl at its peak (the jaw dropped, the upper lip lifted off the canines, the lower lip drawn
 * down, the brows drawn down, the lids narrowed, the ears pinned flat back), then back to standing. Loops.
 */
export function attackPose(t: number, headYaw = 0, a: WalkAmount = WALK_AMOUNT): JaguarPose {
  const T = ATTACK_T / a.rate
  const u = (((t / T) % 1) + 1) % 1
  const crouch = bump(u, 0.02, 0.24, 0.3, 0.42)
  const lunge = bump(u, 0.28, 0.44, 0.72, 0.94)
  const snarl = a.face * bump(u, 0.22, 0.42, 0.76, 0.94)
  const pin = bump(u, 0.06, 0.26, 0.8, 0.97)
  // the swipe: the paw lifted high and forward, then struck down and back
  const raise = bump(u, 0.3, 0.46, 0.56, 0.72)
  const strike = bump(u, 0.46, 0.6, 0.7, 0.86)
  const body = {
    surge: a.legs * (-0.04 * crouch + 0.075 * lunge),
    // (still low through the lunge: the hindquarters stay crouched as the front rises)
    bob: a.legs * (-0.065 * crouch - 0.022 * lunge),
    pitch: a.legs * (-0.04 * crouch + 0.06 * lunge),
  }
  const hip = [0, 0, 0, 0] as JaguarPose['hip']
  const knee = [0, 0, 0, 0] as JaguarPose['knee']
  LEGS.forEach((k, i) => {
    const r = ankle(k)
    // the planted paws step along a little with the lunge; the right forepaw (the near one in three-quarter) swipes
    // (well forward of the chest and swung out to the side, so it stands clear of the planted far forepaw in
    // three-quarter instead of stacking over it, and shows its golden outer face)
    let target: [number, number] = [r[0] + body.surge * (k[0] === 'F' ? 0.6 : 1), r[1]]
    // (raised forward to about the chin's height, the leg near straight, its pads toward the target, then struck down)
    if (k === 'FR') target = [r[0] + body.surge + a.legs * (0.42 * raise + 0.06 * strike), r[1] + a.legs * (0.62 * raise - 0.3 * strike * raise + 0.04 * strike)]
    ;[hip[i], knee[i]] = legIK(k, target, body)
  })
  const tr = (2 * Math.PI * t) / (0.46 / a.rate)
  const lash = a.tail * (0.3 + 0.7 * pin)
  return {
    ...body,
    breath: 1,
    roll: 0,
    // the head low in the crouch, thrust up and forward in the lunge, the muzzle lifted in the snarl
    neck: a.head * (-0.16 * crouch + 0.1 * lunge),
    nod: a.head * (-0.08 * crouch + 0.14 * snarl - 0.05 * lunge),
    headYaw: headYaw * (1 - 0.3 * lunge),
    // (back and out, but not flattened to a pancake on the skull)
    // (turned back and out about their bases, keeping their volume and cups: leant further back they sank into the
    // skull and read as flat pancakes)
    earBack: [a.ears * (0.04 + 0.42 * pin), a.ears * (0.04 + 0.42 * pin)],
    earOut: [a.ears * (0.03 + 0.55 * pin), a.ears * (0.03 + 0.55 * pin)],
    tailSwing: [0, 1, 2, 3].map((j) => lash * (0.16 + 0.1 * j) * Math.sin(tr - 0.9 * j)) as JaguarPose['tailSwing'],
    tailLift: [0, 1, 2, 3].map((j) => a.tail * (0.12 * pin - 0.05 * j * pin)) as JaguarPose['tailLift'],
    hip,
    knee,
    hipOut: [0, a.legs * (0.36 * raise + 0.1 * strike), 0, 0],
    jaw: 0.42 * snarl,
    lipUp: snarl,
    lipLow: snarl,
    brow: a.face * pin,
    lid: snarl,
    blink: 0,
  }
}

/** The legs with every paw planted where it stands at rest, for the body surged, bobbed and pitched as given. */
export function plantedLegs(body: { surge: number; bob: number; pitch: number }): Pick<JaguarPose, 'hip' | 'knee'> {
  const hip = [0, 0, 0, 0] as JaguarPose['hip']
  const knee = [0, 0, 0, 0] as JaguarPose['knee']
  LEGS.forEach((k, i) => {
    const r = ankle(k)
    ;[hip[i], knee[i]] = legIK(k, [r[0], r[1]], body)
  })
  return { hip, knee }
}

/** the eating loop's length (s), where in it (s) the frozen ?view=eat holds (a bite), and the meal's place on the
 * ground in front of the forepaws (rest-pose jaguar space; the stage puts the food there) */
export const EAT_T = 6.4
export const EAT_BITE = 1.2
export const EAT_FOOD: V3 = [1.07, 0, 0]
/** the head down at the meal: the body's front lowered (bob, pitch: − = front down), the neck and head bent down */
// (the neck does the reaching and the head tips back up on it, so the muzzle lies low along the ground and the chin
// reaches the meal: bent down at the poll instead, the face turned under and the chin tucked back)
const FEED = { bob: -0.1, pitch: -0.14, neck: -1.0, nod: 0.5 }

/**
 * Eating: down to the meal on the ground in front of the forepaws — the front sinking as the forelegs fold (the paws
 * stay planted), the neck and head bent down — three bites, each with the jaw opening wide, the lips drawn back off
 * the teeth, snapping shut and tearing back up and to one side; then the head up to chew (the jaw working quickly,
 * the eyes half shut), a lick of the chops and a look round, and down again. The ears relax out while it eats, the
 * tail sways slowly and its tip flicks. Loops.
 */
export function eatPose(t: number, headYaw = 0, a: WalkAmount = WALK_AMOUNT): JaguarPose {
  const u = (((t * a.rate) % EAT_T) + EAT_T) % EAT_T
  // down to the meal, then up to chew
  const down = smooth(0, 0.8, u) * (1 - smooth(3.3, 3.9, u))
  // the bites: the jaw wide as the muzzle presses in, snapped shut, the head tearing up and to one side
  let bite = 0
  let tear = 0
  let side = 0
  ;[0.95, 1.75, 2.55].forEach((at, j) => {
    const x = u - at
    if (x < 0 || x > 0.75) return
    bite = Math.max(bite, x < 0.28 ? smooth(0, 0.28, x) : 1 - smooth(0.28, 0.38, x))
    const tr = smooth(0.34, 0.46, x) * (1 - smooth(0.46, 0.75, x))
    tear = Math.max(tear, tr)
    side += tr * (j % 2 ? -1 : 1)
  })
  // chewing, head up: the jaw working about three times a second
  const chew = smooth(3.8, 4.1, u) * (1 - smooth(5.3, 5.6, u))
  const chewOpen = chew * (0.5 - 0.5 * Math.cos(2 * Math.PI * 3 * (u - 3.8)))
  // a lick of the chops (the mouth parting, the lower lip drawn down), then a look round before going down again
  const lick = bump(u, 5.45, 5.6, 5.75, 5.9)
  const look = bump(u, 5.6, 5.9, 6.0, 6.3)
  const body = { surge: 0, bob: a.legs * FEED.bob * down, pitch: a.legs * FEED.pitch * down }
  // (the forelegs fold as the front sinks)
  const { hip, knee } = plantedLegs(body)
  const flick = twitch(u, 2.2, 0.6, 0.45)
  return {
    ...body,
    breath: 1 + a.breathe * 0.01 * Math.sin((2 * Math.PI * t) / 3.4),
    roll: 0,
    neck: a.head * (FEED.neck * down + 0.12 * tear + 0.05 * chew - 0.03 * chewOpen),
    nod: a.head * (FEED.nod * down + 0.2 * tear + 0.08 * chew),
    headYaw: headYaw * (1 - down) + a.head * (0.14 * side + 0.3 * look),
    // relaxed out and a little back while it eats, pricked up for the look round
    earBack: [a.ears * (0.14 * down + 0.1 * chew - 0.08 * look), a.ears * (0.18 * down + 0.1 * chew - 0.08 * look)],
    earOut: [a.ears * (0.12 * (down + chew) + 0.05 * tear), a.ears * (0.12 * (down + chew) - 0.05 * tear)],
    tailSwing: [0, 1, 2, 3].map((j) => a.tail * (0.06 + 0.04 * j) * Math.sin((2 * Math.PI * t) / 3.8 - 0.7 * j) + (j === 3 ? a.tail * 0.3 * flick : 0)) as JaguarPose['tailSwing'],
    tailLift: [0, 0, 0.04 * a.tail * flick, 0.1 * a.tail * flick],
    hip,
    knee,
    jaw: a.face * (0.34 * bite + 0.1 * chewOpen + 0.07 * lick),
    // the lips drawn back off the teeth to bite (less than the snarl), the lower lip down for the lick
    lipUp: a.face * 0.55 * bite,
    lipLow: a.face * (0.5 * bite + 0.6 * lick),
    brow: a.face * 0.25 * bite,
    lid: 0,
    // the eyes half shut while it chews (content), and on each bite
    blink: a.face * Math.max(0.45 * chew, 0.5 * bite),
  }
}

/** a bone's rest offset from its parent's pivot */
const restOffset = (i: number): V3 => {
  const pv = BONE_PIVOT[i]!
  const pp: V3 = BONE_PARENT[i]! < 0 ? [0, 0, 0] : BONE_PIVOT[BONE_PARENT[i]!]!
  return sub(pv, pp)
}
/** how far the face's bones move at full snarl (model units): the lip up and a touch back and out, the lower lip down,
 * the brows down, forward and in toward the nose */
const LIP_LIFT = 0.05
/** how far (rad) the jaw turns up at rest to shut the meshed slit, and how far (model units) it is lifted with it: the
 * turn alone shuts the front, far from the hinge, but leaves the slit's back near the hinge a sliver open (a rose
 * crease behind the lips, a pout) */
const JAW_SHUT = 0.1
const JAW_LIFT = 0.005
const LIP_DROP = 0.028
const BROW_DROP = 0.013

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: JaguarPose) {
  const [root, neck, head, earL, earR] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  root.position.set(pose.surge, pose.bob, 0)
  root.rotation.set(pose.roll, 0, pose.pitch)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  neck.rotation.set(0, 0, pose.neck)
  head.rotation.set(0, -pose.headYaw, pose.nod, 'YZX')
  // + about x swings a left (+z) ear outward; + about z leans it back
  earL.rotation.set(pose.earOut[0], 0, pose.earBack[0])
  earR.rotation.set(-pose.earOut[1], 0, pose.earBack[1])
  // the tail runs back (−x): + about y swings it toward +z, − about z lifts it
  for (let j = 0; j < 4; j++) bones[TAIL_BONE + j]!.rotation.set(0, pose.tailSwing[j]!, -pose.tailLift[j]!, 'YZX')
  for (let i = 0; i < 4; i++) {
    // (the swing out to the side after the hip's swing: + about x takes a right (−z) leg's paw outward)
    bones[UP_BONE + i]!.rotation.set(-legSide(LEGS[i]!) * (pose.hipOut?.[i] ?? 0), 0, pose.hip[i]!)
    bones[LOW_BONE + i]!.rotation.set(0, 0, -pose.knee[i]!)
  }
  // the face: the jaw turns down about its hinge, the lips and brows slide
  // (at rest the jaw is turned up a touch past the meshed slit, so the lips meet and overlap: the slit is kept a mesh
  // cell or two open in the mesh, or the mesher would fuse the lips)
  bones[JAW_BONE]!.rotation.set(0, 0, JAW_SHUT - pose.jaw)
  bones[JAW_BONE]!.position.set(...add(restOffset(JAW_BONE), hdir([0, 1, 0]), JAW_LIFT))
  for (const side of [1, -1]) {
    const i = side > 0 ? 0 : 1
    bones[LIP_BONE + i]!.position.set(...add(restOffset(LIP_BONE + i), hdir([-0.25, 1, 0.2 * side]), LIP_LIFT * pose.lipUp))
    bones[BROW_BONE + i]!.position.set(...add(restOffset(BROW_BONE + i), hdir([0.25, -1, -0.35 * side]), BROW_DROP * pose.brow))
  }
  bones[LIP_LOW_BONE]!.position.set(...add(restOffset(LIP_LOW_BONE), hdir([0.15, -1, 0]), LIP_DROP * pose.lipLow))
}
