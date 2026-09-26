// PROTOTYPE — el gorila, a silverback piñata for the garden, built procedurally once, standing on its knuckles, then
// posed by bones. One shape (SPEC) in three palettes (PALETTES, ?palette=).
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a big deep chest and round shoulder masses high at the
//             front, the back sloping down to a small rump, a round pot belly, long arms with their muscles blended on
//             (triceps, biceps, a narrow elbow, a forearm swelling to the wrist) ending in knuckle-walking hands (the
//             curled fingers in a row on the ground and a thumb bump), short bent legs (a quadriceps, a calf) ending in
//             big flat feet with four toes and a splayed big toe, no tail, and a tall head held low in front of the
//             shoulders: the crown rising from the brow to a peak tipped back, a heavy brow ridge, a jutting muzzle
//             with a broad nose pad and a lower lip, small flat ears. The limbs are unioned with a tiny blend before
//             they are blended onto the body (no webs between them). Eye sockets under the brow, two comma nostrils
//             and the mouth (a slab cut right through the muzzle in front of its corners, so the jaw drops away from
//             the upper lip and the open mouth shows through from the side) are carved into it.
//             Gorila space: +x forward (the face), +y up (the ground is y = 0), +z the gorila's left.
//             The mesher's even grid is then thinned (../paper/simplify.ts) to about half a cell, normals weighed 3.
//   regions — a 3D grid of band regions painted per part (a slate body, a silver saddle ringed in bands, a crest cap, a turquoise face
//             mask following the sculpted brow, cheeks and muzzle, bare hands, feet and nose pad, bright cuffs);
//             ../paper/tileMaterial.ts lays paper tiles over it, one region per tile.
//   skin    — 15 bones (root, chest, neck, head, jaw, per arm a shoulder, an elbow and a hand, per leg a hip and a knee):
//             softmax part-group weights (only the nearest limb counts), the body shared between the root (the rump)
//             and the chest by how far forward it is, the limbs split at their joints, the jaw taking what lies under
//             the mouth's slab.
//   flaps   — tile-sized paper sheets at the silhouette only, and only on the shoulders, arms, the crest and the back
//             of the head (../paper/flaps.ts outline mode).
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (the gorila is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size. */
const MESH_H = 0.011
/** The body's simplification: about half a mesher cell, the normals weighed 3 (the cerdo's, the vaca's). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0055, weights: { normal: 3, planeBias: 4 } }
/** Vertices this close to an ink feature (the nostrils, the mouth's line and slab) keep the fine mesh's spacing. */
const INK_KEEP = 0.012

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
/** z mirrored (the right side from the left's numbers) */
const side = (p: V3, s: number): V3 => [p[0], p[1], p[2] * s]

// ── the gorila and its palettes ─────────────────────────────────────────────
export const REGIONS = ['body', 'saddle', 'cap', 'face', 'chest', 'skin', 'nose', 'magenta', 'turquoise', 'marigold'] as const
export type Region = (typeof REGIONS)[number]
/** regions without paper (plain colour): the bare hands and feet */
export const BARE_REGIONS: Region[] = ['skin']

/**
 * The gorila's masses: the body, the limbs (the left side; the right mirrors it), the head's frame and its brow and
 * eyes, the saddle. Numbers in gorila space; head parts in head-local space (x forward, y up, z left, about `head.c`,
 * drawn `head.k` bigger).
 */
export interface GorilaSpec {
  chest: { c: V3; r: V3 }
  /** the round shoulder masses (left; mirrored) */
  deltoid: { c: V3; r: V3 }
  /** the back, a tapering tube from behind the shoulders down to the rump */
  back: { a: V3; b: V3; r: [number, number] }
  belly: { c: V3; r: V3 }
  rump: { c: V3; r: V3 }
  /** the buttocks (left; mirrored): round lobes behind the hips, blended in tight so a cleft shows between them from
   * behind and a crease under them over the thighs */
  glute: { c: V3; r: V3; k: number }
  neck: { a: V3; b: V3; r: [number, number] }
  /** the throat's fill under the jaw, from the chest's top front to behind the chin (the neck's skin), so no neck
   * reads side-on: the head sits right against the shoulder mass */
  throat: { c: V3; r: V3 }
  /** the arm's joints (left): shoulder, elbow, the forearm's middle, wrist; and its radius at each (the muscles are
   * blended on over it, see ARM_MUSCLES) */
  arm: [V3, V3, V3, V3]
  armR: [number, number, number, number]
  /** the knuckle-walking hand (left): the back of the hand's centre and radii */
  fist: { c: V3; r: V3 }
  /** the leg's joints (left): hip, knee, ankle, and radii */
  leg: [V3, V3, V3]
  legR: [number, number, number]
  foot: { c: V3; r: V3 }
  head: { c: V3; k: number; pitch: number }
  /** the crown (head-local): an egg standing up out of the skull, its long axis tipped back by `tip` (rad); narrow
   * side to side (r[2]) and long front to back it is a sagittal ridge */
  crown: { c: V3; r: V3; tip: number; k: number }
  /** the bun (head-local): a round knob on top of the crown, a little forward, blended in soft so the skull rises
   * into it (a tight blend stepped from the round bun to the flat skull; a tie painted round its base broke into flecks) */
  bun: { c: V3; r: V3; k: number }
  /** the brow ridge (head-local): a thick bar across the forehead, its ends bowed back by `bow` and thinned to `taper`
   * of its radius so they sink into the temples, flattened a little (`flat`), blended by a small `k` so its underside
   * is a tight shelf over the eyes */
  brow: { x: number; y: number; w: number; r: number; flat: number; bow: number; k: number; taper: number }
  /** the forehead's fill (head-local ellipsoid): blended in by a big `k` after the brow, so the brow's top rises
   * smoothly into the forehead (no rim edge above it) while its underside stays tight */
  browFill: { c: V3; r: V3; k: number }
  /** the crest cap's paint (head-local): above y + slope·x + side·z² + vee·|z| (a widow's peak down to the brow in the
   * middle, a V head-on rather than a straight line across the forehead) */
  cap: { y: number; slope: number; side: number; vee: number }
  /** the eye's size (the stage's Eye scale) and where on the face it sits */
  eye: { scale: number; y: number; dir: V3 }
  /** the saddle: an oval on the back — centre `c` on the topline, the slope `tilt` rad (down toward the rump),
   * half-lengths `r` along the slope and round the flank (measured over the curve: the skin's turn from the back's up
   * × SADDLE_RADIUS, so the bands keep their width down the steep sides) — kept to the skin less than `below` under
   * the topline's plane (never the belly), and the bands ringing it all round */
  saddle: { c: V3; tilt: number; r: [number, number]; below: number; band: Region[] }
  /** how much outline fringe the arms keep (× FLAP_KEEP) and how long it hangs */
  fringe: { keep: number; scale: number }
}

/**
 * The lomo plateado: massive round shoulders high at the front, the back running downhill to a small rump, arms ~1.55×
 * the legs with their muscles blended on; a thick bony brow bar over eyes seated under it, rising smoothly into the
 * forehead, the auburn crown growing up from just above it to a peak tipped back; a wide saddle down the flanks with
 * a marigold and magenta front band.
 */
export const SPEC: GorilaSpec = {
  chest: { c: [0.18, 0.885, 0], r: [0.33, 0.29, 0.235] },
  deltoid: { c: [0.27, 1.045, 0.29], r: [0.2, 0.2, 0.18] },
  back: { a: [0.1, 0.88, 0], b: [-0.2, 0.64, 0], r: [0.25, 0.125] },
  belly: { c: [0.02, 0.64, 0], r: [0.24, 0.21, 0.21] },
  rump: { c: [-0.22, 0.63, 0], r: [0.14, 0.15, 0.16] },
  glute: { c: [-0.325, 0.59, 0.08], r: [0.12, 0.14, 0.105], k: 0.03 },
  neck: { a: [0.28, 0.93, 0], b: [0.43, 0.9, 0], r: [0.18, 0.15] },
  throat: { c: [0.49, 0.75, 0], r: [0.15, 0.12, 0.17] },
  arm: [
    [0.3, 0.975, 0.345],
    [0.27, 0.58, 0.415],
    [0.315, 0.37, 0.41],
    [0.36, 0.155, 0.4],
  ],
  armR: [0.13, 0.07, 0.085, 0.072],
  fist: { c: [0.385, 0.088, 0.4], r: [0.085, 0.072, 0.088] },
  leg: [
    [-0.27, 0.58, 0.1],
    [-0.15, 0.34, 0.15],
    [-0.27, 0.12, 0.14],
  ],
  legR: [0.112, 0.088, 0.07],
  foot: { c: [-0.15, 0.046, 0.15], r: [0.2, 0.046, 0.082] },
  head: { c: [0.57, 0.955, 0], k: 1.22, pitch: 0 },
  crown: { c: [0.0, -0.01, 0], r: [0.11, 0.12, 0.1], tip: 0.1, k: 0.1 },
  bun: { c: [0.03, 0.13, 0], r: [0.125, 0.08, 0.12], k: 0.075 },
  brow: { x: 0.175, y: 0.05, w: 0.11, r: 0.04, flat: 0.6, bow: 0.025, k: 0.022, taper: 0.5 },
  browFill: { c: [0.095, 0.06, 0], r: [0.07, 0.022, 0.1], k: 0.05 },
  cap: { y: 0.0, slope: 0.3, side: 0.45, vee: 0.2 },
  eye: { scale: 0.97, y: -0.008, dir: [0.86, 0, 0.5] },
  saddle: { c: [-0.09, 0.92, 0], tilt: 0.62, r: [0.28, 0.3], below: 0.26, band: ['marigold', 'magenta', 'turquoise'] },
  fringe: { keep: 2.2, scale: 1.35 },
}

const BANDS = { magenta: [0xee, 0x2a, 0x8a] as Rgb, turquoise: [0x1c, 0xbd, 0xbd] as Rgb, marigold: [0xfb, 0xb4, 0x1e] as Rgb }

/** the palette choices (?palette=): lomo (round 1's A, the default), azul, ciruela (with C's chest plate) */
export type PaletteKey = 'lomo' | 'azul' | 'ciruela'
export const PALETTE_KEYS: PaletteKey[] = ['lomo', 'azul', 'ciruela']
export interface GorilaPalette {
  colors: Record<Region, Rgb>
  /** a lighter plate on the chest framed by these bands, or none */
  chestPlate: Region[] | null
}
const AUBURN: Rgb = [0xe2, 0x58, 0x22]
const SKIN: Rgb = [0x4c, 0x36, 0x40]
const NOSE: Rgb = [0x3e, 0x2c, 0x36]
export const PALETTES: Record<PaletteKey, GorilaPalette> = {
  /** slate-indigo, a silver-lilac saddle, the turquoise face every palette shares */
  lomo: {
    colors: { body: [0x52, 0x56, 0xae], saddle: [0xd6, 0xd0, 0xf2], cap: AUBURN, face: BANDS.turquoise, chest: [0x70, 0x74, 0xc4], skin: SKIN, nose: NOSE, ...BANDS },
    chestPlate: null,
  },
  /** a richer, less grey slate-blue, a pale silver-blue saddle */
  azul: {
    colors: { body: [0x30, 0x5c, 0xd0], saddle: [0xd0, 0xe2, 0xf8], cap: AUBURN, face: BANDS.turquoise, chest: [0x60, 0x7e, 0xe0], skin: SKIN, nose: NOSE, ...BANDS },
    chestPlate: null,
  },
  /** plum, a lilac saddle, a lilac chest plate framed by marigold and magenta */
  ciruela: {
    colors: { body: [0x84, 0x40, 0xb4], saddle: [0xdc, 0xc4, 0xf6], cap: AUBURN, face: BANDS.turquoise, chest: [0xc8, 0xaa, 0xf0], skin: SKIN, nose: NOSE, ...BANDS },
    chestPlate: ['marigold', 'magenta'],
  },
}

export const GORILA_PAPER = (palette: PaletteKey): Paper => ({
  colors: REGIONS.map((r) => PALETTES[palette].colors[r]),
  tileW: TILE_W,
  tileH: TILE_H,
  vox: VOX,
})

// ── the head's frame ────────────────────────────────────────────────────────
/** head-local ↔ gorila space for a spec's head (centre, pitch: + = face up, drawn k bigger) */
function headFrame(spec: GorilaSpec) {
  const { c, k, pitch } = spec.head
  const HC = Math.cos(pitch)
  const HS = Math.sin(pitch)
  const hdir = (l: V3): V3 => [l[0] * HC - l[1] * HS, l[0] * HS + l[1] * HC, l[2]]
  const hat = (l: V3): V3 => add(c, hdir(l), k)
  const hlocal = (p: V3): V3 => {
    const q = mul(sub(p, c), 1 / k)
    return [q[0] * HC + q[1] * HS, -q[0] * HS + q[1] * HC, q[2]]
  }
  const axes: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
  return { hdir, hat, hlocal, axes, k }
}
type HeadFrame = ReturnType<typeof headFrame>

/** head-local features: the muzzle, the nose pad, the lower lip and chin, the cheeks, the ears, and the skull: the
 * cranium and the nape sloping long down behind (the crown, rising behind the brow to a peak tipped back, is
 * GorilaSpec.crown) */
const MUZZLE = { c: [0.13, -0.1, 0] as V3, r: [0.13, 0.1, 0.14] as V3, k: 0.08 }
const NOSE_PAD = { c: [0.226, -0.07, 0] as V3, r: [0.05, 0.05, 0.078] as V3, k: 0.028 }
const CHIN = { c: [0.165, -0.182, 0] as V3, r: [0.1, 0.058, 0.118] as V3, k: 0.05 }
const CHEEK = { c: [0.05, -0.06, 0.12] as V3, r: [0.1, 0.1, 0.075] as V3, k: 0.08 }
const CRANIUM = { c: [0, -0.02, 0] as V3, r: [0.17, 0.115, 0.165] as V3, k: 0.1 }
const NAPE = { c: [-0.15, 0.0, 0] as V3, r: [0.12, 0.14, 0.13] as V3, k: 0.1 }
const EAR = { c: [-0.03, 0.0, 0.162] as V3, r: [0.034, 0.05, 0.02] as V3, k: 0.014 }
/** the face mask (painting only, head-local): a lobe round each eye under the brow, joined to the muzzle and chin, the
 * lot blended by `k` so its edge runs round the eyes and the cheeks; `pad` is how far past the parts it reaches */
const MASK = {
  eye: { c: [0.13, -0.01, 0.084] as V3, r: [0.1, 0.082, 0.084] as V3 },
  muzzle: { c: [0.17, -0.11, 0] as V3, r: [0.11, 0.09, 0.11] as V3 },
  chin: { c: [0.19, -0.18, 0] as V3, r: [0.09, 0.062, 0.096] as V3 },
  k: 0.04,
  pad: 0.012,
  /** the brow ridge is the mask's colour over this share of its half-width (its ends over the temples are fur) */
  brow: 0.86,
}
/** the nose pad's paint: its ellipsoid a little bigger, so the whole pad is dark with a clean edge */
const NOSE_PAINT = 1.2

// ── shape ───────────────────────────────────────────────────────────────────
/** the limbs' union blend with each other (tiny: no webs), and their blend onto the body */
const LIMB_UNION_K = 0.008
const LIMB_K = 0.06
/** the arms' blend onto the body: tighter than the legs', so the upper arm hangs clear of the flank under the shoulder
 * (a wide fillet there glued the arm to the chest down to the elbow, and it stretched into a web when the arm lifted) */
const ARM_K = 0.035
/**
 * The arm's muscles, blended over the arm's tube (each along its own bone: `at` is how far from the upper joint, `fwd`
 * and `out` offsets across it, `r` the radii along, forward and out, `k` the blend): a triceps mass at the back of the
 * upper arm, a biceps in front, the olecranon's point behind a narrow elbow, then the forearm swelling toward the wrist.
 */
const ARM_MUSCLES = [
  { name: 'tri', bone: 0, at: 0.44, fwd: -0.072, out: 0.022, r: [0.2, 0.1, 0.112] as V3, k: 0.03 },
  { name: 'bic', bone: 0, at: 0.56, fwd: 0.05, out: 0.006, r: [0.14, 0.074, 0.084] as V3, k: 0.03 },
  { name: 'elb', bone: 1, at: 0.03, fwd: -0.058, out: 0, r: [0.05, 0.048, 0.056] as V3, k: 0.025 },
  { name: 'fore', bone: 1, at: 0.55, fwd: 0.016, out: 0.018, r: [0.2, 0.124, 0.138] as V3, k: 0.035 },
]
/** the leg's muscles the same way: a quadriceps mass down the front of the thigh, a calf behind the shin */
const LEG_MUSCLES = [
  { name: 'quad', bone: 0, at: 0.54, fwd: 0.055, out: 0.016, r: [0.16, 0.084, 0.094] as V3, k: 0.035 },
  { name: 'calf', bone: 1, at: 0.35, fwd: -0.035, out: 0, r: [0.1, 0.062, 0.068] as V3, k: 0.035 },
]
/** the knuckle-walking hand: the fingers curled under the back of the hand, a row of four side by side, their middle
 * joints on the ground and the knuckles facing forward (blended in by a small k, so a crease shows between them), and
 * the thumb's small bump on the inner side */
const FINGERS = { n: 4, r: 0.031, spread: 0.043, back: -0.01, fwd: 0.065, top: 0.085, k: 0.01 }
const THUMB = { at: [0.0, 0.055, -0.082] as V3, r: [0.034, 0.03, 0.026] as V3, k: 0.018 }
/** the foot's toes: four small ones across the front, the big toe a thumb at the inner front, splayed inward */
const TOES = { n: 4, r: 0.028, spread: 0.034, x: 0.18, z: 0.012, k: 0.01 }
const BIG_TOE = { at: [0.13, -0.008, -0.075] as V3, r: [0.058, 0.032, 0.034] as V3, splay: 0.62, k: 0.014 }
/** soles and knuckles cut flat on the ground, the edge just rounded */
const SOLE_K = 0.012

const flat = (p: Part): Part => ({ ...p, dist: (x, y, z) => -smin(-p.dist(x, y, z), y, SOLE_K) })

interface Parts {
  body: Part[]
  limbs: Part[]
  head: Part[]
  all: Part[]
  /** the painting-only face mask parts */
  mask: Part[]
  /** the nose pad's paint */
  nosePaint: Part
}

/** A muscle along the bone a → b: its centre `at` of the way down, offset forward (the side facing +x) and out. */
function muscle(name: string, a: V3, b: V3, m: { at: number; fwd: number; out: number; r: V3; k: number }, s: number): Part {
  const along = norm(sub(b, a))
  const fwd = norm(tangent([1, 0, 0], along))
  const out = mul(cross(along, fwd), -s)
  const c = add(add(add(a, sub(b, a), m.at), fwd, m.fwd), out, m.out)
  return ellipsoid(name, c, m.r, m.k, [along, fwd, out])
}

function gorilaParts(spec: GorilaSpec, H: HeadFrame): Parts {
  const body: Part[] = []
  body.push(ellipsoid('chest', spec.chest.c, spec.chest.r, 0))
  body.push(tube('back', [spec.back.a, spec.back.b], spec.back.r, 0.12))
  body.push(ellipsoid('rump', spec.rump.c, spec.rump.r, 0.1))
  for (const s of [1, -1]) body.push(ellipsoid('rump', side(spec.glute.c, s), spec.glute.r, spec.glute.k))
  body.push(ellipsoid('belly', spec.belly.c, spec.belly.r, 0.12))
  for (const s of [1, -1]) body.push(ellipsoid(s > 0 ? 'deltoidL' : 'deltoidR', side(spec.deltoid.c, s), spec.deltoid.r, 0.1))
  body.push(tube('neck', [spec.neck.a, spec.neck.b], spec.neck.r, 0.1))
  body.push(ellipsoid('neck', spec.throat.c, spec.throat.r, 0.09))

  const head: Part[] = []
  const hr = (r: V3): V3 => mul(r, H.k)
  head.push(ellipsoid('cranium', H.hat(CRANIUM.c), hr(CRANIUM.r), CRANIUM.k, H.axes))
  head.push(ellipsoid('nape', H.hat(NAPE.c), hr(NAPE.r), NAPE.k, H.axes))
  // the crown: up out of the skull, its long axis tipped back, so the head rises from the brow to a peak behind
  const cr = spec.crown
  const tu = H.hdir([-Math.sin(cr.tip), Math.cos(cr.tip), 0])
  const tf = H.hdir([Math.cos(cr.tip), Math.sin(cr.tip), 0])
  head.push(ellipsoid('crown', H.hat(cr.c), hr(cr.r), cr.k, [tf, tu, [0, 0, 1]]))
  // (painted and skinned as the crown)
  head.push(ellipsoid('crown', H.hat(spec.bun.c), hr(spec.bun.r), spec.bun.k, H.axes))
  head.push(ellipsoid('muzzle', H.hat(MUZZLE.c), hr(MUZZLE.r), MUZZLE.k, H.axes))
  for (const s of [1, -1]) head.push(ellipsoid('cheek', H.hat(side(CHEEK.c, s)), hr(CHEEK.r), CHEEK.k, H.axes))
  head.push(ellipsoid('nosePad', H.hat(NOSE_PAD.c), hr(NOSE_PAD.r), NOSE_PAD.k, H.axes))
  head.push(ellipsoid('chin', H.hat(CHIN.c), hr(CHIN.r), CHIN.k, H.axes))
  // the brow ridge: a thick bar across the forehead, its ends bowed back and thinned into the temples, blended in
  // tight (a shelf over the eyes, its underside a crease the sockets are cut into); then the forehead's fill, blended
  // in soft, so the bar's top rises into the forehead instead of standing off it as a visor's rim
  const b = spec.brow
  const browPts: V3[] = [-1, -0.5, 0, 0.5, 1].map((u) => H.hat([b.x - b.bow * u * u, b.y - 0.014 * u * u, b.w * u]))
  const browR = [b.taper, 0.92, 1, 0.92, b.taper].map((r) => r * b.r * H.k)
  const brow = tube('brow', browPts, browR, b.k, H.hdir([1, 0, 0]))
  head.push(squashed(brow, H.hat([b.x, b.y, 0]), H.hdir([0, 1, 0]), b.flat))
  head.push(ellipsoid('browFill', H.hat(spec.browFill.c), hr(spec.browFill.r), spec.browFill.k, H.axes))
  for (const s of [1, -1]) {
    const e = ellipsoid(s > 0 ? 'earL' : 'earR', H.hat(side(EAR.c, s)), hr(EAR.r), EAR.k, H.axes)
    head.push(e)
  }

  const limbs: Part[] = []
  for (const s of [1, -1] as const) {
    const L = s > 0 ? 'L' : 'R'
    const arm = spec.arm.map((p) => side(p, s)) as [V3, V3, V3, V3]
    limbs.push(tube(`arm${L}`, arm, spec.armR, 0))
    const joints: [V3, V3][] = [
      [arm[0], arm[1]],
      [arm[1], arm[3]],
    ]
    for (const m of ARM_MUSCLES) limbs.push(muscle(`${m.name}${L}`, ...joints[m.bone]!, m, s))
    // the hand: the back of the hand under the wrist, the curled fingers in a row at its front, the thumb inside
    const fc = side(spec.fist.c, s)
    limbs.push(flat(ellipsoid(`fist${L}`, fc, spec.fist.r, 0.02)))
    for (let i = 0; i < FINGERS.n; i++) {
      const u = i / (FINGERS.n - 1) - 0.5
      const z = fc[2] + (u * (FINGERS.n - 1) * FINGERS.spread - 0.006) * s
      // the outer fingers a little shorter and further back
      const back = 0.012 * Math.abs(u) * 2
      const a: V3 = [fc[0] + FINGERS.back - back, FINGERS.top, z]
      const c: V3 = [fc[0] + FINGERS.fwd - back, FINGERS.r * 0.95, z]
      limbs.push(flat({ ...tube(`finger${L}`, [a, c], [FINGERS.r * 0.95, FINGERS.r], 0), k: FINGERS.k }))
    }
    limbs.push({ ...ellipsoid(`thumb${L}`, add(fc, side(THUMB.at, s)), THUMB.r, 0), k: THUMB.k })
    const leg = spec.leg.map((p) => side(p, s)) as [V3, V3, V3]
    limbs.push(tube(`leg${L}`, leg, spec.legR, 0))
    for (const m of LEG_MUSCLES) limbs.push(muscle(`${m.name}${L}`, ...(m.bone === 0 ? [leg[0], leg[1]] : [leg[1], leg[2]]) as [V3, V3], m, s))
    const ft = side(spec.foot.c, s)
    limbs.push(flat({ ...ellipsoid(`foot${L}`, ft, spec.foot.r, 0), k: 0.02 }))
    // the toes across the front, from the outer edge in
    for (let i = 0; i < TOES.n; i++) {
      const z = ft[2] + (TOES.z + (1.5 - i) * TOES.spread) * s
      const x = ft[0] + TOES.x - 0.014 * Math.abs(i - 1.2)
      limbs.push(flat({ ...ellipsoid(`toe${L}`, [x, TOES.r * 0.9, z], [TOES.r * 1.25, TOES.r, TOES.r * 0.95], 0), k: TOES.k }))
    }
    // the big toe: splayed inward (toward the middle), like a thumb
    const toeDir = norm([Math.cos(BIG_TOE.splay), 0, -Math.sin(BIG_TOE.splay) * s])
    limbs.push(
      flat({ ...ellipsoid(`bigtoe${L}`, add(ft, side(BIG_TOE.at, s)), BIG_TOE.r, 0, [toeDir, [0, 1, 0], cross(toeDir, [0, 1, 0])]), k: BIG_TOE.k }),
    )
  }
  const eyeLobes = [1, -1].map((s) => ellipsoid('mask', H.hat(side(MASK.eye.c, s)), hr(MASK.eye.r), MASK.k, H.axes))
  const mask: Part[] = [
    ellipsoid('mask', H.hat(MASK.muzzle.c), hr(MASK.muzzle.r), 0, H.axes),
    ...eyeLobes,
    ellipsoid('mask', H.hat(NOSE_PAD.c), hr(NOSE_PAD.r), MASK.k, H.axes),
    ellipsoid('mask', H.hat(MASK.chin.c), hr(MASK.chin.r), MASK.k, H.axes),
  ]
  const nosePaint = ellipsoid('nose', H.hat(NOSE_PAD.c), hr(mul(NOSE_PAD.r, NOSE_PAINT)), 0, H.axes)
  return { body, limbs, head, all: [...body, ...head, ...limbs], mask, nosePaint }
}

/** which limb a part belongs to: 'A' + side for an arm and its hand, 'L' + side for a leg and its foot */
const ARM_PART = /^(arm|tri|bic|elb|fore|fist|finger|thumb)/
const LEG_PART = /^(leg|quad|calf|foot|toe|bigtoe)/
const limbKey = (name: string) => (ARM_PART.test(name) ? 'A' : 'L') + name.slice(-1)

/** The plain field: the body and the head blended in order, the limbs unioned with a tiny blend, then blended on. */
function gorilaField(P: Parts): Field {
  const b0 = fieldOf([...P.body, ...P.head])
  // each muscle, finger, thumb and toe is blended into its own limb first (their own k), then the limbs are unioned
  const groups = new Map<string, Part[]>()
  for (const p of P.limbs) {
    const key = limbKey(p.name)
    groups.set(key, [...(groups.get(key) ?? []), p])
  }
  const limbFields = [...groups.entries()].map(([key, list]) => {
    const f = fieldOf(list.map((p) => (p.name.startsWith('arm') || p.name.startsWith('leg') ? { ...p, k: 0 } : p)))
    let c: V3 = [0, 0, 0]
    for (const p of list) c = add(c, p.bc, 1 / list.length)
    const r = Math.max(...list.map((p) => dist3(...p.bc, c) + p.br))
    return { f, c, r, arm: key.startsWith('A') }
  })
  return (x, y, z) => {
    const b = b0(x, y, z)
    // the legs, then the arms (blended on tighter, ARM_K)
    let l = Infinity
    let a = Infinity
    for (const g of limbFields) {
      if (dist3(x, y, z, g.c) - g.r > Math.min(g.arm ? a : l, b + LIMB_K)) continue
      if (g.arm) a = smin(a, g.f(x, y, z), LIMB_UNION_K)
      else l = smin(l, g.f(x, y, z), LIMB_UNION_K)
    }
    return smin(smin(b, l, LIMB_K), a, ARM_K)
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/**
 * The cuffs: whole tile rows (rows are TILE_H tall from y = 0; each row's centre looks up its own region cell, VOX
 * from the grid's min at y = −0.04), so each ring is one row, clean all round. Wrists: bare below `bare`, then the
 * bands; ankles the same.
 */
const WRIST = { bare: 0.16, bands: [0.18, 0.2, 0.22], colors: ['turquoise', 'marigold', 'magenta'] as Region[] }
const ANKLE = { bare: 0.12, bands: [0.14, 0.18], colors: ['magenta', 'turquoise'] as Region[] }
/** armlets round the middle of the upper arm, whole tile rows like the cuffs (a band from `from` up to each edge) */
const ARMLET = { from: 0.74, bands: [0.76, 0.78, 0.8], colors: ['turquoise', 'magenta', 'marigold'] as Region[] }
/** the cap's rim: a marigold band just under its edge (head-local height) */
const CAP_RIM = 0.024
/** the rim stops this far forward (head-local x) */
const CAP_RIM_FRONT = -0.02
const HAND_PARTS = /^(fist|finger|thumb|foot|toe|bigtoe)/
const HEAD_PARTS = new Set(['cranium', 'nape', 'crown', 'muzzle', 'cheek', 'nosePad', 'chin', 'brow', 'browFill', 'earL', 'earR'])
const BODY_PARTS = new Set(['chest', 'back', 'rump', 'belly', 'deltoidL', 'deltoidR', 'neck'])
/** each saddle band's width (along x, about a tile) */
const SADDLE_BAND = 0.03
/** the back's radius about there: the saddle's side edge is the skin's turn from up times this, a length round the flank */
const SADDLE_RADIUS = 0.26

function painter(spec: GorilaSpec, H: HeadFrame, P: Parts, pal: GorilaPalette, field: Field) {
  const mask = fieldOf(P.mask)
  const nose = P.nosePaint
  const plate = pal.chestPlate
  const cap = spec.cap
  /** Band layout. `jit` is ±half a tile per region cell, so every boundary steps. */
  return (name: string, _info: PartInfo, jit: number, p: V3): Region => {
    const [x, y, z] = p
    if (HAND_PARTS.test(name)) return 'skin'
    if (ARM_PART.test(name)) {
      if (y < WRIST.bare) return 'skin'
      for (let i = 0; i < WRIST.bands.length; i++) if (y < WRIST.bands[i]!) return WRIST.colors[i]!
      if (y >= ARMLET.from) for (let i = 0; i < ARMLET.bands.length; i++) if (y < ARMLET.bands[i]!) return ARMLET.colors[i]!
      return 'body'
    }
    if (LEG_PART.test(name)) {
      if (y < ANKLE.bare) return 'skin'
      for (let i = 0; i < ANKLE.bands.length; i++) if (y < ANKLE.bands[i]!) return ANKLE.colors[i]!
      return 'body'
    }
    if (HEAD_PARTS.has(name)) {
      const l = H.hlocal(p)
      if (name === 'earL' || name === 'earR') return 'body'
      // the nose pad by its own (slightly grown) shape: bare, dark, a clean oval
      if (nose.dist(...p) < 0.008 && l[1] < NOSE_PAD.c[1] + NOSE_PAD.r[1] * 1.05) return 'nose'
      // the brow ridge is the mask's over the eyes (its ends over the temples are fur)
      const b = spec.brow
      // (the whole ridge: its top in the cap's colour read as a cap's brim)
      if (name === 'brow' && Math.abs(l[2]) + jit * 0.5 < (b.w + b.r * b.taper) * MASK.brow) return 'face'
      // the face mask: round each eye under the brow, down the muzzle and the chin, its edge following the lobes
      if (l[1] < b.y && mask(...p) + jit * 0.15 < MASK.pad * H.k) return 'face'
      // the cap: from just over the brow in the middle, rising to the sides and back (softly stepped by the jitter)
      const capAt = l[1] + jit * 0.3 - (cap.y + cap.slope * l[0] + cap.side * l[2] * l[2] + cap.vee * Math.abs(l[2]))
      if (capAt > 0) return 'cap'
      // (behind the brow only: beside it the rim broke into loose flecks against the mask)
      if (capAt > -CAP_RIM && l[0] < CAP_RIM_FRONT) return 'marigold'
      return 'body'
    }
    if (BODY_PARTS.has(name)) {
      // the chest plate: a lens on the chest's front seen head-on, framed by bands
      if (plate && x > 0.22) {
        const e = Math.hypot((y - 0.8) / 0.22, z / 0.2) + jit * 0.8
        if (e < 1) return 'chest'
        const i = Math.floor((e - 1) / 0.3)
        if (i < plate.length) return plate[i]!
      }
      // the saddle: the back's upward-facing skin, from behind the shoulders (a curved front edge, banded) to the top of
      // the rump; the flanks, the rump's back, the belly and the thighs stay the body's colour
      // (ringed all round by the bands: how far outside the saddle each edge puts the point — the front edge, the rear
      // end, the sides by the angle down the flank, turned into a length — combined like a rounded box's distance)
      const sd = spec.saddle
      if (name !== 'neck') {
        const q = sub(p, sd.c)
        const a = q[0] * Math.cos(sd.tilt) + q[1] * Math.sin(sd.tilt)
        const u = -q[0] * Math.sin(sd.tilt) + q[1] * Math.cos(sd.tilt)
        // its distance outside the oval as a length (the oval's value over its gradient), and past the lower cut
        const n = gradient(field, x, y, z)
        const arc = Math.acos(Math.max(-1, Math.min(1, -n[0] * Math.sin(sd.tilt) + n[1] * Math.cos(sd.tilt)))) * SADDLE_RADIUS
        const e = Math.hypot(a / sd.r[0], arc / sd.r[1])
        const g = Math.hypot(a / (sd.r[0] * sd.r[0]), arc / (sd.r[1] * sd.r[1])) / Math.max(e, 1e-6)
        const edges = [(e - 1) / Math.max(g, 1e-6), -sd.below - u]
        const d = Math.hypot(...edges.map((v) => Math.max(v, 0))) + Math.min(Math.max(...edges), 0) + jit * 0.4
        if (d < 0) return 'saddle'
        const i = Math.floor(d / SADDLE_BAND)
        if (i < sd.band.length) return sd.band[i]!
      }
      return 'body'
    }
    return 'body'
  }
}

function paint(parts: Part[], min: V3, dims: V3, regionOf: ReturnType<typeof painter>): Tiles {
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
          if (dist3(...p, q.bc) - q.br > best) continue
          const d = q.dist(...p)
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part) continue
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
/** root · chest (about the hips) · neck · head · jaw · per arm shoulder, elbow, hand (wrist) · per leg hip, knee */
export const BONES = ['root', 'chest', 'neck', 'head', 'jaw', 'shL', 'elL', 'haL', 'shR', 'elR', 'haR', 'hipL', 'kneeL', 'hipR', 'kneeR'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 3, 1, 5, 6, 1, 8, 9, 0, 11, 0, 13]
export const CHEST_BONE = 1
export const NECK_BONE = 2
export const HEAD_BONE = 3
export const JAW_BONE = 4
/** [shoulder, elbow, hand] bone per arm, [hip, knee] per leg; index 0 = left */
export const ARM_BONES: [number, number, number][] = [
  [5, 6, 7],
  [8, 9, 10],
]
export const LEG_BONES: [number, number][] = [
  [11, 12],
  [13, 14],
]
/** the chest bone pivots about the hips (low behind the belly), so rearing up pitches the whole front up */
const CHEST_PIVOT: V3 = [-0.22, 0.62, 0]
/** the body's share of the chest bone rises across these x (the rest is the root's: the rump) */
const CHEST_RAMP: [number, number] = [-0.3, 0.06]

/** The mouth: a slab cut right through the muzzle in front of its corners (see face). Head-local. */
const MOUTH_Y = -0.135
/**
 * The slab: its half-height `h` in mesher cells (at least 1.5, or the lips fuse into a curtain: the vaca's SLIT_CELLS),
 * its back edge (head-local x) at `back` in the middle, curving forward by `round` at |z| = `zc` (so seen from above
 * it is the U the lips make round the muzzle, and its corners are where that curve leaves the surface), its edges
 * rounded by `k`.
 */
const SLIT = { cells: 1.6, back: 0.13, round: 0.06, zc: 0.1, k: 0.008 }
/** the jaw's hinge (head-local): at the slab's back, a little above it, so the front opens and the corners stay shut */
const JAW_HINGE: V3 = [SLIT.back - 0.01, MOUTH_Y + 0.025, 0]
/** the jaw's share of the head's weight: a step across the slab's mid-plane (half-width `ramp` in front of the
 * corners, `rampBack` behind them, where the cheek stretches), fading out behind the corners over `fade` (head-local) */
const JAW = { ramp: 0.004, rampBack: 0.05, fade: [0.07, 0.12] as [number, number] }
/** how far the jaw slides forward per radian it opens (gorila units) */
const JAW_SLIDE = 0.1

export interface Pivots {
  pivot: V3[]
  /** the jaw bone's rest offset from the head's pivot, slid up by the slab's whole gap so the lips press shut */
  jawRest: V3
  /** each arm's fist centre, [left, right] (rest; for the eat clip's grip) */
  fist: [V3, V3]
  /** the mouth's front middle (rest) */
  mouth: V3
  /** where a fist slaps the chest (rest, the left side; the lower front of the chest, which faces ahead reared up) */
  slap: V3
}

export function gorilaPivots(spec: GorilaSpec): Pivots {
  const H = headFrame(spec)
  const pivot: V3[] = [
    [0, 0, 0],
    CHEST_PIVOT,
    [spec.neck.a[0] + 0.06, spec.neck.a[1], 0],
    H.hat([-0.12, -0.02, 0]),
    H.hat(JAW_HINGE),
  ]
  for (const s of [1, -1]) pivot.push(side(spec.arm[0], s), side(spec.arm[1], s), side(spec.arm[3], s))
  for (const s of [1, -1]) pivot.push(side(spec.leg[0], s), side(spec.leg[1], s))
  const h = (SLIT.cells * MESH_H) / H.k
  const jawRest = add(sub(pivot[JAW_BONE]!, pivot[HEAD_BONE]!), H.hdir([0, 1, 0]), 2 * h * H.k * 0.92)
  const { c, r } = spec.chest
  const slap: V3 = [c[0] + r[0] * 0.35, c[1] - r[1] * 1.2, 0.15]
  return { pivot, jawRest, fist: [side(spec.fist.c, 1), side(spec.fist.c, -1)], mouth: H.hat([0.265, MOUTH_Y, 0]), slap }
}

/** skinning groups: body (shared by root and chest), neck, head, then each limb */
const GROUPS = 7
const groupOf = (name: string): number => {
  if (BODY_PARTS.has(name) && name !== 'neck') return 0
  if (name === 'neck') return 1
  if (HEAD_PARTS.has(name)) return 2
  const left = name.endsWith('L')
  if (ARM_PART.test(name)) return left ? 3 : 4
  return left ? 5 : 6
}
/** how quickly a vertex's weight falls off with its distance to a group, past the nearest one */
const SKIN_TAU = 0.03

/** Bone weights (all 15) for a rest-pose point; `jawShare` is how much of the head's weight the jaw takes there. */
function skinner(spec: GorilaSpec, parts: Part[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const groups = parts.map((q) => groupOf(q.name))
  const arm = [1, -1].map((s) => {
    const [S, E, , W] = spec.arm.map((p) => side(p, s)) as [V3, V3, V3, V3]
    return { E, W, fore: norm(sub(W, E)), up: norm(sub(E, S)) }
  })
  const leg = [1, -1].map((s) => {
    const [, K, A] = spec.leg.map((p) => side(p, s)) as [V3, V3, V3]
    return { K, low: norm(sub(A, K)) }
  })
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    parts.forEach((q, i) => {
      const g = groups[i]!
      if (dist3(...p, q.bc) - q.br > d[g]!) return
      d[g] = Math.min(d[g]!, q.dist(...p))
    })
    // only the nearest limb counts (no webs between limbs)
    let limb = 3
    for (let g = 4; g < 7; g++) if (d[g]! < d[limb]!) limb = g
    for (let g = 3; g < 7; g++) if (g !== limb) d[g] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    const chest = smooth(CHEST_RAMP[0], CHEST_RAMP[1], p[0])
    w[0] = (e[0]! / sum) * (1 - chest)
    w[CHEST_BONE] = (e[0]! / sum) * chest
    w[NECK_BONE] = e[1]! / sum
    w[HEAD_BONE] = e[2]! / sum
    for (let i = 0; i < 2; i++) {
      const a = e[3 + i]! / sum
      if (a > 0) {
        const A = arm[i]!
        // the forearm from the elbow (a plane across the arm there), the hand from the wrist
        const fore = smooth(-0.05, 0.05, dot(sub(p, A.E), A.fore))
        const hand = smooth(-0.035, 0.025, dot(sub(p, A.W), A.fore))
        const [sh, el, ha] = ARM_BONES[i]!
        w[sh] = a * (1 - fore)
        w[el] = a * fore * (1 - hand)
        w[ha] = a * fore * hand
      }
      const l = e[5 + i]! / sum
      if (l > 0) {
        const L = leg[i]!
        const low = smooth(-0.05, 0.05, dot(sub(p, L.K), L.low))
        const [hip, knee] = LEG_BONES[i]!
        w[hip] = l * (1 - low)
        w[knee] = l * low
      }
    }
    // the jaw: whatever of the head lies under the mouth's slab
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
/** how deep the eye sits in its socket (× eye scale) and the socket's crater (the vaca's: the rim just proud of it) */
const EYE_SINK = 0.042
/** how much of the face's upward tilt the eye keeps (see face) */
const EYE_LEVEL = 0.25
const SOCKET = { out: -0.0045, r: 0.0588, k: 0.01 }
/** the mouth's ink line (tileMaterial's `line`: the amount added to the distance from it; more negative = wider) */
const MOUTH_LINE = { mid: -0.009, corner: -0.004 }
/** the upper lip's bead: its radius (head-local), just over the slab */
const LIP = 0.011
/** the mouth's and nostrils' ink: a plum rim, then dark, then near black deepest (drawn flat by the stage) */
export const MOUTH_INK: Ink = [
  { below: 0.0028, color: [0x6a, 0x26, 0x3c] },
  { below: -0.004, color: [0x2c, 0x10, 0x1a] },
  { below: -0.02, color: [0x14, 0x05, 0x0a] },
]
/** how fast the slab's walls darken going in from the lips (ink per unit depth under the plain surface) */
const SLIT_INK = 3
/** the nostrils: big commas on the nose pad's lower front, flaring out: [direction from the pad's centre (head-local,
 * z per side)], radii of the round head and of the tail sweeping up and out */
const NOSTRIL_AT: V3 = [0.8, -0.3, 0.52]
const NOSTRIL_HEAD: V3 = [0.022, 0.02, 0.024]
const NOSTRIL_TAIL: V3 = [0.017, 0.014, 0.016]
/** the tail's lean outward (× up) and its offset from the head (head-local): short and diagonal, a round comma (a
 * long tail swept out flat read as a moustache) */
const NOSTRIL_CURL = { out: 0.6, at: 0.014 }
const NOSTRIL_SHADE = { dark: 0.45, depth: 0.014 }

/** the upper canines: where along the mouth line (0..1), how far in from the lip's surface and up into it their roots
 * sit (head-local), and their size (gorila units; the stage grows them with the jaw's opening so they never show
 * through the shut lips) */
export const CANINE = { at: [0.34, 0.66], inset: 0.016, up: 0.006, r: 0.011, len: 0.036 }

/** Eyes, nostrils and mouth, placed on the plain field `f`; `carve` cuts them in, the rest colour and skin them. */
function face(spec: GorilaSpec, H: HeadFrame, f: Field) {
  const S = spec.eye.scale
  const eyes: EyeSpec[] = [1, -1].map((s) => {
    const d = spec.eye.dir
    const hit = hitSurface(f, H.hat([0, spec.eye.y, 0]), H.hdir([d[0], d[1], d[2] * s]))
    // the eye faces the way the face does side to side but not up: the skin under the brow slopes up and forward,
    // and an eye seated on it looks up out from under the shelf (pop-eyed); set level, its top tucks under the brow
    const [a0, a1] = H.axes
    const n = norm(add(add(mul(a0, dot(hit.n, a0)), a1, dot(hit.n, a1) * EYE_LEVEL), [0, 0, 1], hit.n[2]))
    return { p: add(hit.p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: H.hdir([1, 0, 0]) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET.out) * S), r: SOCKET.r * S }))

  // nostrils: on the pad's lower front, each tail sweeping up and outward (a flared pair, splayed)
  const up = H.hdir([0, 1, 0])
  const nostrils: Part[] = []
  for (const s of [1, -1]) {
    const { p, n } = hitSurface(f, H.hat(NOSE_PAD.c), H.hdir(norm([NOSTRIL_AT[0], NOSTRIL_AT[1], NOSTRIL_AT[2] * s])))
    const along = norm(tangent(add(up, [0, 0, s], NOSTRIL_CURL.out), n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.004), mul(NOSTRIL_HEAD, H.k), 0, [along, across, n]))
    nostrils.push(ellipsoid('nostril', add(add(p, along, NOSTRIL_CURL.at * H.k), n, 0.003), mul(NOSTRIL_TAIL, H.k), 0, [along, across, n]))
  }

  // the slab: head-local, half-height h (in gorila units, at least SLIT.cells mesher cells)
  const h = SLIT.cells * MESH_H
  const backAt = (z: number) => SLIT.back + SLIT.round * (z / SLIT.zc) ** 2
  const slit = (p: V3) => {
    const l = H.hlocal(p)
    if (l[0] < SLIT.back - 0.05 || Math.abs(l[1] - MOUTH_Y) > 0.1) return 1
    const dy = Math.abs(l[1] - MOUTH_Y) * H.k - h
    const behind = (backAt(l[2]) - l[0]) * H.k
    return -smin(-dy, -behind, SLIT.k)
  }
  // the mouth line: where the slab's top leaves the plain surface (the upper lip's edge; shut, the lower lip is slid up
  // against it), by rays across the muzzle at that height, kept in front of the corners, smoothed and snapped back
  const top = MOUTH_Y + h / H.k
  const rough: V3[] = []
  for (let i = 0; i <= 40; i++) {
    const th = -1.45 + (2.9 * i) / 40
    const { p } = hitSurface(f, H.hat([SLIT.back - 0.04, top, 0]), H.hdir([Math.cos(th), 0, Math.sin(th)]), 0.6)
    const l = H.hlocal(p)
    if (l[0] > backAt(l[2]) + 0.004) rough.push(p)
  }
  const snap = (p: V3): V3 => {
    let q = p
    for (let it = 0; it < 6; it++) q = add(q, gradient(f, ...q), -f(...q))
    return q
  }
  let line = rough
  for (let pass = 0; pass < 4; pass++)
    line = line.map((p, i) => (i === 0 || i === line.length - 1 ? p : snap(add(mul(p, 0.5), add(line[i - 1]!, line[i + 1]!), 0.25))))
  const normals = line.map((p) => gradient(f, ...p))
  // the upper lip's bead, just over the line, sunk half in
  const bead: V3[] = line.map((p, i) => add(add(p, norm(tangent(up, normals[i]!)), LIP * 0.8 * H.k), normals[i]!, -LIP * 0.45 * H.k))
  const lip = tube('lip', bead, bead.map((_, i) => LIP * H.k * (0.55 + 0.45 * Math.sin((Math.PI * i) / (bead.length - 1)))), 0)
  const mouthC: V3 = mul(
    line.reduce((a, q) => add(a, q), [0, 0, 0] as V3),
    1 / line.length,
  )
  const mouthR = Math.max(...line.map((q) => Math.hypot(...sub(q, mouthC)))) + 0.05

  /** how much of the head's weight at p the jaw takes: all of it under the slab's mid-plane in front of the corners */
  const jawShare = (p: V3) => {
    const l = H.hlocal(p)
    const back = backAt(l[2])
    const ramp = JAW.ramp + (JAW.rampBack - JAW.ramp) * (1 - smooth(back - 0.03, back + 0.01, l[0]))
    return smooth(-ramp, ramp, MOUTH_Y - l[1]) * smooth(JAW.fade[0], JAW.fade[1], l[0] - (back - SLIT.back))
  }
  /** The mouth's ink line at p (tileMaterial's `line`): the offset to the nearest point of the line along the surface,
   * and its width there (fine at the corners). Only on the head's side: the lower lip stays clean. */
  const lineAt = (p: V3): [number, number, number, number] => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return [0.1, 0, 0, 0]
    let best: [number, number, number, number] = [0.1, 0, 0, 0]
    let bd = Infinity
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i]!
      const ab = sub(line[i + 1]!, a)
      const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
      const off = sub(add(a, ab, k), p)
      const dd = dot(off, off)
      if (dd >= bd) continue
      bd = dd
      const n = norm(add(mul(normals[i]!, 1 - k), normals[i + 1]!, k))
      const t = tangent(off, n)
      const u = Math.abs((i + k) / (line.length - 1) - 0.5) * 2
      best = [t[0], t[1], t[2], MOUTH_LINE.mid + (MOUTH_LINE.corner - MOUTH_LINE.mid) * smooth(0.6, 1, u)]
    }
    return best
  }

  const near = (g: Part, p: V3, m: number) => dist3(...p, g.bc) - g.br < m
  const nearest = (list: Part[], p: V3, m: number) => {
    let d = 1
    for (const g of list) if (near(g, p, m)) d = Math.min(d, g.dist(...p))
    return d
  }
  /** the face carved into a field: sockets, the lip bead (added), the slab, the nostrils */
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      const p: V3 = [x, y, z]
      let d = base(x, y, z)
      for (const s of sockets) d = -smin(-d, dist3(x, y, z, s.c) - s.r, SOCKET.k)
      if (near(lip, p, 0.03)) d = smin(d, lip.dist(x, y, z), 0.012)
      if (dist3(x, y, z, mouthC) < mouthR + 0.1) d = -smin(-d, slit(p), 0.006)
      for (const o of nostrils) if (near(o, p, 0.03)) d = -smin(-d, o.dist(x, y, z), 0.008)
      return d
    }
  /** the nostrils' ink (past a little depth) and the slab's walls (plum at the lips, dark deeper in) */
  const inkAt = (p: V3) => {
    const depth = Math.max(0, -f(...p))
    const o = nearest(nostrils, p, 0.03)
    // (dark straight in from the rim: a wide plum rim reads as a pair of spectacles head-on)
    const nose = o < 0.05 ? o + 0.0029 - 4 * depth : 1
    return slit(p) < 0.01 ? Math.min(nose, 0.004 - SLIT_INK * depth) : nose
  }
  const shadeAt = (p: V3) => {
    if (nearest(nostrils, p, 0.03) > 0.01) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / NOSTRIL_SHADE.depth))
    return 1 - NOSTRIL_SHADE.dark * k * k * (3 - 2 * k)
  }
  const inMouth = (p: V3) => slit(p) < 0.012 || Math.hypot(...sub(p, mouthC)) < mouthR
  const nosePoint = hitSurface(f, H.hat(NOSE_PAD.c), H.hdir([1, 0, 0])).p
  // the canines: rooted inside the upper lip, a little in from the line, either side of the middle
  const canines = CANINE.at.map((u) => {
    const i = Math.round(u * (line.length - 1))
    return add(add(line[i]!, normals[i]!, -CANINE.inset * H.k), up, CANINE.up * H.k)
  })
  return { eyes, nosePoint, carve, inkAt, lineAt, shadeAt, jawShare, inMouth, canines }
}

// ── flaps and cards ─────────────────────────────────────────────────────────
/** the share of sampled flaps kept per bone (BONES order): the shoulders and arms, the crown and the back of the head;
 * none on the rump, the belly, the face, the jaw, the hands, the legs */
const FLAP_KEEP = [0, 0.14, 0, 0.16, 0, 0.22, 0.18, 0, 0.22, 0.18, 0, 0.03, 0, 0.03, 0]
/** only where one bone holds this much of the skin (a flap riding one bone floats off skin shared with another) */
const FLAP_SOLE = 0.95
const NO_FLAP: Region[] = ['face', 'skin', 'nose', 'chest', 'magenta', 'turquoise', 'marigold']

function bodyFlaps(
  spec: GorilaSpec,
  pal: GorilaPalette,
  H: HeadFrame,
  body: THREE.BufferGeometry,
  tiles: Tiles,
  s: OutlineFlapSettings,
  weights: (p: V3) => Float64Array,
  avoid: { p: V3; r: number }[],
  inMouth: (p: V3) => boolean,
): Flap[][] {
  const arms = new Set([5, 6, 8, 9])
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => dist3(...p, a.p) < a.r) || inMouth(p)) return null
      const r = regionAt(tiles, p)
      if (NO_FLAP.includes(r)) return null
      const w = weights(p)
      const b = dominant(w)
      if (w[b]! < FLAP_SOLE) return null
      // the chest bone's only on the shoulders' tops; the head's only on the crown and behind
      if (b === CHEST_BONE && !(Math.abs(p[2]) > 0.16 && p[1] > spec.deltoid.c[1] - 0.02)) return null
      if (b === HEAD_BONE && !(r === 'cap' || H.hlocal(p)[0] < -0.07)) return null
      const keep = FLAP_KEEP[b]! * (arms.has(b) ? spec.fringe.keep : 1)
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < keep ? pal.colors[r] : null
    },
    (p) => {
      const b = dominant(weights(p))
      // hair hangs down the arms; on the crown and shoulders it lies back
      return arms.has(b) ? [0, -1, 0] : norm([-1, -0.5, 0])
    },
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    if (arms.has(b)) {
      // long hair down the backs of the arms
      f.scale *= spec.fringe.scale
    } else if (f.n[1] > 0.6) {
      // the tops: small and nearly flat, so the outline stays smooth
      f.scale *= 0.7
      f.lift *= 0.5
    }
    out[b]!.push(f)
  }
  return out
}

/**
 * The bare hands' and feet's creases (between the fingers, the toes, the curl under the hand) a little darker: where the
 * blended surface lies outside every one of its parts, by how far (a baked light multiplier, tileMaterial's `shade`).
 */
const CREASE = { dark: 0.4, from: 0.0015, to: 0.009 }

function creaser(P: Parts) {
  const hands = P.limbs.filter((q) => HAND_PARTS.test(q.name) || /^(arm|leg)/.test(q.name))
  return (p: V3) => {
    let best = Infinity
    let nearest: Part | null = null
    for (const q of P.limbs) {
      if (dist3(...p, q.bc) - q.br > 0.03) continue
      const d = q.dist(...p)
      if (d < best) {
        best = d
        nearest = q
      }
    }
    if (!nearest || !HAND_PARTS.test(nearest.name) || best < CREASE.from) return 1
    let hard = Infinity
    for (const q of hands) if (dist3(...p, q.bc) - q.br < 0.03) hard = Math.min(hard, q.dist(...p))
    return 1 - CREASE.dark * smooth(CREASE.from, CREASE.to, hard)
  }
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Gorila {
  palette: PaletteKey
  /** the whole body, skinned to BONES; it carries `ink`, `inkLine`, `shade` and `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  /** silhouette flaps per bone */
  flaps: Flap[][]
  /** the upper canines' roots (rest pose, inside the upper lip), each hanging down the head's −y (see CANINE) */
  canines: V3[]
}

function bounds(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  // nothing reaches below the ground
  min[1] = Math.max(min[1]!, -0.04)
  return { min, max }
}

/** the face's tiles lie on the forward plane (their rows run straight across the brow and muzzle head-on) */
const FACE_BIAS = 0.45

/** `simplify`: null keeps the mesher's full grid (?mesh=full). */
export function buildGorila(palette: PaletteKey, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Gorila {
  const spec = SPEC
  const pal = PALETTES[palette] ?? PALETTES.lomo
  const H = headFrame(spec)
  const P = gorilaParts(spec, H)
  const plain = gorilaField(P)
  const fc = face(spec, H, plain)
  const f = fc.carve(plain)
  const b = bounds(P.all, 0.04)
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  const weights = skinner(spec, P.all, fc.jawShare)
  const crease = creaser(P)
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute
  const fwd = H.hdir([1, 0, 0])
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const bias = new Float32Array(pos.count * 3)
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    ink[i] = fc.inkAt(p)
    inkLine.set(fc.lineAt(p), i * 4)
    shade[i] = fc.shadeAt(p)
    const w = weights(p)
    const l = H.hlocal(p)
    // the face (in front of the cheeks, under the crown) keeps its tiles on the forward plane
    // (not on the nose pad: its rounded underside lifts forward-plane tiles' centres far off the surface, onto the muzzle;
    // nor where the skin turns to the side, the jowls: tiles laid on the forward plane there sample the mask's regions
    // from in front and scatter cocoa tiles into the fur; the ramp ends inside the mask, so its edge lies on plain tiles)
    const facing = nrm.getX(i) * fwd[0] + nrm.getY(i) * fwd[1] + nrm.getZ(i) * fwd[2]
    bias[i * 3] =
      FACE_BIAS *
      (w[HEAD_BONE]! + w[JAW_BONE]!) *
      smooth(0.02, 0.1, l[0]) *
      // (below the brow only: the forward plane's lifted tile centres over the brow land in front of the forehead, in
      // the fur's cells, and lay a band of body colour between the mask and the cap)
      (1 - smooth(spec.brow.y - 0.045, spec.brow.y - 0.015, l[1])) *
      smooth(0, 0.012, P.nosePaint.dist(...p)) *
      smooth(0.62, 0.82, facing)
    const line = inkLine.subarray(i * 4, i * 4 + 3)
    lock[i] = ink[i]! < INK_KEEP || Math.hypot(line[0]!, line[1]!, line[2]!) < INK_KEEP || shade[i]! < 0.999 ? 1 : 0
    shade[i] = shade[i]! * crease(p)
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  addSkin(body, weights)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(P.all, b.min, dims, painter(spec, H, P, pal, plain))
  const avoid = [...fc.eyes.map((e) => ({ p: e.p, r: 0.1 * spec.eye.scale })), { p: fc.nosePoint, r: 0.12 * H.k }]
  const flaps = bodyFlaps(spec, pal, H, body, tiles, flapSettings, weights, avoid, fc.inMouth)
  return {
    palette,
    body: simplify ? simplifyMesh(body, simplify, lock) : body,
    tiles,
    eyes: fc.eyes,
    flaps,
    canines: fc.canines,
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
/** one arm's bones: the shoulder's, the elbow's and the hand's rotations (Euler XYZ, rest-space axes) */
export interface ArmPose {
  sh: V3
  el: V3
  ha: V3
}
export interface GorilaPose {
  /** whole-body bob (model units) and breath (a small swell of the chest) */
  bob: number
  breath: number
  /** the chest about the hips (Euler XYZ: x a roll, + = the left side up; y a turn; z the pitch, + = the front up) */
  chest: V3
  /** neck raise and head nod (rad, + = up), head turn (+ = toward the gorila's left) and roll */
  neck: number
  nod: number
  headYaw: number
  headRoll: number
  /** the jaw: open (rad, + = the lower lip drops) */
  jaw: number
  arm: [ArmPose, ArmPose]
  /** per leg [left, right]: hip swing (+ = forward) and knee bend (+ = the foot back) */
  hip: [number, number]
  knee: [number, number]
}

const ZERO: V3 = [0, 0, 0]
const still = (): ArmPose => ({ sh: ZERO, el: ZERO, ha: ZERO })

/** Square on all four, the head level. */
/** The blinks: every 3–4 s at uneven gaps with the odd double blink, over one BLINK_PERIOD (s, repeating); each closes
 * in `close` s, holds `hold` s, opens in `open` s (a blink is quick down, a little slower up). */
const BLINKS = [1.2, 4.6, 7.3, 7.62, 11.2]
const BLINK_PERIOD = 13.6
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

export const FROZEN: GorilaPose = {
  bob: 0,
  breath: 1,
  chest: ZERO,
  neck: 0,
  nod: 0,
  headYaw: 0,
  headRoll: 0,
  jaw: 0,
  arm: [still(), still()],
  hip: [0, 0],
  knee: [0, 0],
}

/** How much of each motion (1 = as designed, 0 = still) and the rate (× the clip's). */
export interface GorilaAmount {
  arms: number
  legs: number
  head: number
  jaw: number
  sway: number
  bob: number
  rate: number
}
export const GORILA_AMOUNT: GorilaAmount = { arms: 1, legs: 1, head: 1, jaw: 1, sway: 1, bob: 1, rate: 1 }

/** one knuckle-walking stride (s) */
const STRIDE = 1.3
/** limb phases [armL, armR, legL, legR]: diagonal pairs (the left arm with the right leg) move together */
const PHASE = [0, Math.PI, Math.PI, 0]

/**
 * The knuckle-walk on the spot: the long arms swing from the shoulders like pendulums, the elbow flexing on the forward
 * swing to carry the fist clear and planting it on the knuckles; the short legs take quick steps in the diagonal
 * pairs; the heavy front rolls from side to side onto each planted arm; the head holds steady against it.
 */
export function walkPose(t: number, headYaw = 0, a: GorilaAmount = GORILA_AMOUNT): GorilaPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const arm = [0, 1].map((i): ArmPose => {
    const q = ph + PHASE[i]!
    const lift = Math.max(0, Math.cos(q)) ** 1.4
    // the fist swings from behind to in front (sin), rising on the way forward (the elbow folds, the wrist curls)
    return { sh: [0, 0, a.arms * 0.3 * Math.sin(q)], el: [0, 0, a.arms * 0.55 * lift], ha: [0, 0, -a.arms * 0.35 * lift] }
  }) as [ArmPose, ArmPose]
  const hip = [2, 3].map((i) => a.legs * 0.32 * Math.sin(ph + PHASE[i]!)) as [number, number]
  // (a low, short lift: a high heel kicked back reads as a dog's trot)
  const knee = [2, 3].map((i) => a.legs * 0.55 * Math.max(0, Math.cos(ph + PHASE[i]!)) ** 1.3) as [number, number]
  const roll = a.sway * 0.07 * Math.sin(ph)
  return {
    ...FROZEN,
    // lowest as the limbs spread (twice a stride), so the planted fists and feet stay down
    bob: -a.bob * 0.016 * (1 - Math.cos(2 * ph)),
    breath: 1 + 0.008 * Math.sin((2 * Math.PI * t) / 3.4),
    chest: [roll, a.sway * 0.05 * Math.sin(ph + 0.4), a.bob * 0.02 * Math.cos(2 * ph)],
    nod: a.head * 0.04 * Math.sin(2 * ph + 0.6),
    headYaw,
    headRoll: -roll * 0.8,
    arm,
    hip,
    knee,
  }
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

/**
 * Standing about: a slow breath swelling the chest, the head looking round (held turns), and every few seconds a
 * knuckle shift (one fist lifted, turned and set down again).
 */
export function idlePose(t: number, headYaw = 0, a: GorilaAmount = GORILA_AMOUNT): GorilaPose {
  const looks: [number, number][] = [
    [0, 0],
    [0.4, 0.04],
    [0.4, -0.06],
    [-0.3, 0.02],
    [0, 0.1],
  ]
  const hold = 1.8
  const i = Math.floor(t / hold)
  const k = smooth(0, 0.4, t - i * hold)
  const from = looks[(i + looks.length - 1) % looks.length]!
  const to = looks[i % looks.length]!
  const look = [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k]
  const breath = Math.sin((2 * Math.PI * t) / 3.4)
  // a knuckle shift every 4.6 s, the left fist and then the right
  const shift = (at: number) => {
    const x = (t % 9.2) - at
    return x > 0 && x < 0.9 ? Math.sin((Math.PI * x) / 0.9) : 0
  }
  const arm = [shift(2), shift(6.6)].map((s): ArmPose => ({ sh: [0, 0, a.arms * 0.12 * s], el: [0, 0, a.arms * 0.5 * s], ha: [0, 0, -a.arms * 0.3 * s] })) as [ArmPose, ArmPose]
  return {
    ...FROZEN,
    bob: a.bob * -0.005 * (1 - breath),
    breath: 1 + a.bob * 0.018 * breath,
    chest: [0.03 * (shift(6.6) - shift(2)) * a.sway, 0, a.bob * 0.012 * breath],
    neck: a.head * 0.02 * breath,
    nod: a.head * look[1]!,
    headYaw: headYaw + a.head * look[0]!,
    arm,
  }
}

// ── forward and inverse kinematics (rest space, for the eat and chest-beat clips) ──
const _m = new THREE.Matrix4()
const _e = new THREE.Euler()
/** a rotation (Euler, order) about a pivot, as a matrix */
const about = (pivot: V3, rot: V3, order: THREE.EulerOrder = 'XYZ') =>
  new THREE.Matrix4()
    .makeTranslation(pivot[0], pivot[1], pivot[2])
    .multiply(_m.makeRotationFromEuler(_e.set(rot[0], rot[1], rot[2], order)))
    .multiply(new THREE.Matrix4().makeTranslation(-pivot[0], -pivot[1], -pivot[2]))

/** the chest's rest-space transform for a pose */
const chestMatrix = (pv: Pivots, pose: GorilaPose) => about(pv.pivot[CHEST_BONE]!, pose.chest)

/** where the mouth is (gorila space) in a pose */
function mouthAt(pv: Pivots, pose: GorilaPose) {
  const m = chestMatrix(pv, pose)
    .multiply(about(pv.pivot[NECK_BONE]!, [0, 0, pose.neck]))
    .multiply(about(pv.pivot[HEAD_BONE]!, [pose.headRoll, -pose.headYaw, pose.nod], 'YZX'))
  return new THREE.Vector3(...pv.mouth).applyMatrix4(m)
}

/**
 * Two-bone IK for an arm (i: 0 left, 1 right): the shoulder's and the elbow's rotations that put the fist's centre at
 * `target` (in the chest's rest frame), the elbow bending toward `pole`. The hand keeps its rest turn on the forearm.
 */
function reachArm(pv: Pivots, i: number, target: THREE.Vector3, pole: THREE.Vector3): ArmPose {
  const [sh, el] = ARM_BONES[i]!
  const S = new THREE.Vector3(...pv.pivot[sh]!)
  const E0 = new THREE.Vector3(...pv.pivot[el]!)
  const F0 = new THREE.Vector3(...pv.fist[i]!)
  const a = E0.distanceTo(S)
  const b = F0.distanceTo(E0)
  const dir = target.clone().sub(S)
  const d = THREE.MathUtils.clamp(dir.length(), Math.abs(a - b) + 1e-3, a + b - 1e-3)
  dir.normalize()
  const cosA = (a * a + d * d - b * b) / (2 * a * d)
  const perp = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize()
  const E = S.clone().addScaledVector(dir, a * cosA).addScaledVector(perp, a * Math.sqrt(Math.max(0, 1 - cosA * cosA)))
  const F = S.clone().addScaledVector(dir, d)
  const q1 = new THREE.Quaternion().setFromUnitVectors(E0.clone().sub(S).normalize(), E.clone().sub(S).normalize())
  const foreNow = F0.clone().sub(E0).applyQuaternion(q1).normalize()
  const q12 = new THREE.Quaternion().setFromUnitVectors(foreNow, F.clone().sub(E).normalize()).multiply(q1)
  const q2 = q1.clone().invert().multiply(q12)
  const eul = (q: THREE.Quaternion): V3 => {
    _e.setFromQuaternion(q, 'XYZ')
    return [_e.x, _e.y, _e.z]
  }
  return { sh: eul(q1), el: eul(q2), ha: ZERO }
}

/** blends two arm poses (per Euler angle; they stay near each other where this is used) */
const mixArm = (p: ArmPose, q: ArmPose, k: number): ArmPose => {
  const m = (a: V3, b: V3): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
  return { sh: m(p.sh, q.sh), el: m(p.el, q.el), ha: m(p.ha, q.ha) }
}

/** one eat (s): reach, grip, lift to the mouth, bite and pull, chew, set the stem back down */
export const EAT = 7
/** the leafy stem it eats: where it stands (right of the right fist, a little ahead; gorila space, on the ground) and
 * where on it the fist grips (height above the ground); its leaves are its top `leaves` */
export const STEM = { at: [0.62, 0, -0.26] as V3, grip: 0.1, h: 0.42, leaves: 0.14 }
/** how wide the jaw opens: the bite, and chewing */
const JAW_OPEN = { bite: 0.8, chew: 0.22 }

/** the eat clip's phases (s): the right fist leaves the ground, grips the stem, reaches the mouth, bites, pulls,
 * chews, sets the stem down, and is back on its knuckles */
export const EAT_T = { lift: 0.3, grip: 1.1, mouth: 2.0, bite: 2.35, pull: 2.8, chewEnd: 5.0, down: 6.2, back: 6.8 }

/**
 * Eating: the right hand reaches down to a paper leafy stem, grips it and brings it up under the mouth while the head
 * dips to meet it; the jaw drops wide, bites, and the hand pulls the stem down and out, tearing the leaves off; three
 * slow chews with the jaw working; then the stem is set back down and the fist goes back to its knuckles. The chest
 * leans onto the left arm while the right is off the ground.
 */
export function eatPose(t: number, headYaw = 0, a: GorilaAmount = GORILA_AMOUNT, pv?: Pivots): GorilaPose {
  const u = (t * a.rate) % EAT
  const T = EAT_T
  const off = keyed(
    [
      [T.lift, 0],
      [T.lift + 0.3, 1],
      [T.back - 0.3, 1],
      [T.back, 0],
    ],
    u,
  )
  // to the mouth and back down: 0 at the stem, 1 at the mouth
  const up = keyed(
    [
      [T.grip + 0.1, 0],
      [T.mouth, 1],
      [T.pull, 1],
      [T.pull + 0.4, 0.55],
      [T.chewEnd, 0.55],
      [T.down, 0],
    ],
    u,
  )
  const pull = smooth(T.bite, T.pull, u) * (1 - smooth(T.pull, T.pull + 0.4, u))
  // the jaw drops wide before the stem arrives (the leaves come up into an open mouth), bites shut on them
  const bite = keyed(
    [
      [T.mouth - 0.6, 0],
      [T.mouth - 0.25, 1],
      [T.bite, 1],
      [T.bite + 0.12, 0.05],
    ],
    u,
  )
  const chewOn = smooth(T.pull + 0.2, T.pull + 0.4, u) * (1 - smooth(T.chewEnd - 0.3, T.chewEnd, u))
  const chew = chewOn * (0.5 - 0.5 * Math.cos(2 * Math.PI * 1.4 * (u - T.pull - 0.2)))
  const breath = Math.sin((2 * Math.PI * t) / 3.4)
  const look = keyed(
    [
      [0, 0],
      [T.lift + 0.3, 1],
      [T.grip + 0.2, 1],
      [T.mouth, 0],
      [T.chewEnd, 0],
      [T.down - 0.4, 1],
      [T.back, 0],
    ],
    u,
  )
  const pose: GorilaPose = {
    ...FROZEN,
    bob: a.bob * -0.005 * (1 - breath) - 0.02 * off,
    breath: 1 + a.bob * 0.012 * breath,
    // leaning onto the left arm, the front raised a little as the stem comes up
    chest: [0.05 * off * a.sway, -0.06 * off * a.sway, 0.07 * up],
    neck: a.head * (-0.12 * look + 0.04 * up),
    nod: a.head * (-0.22 * look - 0.12 * up * (1 - pull) - 0.05 * pull),
    headYaw: headYaw * (1 - Math.max(off, look)) + a.head * (-0.3 * look - 0.05 * pull),
    jaw: a.jaw * (JAW_OPEN.bite * bite + JAW_OPEN.chew * chew),
  }
  if (!pv || off <= 0) return pose
  // the right fist: at the stem's grip, then under the mouth (the stem's leaves in it), pulled down and out on the tear
  const grip = new THREE.Vector3(STEM.at[0], STEM.grip, STEM.at[2])
  const hover = grip.clone().add(new THREE.Vector3(-0.04, 0.1, -0.02))
  const near = keyed(
    [
      [T.lift, 0],
      [T.grip - 0.25, 0.4],
      [T.grip, 1],
      [T.down, 1],
      [T.back - 0.25, 0.4],
      [T.back, 0],
    ],
    u,
  )
  const ground = hover.clone().lerp(grip, smooth(0.4, 1, near))
  const mouth = mouthAt(pv, pose)
  const under = mouth.clone().add(new THREE.Vector3(0.02, -(STEM.h - STEM.grip - STEM.leaves * 0.5), -0.02))
  under.add(new THREE.Vector3(0.03, -0.08, -0.06).multiplyScalar(pull))
  const target = ground.lerp(under, up)
  // into the chest's rest frame (the arm hangs from it)
  target.applyMatrix4(chestMatrix(pv, pose).invert())
  const reach = reachArm(pv, 1, target, new THREE.Vector3(-0.35, -0.6, -0.7).normalize())
  pose.arm = [still(), mixArm(still(), reach, off)]
  return pose
}

/** one chest-beat (s): rear up, beat, hoot, drop back */
export const BEAT = 5.2
/** how far the chest pitches up about the hips, reared (rad; the body's axis already rises ~0.63 rad at rest) */
const BEAT_REAR = 1.1

/**
 * The chest-beat: the gorila rears up onto its hind legs (the chest pitching up about the hips, the head nodding down
 * to keep looking ahead), the cupped hands slap the chest in turn, fast, the mouth open in a hoot, then it drops back
 * onto its knuckles.
 */
export function beatPose(t: number, headYaw = 0, a: GorilaAmount = GORILA_AMOUNT, pv?: Pivots): GorilaPose {
  const u = (t * a.rate) % BEAT
  const rear = keyed(
    [
      [0.2, 0],
      [0.95, 1],
      [3.5, 1],
      [4.3, 0],
    ],
    u,
  )
  const beating = smooth(0.9, 1.1, u) * (1 - smooth(3.2, 3.4, u))
  // the fists come in to the chest early as it rears (else the rest pose's arms swing forward and low with the chest);
  // dropping back, they let go of the chest early and reach down for the ground ahead of the body (else, held at the
  // chest's side as it pitches forward, a fist swings up in front of the face)
  const fold = u < 2 ? Math.min(1, rear * 2.2) : smooth(0.6, 0.95, rear)
  const hoot = keyed(
    [
      [0.6, 0],
      [1.0, 1],
      [3.3, 1],
      [3.6, 0],
    ],
    u,
  )
  const breath = Math.sin((2 * Math.PI * t) / 3.4)
  const pose: GorilaPose = {
    ...FROZEN,
    bob: 0.03 * rear,
    breath: 1 + 0.012 * breath,
    // upright and a little past it: the chest thrown out, a proud display rather than a hunch
    chest: [0, 0, BEAT_REAR * rear],
    neck: a.head * -0.24 * rear,
    // the face tipped up a little to hoot
    nod: a.head * (-0.5 * rear + 0.1 * hoot * Math.sin(2 * Math.PI * 1.6 * u)),
    headYaw: headYaw * (1 - rear),
    jaw: a.jaw * hoot * (0.36 + 0.08 * Math.sin(2 * Math.PI * 2.4 * u)),
    // the legs straighten a little under the raised body
    hip: [-0.18 * rear * a.legs, -0.18 * rear * a.legs],
    knee: [-0.1 * rear * a.legs, -0.1 * rear * a.legs],
  }
  if (!pv || rear <= 0) return pose
  // each fist between out and a slap on the chest, the two in turn, about four slaps a second
  const arms = [0, 1].map((i) => {
    const s = i === 0 ? 1 : -1
    const beat = 0.5 + 0.5 * Math.sin(2 * Math.PI * 2.1 * u + i * Math.PI)
    const slap = beating * beat ** 3
    // (in the chest's rest frame: reared up, the rest pose's underside at the front is the chest the hands slap, rest −x
    // is down and rest −y is out in front. Each fist swings wide, out in front and to its side between slaps, so the two
    // read as alternate blows, not a clap or a grab; the elbows point down and out, not up: raised, the shoulder's skin
    // stretched into a sheet under the arm)
    const inP = new THREE.Vector3(pv.slap[0], pv.slap[1], pv.slap[2] * s)
    const outP = inP.clone().add(new THREE.Vector3(0.02, -0.2, 0.26 * s))
    const target = outP.lerp(inP, slap)
    const reach = reachArm(pv, i, target, new THREE.Vector3(-1, -0.2, 0.7 * s).normalize())
    return mixArm(still(), reach, fold)
  }) as [ArmPose, ArmPose]
  pose.arm = arms
  return pose
}

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: GorilaPose, pv: Pivots) {
  const root = bones[0]!
  root.position.y = pose.bob
  const chest = bones[CHEST_BONE]!
  chest.rotation.set(pose.chest[0], pose.chest[1], pose.chest[2])
  chest.scale.set(1 + (pose.breath - 1) * 0.5, pose.breath, 1 + (pose.breath - 1))
  bones[NECK_BONE]!.rotation.set(0, 0, pose.neck)
  bones[HEAD_BONE]!.rotation.set(pose.headRoll, -pose.headYaw, pose.nod, 'YZX')
  // − about z drops the lower lip; the jaw slides forward as it opens, so the chin drops down and ahead instead of
  // swinging back on the short hinge
  bones[JAW_BONE]!.position.set(pv.jawRest[0] + JAW_SLIDE * pose.jaw, pv.jawRest[1], pv.jawRest[2])
  bones[JAW_BONE]!.rotation.set(0, 0, -pose.jaw)
  for (let i = 0; i < 2; i++) {
    const [sh, el, ha] = ARM_BONES[i]!
    const p = pose.arm[i]!
    bones[sh]!.rotation.set(...p.sh)
    bones[el]!.rotation.set(...p.el)
    bones[ha]!.rotation.set(...p.ha)
    const [hip, knee] = LEG_BONES[i]!
    bones[hip]!.rotation.set(0, 0, pose.hip[i]!)
    bones[knee]!.rotation.set(0, 0, -pose.knee[i]!)
  }
}
