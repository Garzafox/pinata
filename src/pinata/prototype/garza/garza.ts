// PROTOTYPE — la garza, the piñata great blue heron (the garza morena of Mexican rivers and of the Santa Lucía canal in
// Monterrey), the patient fisher of the garden pond: built procedurally once, standing, then posed by bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a slim teardrop of a body tilted nose-up (a full breast and
//             shoulders in front, tapering back to a short flat tail), a long neck folded into an S (a kink where it
//             leaves the breast, the front bulging, the throat bent back under the head), a small narrow head with a
//             straight dagger bill, and long bare legs (a feathered thigh blending out of the belly, the ankle — the
//             bird's "knee" — bending back, a long tarsus, four long thin toes flat on the ground). Eye sockets are
//             carved in; the bill is meshed whole and cut along its gape (splitBeak, the pato's), the mouth's inside its
//             own dark geometry merged in.
//   wings   — rigid pieces meshed on their own (the pato's): folded, each the plate on the flank exactly as the body's
//             field shaped it (the shell between the body with and without it, so the standing bird is unchanged);
//             opening, it gives way to a broad, rounded open wing with fingered primaries, drawn in the wing's own frame
//             and split at the wrist (the tecolote's swap).
//   plumes  — flat ribbons, a mesh of their own riding the skin at their roots: the long nape plumes, the shaggy bib
//             hanging off the neck's base, and the lacy aigrettes over the back.
//   variants — one shape (round 1's C, the user's pick: tall and elegant, a long neck, a double nape plume, a full bib,
//             9 aigrettes) in three kept palettes, the one `variant` build argument: CA 'Garza morena' (the heron's
//             slate and rust), CB 'Garza blanca' (the egret's white, on a tinted sky), CC 'Garza de fiesta' (an
//             alebrije). The markings are laid on the parts (the head's frame, the neck's own axis and around-angle,
//             the plates' axes, tile rows), never at absolute places.
//             Garza space: +x forward (bill), +y up (the ground is y = 0), +z the garza's left.
//   regions — body (back, wings, tail), covert (the wings' paler edge), light (face, crown centre, throat, neck front,
//             belly), stripe (the crown stripe), accent (thighs, the neck's back and sides, the spot at the shoulder),
//             shoulder (the patch at the folded wing's bend), dark (primaries, the neck's dashes), and the bare bill and
//             legs (plain colour; the bill's colour, its nostril, the gape's line and the mouth's inside are ink).
//   skin    — 18 bones: root, body, five neck bones along the S (smooth weights along the chain), head, jaw, the two
//             folded wings, tail, and a thigh (the tibia), shank (the tarsus) and foot per leg; only the nearest leg
//             counts, so no web grows between the legs.
//   pose    — the neck is posed by the absolute angle of each of its five segments and of the bill (so the head can
//             glide level while the neck works under it, and a strike is aimed where the bill must go); the legs by
//             two-bone IK from foot targets on the ground, the ankle bending back.
import * as THREE from 'three'
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'

/** Paper tile size — the fox's paper (the garza is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size: the toes (radius ≥ 0.017) and the bill's tip are 3 cells through at this size. */
const MESH_H = 0.011
/** The body's simplification: about half a mesher cell, the normals weighed 3 (the cerdo's, the pato's), the ink weighed
 * 3; only the gape's cut rim and the mouth's inside are pinned (see buildGarza). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0055, weights: { normal: 3, ink: 3, shade: 2 } }
/** how much the jaw's share of a vertex counts in the simplifier (a temporary attribute, dropped after it) */
const JAW_WEIGHT = 1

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
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const lerpTable = (tab: [number, number][], t: number) => {
  if (t <= tab[0]![0]) return tab[0]![1]
  for (let i = 1; i < tab.length; i++) {
    const [t1, v1] = tab[i]!
    const [t0, v0] = tab[i - 1]!
    if (t <= t1) return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0)
  }
  return tab[tab.length - 1]![1]
}
const dist3 = (x: number, y: number, z: number, c: V3) => Math.hypot(x - c[0], y - c[1], z - c[2])
/** the rotation by `a` (rad) in the xy plane, as ellipsoid axes (x along, y up, z across) */
const tilted = (a: number): [V3, V3, V3] => [
  [Math.cos(a), Math.sin(a), 0],
  [-Math.sin(a), Math.cos(a), 0],
  [0, 0, 1],
]
/** a part's bounding sphere from its box */
const sphereOf = (lo: V3, hi: V3): { bc: V3; br: number } => ({
  bc: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2],
  br: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2,
})

// ── paint regions and palettes ──────────────────────────────────────────────
export const REGIONS = ['body', 'covert', 'light', 'stripe', 'accent', 'shoulder', 'dark', 'bill', 'leg'] as const
export type Region = (typeof REGIONS)[number]
/** no paper on the bill and the legs (the bill's colour, nostril and gape and the mouth are ink: garzaInk) */
export const BARE_REGIONS: Region[] = ['bill', 'leg']

/** the three kept variants: C's shape in A's, B's and C's colours (the user's picks from round 1's mix sheet) */
export type GarzaVariant = 'CA' | 'CB' | 'CC'
export const VARIANTS: GarzaVariant[] = ['CA', 'CB', 'CC']

/** A palette: the paper's colour per region, and the ribbons' (the nape plumes, the bib, the aigrettes, and the bands
 * stepped over their last third, none for plain plumes). */
export interface GarzaPalette {
  colors: Record<Region, Rgb>
  nape: Rgb
  bib: Rgb
  aigrette: Rgb
  tips: Rgb[]
  /** the page's sky behind it (a white bird needs a tinted one) */
  sky: string
}

export const PALETTES: Record<GarzaVariant, GarzaPalette> = {
  // CA 'Garza morena': the great blue heron — slate blue-grey, a white face, a black crown stripe and plumes, rust-chestnut
  // thighs and neck, a black shoulder patch, a pale neck front with dark dashes, a yellow-orange bill, olive legs
  CA: {
    colors: {
      body: [0x70, 0x84, 0xa0],
      covert: [0xae, 0xbb, 0xca],
      light: [0xf6, 0xf3, 0xeb],
      stripe: [0x1c, 0x1e, 0x26],
      accent: [0xa8, 0x6c, 0x52],
      shoulder: [0x1c, 0x1e, 0x26],
      dark: [0x2e, 0x33, 0x40],
      bill: [0xee, 0xaa, 0x2c],
      leg: [0x9c, 0x94, 0x4c],
    },
    nape: [0x1c, 0x1e, 0x26],
    bib: [0xcd, 0xd1, 0xd8],
    aigrette: [0xb6, 0xc1, 0xcf],
    tips: [],
    sky: '#d3e8f5',
  },
  // CB 'Garza blanca': the great egret's — white paper, a soft cream on the plumes and the wings' edge, the crown stripe and
  // shoulder patch a pale cool grey so the markings still show, a yellow bill, black legs and feet
  CB: {
    colors: {
      body: [0xf6, 0xf4, 0xee],
      covert: [0xee, 0xe5, 0xcf],
      light: [0xfd, 0xfc, 0xf8],
      stripe: [0xae, 0xba, 0xc8],
      accent: [0xee, 0xe3, 0xca],
      shoulder: [0xa6, 0xb2, 0xc2],
      dark: [0x9c, 0xa9, 0xb9],
      bill: [0xf4, 0xc2, 0x1c],
      leg: [0x26, 0x26, 0x2c],
    },
    nape: [0xf0, 0xe8, 0xd4],
    bib: [0xfa, 0xf8, 0xf2],
    aigrette: [0xf1, 0xe8, 0xd2],
    tips: [],
    sky: '#dcebf6',
  },
  // CC 'Garza de fiesta': an alebrije — a cobalt body with turquoise wing edges, a marigold neck, a fuchsia crown stripe
  // and plumes, a rosa shoulder patch, deep violet primaries and dashes, an orange bill, coral legs; the plumes' tips
  // banded fuchsia and marigold
  CC: {
    colors: {
      body: [0x25, 0x52, 0xb8],
      covert: [0x2a, 0xb3, 0xad],
      light: [0xfb, 0xef, 0xd4],
      stripe: [0xd8, 0x2a, 0x8a],
      accent: [0xf4, 0xa2, 0x1c],
      shoulder: [0xf2, 0x6e, 0x9f],
      dark: [0x3b, 0x22, 0x70],
      bill: [0xf2, 0x7a, 0x1c],
      leg: [0xf2, 0x80, 0x70],
    },
    nape: [0xd8, 0x2a, 0x8a],
    bib: [0xf4, 0xa2, 0x1c],
    aigrette: [0x2a, 0xb3, 0xad],
    tips: [
      [0xd8, 0x2a, 0x8a],
      [0xf4, 0xa2, 0x1c],
    ],
    sky: '#d3e8f5',
  },
}

export const garzaPaper = (variant: GarzaVariant): Paper => ({ colors: REGIONS.map((r) => PALETTES[variant].colors[r]), tileW: TILE_W, tileH: TILE_H, vox: VOX })

/**
 * The bill in its own frame (BeakFrame): `o` inside the face at the gape's height, `pitch` (rad, − = tip down), `len`
 * from o to the tip; along it (0 … 1 of len) its half-width `w`, its top `top` and its underside `bot` (v, over and
 * under the gape plane, on the middle line); its tip rounded in plan by `tipR`.
 * In section it is a lens, never a box: from the rim (the gape's edge, v = 0) the top rises over `dome` (a depth in
 * from the outline) to its full height as 1 − (1 − x)^`p`, and the underside over `domeLow`, so the upper and lower
 * mandibles each end in a thin edge at the gape (opened, thin edges and the pink inside, not slab walls); the whole
 * solid inflated by `round` (the rim's half-thickness: every edge that soft). `nostril`: how far out (× the
 * half-width) the nostrils sit on the top.
 */
interface Bill {
  o: V3
  pitch: number
  len: number
  w: [number, number][]
  top: [number, number][]
  bot: [number, number][]
  tipR: number
  round: number
  dome: number
  domeLow: number
  p: number
  nostril: number
}

// ── shape ───────────────────────────────────────────────────────────────────
interface Shape {
  /** the body: its centre, its axis's tilt (rad, nose up), its half-length along the axis, half-depth and half-width
   * (the rest of the body — the full breast, the tapering rear, the flat tail, the folded wings — is laid out in the
   * body's own frame from these, see bodyParts) */
  C: V3
  tilt: number
  L: number
  Rd: number
  Rw: number
  /** the neck's S: 6 points from inside the breast to the back of the head (5 segments, a bone each), and its radii */
  neck: V3[]
  neckR: number[]
  /** a small narrow skull, and the face tapering into the bill's root */
  head: { c: V3; r: V3 }
  face: { c: V3; r: V3 }
  bill: Bill
  /** the eyes: cast from the head's centre + `from` along `dir` (the left one; z mirrored for the right) */
  eye: { from: V3; dir: V3 }
  /** the legs: hip (inside the belly: the bird's real knee) → hock (the ankle, the "knee" that bends back) → ankle (the
   * foot's joint, just over the toes); z out from the middle; the tibia's radii (inside the belly, the feathered thigh,
   * the bare shin, the ankle's knob), the tarsus's, the toes' radius and the middle toe's length */
  leg: { hip: [number, number]; hock: [number, number]; ankle: [number, number]; z: number; tibiaR: [number, number, number, number]; tarsusR: [number, number]; toeR: number; toe: number }
  /** where the thigh's feathers end (y, on a tile-row edge): below it the leg is bare */
  cuff: number
  /** the crown's pale centre line (half-width, head-local z) between the stripes */
  crownW: number
  /** the open wing's size (× OPEN) */
  wing: number
  /** the ribbons: the nape plumes' lengths, the bib (how many, how long, how wide) and the aigrettes over the back */
  plumes: { nape: number[]; bib: { n: number; len: number; w: number }; aigrettes: { n: number; len: number } }
}

/** The shape (round 1's C, kept for every variant): the great blue heron's anatomy (side-standing.jpg: a slim
 * teardrop body tilted nose-up, the neck folded in an S that puts the head over the breast, a small narrow head, the
 * bill ≈ 1.6× the head) made taller and more elegant — the neck held higher and longer, the legs longer, long breeding
 * plumes (a double nape plume, a fuller bib, a sweep of lacy aigrettes over the back past the tail). */
const SHAPE: Shape = {
  C: [0, 1.28, 0],
  tilt: 0.56,
  L: 0.35,
  Rd: 0.185,
  Rw: 0.15,
  neck: [
    [0.12, 1.47, 0],
    [0.28, 1.64, 0],
    [0.41, 1.85, 0],
    [0.36, 2.08, 0],
    [0.23, 2.25, 0],
    [0.28, 2.38, 0],
  ],
  neckR: [0.1, 0.074, 0.064, 0.058, 0.054, 0.058],
  head: { c: [0.37, 2.42, 0], r: [0.13, 0.09, 0.08] },
  face: { c: [0.45, 2.395, 0], r: [0.085, 0.06, 0.056] },
  bill: {
    o: [0.47, 2.39, 0],
    pitch: -0.03,
    len: 0.52,
    w: [
      [0, 0.044],
      [0.25, 0.034],
      [0.6, 0.022],
      [1, 0.016],
    ],
    top: [
      [0, 0.05],
      [0.3, 0.036],
      [0.7, 0.025],
      [1, 0.018],
    ],
    bot: [
      [0, -0.04],
      [0.4, -0.03],
      [1, -0.016],
    ],
    tipR: 0.03,
    round: 0.004,
    dome: 0.02,
    domeLow: 0.018,
    p: 2,
    nostril: 0.62,
  },
  eye: { from: [0.06, 0.005, 0], dir: [0.38, 0.1, 0.92] },
  leg: { hip: [0.02, 1.13], hock: [-0.06, 0.57], ankle: [0, 0.045], z: 0.07, tibiaR: [0.075, 0.044, 0.031, 0.034], tarsusR: [0.029, 0.025], toeR: 0.0185, toe: 0.22 },
  cuff: 0.875,
  crownW: 0.02,
  wing: 1.08,
  plumes: { nape: [0.42, 0.34], bib: { n: 12, len: 0.27, w: 0.056 }, aigrettes: { n: 9, len: 0.8 } },
}

/** the body's frame: its axis `d` (toward the breast) and `n` (square to it, up the back) */
const axes = (S: Shape): { d: V3; n: V3 } => ({ d: [Math.cos(S.tilt), Math.sin(S.tilt), 0], n: [-Math.sin(S.tilt), Math.cos(S.tilt), 0] })
/** a point in the body's frame: `a` half-lengths along the axis, `b` half-depths up from it, z as given */
const bodyAt = (S: Shape, a: number, b: number, z = 0): V3 => {
  const { d, n } = axes(S)
  return [S.C[0] + d[0] * a * S.L + n[0] * b * S.Rd, S.C[1] + d[1] * a * S.L + n[1] * b * S.Rd, z]
}

// ── bill ────────────────────────────────────────────────────────────────────
/**
 * The bill's own frame: `o` inside the face at the gape's height, `u` along it (forward, a little down), `v` square to
 * it on the upper mandible's side; z across. The gape is the plane v = 0: the bill is meshed whole, then cut there
 * (splitBeak), the upper mandible on the head and the lower on the jaw.
 */
interface BeakFrame {
  o: V3
  u: V3
  v: V3
}
const beakFrame = (S: Shape): BeakFrame => {
  const a = S.bill.pitch
  return { o: S.bill.o, u: [Math.cos(a), Math.sin(a), 0], v: [-Math.sin(a), Math.cos(a), 0] }
}
const toW = (F: BeakFrame, u: number, v: number, z: number): V3 => [F.o[0] + F.u[0] * u + F.v[0] * v, F.o[1] + F.u[1] * u + F.v[1] * v, F.o[2] + z]
const toL = (F: BeakFrame, p: V3): V3 => {
  const q = sub(p, F.o)
  return [dot(q, F.u), dot(q, F.v), q[2]]
}

/** the section's rise from the rim: 0 at the edge (x = 0) to 1 at x = 1, as 1 − (1 − x)^p, running on as a wedge
 * outside the outline (x < 0); and its slope */
const domeOf = (x: number, p: number) => (x >= 1 ? 1 : x <= 0 ? p * x : 1 - (1 - x) ** p)
const domeSlope = (x: number, p: number) => (x >= 1 ? 0 : x <= 0 ? p : p * (1 - x) ** (p - 1))

/** The bill part, plus its planform's depth (how far in from the outline, in the gape plane; − outside) and its top's
 * height (v) at (u, z). */
type BillPart = Part & { depth: (u: number, z: number) => number; topAt: (u: number, z: number) => number }

/**
 * The bill: a flat spatula in its frame. In plan its half-width follows `w` (a slight waist, a little wider toward the
 * rounded tip), the tip rounded by `tipR`; in profile its top follows `top` (steep at the forehead, dished through the
 * middle) and its underside `bot`; in section a lens (see Bill): each mandible's side curves down to a thin edge at the
 * gape. info: t along it.
 */
function billPart(S: Shape, F: BeakFrame): BillPart {
  const B = S.bill
  const L = B.len
  const back = -0.08
  const cu = L - B.tipR
  /** the planform's signed distance (− inside) at (u, z), shrunk by `round` (the inflation gives it back) */
  const plan = (u: number, zz: number) => {
    const t = Math.min(1, Math.max(0, u / L))
    // (narrowing behind the face, so its root never pokes out of the cheeks)
    const w = lerpTable(B.w, t) * (1 - 0.45 * smooth(0.03, back, u)) - B.round
    const az = Math.abs(zz)
    // the planform: straight sides, a round tip
    let dp: number
    if (u <= cu) dp = az - w
    else {
      const r = Math.min(B.tipR, w)
      const dz = Math.max(az - (w - r), 0)
      dp = Math.hypot(u - cu, dz) - r
    }
    return Math.max(dp, back - u)
  }
  const top = (u: number, zz: number, dIn: number) => {
    const t = Math.min(1, Math.max(0, u / L))
    return (lerpTable(B.top, t) - B.round) * domeOf(dIn / B.dome, B.p)
  }
  const dist = (x: number, y: number, z: number) => {
    const [u, v, zz] = toL(F, [x, y, z])
    const t = Math.min(1, Math.max(0, u / L))
    const dp = plan(u, zz)
    const dIn = -dp
    // the top and the underside as heights over the gape plane, each a distance by its slope
    const hT = lerpTable(B.top, t) - B.round
    const hB = -lerpTable(B.bot, t) - B.round
    const T = top(u, zz, dIn)
    const Bt = hB * domeOf(dIn / B.domeLow, B.p)
    const dUp = (v - T) / Math.hypot(1, (hT * domeSlope(dIn / B.dome, B.p)) / B.dome)
    const dLo = (-v - Bt) / Math.hypot(1, (hB * domeSlope(dIn / B.domeLow, B.p)) / B.domeLow)
    return Math.max(dUp, dLo, dp) - B.round
  }
  const tip = toW(F, L, 0, 0)
  const root = toW(F, back, 0, 0)
  return {
    name: 'bill',
    k: 0.03,
    bc: mul(add(tip, root), 0.5),
    br: (L - back) / 2 + 0.14,
    dist,
    info(x, y, z, out) {
      out.t = toL(F, [x, y, z])[0] / L
      out.a = 0
      out.r = dist(x, y, z)
    },
    depth: (u, zz) => -plan(u, zz) + B.round,
    topAt: (u, zz) => top(u, zz, -plan(u, zz)) + B.round,
  }
}

// ── body parts ──────────────────────────────────────────────────────────────
/** leg sub-parts (PartInfo.a of a leg) */
const LEG_SUB = { thigh: 0, shank: 1, toe: 2 } as const
/** the toes: [direction angle (rad, 0 = forward, + = outward), length (× the middle toe's)]: three long thin toes
 * fanned forward and one straight back */
const TOES: [number, number][] = [
  [0, 1],
  [0.46, 0.8],
  [-0.4, 0.76],
  [Math.PI, 0.52],
]
/** the legs are joined to each other with only a hair of blend (the fox's), then that union onto the body */
const LEG_UNION_K = 0.008
const LEG_K = 0.05

/**
 * One leg (side +1 = left) as a single part: the tibia from the hip (inside the belly) down through the feathered thigh
 * and the bare shin to the ankle's knob, the tarsus to the foot, and four long thin toes lying flat on the ground (three
 * fanned forward, one back). Every tube stays 3 mesher cells through or more. The soles are cut flat on y = 0.
 */
function legPart(S: Shape, side: 1 | -1): Part {
  const L = S.leg
  const z = L.z * side
  const hip: V3 = [L.hip[0], L.hip[1], z * 0.9]
  const hock: V3 = [L.hock[0], L.hock[1], z]
  const ankle: V3 = [L.ankle[0], L.ankle[1], z]
  const tib = (k: number) => add(hip, sub(hock, hip), k)
  const pieces: { part: Part; sub: number; k: number }[] = [
    { part: tube('thigh', [hip, tib(0.25), tib(0.62), hock], L.tibiaR, 0), sub: LEG_SUB.thigh, k: 0 },
    { part: tube('shank', [add(hock, [0.003, -0.012, 0]), ankle], L.tarsusR, 0), sub: LEG_SUB.shank, k: 0.02 },
  ]
  const foot: V3 = [ankle[0], L.toeR, z]
  for (const [a, len0] of TOES) {
    const len = len0 * L.toe
    const d: V3 = [Math.cos(a), 0, Math.sin(a) * side]
    const tip: V3 = [foot[0] + d[0] * len, L.toeR * 0.92, z + d[2] * len]
    pieces.push({ part: tube('toe', [foot, add(foot, sub(tip, foot), 0.55), tip], [L.toeR * 1.12, L.toeR, L.toeR * 0.92], 0), sub: LEG_SUB.toe, k: 0.012 })
  }
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const { part: q } of pieces)
    for (let j = 0; j < 3; j++) {
      lo[j] = Math.min(lo[j]!, q.bc[j]! - q.br)
      hi[j] = Math.max(hi[j]!, q.bc[j]! + q.br)
    }
  return {
    name: side === 1 ? 'legL' : 'legR',
    k: 0,
    ...sphereOf(lo, hi),
    dist(x, y, zz) {
      let d = 1e9
      for (const { part: q, k } of pieces) {
        if (dist3(x, y, zz, q.bc) - q.br > d + k) continue
        d = smin(d, q.dist(x, y, zz), k)
      }
      // flat soles on the ground
      return -smin(-d, y, 0.004)
    },
    info(x, y, zz, out) {
      let bd = Infinity
      let best = pieces[0]!
      for (const p of pieces) {
        const d = p.part.dist(x, y, zz)
        if (d < bd) {
          bd = d
          best = p
        }
      }
      best.part.info(x, y, zz, out)
      out.a = best.sub
    },
  }
}

/** The folded wing's plate and its primaries' tips (the left; z mirrored), in the body's frame: the plate over the upper
 * flank from the shoulder back, the tips lying on the rump's sides and meeting over the tail. */
const plateOf = (S: Shape) => ({
  c: bodyAt(S, 0.05, 0.2, 0.62 * S.Rw),
  r: [0.95 * S.L, 0.72 * S.Rd, 0.55 * S.Rw] as V3,
  tilt: S.tilt - 0.05,
  tip: [bodyAt(S, -0.75, 0.25, 0.545 * S.Rd), bodyAt(S, -1.55, 0.05, 0.12 * S.Rd)] as [V3, V3],
  tipR: [0.3 * S.Rd, 0.1 * S.Rd] as [number, number],
})

/** The body's parts, in blend order (the bill comes last, see buildGarza); `wings`: with the folded wings' plates (the
 * field the folded wing pieces are cut from, see wingPieces) or without (the body under them). */
function bodyParts(S: Shape, wings: boolean): Part[] {
  const parts: Part[] = []
  // the teardrop: the torso, a fuller breast and shoulders in front, the rear tapering back to a short flat tail
  parts.push(ellipsoid('torso', S.C, [S.L, S.Rd, S.Rw], 0, tilted(S.tilt)))
  parts.push(ellipsoid('chest', bodyAt(S, 0.45, 0.1), [0.55 * S.L, 0.95 * S.Rd, 0.97 * S.Rw], 0.12, tilted(S.tilt)))
  parts.push(tube('rear', [bodyAt(S, -0.35, 0), bodyAt(S, -1.05, 0.05), bodyAt(S, -1.35, 0.08)], [0.8 * S.Rd, 0.45 * S.Rd, 0.18 * S.Rd], 0.1))
  parts.push(ellipsoid('tail', bodyAt(S, -1.42, -0.1), [0.36 * S.L, 0.15 * S.Rd, 0.55 * S.Rw], 0.05, tilted(S.tilt + 0.15)))
  // the folded wings: a plate proud of each upper flank (a small blend, so its lower edge shows as a step), the
  // primaries' tips tapering back over the rump
  const W = plateOf(S)
  for (const side of wings ? [1, -1] : []) {
    const name = side === 1 ? 'wingL' : 'wingR'
    const c: V3 = [W.c[0], W.c[1], W.c[2] * side]
    parts.push(ellipsoid(name, c, W.r, 0.035, tilted(W.tilt)))
    const [a, b] = W.tip
    const tipA: V3 = [a[0], a[1], a[2] * side]
    const tipB: V3 = [b[0], b[1], b[2] * side]
    parts.push({ ...squashed(tube(name, [tipA, tipB], W.tipR, 0), mul(add(tipA, tipB), 0.5), [0, 0, 1], 0.5), k: 0.03 })
  }
  parts.push(tube('neck', S.neck, S.neckR, 0.1))
  parts.push(ellipsoid('head', S.head.c, S.head.r, 0.06))
  parts.push(ellipsoid('face', S.face.c, S.face.r, 0.05))
  return parts
}

/** The whole field: the body's parts blended in order, the legs unioned with each other, then onto the body. */
function garzaField(parts: Part[], legs: Part[]): Field {
  const body = fieldOf(parts)
  return (x, y, z) => {
    const b = body(x, y, z)
    let l = Infinity
    for (const p of legs) {
      if (dist3(x, y, z, p.bc) - p.br > Math.min(l, b + LEG_K)) continue
      l = smin(l, p.dist(x, y, z), LEG_UNION_K)
    }
    return smin(b, l, LEG_K)
  }
}

/** The signed distance (− inside) to a closed outline, (x, z) points. The open wing's outline has ~800 points, so the
 * segments are binned by z: the inside test reads only the bin at z, the nearest segment the bins outward from it
 * until they lie further than the best found. */
function outlineSdf(pts: [number, number][]) {
  const BIN = 0.04
  let z0 = Infinity
  let z1 = -Infinity
  for (const [, z] of pts) {
    z0 = Math.min(z0, z)
    z1 = Math.max(z1, z)
  }
  const nb = Math.max(1, Math.ceil((z1 - z0) / BIN))
  const bins: number[][] = Array.from({ length: nb }, () => [])
  const binOf = (z: number) => Math.min(nb - 1, Math.max(0, Math.floor((z - z0) / BIN)))
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[j]![1]
    const b = pts[i]![1]
    for (let k = binOf(Math.min(a, b)); k <= binOf(Math.max(a, b)); k++) bins[k]!.push(j)
  }
  const seg = (j: number, x: number, z: number) => {
    const [ax, az] = pts[j]!
    const [bx, bz] = pts[(j + 1) % pts.length]!
    const ex = bx - ax
    const ez = bz - az
    const k = Math.min(1, Math.max(0, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)))
    return Math.hypot(x - ax - ex * k, z - az - ez * k)
  }
  return (x: number, z: number) => {
    const b = Math.floor((z - z0) / BIN)
    let inside = false
    if (b >= 0 && b < nb)
      for (const j of bins[b]!) {
        const [ax, az] = pts[j]!
        const [bx, bz] = pts[(j + 1) % pts.length]!
        if (az > z !== bz > z && x < ax + ((z - az) * (bx - ax)) / (bz - az)) inside = !inside
      }
    let d = Infinity
    const c = Math.min(nb - 1, Math.max(0, b))
    for (let r = 0; r < nb; r++) {
      // (the nearest a segment in a bin r bins away can be)
      const gap = Math.max(0, (r - 1) * BIN, b < 0 ? z0 - z : b >= nb ? z - z1 : 0)
      if (gap > d) break
      for (const k of r === 0 ? [c] : [c - r, c + r]) {
        if (k < 0 || k >= nb) continue
        for (const j of bins[k]!) d = Math.min(d, seg(j, x, z))
      }
    }
    return inside ? -d : d
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

interface PaintCtx {
  S: Shape
  F: BeakFrame
  /** where the bill's bare colour starts, in its frame (u at height v) */
  billRoot: (v: number) => number
  /** the eye's centre (the left one), for the crown stripe */
  eye: V3
}

/** a tile row (side-plane rows are TILE_H tall from y = 0) */
const row = (y: number) => Math.floor(y / TILE_H)
/** the neck's front: its around-angle (rad from the front) inside which it is light, and the dashes' half-width */
const NECK_FRONT = 1.05
const DASH_A = 0.42

/**
 * Band layout, every marking laid on its part (so it fits every pose). `jit` is ±half a tile per region cell (band edges
 * step). Rings and rows (the thighs' cuff, the neck's dashes) have no jitter and sit on tile-row edges.
 */
function regionOf(name: string, info: PartInfo, jit: number, p: V3, ctx: PaintCtx): Region {
  const { S } = ctx
  if (name === 'legL' || name === 'legR') {
    // bare below the cuff; a small rust thigh three tile rows tall over it, then the belly's light up into the body
    if (info.a !== LEG_SUB.thigh || p[1] < S.cuff) return 'leg'
    return p[1] < S.cuff + 3 * TILE_H ? 'accent' : 'light'
  }
  if (name === 'bill') {
    const l = toL(ctx.F, p)
    // the bare bill a tile inside its root line (see billInk), so no bare tile pokes out onto the face
    if (l[0] > ctx.billRoot(l[1]) + 0.03) return 'bill'
  }
  if (name === 'head' || name === 'face' || name === 'bill') {
    // the crown stripe: from just over the eye back over the crown's sides, reaching lower toward the nape (where the
    // plumes trail from it); the crown's centre line between the stripes stays light
    const e = ctx.eye
    const edge = e[1] + 0.014 - 0.4 * Math.max(0, e[0] - 0.01 - p[0])
    const front = e[0] + 0.03
    if (p[0] < front + jit * 0.3 && p[1] > edge + jit * 0.25 && Math.abs(p[2]) > S.crownW) return 'stripe'
    return 'light'
  }
  if (name === 'neck') {
    const a = Math.abs(info.a)
    // the throat and the top of the neck light all round the front; lower, a light strip down the front with a line
    // of dark dashes (two tile rows each, two rows apart) down its middle; the back and sides the accent
    if (info.t > 0.86) return a < 1.7 ? 'light' : 'accent'
    // (its base, blended into the breast and shoulders, the body's colour)
    if (info.t < 0.13 + jit) return 'body'
    if (a < NECK_FRONT + jit) {
      if (a < DASH_A && info.t > 0.1 && info.t < 0.8 && ((row(p[1]) % 4) + 4) % 4 < 2) return 'dark'
      return 'light'
    }
    return 'accent'
  }
  if (name === 'wingL' || name === 'wingR') {
    // on the plate's own axes: the shoulder patch at its front top (the wing's bend) with a rust spot behind it, the
    // primaries' tips dark
    const W = plateOf(S)
    const q: V3 = [p[0] - W.c[0], p[1] - W.c[1], 0]
    const ax = tilted(W.tilt)
    const along = dot(q, ax[0]) / W.r[0]
    const up = dot(q, ax[1]) / W.r[1]
    if (along > 0.62 + jit * 2 && up > -0.2) return 'shoulder'
    if (along > 0.38 && along <= 0.62 + jit * 2 && up > 0.15) return 'accent'
    if (along < -1.05 + jit * 2) return 'dark'
    return 'body'
  }
  // the torso: light on the deep underside (the belly between the legs), the rest the body colour
  const { d, n } = axes(S)
  const q = sub(p, S.C)
  if (dot(q, n) < -0.72 * S.Rd + jit * 0.4 && dot(q, d) > -0.9 * S.L) return 'light'
  return 'body'
}

const cellInfo: PartInfo = { t: 0, a: 0, r: 0 }
/** The region of the cell (i, j, k) centred at p, from the nearest of `parts` (−1: none near); `skip` leaves a part out. */
function cellRegion(parts: Part[], p: V3, i: number, j: number, k: number, ctx: PaintCtx, skip?: (q: Part) => boolean): number {
  let best = VOX * 3
  let part: Part | null = null
  for (const q of parts) {
    if (dist3(...p, q.bc) - q.br > best || skip?.(q)) continue
    const d = q.dist(...p)
    if (d < best) {
      best = d
      part = q
    }
  }
  if (!part) return -1
  part.info(...p, cellInfo)
  const jit = (hash(i, j, k, 1) - 0.5) * TILE_H
  return REGIONS.indexOf(regionOf(part.name, cellInfo, jit, p, ctx))
}

const isWing = (q: Part) => q.name === 'wingL' || q.name === 'wingR'

/** The body's paper: every cell from its nearest part, except under the folded wings (`under`: where the plates stand
 * well proud of the flank), where the flank's own colour runs on (it shows when a wing lifts or opens). */
function paint(parts: Part[], min: V3, dims: V3, ctx: PaintCtx, under: (p: V3) => boolean): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        const r = cellRegion(parts, p, i, j, k, ctx, under(p) ? isWing : undefined)
        if (r >= 0) data[i + ni * (j + nj * k)] = r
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
/** root · body (pivoting at the hips) · five neck bones along the S · head · jaw · wings · tail · thigh, shank and foot
 * per leg */
export const BONES = ['root', 'body', 'neck1', 'neck2', 'neck3', 'neck4', 'neck5', 'head', 'jaw', 'wingL', 'wingR', 'tail', 'thighL', 'thighR', 'shankL', 'shankR', 'footL', 'footR'] as const
/** (the thighs hang from the root, not the body, so the body's pitch never swings the feet: see applyPose) */
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 3, 4, 5, 6, 7, 1, 1, 1, 0, 0, 12, 13, 14, 15]
export const BODY_BONE = 1
/** the first neck bone (the five follow in order) */
export const NECK_BONE = 2
export const NECK_BONES = 5
export const HEAD_BONE = 7
export const JAW_BONE = 8
export const TAIL_BONE = 11
const THIGH = 12
const SHANK = 14
const FOOT = 16

/** The rig a pose needs: every bone's rest pivot, the legs' joints (side plane) and how far out they sit, the neck's
 * segments at rest (their angles from +x in the side plane, and lengths), the bill (its rest angle, frame, the gape's
 * corners and tip, for the food), the wings' shoulder, the folded primaries' tip and the wrist (see wingPose), and the
 * strike's body pitch and neck that put the bill on the water (see strikeFit). */
export interface GarzaRig {
  pivots: V3[]
  hip: [number, number]
  hock: [number, number]
  ankle: [number, number]
  legZ: number
  neckA: number[]
  neckLen: number[]
  billA: number
  bill: { o: V3; u: V3; v: V3; back: number; tipU: number }
  shoulder: V3
  foldTip: V3
  wrist: number
  strikePitch: number
  strikeMix: number
}

/** where the jaw hinges, in the bill's frame: just behind and a hair under the gape's corners (`back`), so the lower
 * mandible drops as a V from the corners */
const JAW_HINGE_L: [number, number] = [-0.02, -0.006]

function rigFrom(S: Shape, F: BeakFrame, back: number, tipU: number): GarzaRig {
  const L = S.leg
  const W = plateOf(S)
  const wingPivot = (side: 1 | -1): V3 => {
    const p = bodyAt(S, 0.05 + 0.95 * 0.65, 0.2 + 0.72 * 0.45)
    return [p[0], p[1], W.c[2] * side]
  }
  const pivots: V3[] = [
    [0, 0, 0],
    [L.hip[0], L.hip[1], 0],
    ...S.neck.slice(0, 5),
    S.neck[5]!,
    toW(F, back + JAW_HINGE_L[0], JAW_HINGE_L[1], 0),
    wingPivot(1),
    wingPivot(-1),
    bodyAt(S, -1.1, 0.05),
    [L.hip[0], L.hip[1], L.z],
    [L.hip[0], L.hip[1], -L.z],
    [L.hock[0], L.hock[1], L.z],
    [L.hock[0], L.hock[1], -L.z],
    [L.ankle[0], L.ankle[1], L.z],
    [L.ankle[0], L.ankle[1], -L.z],
  ]
  const neckA: number[] = []
  const neckLen: number[] = []
  for (let i = 0; i < NECK_BONES; i++) {
    const a = S.neck[i]!
    const b = S.neck[i + 1]!
    neckA.push(Math.atan2(b[1] - a[1], b[0] - a[0]))
    neckLen.push(Math.hypot(b[0] - a[0], b[1] - a[1]))
  }
  const shoulder = bodyAt(S, 0.6, 0.45, 0.5 * S.Rw)
  const rig: GarzaRig = {
    pivots,
    hip: L.hip,
    hock: L.hock,
    ankle: L.ankle,
    legZ: L.z,
    neckA,
    neckLen,
    billA: S.bill.pitch,
    bill: { o: F.o, u: F.u, v: F.v, back, tipU },
    shoulder,
    foldTip: W.tip[1],
    wrist: WRIST * S.wing,
    strikePitch: 0,
    strikeMix: 1,
  }
  const fit = strikeFit(rig)
  rig.strikePitch = fit.pitch
  rig.strikeMix = fit.mix
  return rig
}

/** skinning groups: parts that move together */
const GROUP_OF: Record<string, number> = {
  torso: 0,
  chest: 0,
  rear: 0,
  neck: 1,
  head: 2,
  face: 2,
  bill: 2,
  wingL: 3,
  wingR: 4,
  tail: 5,
  legL: 6,
  legR: 7,
}
const GROUPS = 8
/** how quickly a vertex's weight falls off with its distance to a group, past the nearest one */
const SKIN_TAU = 0.03
/** the neck's weights blend from one bone to the next over this much of its length either side of each joint */
const NECK_BLEND = 0.06

/** Bone weights (all 18) for a rest-pose point; `jawShare` is how much of the head's weight the jaw takes there, unless
 * the vertex's own share `jaw` is given (not NaN). The neck's share runs along the chain: the nearest point on the S
 * (its length along it) blends smoothly from bone to bone across each joint. */
function skinner(S: Shape, rig: GarzaRig, parts: Part[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const cum = [0]
  for (const l of rig.neckLen) cum.push(cum[cum.length - 1]! + l)
  /** the length along the neck's S of its nearest point to p */
  const along = (p: V3) => {
    let best = Infinity
    let s = 0
    for (let i = 0; i < NECK_BONES; i++) {
      const a = S.neck[i]!
      const ab = sub(S.neck[i + 1]!, a)
      const u = Math.min(1, Math.max(0, dot(sub(p, a), ab) / dot(ab, ab)))
      const q = add(a, ab, u)
      const dd = dist3(...p, q)
      if (dd < best) {
        best = dd
        s = cum[i]! + u * rig.neckLen[i]!
      }
    }
    return s
  }
  return (p: V3, jaw: number): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (dist3(...p, q.bc) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    // only the nearer leg counts, so the legs never pull on each other
    if (d[6]! < d[7]!) d[7] = Infinity
    else d[6] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    w[BODY_BONE] = e[0]! / sum
    const neck = e[1]! / sum
    if (neck > 1e-6) {
      const s = along(p)
      for (let i = 0; i < NECK_BONES; i++) {
        const lo = i === 0 ? 1 : smooth(cum[i]! - NECK_BLEND, cum[i]! + NECK_BLEND, s)
        const hi = i === NECK_BONES - 1 ? 0 : smooth(cum[i + 1]! - NECK_BLEND, cum[i + 1]! + NECK_BLEND, s)
        w[NECK_BONE + i] = neck * (lo - hi)
      }
    }
    const head = e[2]! / sum
    const j = head > 1e-4 ? (Number.isNaN(jaw) ? jawShare(p) : jaw) : 0
    w[HEAD_BONE] = head * (1 - j)
    w[JAW_BONE] = head * j
    w[9] = e[3]! / sum
    w[10] = e[4]! / sum
    w[TAIL_BONE] = e[5]! / sum
    // each leg: the thigh above the hock, the shank, the foot below the ankle
    for (let s = 0; s < 2; s++) {
      const lw = e[6 + s]! / sum
      if (lw < 1e-6) continue
      const shank = smooth(rig.hock[1] + 0.03, rig.hock[1] - 0.02, p[1])
      const foot = smooth(rig.ankle[1] + 0.012, rig.ankle[1] - 0.012, p[1])
      w[THIGH + s] = lw * (1 - shank)
      w[SHANK + s] = lw * (shank - foot)
      w[FOOT + s] = lw * foot
    }
    return w
  }
}

/** The four biggest weights, renormalised, as skinIndex / skinWeight. */
function addSkin(geo: THREE.BufferGeometry, weights: (i: number, p: V3) => Float64Array) {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const idx = new Uint16Array(pos.count * 4)
  const wt = new Float32Array(pos.count * 4)
  const order = BONES.map((_, i) => i)
  for (let v = 0; v < pos.count; v++) {
    const w = weights(v, [pos.getX(v), pos.getY(v), pos.getZ(v)])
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
/** how deep the eye sits in its socket (the rim stays proud of the surface) */
const EYE_SINK = 0.03
/** the crater's sphere centre sits this far out from the surface (× eye scale) */
const SOCKET_OUT = 0.035
/** the mouth's inside: the throat and corners near black, the roof and floor a deep plum, the thin tongue a dusky rose */
const MOUTH_DEEP = -0.012
const MOUTH_ROSE = -0.004
const MOUTH_TONGUE = -0.03
/**
 * The bill's ink, in order (each over the last): the bill's colour over the whole bill from its root line (so the face's
 * tiles stop on a smooth curve), the nostril's and gape line's near-black, the mouth's deep plum, the throat's near
 * black, the tongue's dusky rose.
 */
export const garzaInk = (variant: GarzaVariant): Ink => [
  { below: 0.012, color: PALETTES[variant].colors.bill },
  { below: 0.006, color: [0x2c, 0x26, 0x24] },
  { below: 0.0, color: [0x5c, 0x26, 0x34] },
  { below: -0.008, color: [0x24, 0x10, 0x16] },
  { below: -0.02, color: [0x9c, 0x56, 0x62] },
]
/** the bill's colour never drops into the nostril's band */
const BILL_INK = 0.009
/** the closed gape's line: the amount added to the distance from it, so the dark band is a hairline (under 0.006) */
const LINE_W = 0.0042
/** the nostril: a short slit along the bill near its root (radii along the bill, and across) */
const NOSTRIL: [number, number] = [0.028, 0.0065]
/** how fast the ink rises across the bill's root line (per unit) */
const BILL_INK_SLOPE = 3

/** The bill's outline in its gape plane (on the plain field `f`): per u from the gape's corners forward, the
 * half-width there; where the corners are (`back`: where the gape plane leaves the face), and the u where it ends. */
function billOutline(S: Shape, f: Field, F: BeakFrame): { side: [number, number][]; back: number; tipU: number } {
  const zOut = lerpTable(S.bill.w, 0) * 1.35
  let back = 0
  while (back < S.bill.len * 0.6 && f(...toW(F, back, 0, zOut)) < 0) back += 0.0005
  const edgeZ = (u: number) => {
    let z = zOut
    while (z > 0 && f(...toW(F, u, 0, z)) > 0) z -= 0.0005
    return z
  }
  const side: [number, number][] = []
  for (let u = back; u < 2 * S.bill.len; u += 0.004) {
    const z = edgeZ(u)
    if (z > 0) side.push([u, z])
    else break
  }
  let tipU = side[side.length - 1]![0]
  while (f(...toW(F, tipU, 0, 0)) < 0) tipU += 0.0005
  return { side, back, tipU }
}

/** Eyes, sockets, the bill's ink and the gape, on the plain body field `f`. */
function face(S: Shape, f: Field, eyeScale: number, F: BeakFrame, bill: BillPart) {
  const sc = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    // on the head's sides at the bill's root, just over the gape's rear end, turned a little forward (the heron looks
    // down its bill) so both show past the bill from the front
    const { p, n } = hitSurface(f, add(S.head.c, S.eye.from), [S.eye.dir[0], S.eye.dir[1], S.eye.dir[2] * side])
    return { p: add(p, n, -EYE_SINK * sc), n, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * sc), r: 0.078 * sc }))
  const { side, back, tipU } = billOutline(S, f, F)
  const billMid = toW(F, S.bill.len * 0.5, 0, 0)
  /** on the bill itself (where the mesh is cut along the gape) */
  const onBill = (l: V3, d: number) => l[0] >= back && l[0] < tipU + 0.01 && d < 0.008
  /** how much of the head's weight at p the jaw takes: all of it under the gape on the bill (a clean step, the mesh is
   * cut there), a ramp round it on the bill's own fillet, none behind the hinge */
  const jawShare = (p: V3) => {
    if (dist3(...p, billMid) > S.bill.len * 0.75 + 0.1) return 0
    const l = toL(F, p)
    const d = bill.dist(...p)
    const below = onBill(l, d) ? (l[1] < 0 ? 1 : 0) : smooth(0.006, -0.014, l[1])
    return below * smooth(back + JAW_HINGE_L[0] + 0.004, back + 0.012, l[0]) * smooth(0.016, 0.006, d)
  }
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      let d = base(x, y, z)
      for (const s of sockets) if (dist3(x, y, z, s.c) < s.r + 0.03) d = -smin(-d, dist3(x, y, z, s.c) - s.r, 0.02)
      return d
    }
  /** where the bare bill starts (u) at height v: the face's feathers reach a little further forward over the top than
   * at the gape (a line slanting back and down to the corners) */
  const billRoot = (v: number) => back + 0.03 + 0.45 * Math.max(0, v)
  /** the nostril: a short slit on the upper mandible's side near its root */
  const L = S.bill.len
  const nostrilU = back + 0.2 * (L - back)
  const nostrilZ = lerpTable(S.bill.w, nostrilU / L) * S.bill.nostril
  const nostrilV = bill.topAt(nostrilU, nostrilZ)
  const nostrilE = (l: V3) => Math.hypot((l[0] - nostrilU) / NOSTRIL[0], Math.hypot(l[1] - nostrilV, Math.abs(l[2]) - nostrilZ) / NOSTRIL[1]) - 1
  const inkAt = (p: V3) => {
    const d = bill.dist(...p)
    if (d > 0.03) return 1
    const l = toL(F, p)
    // (only on the bill itself: its fillet into the face stays the face's paper)
    const out = Math.max(billRoot(l[1]) - l[0], d - 0.004)
    let ink = 0.012 + Math.min(0.05, Math.max(BILL_INK - 0.012, BILL_INK_SLOPE * out))
    if (ink > BILL_INK + 0.0005) return ink
    // (the ink rises evenly through the slit's edge, a radius each way, so the edge falls between the vertices)
    ink = Math.min(ink, 0.006 + 0.003 * nostrilE(l))
    return Math.max(0.0045, Math.min(BILL_INK, ink))
  }
  /** the gape's line (the `inkLine` for tileMaterial) along `line`: from a little in front of one corner round the tip
   * and back along the other side. (buildGarza draws it along the meshed cut rim itself, see rimLine.) */
  const lineAtOf = (line: V3[]) => (p: V3): [number, number, number, number] => {
    if (dist3(...p, lineC) > lineR) return [0.1, 0, 0, 0]
    let best: [number, number, number, number] = [0.1, 0, 0, 0]
    let bd = Infinity
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i]!
      const ab = sub(line[i + 1]!, a)
      const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
      const q = add(a, ab, k)
      const off = sub(q, p)
      const dd = dot(off, off)
      if (dd >= bd) continue
      bd = dd
      // (fading out into the gape's corners)
      const fade = smooth(back + 0.03, back + 0.012, toL(F, q)[0])
      best = [off[0], off[1], off[2], LINE_W + 0.006 * fade]
    }
    return best
  }
  const lineC = toW(F, (back + tipU) / 2, 0, 0)
  const lineR = (tipU - back) / 2 + 0.06
  /** the nostril's vertices (a cell round the slit) are pinned: a slit a few cells across, simplified, went jagged */
  const inOval = (p: V3) => bill.dist(...p) < 0.01 && nostrilE(toL(F, p)) < 1.4
  return { eyes, carve, inkAt, lineAtOf, jawShare, side, back, tipU, onBill, billRoot, inOval }
}

/**
 * The meshed gape's rim in plan (its upper copies): per 4 mm of u from `back`, the rim's half-width, and where its tip
 * is. The mouth's sheets are laid out on it, not on the field's outline: the mesher rounds the lens's thin edge off a
 * little inside that, and sheets out to the field's outline stuck out along the closed gape as a second line.
 */
function rimSide(geo: THREE.BufferGeometry, cut: Int8Array, F: BeakFrame, back: number): { side: [number, number][]; tipU: number } {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const bins: [number, number][] = []
  let tipU = back
  for (let i = 0; i < cut.length; i++) {
    if (cut[i] !== 1) continue
    const l = toL(F, [pos.getX(i), pos.getY(i), pos.getZ(i)])
    if (l[0] < back) continue
    tipU = Math.max(tipU, l[0])
    const b = Math.floor((l[0] - back) / 0.004)
    const had = bins[b]
    if (!had || Math.abs(l[2]) > had[1]) bins[b] = [l[0], Math.abs(l[2])]
  }
  return { side: bins.filter((x): x is [number, number] => !!x), tipU }
}

/**
 * The meshed gape's rim as a polyline (its upper copies, `cut` = +1, or the lower's, −1), from a little in front of one
 * corner round the tip and back along the other side: ordered by their angle seen from well behind the corners,
 * thinned to ~4 mm steps.
 */
function rimLine(geo: THREE.BufferGeometry, cut: Int8Array, F: BeakFrame, back: number, side: 1 | -1): V3[] {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const pts: { p: V3; a: number }[] = []
  for (let i = 0; i < cut.length; i++) {
    if (cut[i] !== side) continue
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const l = toL(F, p)
    if (l[0] < back + 0.01) continue
    pts.push({ p, a: Math.atan2(l[2], l[0] - (back - 0.3)) })
  }
  pts.sort((x, y) => y.a - x.a)
  const line: V3[] = []
  for (const { p } of pts) if (!line.length || dist3(...p, line[line.length - 1]!) > 0.004) line.push(p)
  return line
}

/**
 * Cuts the mesh along the bill's gape (the plane v = 0 of its frame): every triangle of the bill crossing it
 * (`inBill`) is split there, and each cut edge's new vertex is doubled, one copy for each side. Returns the new
 * geometry and each vertex's side of the cut (+1 the upper copy, −1 the lower, 0 elsewhere). (The tecolote's.)
 */
function splitBeak(geo: THREE.BufferGeometry, F: BeakFrame, inBill: (c: V3) => boolean): { geo: THREE.BufferGeometry; cut: Int8Array } {
  const pos = Array.from(geo.attributes.position!.array as Float32Array)
  const nrm = Array.from(geo.attributes.normal!.array as Float32Array)
  const index = Array.from(geo.index!.array)
  const cut: number[] = new Array(pos.length / 3).fill(0)
  const P = (v: number): V3 => [pos[v * 3]!, pos[v * 3 + 1]!, pos[v * 3 + 2]!]
  const vOf = (v: number) => toL(F, P(v))[1]
  const up = (v: number) => vOf(v) >= 0
  const made = new Map<string, [number, number]>()
  const crossing = (a: number, b: number): [number, number] => {
    const key = a < b ? `${a},${b}` : `${b},${a}`
    const had = made.get(key)
    if (had) return had
    const t = (0 - vOf(a)) / (vOf(b) - vOf(a))
    const p = [0, 1, 2].map((j) => pos[a * 3 + j]! + (pos[b * 3 + j]! - pos[a * 3 + j]!) * t)
    const n = norm([0, 1, 2].map((j) => nrm[a * 3 + j]! + (nrm[b * 3 + j]! - nrm[a * 3 + j]!) * t) as V3)
    const pair: [number, number] = [pos.length / 3, pos.length / 3 + 1]
    for (const s of [1, -1]) {
      pos.push(p[0]!, p[1]!, p[2]!)
      nrm.push(...n)
      cut.push(s)
    }
    made.set(key, pair)
    return pair
  }
  const out: number[] = []
  const uses = new Map<string, { n: number; fill: number[] }>()
  const use = (a: number, b: number, fill: number[]) => {
    const key = a < b ? `${a},${b}` : `${b},${a}`
    const e = uses.get(key)
    if (e) e.n++
    else uses.set(key, { n: 1, fill })
  }
  for (let i = 0; i < index.length; i += 3) {
    const tri = [index[i]!, index[i + 1]!, index[i + 2]!]
    const ups = tri.filter(up).length
    const c = mul(add(add(P(tri[0]!), P(tri[1]!)), P(tri[2]!)), 1 / 3)
    if (ups === 0 || ups === 3 || !inBill(c)) {
      out.push(...tri)
      continue
    }
    const alone = ups === 1 ? tri.findIndex(up) : tri.findIndex((v) => !up(v))
    const [l, p, q] = [tri[alone]!, tri[(alone + 1) % 3]!, tri[(alone + 2) % 3]!]
    const x = crossing(l, p)
    const z = crossing(l, q)
    const [xl, xo] = up(l) ? x : [x[1], x[0]]
    const [zl, zo] = up(l) ? z : [z[1], z[0]]
    out.push(l, xl, zl)
    out.push(xo, p, q, xo, q, zo)
    use(l, p, [l, p, xo, l, xo, xl])
    use(l, q, [l, zl, zo, l, zo, q])
  }
  // where the cut ends, an edge cut on one side only would open a chink of sky as the jaw drops: stitch it
  for (const e of uses.values()) if (e.n === 1) out.push(...e.fill)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nrm), 3))
  g.setIndex(out)
  return { geo: g, cut: Int8Array.from(cut) }
}

/** A piece of the mouth's inside, meshed on its own: vertices, normals, triangles, each vertex's share of the jaw, its
 * ink and its baked light. */
interface MouthPiece {
  pos: number[]
  nrm: number[]
  idx: number[]
  jaw: number[]
  ink: number[]
  shade: number[]
}

/**
 * The mouth's inside, hidden in the closed bill and showing only as it opens: the roof (the upper mandible's cut face,
 * on the head) and the floor (the lower's, on the jaw, the same width: a broad scoop), rose, a pink tongue lying on the
 * floor's middle toward the back, small rose sheets closing only the corners near the hinge (so the V is open to the
 * camera from the side: no dark sail filling it), and a deep rose wall across the throat.
 */
function mouthParts(F: BeakFrame, side: [number, number][], back: number, tipU: number, f: Field): MouthPiece {
  const m: MouthPiece = { pos: [], nrm: [], idx: [], jaw: [], ink: [], shade: [] }
  /** the throat's and the corners' sheets stay a hair inside the face (their ends poked out of the cheek as a dot) */
  let tuck = false
  const vert = (l: V3, n: V3, jaw: number, ink: number, shade: number) => {
    if (tuck) for (let i = 0; i < 30 && Math.abs(l[2]) > 0.004 && f(...toW(F, l[0], l[1], l[2])) > -0.003; i++) l = [l[0], l[1], l[2] * 0.97]
    m.pos.push(...toW(F, l[0], l[1], l[2]))
    m.nrm.push(...norm([F.u[0] * n[0] + F.v[0] * n[1], F.u[1] * n[0] + F.v[1] * n[1], n[2]]))
    m.jaw.push(jaw)
    m.ink.push(ink)
    m.shade.push(shade)
    return m.jaw.length - 1
  }
  const tri = (a: number, b: number, c: number) => {
    const P = (i: number): V3 => [m.pos[i * 3]!, m.pos[i * 3 + 1]!, m.pos[i * 3 + 2]!]
    const N: V3 = [m.nrm[a * 3]!, m.nrm[a * 3 + 1]!, m.nrm[a * 3 + 2]!]
    const f = cross(sub(P(b), P(a)), sub(P(c), P(a)))
    if (dot(f, N) >= 0) m.idx.push(a, b, c)
    else m.idx.push(a, c, b)
  }
  const grid = (rows: number, cols: number, at: (r: number, c: number) => V3, n: V3 | ((r: number, c: number) => V3), jaw: (r: number, c: number) => number, ink: (r: number, c: number) => number, shade: (r: number, c: number) => number) => {
    const base = m.jaw.length
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) vert(at(r, c), typeof n === 'function' ? n(r, c) : n, jaw(r, c), ink(r, c), shade(r, c))
    for (let r = 0; r < rows - 1; r++)
      for (let c = 0; c < cols - 1; c++) {
        const a = base + r * cols + c
        tri(a, a + cols, a + 1)
        tri(a + 1, a + cols, a + cols + 1)
      }
  }
  const len = tipU - back
  /** darker toward the throat */
  const deep = (u: number) => 0.55 + 0.45 * smooth(back, back + 0.5 * len, u)
  // the roof and the floor: the bill's outline in the gape plane (every third sample: flat sheets need few rows), out
  // to the cut rim itself so no chink into the hollow mandibles opens beside them; the outer ring the bill's yellow
  // (the edges' undersides), the rest rose
  // (the columns closer round the tip, where the outline turns)
  const outline: [number, number][] = []
  for (const [u, z] of side) {
    if (u <= back + 0.002 || u >= tipU - 0.004) continue
    const last = outline[outline.length - 1]
    if (!last || Math.hypot(u - last[0], z - last[1]) > (u > tipU - 0.05 ? 0.007 : 0.016)) outline.push([u, z])
  }
  outline.push([tipU - 0.001, 0])
  const RING = [0.998, 0.93, 0.8, 0.45, 0, -0.45, -0.8, -0.93, -0.998]
  const across = (r: number, c: number): V3 => [outline[c]![0], 0, outline[c]![1] * RING[r]!]
  /** yellow (the edge's underside) a centimetre in from the rim, round the tip too, then rose */
  const ringInk = (r: number, c: number) => {
    const [u, z] = outline[c]!
    const depth = Math.min(z * (1 - Math.abs(RING[r]!)), tipU - u)
    return BILL_INK + (MOUTH_ROSE - BILL_INK) * smooth(0.009, 0.017, depth)
  }
  grid(RING.length, outline.length, across, [0, -1, 0], () => 0, ringInk, (_r, c) => deep(outline[c]![0]))
  grid(RING.length, outline.length, across, [0, 1, 0], () => 1, ringInk, (_r, c) => deep(outline[c]![0]))
  // the tongue: a low rounded pad on the floor, from the throat most of the way to the tip, narrower than the floor
  const tu0 = back + 0.02
  const tu1 = back + 0.62 * len
  const halfZ = (u: number) => {
    const i = side.findIndex(([su]) => su >= u)
    return i < 0 ? side[side.length - 1]![1] : side[i]![1]
  }
  const TR = 7
  const TC = 10
  grid(
    TR,
    TC,
    (r, c) => {
      const u = tu0 + ((tu1 - tu0) * c) / (TC - 1)
      const a = -1 + (2 * r) / (TR - 1)
      const endK = Math.sin((Math.PI * Math.min(1, (u - tu0) / (tu1 - tu0) * 1.0 + 0.001)) ** 1)
      const w = halfZ(u) * 0.55 * Math.sqrt(Math.max(0, 1 - ((u - tu1) / (tu1 - tu0)) ** 8)) * (0.6 + 0.4 * Math.min(1, endK * 3))
      const h = 0.012 * Math.sqrt(Math.max(0, 1 - a * a)) * Math.min(1, ((tu1 - u) / (tu1 - tu0)) * 4)
      return [u, 0.0015 + h, a * w]
    },
    (r) => norm([0, 1, -(-1 + (2 * r) / (TR - 1)) * 0.6]),
    () => 1,
    () => MOUTH_TONGUE,
    (_r, c) => 0.75 + 0.25 * (c / (TC - 1)),
  )
  /** the corners: a small sheet each side standing in the gape near the hinge, its rows fanning from the head to the
   * jaw, only over the first stretch of the gape (a notch toward the tip: the V stays open) */
  const rows = 7
  const cols = 7
  const u0 = back - 0.004
  tuck = true
  const uEnd = back + 0.22 * len
  const sideZ = (u: number) => {
    const i = side.findIndex(([su]) => su >= u)
    if (i <= 0) return side[Math.max(0, i)]?.[1] ?? 0
    const [ua, za] = side[i - 1]!
    const [ub, zb] = side[i]!
    return za + ((zb - za) * (u - ua)) / (ub - ua || 1)
  }
  for (const s of [1, -1])
    grid(
      rows,
      cols,
      (r, c) => {
        const k = Math.abs(1 - (2 * r) / (rows - 1))
        const ue = u0 + (uEnd - u0) * (0.35 + 0.65 * k ** 1.5)
        const u = u0 + ((ue - u0) * c) / (cols - 1)
        return [u, 0.003 * (1 - (2 * r) / (rows - 1)), s * sideZ(u) * 0.93]
      },
      [0, 0, s],
      (r) => r / (rows - 1),
      () => MOUTH_DEEP,
      () => 0.7,
    )
  // the throat: a wall across the back, facing forward, curving back into the head at its ends
  const zb = sideZ(back + 0.006)
  grid(
    rows,
    11,
    (r, c) => {
      const k = (c / 5 - 1) * 1.15
      const out = Math.max(0, Math.abs(k) - 1)
      return [back - 0.002 - 0.05 * out, 0.003 * (1 - (2 * r) / (rows - 1)), zb * k]
    },
    [1, 0, 0],
    (r, c) => (r / (rows - 1)) * smooth(1.1, 0.95, Math.abs((c / 5 - 1) * 1.15)),
    () => MOUTH_DEEP,
    () => 0.55,
  )
  return m
}

/** `geo` with the mouth's inside merged in, after its own vertices. */
function withMouth(geo: THREE.BufferGeometry, m: MouthPiece): THREE.BufferGeometry {
  const p0 = geo.attributes.position!.array as Float32Array
  const n0 = geo.attributes.normal!.array as Float32Array
  const count = p0.length / 3
  const join = (a: Float32Array, b: number[]) => {
    const o = new Float32Array(a.length + b.length)
    o.set(a)
    o.set(b, a.length)
    return o
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(join(p0, m.pos), 3))
  out.setAttribute('normal', new THREE.BufferAttribute(join(n0, m.nrm), 3))
  out.setIndex([...Array.from(geo.index!.array), ...m.idx.map((i) => i + count)])
  return out
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept, per bone (BONES order): a sparse fringe on the back and shoulders (body and wings)
 * and the tail; none on the neck (it bends a lot), the head, the legs */
const FLAP_KEEP = [0, 0.12, 0, 0, 0, 0, 0, 0, 0, 0.2, 0.2, 0.3, 0, 0, 0, 0, 0, 0]
/** regions that may carry flaps (never the face, the neck, the belly's light, the bill or the legs) */
const FLAP_REGIONS: Region[] = ['body', 'covert', 'shoulder', 'dark']

/**
 * The flaps over `geo` (the body, or the left folded wing plate: `wing`), each on its bone: the body's by their skin
 * (only where one bone holds ≥ 95%), the plate's all on the left wing's bone (and mirrored onto the right's).
 * `hidden(p)`: under something (the body under the plates, the plate's inside), no flap.
 */
function bodyFlaps(S: Shape, geo: THREE.BufferGeometry, tiles: Tiles, pal: GarzaPalette, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, hidden: (p: V3) => boolean, wing: boolean, out: Flap[][]) {
  const { d, n } = axes(S)
  const toward = norm([-d[0], -d[1] - 0.2, 0])
  const boneOf = (p: V3) => (wing ? BONES.indexOf('wingL') : dominant(weights(p)))
  const flaps = outlineFlaps(
    geo,
    s,
    (p) => {
      const r = regionAt(tiles, p)
      if (!FLAP_REGIONS.includes(r)) return null
      // the back, the shoulders and the upper flanks only (none low on the body), and clear of the breast
      const q = sub(p, S.C)
      if (dot(q, n) < -0.1 * S.Rd || dot(q, d) > 0.75 * S.L || hidden(p)) return null
      const b = boneOf(p)
      // (only where one bone holds the skin: shared skin stretches under a flap riding one bone)
      if (!wing && weights(p)[b]! < 0.95) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? pal.colors[r] : null
    },
    () => toward,
    wing ? 29 : 23,
  )
  const mirror = (a: V3): V3 => [a[0], a[1], -a[2]]
  for (const f of flaps) {
    if (dot(f.n, n) > 0.6) {
      // the top of the back: small and nearly flat, so the outline stays smooth
      f.scale *= 0.7
      f.lift *= 0.5
    }
    const b = boneOf(f.p)
    out[b]!.push(f)
    if (wing) out[b + 1]!.push({ ...f, p: mirror(f.p), n: mirror(f.n), dir: mirror(f.dir), spin: -(f.spin ?? 0), tilt: -(f.tilt ?? 0) })
  }
}

// ── wings ───────────────────────────────────────────────────────────────────
/**
 * Each wing is rigid pieces meshed on their own (a plate sculpted into the body can't open and beat: the gallo's, the
 * tecolote's and the pato's lesson). Folded, it is the plate on the flank exactly as the body's field shapes it: the
 * shell between the field with the plates and the field without them, so the standing bird is the same surface as
 * before and the flank under it is whole when it lifts. As it starts to open it gives way to the open wing (the
 * tecolote's swap), a heron's broad rounded wing drawn in the wing's own frame and split at the wrist. The open frame:
 * the shoulder at the origin, the span along +z (the left wing), the leading edge toward +x, the upper face toward +y;
 * its midsurface lies flat on a plane between two rows of region cells (`openY`), so the upper face and the underwing
 * fall in different cells and take their own colours.
 */
/** the folded plate's shell: how far inside the flank it reaches, and how proud of the flank it must stand to count */
const SHELL_IN = 0.03
const SHELL_EPS = 0.004
/** under a plate standing this proud, the body's paper is the flank's own */
const UNDER = 0.006
/** the flank under a plate is sunk this much (where the plate stands SINK_AT proud and more), so it never pokes through
 * the plate's thin rim */
const SINK = 0.01
const SINK_AT: [number, number] = [0.004, 0.014]
/** the open wing's mesher cell and its thinning; the folded plates are thinned like the body */
const WING_H = 0.0065
const WING_SIMPLIFY: SimplifySettings = { error: 0.006, weights: { normal: 1 } }
const PLATE_SIMPLIFY: SimplifySettings = { error: 0.0055, weights: { normal: 3, shade: 2 } }
/**
 * The open wing (at wing scale 1), along its span z from the root (inside the body) to the rounded tip: the leading
 * edge x (forward to the wrist, sweeping back into the tip) and the trailing edge (the secondaries' tips scalloped
 * finely; the primaries' split into long fingers toward the tip: pitch, depth, from where the fingers start); its
 * half-thickness at the root and the tip, the rims' rounding. About 1.8 per side, the span ≈ 1.7× the standing height,
 * the chord about half a metre: a heron's huge, broad, rounded wing (wings-open-back.jpg).
 */
const OPEN = {
  z: [-0.05, 1.8] as [number, number],
  le: [
    [-0.05, 0.1],
    [0.4, 0.14],
    [0.8, 0.16],
    [1.2, 0.12],
    [1.5, 0.03],
    [1.7, -0.08],
    [1.8, -0.19],
  ] as [number, number][],
  te: [
    [-0.05, -0.4],
    [0.4, -0.45],
    [0.8, -0.43],
    [1.2, -0.4],
    [1.5, -0.36],
    [1.7, -0.32],
    [1.8, -0.26],
  ] as [number, number][],
  sec: { pitch: 0.06, depth: 0.014 },
  prim: { pitch: 0.075, depth: 0.075, from: 1.15 },
  th: [0.016, 0.009] as [number, number],
  rim: 0.006,
}
/** where the hand is hinged (z in the open frame, at wing scale 1): the wing is cut there */
export const WRIST = 0.8
/** below this much spread the folded plate shows, above it the open wing */
const WING_SWAP = 0.16
/** opening, the open wing starts this much further out (on the flank, where the plate was) and comes in to the shoulder */
const OPEN_OUT = 0.12
/** the open wing's twist about its span (the leading edge up, so its face, not its edge, shows head-on) */
const WING_TWIST = 1.0
/** opening, the wing first swings down along the flank, face out (to this stroke, rad), then rises and spreads; this
 * share of the opening is the swing */
const DOWN_FLAP = -1.25
const SWING = 0.45
/** folded, the plate also lifts off the flank this much (rad) as the wing starts to open, before the swap */
const FOLD_LIFT = 1.0
/** a hidden piece's bone scale (it shrinks to a point inside the body) */
const HIDDEN = 1e-4

/** The open wing's outline in the open frame's (x, z) at scale `k`: the leading edge out to the rounded tip, then back
 * along the trailing edge, notched between the feathers' round tips (the primaries' deeply, into fingers). */
function openOutline(k: number): [number, number][] {
  const le = (z: number) => lerpTable(OPEN.le, z / k) * k
  const te = (z: number) => lerpTable(OPEN.te, z / k) * k
  const [z0, z1] = [OPEN.z[0] * k, OPEN.z[1] * k]
  const wrist = WRIST * k
  const pts: [number, number][] = []
  for (let z = z0; z < z1 - 0.004; z += 0.008) pts.push([le(z), z])
  pts.push([(le(z1) + te(z1)) / 2, z1 + 0.006])
  for (let z = z1 - 0.004; z > z0; z -= 0.003) {
    const prim = z >= wrist
    const f = prim ? OPEN.prim : OPEN.sec
    const pitch = f.pitch * k
    const q = (((((prim ? z1 : wrist) - z) / pitch) % 1) + 1) % 1
    const chord = le(z) - te(z)
    // (the primaries' notches deepen toward the tip, into fingers)
    const depth = prim ? f.depth * k * smooth(OPEN.prim.from * k, (OPEN.prim.from + 0.3) * k, z) + OPEN.sec.depth * k : f.depth * k
    pts.push([te(z) + depth * Math.min(1, chord / 0.1) * (1 - Math.sqrt(Math.max(0, 1 - (q * 2 - 1) ** 2))), z])
  }
  pts.push([te(z0), z0])
  return pts
}

/** The open wing's field (the left) in the open frame, its midsurface on y = `openY`: a slab thinning toward the tip,
 * cut to its outline, with rounded rims. */
function openWingField(openY: number, k: number): Field {
  const d2 = outlineSdf(openOutline(k))
  const [z0, z1] = [OPEN.z[0] * k, OPEN.z[1] * k]
  const half = (z: number) => OPEN.th[0] + (OPEN.th[1] - OPEN.th[0]) * Math.min(1, Math.max(0, (z - z0) / (z1 - z0)))
  return (x, y, z) => {
    const b = Math.abs(y - openY) - half(z) + OPEN.rim
    // (far off the slab, its height alone: the outline is the dear part)
    if (b > 0.02) return b
    const a = d2(x, z) + OPEN.rim
    return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - OPEN.rim
  }
}

/**
 * The open wing's colours at a point of the open frame (z ≥ 0, scale `k`), banded ACROSS the wing (each band's edges
 * run from the leading edge to the trailing edge; bands along the span read as a racing stripe): above, the body colour
 * at the root, the pale coverts over the arm, a body-colour band at the wrist with the shoulder patch at its leading
 * edge, then the dark primaries; under, the coverts' pale over the arm and the dark flight feathers on the hand.
 */
function openRegion(x: number, y: number, z: number, openY: number, k: number): Region {
  const wrist = WRIST * k
  if (y < openY) return z < wrist ? 'covert' : 'dark'
  if (z < 0.14 * k) return 'body'
  if (z < wrist - 0.1 * k) return 'covert'
  if (z < wrist + 0.16 * k) {
    const le = lerpTable(OPEN.le, z / k) * k
    return le - x < 0.1 * k && z > wrist - 0.06 * k ? 'shoulder' : 'body'
  }
  return 'dark'
}

/** the left piece mirrored to the right (z → −z, the triangles turned over so they still face out) */
function mirrored(geo: THREE.BufferGeometry) {
  const g = geo.clone()
  const pos = g.attributes.position as THREE.BufferAttribute
  const nrm = g.attributes.normal as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    pos.setZ(i, -pos.getZ(i))
    nrm.setZ(i, -nrm.getZ(i))
  }
  const idx = Array.from(g.index!.array)
  for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2]!, idx[i + 1]!]
  g.setIndex(idx)
  return g
}

/** The pieces merged into one geometry, each vertex bound whole to its piece's bone (`bone[i]`, see WING_BONES). */
function mergedPieces(pieces: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let n = 0
  for (const g of pieces) n += g.attributes.position!.count
  const pos = new Float32Array(n * 3)
  const nrm = new Float32Array(n * 3)
  const shade = new Float32Array(n)
  const skinIndex = new Uint16Array(n * 4)
  const skinWeight = new Float32Array(n * 4)
  const index: number[] = []
  let base = 0
  pieces.forEach((g, b) => {
    const c = g.attributes.position!.count
    pos.set(g.attributes.position!.array as Float32Array, base * 3)
    nrm.set(g.attributes.normal!.array as Float32Array, base * 3)
    const sh = g.attributes.shade
    for (let v = 0; v < c; v++) {
      shade[base + v] = sh ? sh.getX(v) : 1
      skinIndex[(base + v) * 4] = b
      skinWeight[(base + v) * 4] = 1
    }
    for (const i of Array.from(g.index!.array)) index.push(i + base)
    base += c
  })
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
  out.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  out.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4))
  out.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4))
  out.setIndex(index)
  return out
}

/** The wing pieces' bones, in the order their vertices are bound: the folded plates ride the body's wing bones, the
 * open wing and its hand bones of their own (the stage makes them, see wingPose). */
export const WING_BONES = ['wingL', 'wingR', 'openL', 'openR', 'handL', 'handR'] as const

export interface GarzaWings {
  /** [plate left, plate right, arm left, arm right, hand left, hand right] merged, bound to WING_BONES: the plates in
   * their rest place, the open wing in its frame (its midsurface on y = openY), the hands too (hinged at the wrist) */
  geo: THREE.BufferGeometry
  tiles: Tiles
  openY: number
}

/**
 * The wings: the folded plates cut from the field with them (`withWings`) and without (`body`), their occlusion as the
 * body's (`shadeField`); the open wing; and their paper on the body's own lattice (so the plates' tiles are the ones
 * they always had): the plates' cells from the nearest part as before, the open wing's in its frame below them.
 * Returns the left plate unthinned too, for its flaps.
 */
function wingPieces(S: Shape, withWings: Field, body: Field, shadeField: Field, parts: Part[], b: { min: V3; max: V3 }, ctx: PaintCtx, simplify: boolean): { wings: GarzaWings; plate: THREE.BufferGeometry } {
  const k = S.wing
  const plateField: Field = (x, y, z) => {
    const a = withWings(x, y, z)
    const c = body(x, y, z)
    return Math.max(a, -c - SHELL_IN, a - c + SHELL_EPS, -z)
  }
  const plates = parts.filter((q) => q.name === 'wingL')
  const lo: V3 = [Infinity, Infinity, -MESH_H]
  const hi: V3 = [-Infinity, -Infinity, 0.4]
  for (const q of plates)
    for (let j = 0; j < 2; j++) {
      lo[j] = Math.min(lo[j]!, q.bc[j]! - q.br - 0.02)
      hi[j] = Math.max(hi[j]!, q.bc[j]! + q.br + 0.02)
    }
  const plate = surfaceNets(plateField, lo, hi, MESH_H)
  {
    // occlusion as the body's had it (the plate's inside, hidden under it at rest, a little dim)
    const pos = plate.attributes.position as THREE.BufferAttribute
    const nrm = plate.attributes.normal as THREE.BufferAttribute
    const shade = new Float32Array(pos.count)
    for (let i = 0; i < pos.count; i++) {
      const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      if (body(...p) < -0.006) {
        shade[i] = 0.75
        continue
      }
      const n: V3 = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]
      let occ = 0
      for (const [h, w] of AO_STEPS) occ += (w * Math.max(0, h - shadeField(...add(p, n, h)))) / h
      shade[i] = 1 - Math.min(1 - AO_MIN, AO_K * occ)
    }
    plate.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  }
  // the open wing's midsurface on the lattice plane nearest y = 0
  const openY = b.min[1] + Math.round(-b.min[1] / VOX) * VOX
  const open = openWingField(openY, k)
  const wrist = WRIST * k
  const olo: V3 = [lerpTable(OPEN.te, 0.4) * k - 0.1, openY - 0.03, OPEN.z[0] * k - 0.02]
  const ohi: V3 = [lerpTable(OPEN.le, 0.8) * k + 0.03, openY + 0.03, OPEN.z[1] * k + 0.03]
  const arm = surfaceNets((x, y, z) => Math.max(open(x, y, z), z - wrist), olo, [ohi[0], ohi[1], wrist + 0.02], WING_H)
  // (the hand a hair thinner and reaching in under the arm, so no seam opens at the wrist as it flexes)
  const hand = surfaceNets((x, y, z) => Math.max(open(x, y, z) + 0.0015, wrist - 0.016 - z), [olo[0], olo[1], wrist - 0.04], ohi, WING_H)
  const [plateGeo, armGeo, handGeo] = [
    simplify ? simplifyMesh(plate, PLATE_SIMPLIFY) : plate,
    simplify ? simplifyMesh(arm, WING_SIMPLIFY) : arm,
    simplify ? simplifyMesh(hand, WING_SIMPLIFY) : hand,
  ] as [THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry]
  const geo = mergedPieces([plateGeo, mirrored(plateGeo), armGeo, mirrored(armGeo), handGeo, mirrored(handGeo)])
  // the paper: the body's lattice, reaching out to both wing tips and down to the open wing
  const zMax = OPEN.z[1] * k + 0.1
  const dk = Math.ceil((zMax + b.min[2]) / VOX)
  const min: V3 = [b.min[0], b.min[1], b.min[2] - dk * VOX]
  const dims: V3 = [Math.ceil((0.5 - min[0]) / VOX) + 1, Math.ceil((hi[1] - min[1]) / VOX) + 1, Math.ceil((zMax - min[2]) / VOX) + 1]
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const allPlates = parts.filter(isWing)
  const plateLow = lo[1] - 0.05
  for (let kk = 0; kk < nk; kk++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (kk + 0.5) * VOX]
        let r = -1
        if (p[1] > plateLow) {
          // (the plates' cells as the body painted them, the same cell and jitter)
          if (allPlates.some((q) => dist3(...p, q.bc) < q.br + 0.08)) r = cellRegion(parts, p, i, j, kk - dk, ctx)
        } else if (Math.abs(p[1] - openY) < 0.06) r = REGIONS.indexOf(openRegion(p[0], p[1], Math.abs(p[2]), openY, k))
        if (r >= 0) data[i + ni * (j + nj * kk)] = r
      }
  return { wings: { geo, tiles: { data, min, dims }, openY }, plate }
}

// ── plumes ──────────────────────────────────────────────────────────────────
/**
 * The plumes are flat ribbons (never tubes: round plumes read as sausages), a mesh of their own drawn double-sided in
 * plain colour: the nape's long thin plumes trailing off the back of the crown, the bib's shaggy plumes hanging off the
 * neck's base over the breast, and the aigrettes, long lacy plumes sweeping from the shoulders over the folded
 * wings and past the tail. Each rides the skin exactly as the body does at its root (the root's own bone weights), so
 * it never floats off as the neck bends; laid out a little off the surface all along, so they never cut into it.
 */
interface Ribbon {
  pts: V3[]
  side: V3[]
  w: number[]
  colors: Rgb[]
  root: V3
}

/** p pushed out along the field's gradient until it stands `clear` off the surface */
function clearOf(f: Field, p: V3, clear: number): V3 {
  let q = p
  for (let i = 0; i < 16; i++) {
    const d = f(...q)
    if (d >= clear) break
    q = add(q, gradient(f, ...q), clear - d + 0.0005)
  }
  return q
}

/** a plume's colour at t (0 root … 1 tip): its own, with the palette's tip colours stepped over its last third */
function plumeColor(base: Rgb, tips: Rgb[], t: number, i: number): Rgb {
  const bands = tips.filter((c) => c.join() !== base.join())
  if (!bands.length || t < 0.6) return base
  const b = Math.floor((t - 0.6) / 0.1)
  return b % 2 === 0 ? bands[(i + b / 2) % bands.length]! : base
}

/** the point at `t` (0 … 1) of the neck's length along its S, and the S's direction there */
function neckAt(S: Shape, t: number): { p: V3; dir: V3 } {
  const lens = S.neck.slice(1).map((b, i) => dist3(...b, S.neck[i]!))
  let s = t * lens.reduce((a, b) => a + b, 0)
  for (let i = 0; i < lens.length; i++) {
    if (s <= lens[i]! || i === lens.length - 1) {
      const a = S.neck[i]!
      const ab = sub(S.neck[i + 1]!, a)
      return { p: add(a, ab, Math.min(1, s / lens[i]!)), dir: norm(ab) }
    }
    s -= lens[i]!
  }
  return { p: S.neck[0]!, dir: [0, 1, 0] }
}

/** The ribbons' centre lines (in rest-pose space, on the standing field `f`, wings folded). */
function plumes(S: Shape, f: Field, pal: GarzaPalette): Ribbon[] {
  const out: Ribbon[] = []
  const N = 14
  /** a ribbon along `pts` lying on the surface (its face along the surface's normal) or standing on edge (`up`) */
  const ribbon = (pts: V3[], width: (t: number) => number, color: (t: number) => Rgb, up?: V3) => {
    const side: V3[] = []
    pts.forEach((p, k) => {
      const dir = norm(sub(pts[Math.min(k + 1, pts.length - 1)]!, pts[Math.max(k - 1, 0)]!))
      side.push(up ? norm(tangent(up, dir)) : norm(cross(dir, gradient(f, ...p))))
    })
    out.push({ pts, side, w: pts.map((_, k) => width(k / (pts.length - 1))), colors: pts.map((_, k) => color(k / (pts.length - 1))), root: pts[0]! })
  }
  // the nape: thin plumes trailing back off the crown's stripe, drooping toward their tips, each a little lower and
  // shorter, standing on edge (seen whole from the side) with a little twist so they show from above too
  S.plumes.nape.forEach((len, i) => {
    const zz = (i - (S.plumes.nape.length - 1) / 2) * 0.016
    const { p: at } = hitSurface(f, [S.head.c[0] - 0.02, S.head.c[1] + 0.012 - 0.012 * i, zz], [-1, 0.25, 0])
    let p = add(at, [0.012, 0, 0])
    const pts: V3[] = [p]
    for (let k = 1; k <= N; k++) {
      const t = k / N
      const a = 0.06 - 0.07 * i - 0.5 * t ** 1.6
      p = add(p, [-Math.cos(a) * (len / N), Math.sin(a) * (len / N), zz * 0.06])
      if (k < 5) p = clearOf(f, p, 0.004)
      pts.push(p)
    }
    ribbon(
      pts,
      (t) => 0.017 * (1 - 0.72 * t),
      (t) => plumeColor(pal.nape, pal.tips, t, i),
      [0, 1, (i % 2 ? -1 : 1) * 0.35],
    )
  })
  // the bib: shaggy plumes from the neck's lower front hanging down over the breast, fanned round the front and
  // staggered in two rows, each lying on the surface a little off it
  {
    const { n: count, len, w } = S.plumes.bib
    for (let j = 0; j < count; j++) {
      const u = count === 1 ? 0.5 : j / (count - 1)
      const phi = (u - 0.5) * 2.1
      const { p: c, dir } = neckAt(S, 0.2 + 0.07 * (j % 2))
      const front = norm(tangent([1, 0, 0], dir))
      const toward = norm(add(mul(front, Math.cos(phi)), [0, 0, Math.sin(phi)]))
      const { p: root, n: rn } = hitSurface(f, c, toward)
      const L = len * (0.85 + 0.3 * hash(j, 3, 5, 11)) * (1 - 0.25 * Math.abs(u - 0.5))
      const down = norm([0.22, -1, 0.4 * Math.sin(phi)])
      let p = add(root, rn, -0.006)
      const pts: V3[] = [p]
      for (let k = 1; k <= N; k++) {
        const t = k / N
        p = clearOf(f, add(p, down, L / N), 0.005 + 0.007 * t)
        // (lying on the breast, not standing off it where it curves away under them: only the tips hang free)
        const off = f(...p) - (0.005 + 0.007 * t)
        if (off > 0 && t < 0.8) p = add(p, gradient(f, ...p), -off * (1 - t / 0.8))
        pts.push(p)
      }
      ribbon(
        pts,
        (t) => w * (1 - 0.6 * t) * (0.7 + 0.3 * Math.min(1, t * 5)),
        (t) => plumeColor(pal.bib, pal.tips, t, j),
      )
    }
  }
  // the aigrettes: long lacy plumes from the shoulders sweeping back over the folded wings and past the tail, fanned
  // across the back, drooping as they pass the tail
  {
    const { n: count, len } = S.plumes.aigrettes
    const { d, n } = axes(S)
    for (let j = 0; j < count; j++) {
      const u = count === 1 ? 0.5 : j / (count - 1)
      const zz = (u - 0.5) * 1.2 * S.Rw
      const from = bodyAt(S, 0.38 + 0.14 * (j % 2), 0, zz * 0.5)
      const { p: root, n: rn } = hitSurface(f, from, [n[0], n[1], (zz / S.Rw) * 0.9])
      const L = len * (0.9 + 0.2 * hash(j, 7, 1, 5))
      let p = add(root, rn, -0.006)
      const pts: V3[] = [p]
      const M = 24
      for (let k = 1; k <= M; k++) {
        const t = k / M
        // back along the body's axis, spreading out a little, then drooping past the tail
        const droop = 0.9 * Math.max(0, t - 0.45) ** 1.5
        const dir = norm([-d[0] * Math.cos(droop) + n[0] * -Math.sin(droop), -d[1] * Math.cos(droop) - Math.sin(droop) * n[1], (zz / S.Rw) * 0.18])
        p = clearOf(f, add(p, dir, L / M), 0.008 + 0.01 * t)
        pts.push(p)
      }
      ribbon(
        pts,
        (t) => 0.034 * (1 - 0.65 * t) * (0.6 + 0.4 * Math.min(1, t * 6)),
        (t) => plumeColor(pal.aigrette, pal.tips, t, j),
      )
    }
  }
  return out
}

/** sRGB byte → linear (three's vertex colours are linear) */
const linear = (c: number) => {
  const s = c / 255
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}

/** The ribbons as one skinned geometry: each rides its root's four biggest bone weights. */
function ribbonMesh(ribbons: Ribbon[], weights: (p: V3) => Float64Array): THREE.BufferGeometry {
  const pos: number[] = []
  const nrm: number[] = []
  const col: number[] = []
  const si: number[] = []
  const sw: number[] = []
  const idx: number[] = []
  const order = BONES.map((_, i) => i)
  for (const r of ribbons) {
    const w = weights(r.root)
    order.sort((a, b) => w[b]! - w[a]!)
    const top = order.slice(0, 4)
    const sum = top.reduce((a, b) => a + w[b]!, 0)
    const base = pos.length / 3
    r.pts.forEach((c, k) => {
      const dir = norm(sub(r.pts[Math.min(k + 1, r.pts.length - 1)]!, r.pts[Math.max(k - 1, 0)]!))
      const s = r.side[k]!
      const n = norm(cross(dir, s))
      const half = r.w[k]! / 2
      for (const e of [-1, 1]) {
        pos.push(...add(c, s, e * half))
        nrm.push(...n)
        col.push(...r.colors[k]!.map(linear))
        si.push(...top)
        sw.push(...top.map((b) => w[b]! / sum))
      }
      if (k > 0) {
        const a = base + (k - 1) * 2
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
    })
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4))
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4))
  g.setIndex(idx)
  return g
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Garza {
  /** the whole body, skinned to BONES; it carries `ink`, `inkLine` and `shade` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  /** silhouette flaps per bone (the folded plates' on the wing bones) */
  flaps: Flap[][]
  rig: GarzaRig
  /** the wing pieces (their own paper: `wings.tiles`) */
  wings: GarzaWings
  /** the plumes: flat ribbons with vertex colours, skinned to BONES */
  plumes: THREE.BufferGeometry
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
  min[2] = Math.max(min[2]!, -0.32)
  max[2] = Math.min(max[2]!, 0.32)
  min[0] = Math.max(min[0]!, -0.95)
  max[0] = Math.min(max[0]!, 1.1)
  max[1] = Math.min(max[1]!, 2.7)
  return { min, max }
}

/**
 * Baked occlusion (the `shade` attribute): the field sampled a few steps out along each vertex's normal; where it is
 * nearer than the step (another surface over this one) the paper darkens: under the wing plates' edges, where the
 * legs meet the belly, round the neck's base. [step, weight]; the head and the bill are left out.
 */
const AO_STEPS: [number, number][] = [
  [0.012, 0.5],
  [0.024, 0.3],
  [0.04, 0.2],
]
const AO_K = 0.9
const AO_MIN = 0.5

/** `variant`: the colours (see VARIANTS; the shape is the one SHAPE); `simplify`: null keeps the mesher's full grid. */
export function buildGarza(variant: GarzaVariant, eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Garza {
  const S = SHAPE
  const pal = PALETTES[variant]
  const F = beakFrame(S)
  const bill = billPart(S, F)
  // the field with the folded plates (the standing bird's surface) and without them (the body under them)
  const partsW = [...bodyParts(S, true), bill]
  const parts = [...bodyParts(S, false), bill]
  const legs = [legPart(S, 1), legPart(S, -1)]
  const plainW = garzaField(partsW, legs)
  const plain = garzaField(parts, legs)
  const plates = partsW.filter(isWing)
  const nearPlate = (x: number, y: number, z: number) => plates.some((q) => dist3(x, y, z, q.bc) < q.br + 0.06)
  /** how far under the folded plates' surface p lies (0 away from them) */
  const under = (p: V3) => (nearPlate(...p) ? Math.max(0, -plainW(...p)) : 0)
  // the body meshed with the flank sunk a hair under the plates
  const sunk: Field = (x, y, z) => {
    const d = plain(x, y, z)
    return nearPlate(x, y, z) ? d + SINK * smooth(SINK_AT[0], SINK_AT[1], d - plainW(x, y, z)) : d
  }
  const fc = face(S, plainW, eyeScale, F, bill)
  const fW = fc.carve(plainW)
  const f = fc.carve(sunk)
  const allW = [...partsW, ...legs]
  const all = [...parts, ...legs]
  const b = bounds(allW, 0.03)
  const rig = rigFrom(S, F, fc.back, fc.tipU)
  // the bill meshed whole, then cut along its gape; the mouth's inside merged in
  const { geo: whole, cut } = splitBeak(surfaceNets(f, b.min, b.max, MESH_H), F, (c) => {
    const l = toL(F, c)
    return fc.onBill(l, bill.dist(...c)) && Math.abs(l[2]) < lerpTable(S.bill.w, l[0] / S.bill.len) + 0.02
  })
  const rim = rimSide(whole, cut, F, fc.back)
  const mouth = mouthParts(F, rim.side, fc.back, rim.tipU, f)
  const body = withMouth(whole, mouth)
  const jawOf = new Float32Array(body.attributes.position!.count).fill(NaN)
  cut.forEach((c, i) => c && (jawOf[i] = c > 0 ? 0 : 1))
  mouth.jaw.forEach((j, i) => (jawOf[cut.length + i] = j))
  const skin = skinner(S, rig, all, fc.jawShare)
  const weights = (p: V3) => skin(p, NaN)
  const weightsOf = (i: number, p: V3) => skin(p, jawOf[i]!)
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const jawW = new Float32Array(pos.count)
  // pinned: only the gape's cut rim (both copies), the nostrils and the mouth's inside; the rest of the bill simplifies
  // like the head
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const mi = i - cut.length
    const mouthIn = mi >= 0
    ink[i] = mouthIn ? mouth.ink[mi]! : fc.inkAt(p)
    const w = weightsOf(i, p)
    lock[i] = mouthIn || cut[i] !== 0 || fc.inOval(p) ? 1 : 0
    jawW[i] = w[JAW_BONE]! / Math.max(1e-6, w[HEAD_BONE]! + w[JAW_BONE]!)
    shade[i] = mouthIn ? mouth.shade[mi]! : 1
    const onHead = w[HEAD_BONE]! + w[JAW_BONE]!
    if (!mouthIn && onHead < 0.9) {
      const n: V3 = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]
      // (the flank under a plate, hidden until the wing lifts, by its own surface; the rest as the standing bird's)
      const g = under(p) > 0.004 ? f : fW
      let occ = 0
      for (const [h, k] of AO_STEPS) occ += (k * Math.max(0, h - g(...add(p, n, h)))) / h
      shade[i] = 1 - (1 - onHead) * Math.min(1 - AO_MIN, AO_K * occ)
    }
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  addSkin(body, weightsOf)
  // the gape's line along each lip's own rim: the head's side along the upper's, the jaw's along the lower's
  {
    const upper = fc.lineAtOf(rimLine(body, cut, F, fc.back, 1))
    const lower = fc.lineAtOf(rimLine(body, cut, F, fc.back, -1))
    for (let i = 0; i < pos.count; i++) {
      const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      inkLine.set(i >= cut.length ? [0.1, 0, 0, 0] : (jawW[i]! > 0.5 ? lower : upper)(p), i * 4)
    }
  }
  body.setAttribute('jaw', new THREE.BufferAttribute(jawW, 1))
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const ctx: PaintCtx = { S, F, billRoot: fc.billRoot, eye: fc.eyes[0]!.p }
  const tiles = paint(allW, b.min, dims, ctx, (p) => under(p) > UNDER)
  const { wings, plate } = wingPieces(S, plainW, plain, fW, allW, b, ctx, simplify !== null)
  // the flaps are scattered over the full meshes, so they sit the same with or without simplification
  const flaps: Flap[][] = BONES.map(() => [])
  bodyFlaps(S, body, tiles, pal, flapSettings, weights, (p) => under(p) > 0.004, false, flaps)
  bodyFlaps(S, plate, wings.tiles, pal, flapSettings, weights, (p) => plain(...p) < 0.002, true, flaps)
  const plumeGeo = ribbonMesh(plumes(S, fW, pal), weights)
  const simple = simplify ? simplifyMesh(body, { ...simplify, weights: { ...simplify.weights, jaw: JAW_WEIGHT } }, lock) : body
  simple.deleteAttribute('jaw')
  return { body: simple, tiles, eyes: fc.eyes, flaps, rig, wings, plumes: plumeGeo }
}

// ── pose ────────────────────────────────────────────────────────────────────
/** A foot's target: the ankle moved (dx, dy) from its rest place and swung out (dz, away from the middle), and the
 * toes curled (rad, − = toes down). */
export interface Foot {
  dx: number
  dy: number
  dz: number
  curl: number
}

export interface GarzaPose {
  /** the body's lift (model units), roll (rad, + = leans onto its left), turn about y (rad, + = toward its left) and
   * pitch (rad, + = breast up) */
  bob: number
  roll: number
  yaw: number
  pitch: number
  /** the breath (1 = at rest) */
  breath: number
  /** the neck: each of its five segments' absolute angle (rad from +x in the side plane, the ground's frame: the body's
   * pitch is undone), and the bill's (+ = tip up); so the head can glide level while the neck works under it */
  neck: number[]
  bill: number
  /** a turn spread along the neck (rad), the head's own turn (+ = toward its left) and tilt (+ = toward its left
   * shoulder) */
  neckYaw: number
  headYaw: number
  tilt: number
  /** the bill open (rad, + = the lower mandible drops) */
  jaw: number
  /** each wing [left, right]: folded, lifted off the flank (rad); opened out to the side (0 folded … 1 open) and, open,
   * its stroke (rad, + = up), its hand flexed at the wrist (rad, + = up); both swept (rad, + = the tips forward). See
   * wingPose. */
  wing: [number, number]
  spread: [number, number]
  flap: [number, number]
  hand: [number, number]
  sweep: number
  /** the tail lifted (rad, + = up) and wagged (rad, + = toward its left) */
  tail: number
  wag: number
  /** the feet [left, right] */
  feet: [Foot, Foot]
}

const PLANTED: Foot = { dx: 0, dy: 0, dz: 0, curl: 0 }
const STAND: [Foot, Foot] = [
  { dx: 0.02, dy: 0, dz: 0, curl: 0 },
  { dx: -0.02, dy: 0, dz: 0, curl: 0 },
]

/** Standing: square on its feet, the neck in its resting S, the bill level. */
export const restPose = (R: GarzaRig): GarzaPose => ({
  bob: 0,
  roll: 0,
  yaw: 0,
  pitch: 0,
  breath: 1,
  neck: [...R.neckA],
  bill: R.billA,
  neckYaw: 0,
  headYaw: 0,
  tilt: 0,
  jaw: 0,
  wing: [0, 0],
  spread: [0, 0],
  flap: [0, 0],
  hand: [0, 0],
  sweep: 0,
  tail: 0,
  wag: 0,
  feet: STAND,
})

/** How much of each motion (1 = as designed, 0 = still) and the rate (× the clip's). */
export interface GarzaAmount {
  legs: number
  head: number
  wings: number
  tail: number
  bob: number
  rate: number
}

export const GARZA_AMOUNT: GarzaAmount = { legs: 1, head: 1, wings: 1, tail: 1, bob: 1, rate: 1 }

/** The neck's shapes, each segment's absolute angle (base → head): stretched up tall (alert, walking), hunched down into
 * the shoulders (resting), coiled back in a tight S (before a strike), struck down to the water, lunged forward, and
 * pulled back in flight. The resting S is the rig's own (R.neckA). */
const NECK = {
  extend: [1.12, 1.42, 1.62, 1.72, 1.38],
  hunch: [0.45, 2.1, 0.55, 2.4, 1.3],
  coil: [0.85, 2.3, 0.6, 2.35, 1.1],
  strike: [-0.5, -1.0, -1.28, -1.42, -1.45],
  reach: [0.35, -0.2, -0.55, -0.8, -0.95],
  lunge: [0.3, -0.1, -0.3, -0.42, -0.45],
  flight: [0.4, 2.2, 0.5, 2.3, 1.2],
}
/** a neck part way from one shape to another */
const toward = (a: number[], b: number[], k: number) => a.map((x, i) => x + (b[i]! - x) * k)
const lerp = (a: number, b: number, k: number) => a + (b - a) * k

/** the struck bill's angle (rad: steeply down, a little forward), the crouch into the strike and the body's pitch (the
 * body tipping forward over its feet) */
const STRIKE_BILL = -1.15
const STRIKE_BOB = -0.04
const STRIKE_PITCH = -0.32
/** the fish's centre above the ground (a fish lying on its side in the puddle's water) */
export const FISH_Y = 0.04

/** Where a rest-pose point riding the head goes (x, y in the side plane, yaw and roll ignored) for a body pitch and
 * bob and the neck's and bill's absolute angles: forward kinematics down the chain. */
export function headPoint(R: GarzaRig, pitch: number, bob: number, neck: number[], bill: number, rest: V3): [number, number] {
  const hip = R.pivots[BODY_BONE]!
  const n0 = R.pivots[NECK_BONE]!
  const rx = n0[0] - hip[0]
  const ry = n0[1] - hip[1]
  let x = hip[0] + rx * Math.cos(pitch) - ry * Math.sin(pitch)
  let y = hip[1] + bob + rx * Math.sin(pitch) + ry * Math.cos(pitch)
  for (let i = 0; i < NECK_BONES; i++) {
    x += R.neckLen[i]! * Math.cos(neck[i]!)
    y += R.neckLen[i]! * Math.sin(neck[i]!)
  }
  const h = R.pivots[HEAD_BONE]!
  const hx = rest[0] - h[0]
  const hy = rest[1] - h[1]
  const r = bill - R.billA
  return [x + hx * Math.cos(r) - hy * Math.sin(r), y + hx * Math.sin(r) + hy * Math.cos(r)]
}

/** where the bill grips the fish (rest pose): in the gape between the mandibles, most of the way to the tip */
export const gripOf = (R: GarzaRig): V3 => {
  const u = R.bill.back + 0.88 * (R.bill.tipU - R.bill.back)
  return add(R.bill.o, R.bill.u, u)
}

/** the struck neck: `mix` of the way from a forward reach to the steep strike */
const struckNeck = (mix: number) => toward(NECK.reach, NECK.strike, mix)

/** The strike that brings the grip down to the fish, checked by forward kinematics so the neck and legs reach
 * the water: with the body tipped STRIKE_PITCH, how steep the neck strikes down (0 … 1 of the way from NECK.reach to
 * NECK.strike); a neck too short even at its steepest tips the body further. */
function strikeFit(R: GarzaRig): { mix: number; pitch: number } {
  const grip = gripOf(R)
  const y = (mix: number, pitch: number) => headPoint(R, pitch, STRIKE_BOB, struckNeck(mix), STRIKE_BILL, grip)[1]
  let lo = 0
  let hi = 1
  if (y(1, STRIKE_PITCH) <= FISH_Y) {
    for (let i = 0; i < 40; i++) {
      const m = (lo + hi) / 2
      if (y(m, STRIKE_PITCH) > FISH_Y) lo = m
      else hi = m
    }
    return { mix: (lo + hi) / 2, pitch: STRIKE_PITCH }
  }
  lo = -1.1
  hi = STRIKE_PITCH
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2
    if (y(1, m) > FISH_Y) hi = m
    else lo = m
  }
  return { mix: 1, pitch: (lo + hi) / 2 }
}

/** one full stride (s: a step with each foot), the step's length, how high a foot lifts, how far it swings out, how far
 * its toes curl as it lifts, the share of the stride a foot is planted */
const STRIDE = { t: 1.4, len: 0.3, lift: 0.17, out: 0.012, curl: 0.95, stance: 0.55 }
/** the head's glide: how each neck segment bends (× the glide) to carry the head forward and back while it stays level */
const GLIDE = [1, 0.5, -0.4, -0.8, -0.3]

/** A foot through one stride (u 0 … 1): planted and sliding back under the body, then lifted high (the ankle bending
 * back), swung forward with its toes curled, and set down flat with the toes spread. */
function strideFoot(u: number, a: number): Foot {
  if (u < STRIDE.stance) return { dx: a * STRIDE.len * (0.5 - u / STRIDE.stance), dy: 0, dz: 0, curl: 0 }
  const v = (u - STRIDE.stance) / (1 - STRIDE.stance)
  const s = Math.sin(Math.PI * v)
  return {
    dx: a * STRIDE.len * (-0.5 + v * v * (3 - 2 * v)),
    dy: a * STRIDE.lift * s ** 0.8,
    dz: a * STRIDE.out * s,
    // the toes curl as the foot lifts and spread flat before it lands
    curl: -a * STRIDE.curl * Math.sin(Math.PI * Math.min(1, v * 1.25)) ** 1.2,
  }
}

/**
 * The walk, on the spot: slow and deliberate, each foot lifted high (the ankle bending back, the toes curling) and set
 * down flat ahead; the neck stretched up, the head gliding level with a gentle forward-back bob as each foot lands; the
 * body barely bobbing; the wings and tail stirring.
 */
export function walkPose(t: number, headYaw: number, a: GarzaAmount, R: GarzaRig): GarzaPose {
  const u = ((((t * a.rate) / STRIDE.t) % 1) + 1) % 1
  // the left foot's stance is centred on u = stance / 2, the right's half a stride later
  const ph = 2 * Math.PI * (u - STRIDE.stance / 2)
  const glide = Math.sin(4 * Math.PI * u - 0.6)
  const neck = toward(R.neckA, NECK.extend, 0.55 * a.head).map((x, i) => x + a.head * 0.07 * glide * GLIDE[i]!)
  return {
    ...restPose(R),
    bob: -a.bob * (0.006 + 0.01 * (0.5 + 0.5 * Math.cos(4 * Math.PI * (u - 0.05)))),
    roll: a.bob * 0.03 * Math.cos(ph),
    yaw: a.bob * 0.03 * Math.sin(ph),
    pitch: a.bob * 0.012 * Math.sin(4 * Math.PI * u),
    neck,
    bill: R.billA - 0.04 * a.head,
    headYaw: headYaw - a.head * 0.02 * Math.sin(ph),
    // the head stays level while the body rolls under it
    tilt: -a.bob * 0.02 * Math.cos(ph),
    wing: [a.wings * 0.03 * (1 + Math.sin(4 * Math.PI * u)), a.wings * 0.03 * (1 + Math.sin(4 * Math.PI * u + 1))],
    tail: a.tail * 0.05 * Math.sin(4 * Math.PI * u - 1),
    wag: a.tail * 0.06 * Math.sin(ph - 0.9),
    feet: [strideFoot(u, a.legs), strideFoot((u + 0.5) % 1, a.legs)],
  }
}

/** Looks round: [yaw, nod, tilt] targets the head turns to and holds (the stage damps toward them). */
const LOOKS: [number, number, number][] = [
  [0, 0, 0],
  [0.35, -0.05, 0],
  [0.3, 0.04, 0.3],
  [-0.1, 0, 0],
  [-0.4, -0.1, -0.1],
  [-0.2, 0.05, -0.28],
  [0.12, -0.08, 0],
]
const LOOK_HOLD = 1.6
/** one idle cycle (s) */
export const IDLE = 11

/**
 * Standing about: the neck slowly settles down into the shoulders (the hunched rest, –2.4 s), holds, stretches up tall
 * (–6.6 s) and settles back into its S; the head looks round (a tilt now and then); a slow breath; a wing ruffle (both
 * plates lift and settle, the body shaking) near the end. The eyes blink (the stage).
 */
export function idlePose(t: number, headYaw: number, a: GarzaAmount, R: GarzaRig): GarzaPose {
  const u = (((t * a.rate) % IDLE) + IDLE) % IDLE
  const look = LOOKS[Math.floor(t / LOOK_HOLD) % LOOKS.length]!
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  const hunch = keyed(
    [
      [0.4, 0],
      [2.4, 1],
      [5.0, 1],
      [6.0, 0],
    ],
    u,
  )
  const stretch = keyed(
    [
      [5.6, 0],
      [6.6, 1],
      [8.0, 1],
      [9.0, 0],
    ],
    u,
  )
  const shuffle = smooth(9.2, 9.4, u) * (1 - smooth(9.9, 10.3, u))
  const shiver = shuffle * Math.sin(2 * Math.PI * 9 * u)
  const neck = toward(toward(R.neckA, NECK.hunch, a.head * hunch), NECK.extend, a.head * 0.9 * stretch)
  return {
    ...restPose(R),
    bob: a.bob * (0.003 * breath - 0.025 * hunch + 0.006 * shuffle),
    breath: 1 + a.bob * 0.012 * breath,
    pitch: a.bob * (0.07 * hunch + 0.01 * breath + 0.03 * shuffle),
    roll: a.bob * 0.03 * shiver,
    neck,
    bill: R.billA + a.head * (look[1] - 0.06 * hunch + 0.04 * stretch),
    headYaw: headYaw + a.head * look[0],
    tilt: a.head * look[2],
    wing: [a.wings * (0.15 * shuffle + 0.05 * shiver), a.wings * (0.15 * shuffle + 0.05 * shiver)],
    tail: a.tail * (0.03 * breath + 0.06 * shuffle),
    wag: a.tail * 0.1 * shiver,
  }
}

/** one catch (s) */
export const EAT = 6.2
/** the fish through the catch (clip time, s): picked up as the bill closes on it, tossed up and turned head first,
 * slid into the bill and swallowed */
export const FISH = { pick: 1.5, toss: [2.7, 3.02] as [number, number], slide: [3.02, 3.5] as [number, number] }

/** The fish at time t of the eat clip: shown (until swallowed), held in the bill (from the pick), and how far through
 * its toss and its slide into the mouth (0 … 1). */
export function fishAt(t: number, rate = 1): { shown: boolean; held: boolean; toss: number; slide: number } {
  const u = (((t * rate) % EAT) + EAT) % EAT
  return { shown: u < FISH.slide[1], held: u >= FISH.pick, toss: smooth(FISH.toss[0], FISH.toss[1], u), slide: smooth(FISH.slide[0], FISH.slide[1], u) }
}

/**
 * Fishing: it freezes, eyeing the water (–0.5 s), the neck coils back into a tight S (–1.3 s), then STRIKES down and
 * forward (0.18 s), the body tipping over its feet, the bill opening just before it meets the fish and closing on it
 * crosswise (1.5 s); it holds, lifts the fish (–2.7 s), tosses it up with a flick of the bill wide open and turns it
 * (–3.0 s), catches it head first and swallows it (it slides into the bill, –3.5 s), a gulp down the neck, the head
 * coming back down level (–4.4 s); then it stands. The fish and the puddle are the stage's (see fishAt).
 */
export function eatPose(t: number, headYaw: number, a: GarzaAmount, R: GarzaRig): GarzaPose {
  const u = (((t * a.rate) % EAT) + EAT) % EAT
  const look = keyed(
    [
      [0, 0],
      [0.5, 1],
      [1.2, 1],
      [1.35, 0],
    ],
    u,
  )
  const coil = keyed(
    [
      [0.35, 0],
      [1.15, 1],
      [1.28, 1],
      [1.46, 0],
    ],
    u,
  )
  const strike = keyed(
    [
      [1.28, 0],
      [1.46, 1],
      [1.9, 1],
      [2.7, 0],
    ],
    u,
  )
  const up = keyed(
    [
      [2.2, 0],
      [2.8, 1],
      [3.6, 1],
      [4.4, 0],
    ],
    u,
  )
  // the flick that tosses the fish
  const flick = smooth(2.66, 2.76, u) * (1 - smooth(2.8, 3.0, u))
  // the gulp: a ripple down the neck
  const gulpOn = smooth(3.5, 3.6, u) * (1 - smooth(4.1, 4.3, u))
  let neck = toward(R.neckA, NECK.coil, a.head * coil)
  neck = toward(neck, struckNeck(R.strikeMix), a.head * strike)
  neck = toward(neck, NECK.extend, a.head * 0.55 * up)
  neck = neck.map((x, i) => x + a.head * 0.07 * gulpOn * Math.sin(2 * Math.PI * 2.2 * (u - 3.5) - i * 0.9))
  let bill = lerp(R.billA, -0.55, look)
  bill = lerp(bill, -0.4, coil)
  bill = lerp(bill, STRIKE_BILL, strike)
  bill = lerp(bill, 0.7, up) + 0.3 * flick
  const pitch = lerp(lerp(-0.12 * coil, R.strikePitch, strike), 0.06, up)
  const jaw = keyed(
    [
      [1.3, 0],
      [1.42, 0.34],
      [1.5, 0.1],
      [2.66, 0.1],
      [2.78, 0.42],
      [3.3, 0.42],
      [3.52, 0.04],
      [3.8, 0],
      [3.9, 0.07],
      [4.02, 0],
    ],
    u,
  )
  return {
    ...restPose(R),
    bob: a.bob * STRIKE_BOB * strike,
    pitch: a.bob * pitch,
    neck,
    bill: lerp(R.billA, bill, a.head),
    headYaw: headYaw * (1 - Math.max(look, strike, up)),
    jaw: a.head * jaw,
    wing: [a.wings * 0.05 * strike, a.wings * 0.05 * strike],
    tail: a.tail * 0.12 * strike,
    wag: a.tail * 0.05 * gulpOn * Math.sin(2 * Math.PI * 4 * u),
  }
}

/** one wing-flapping display (s) */
export const FLAP = 5.4
/** the beats: the stroke's top and bottom (rad), the downstroke's share of a beat, one beat (s), how many, from when:
 * slow deep strokes */
const BEAT = { top: 1.2, bottom: -0.6, down: 0.42, period: 0.56, n: 4, from: 0.85 }

/**
 * Flapping: the neck pulls back into its flight S and the body tips up a little (–0.5 s), the wings lift off the
 * flanks, swing out and open to the top of the stroke (–0.85 s), beat four slow deep strokes (each downstroke lifting
 * the body and the feet a little off the ground, the hand lagging up; each upstroke slower, the hand trailing down)
 * (–3.1 s), fold back onto the flanks (–3.6 s), a shake of the feathers as the neck settles back (–4.1 s).
 */
export function flapPose(t: number, headYaw: number, a: GarzaAmount, R: GarzaRig): GarzaPose {
  const u = (((t * a.rate) % FLAP) + FLAP) % FLAP
  const rise = keyed(
    [
      [0, 0],
      [0.5, 1],
      [3.4, 1],
      [4.1, 0],
    ],
    u,
  )
  const open = keyed(
    [
      [0.3, 0],
      [0.85, 1],
      [3.1, 1],
      [3.6, 0],
    ],
    u,
  )
  const end = BEAT.from + BEAT.n * BEAT.period
  // the stroke: up to the top as the wings open, the beats from the top, and from the top down onto the flanks
  let stroke = BEAT.top * smooth(0.3, 0.8, u) * (1 - smooth(end, 3.55, u))
  let hand = 0
  let sweep = 0
  let push = 0
  if (u >= BEAT.from && u < end) {
    const ph = ((u - BEAT.from) / BEAT.period) % 1
    const span = BEAT.top - BEAT.bottom
    if (ph < BEAT.down) {
      const k = ph / BEAT.down
      stroke = BEAT.top - span * k * k * (3 - 2 * k)
      const s = Math.sin(Math.PI * k)
      hand = 0.18 * s
      sweep = 0.16 * s
      push = s
    } else {
      const k = (ph - BEAT.down) / (1 - BEAT.down)
      stroke = BEAT.bottom + span * k * k * (3 - 2 * k)
      const s = Math.sin(Math.PI * k)
      hand = -0.55 * s
      sweep = -0.1 * s
    }
  }
  const shake = smooth(3.5, 3.6, u) * (1 - smooth(3.9, 4.1, u)) * Math.sin(2 * Math.PI * 11 * u)
  const w = a.wings
  const lift = a.bob * 0.045 * push
  const foot: Foot = { dx: 0, dy: lift, dz: 0, curl: -a.legs * 0.35 * push }
  return {
    ...restPose(R),
    bob: a.bob * 0.015 * rise + lift,
    pitch: a.bob * (0.12 * rise - 0.04 * push),
    roll: a.bob * 0.03 * shake,
    breath: 1 + a.bob * 0.03 * rise,
    neck: toward(R.neckA, NECK.flight, a.head * rise),
    bill: R.billA + a.head * 0.05 * push,
    headYaw: headYaw * (1 - rise),
    wing: [w * 0.06 * shake, w * 0.06 * shake],
    spread: [w * open, w * open],
    flap: [w * stroke, w * stroke],
    hand: [w * hand, w * hand],
    sweep: w * sweep,
    tail: a.tail * (0.1 * rise + 0.08 * push),
    wag: a.tail * 0.1 * shake,
    feet: [
      { ...foot, dx: 0.02 },
      { ...foot, dx: -0.02 },
    ],
  }
}

/** one stalk (s) */
export const ACECHO = 7.6

/**
 * Acecho, the stalk and strike (no food: the eat clip is the catch): it crouches, the neck drawn back into a tight S and
 * the bill aimed down ahead (–1 s); one very slow creeping step, the foot lifted high and set down without a sound
 * (–2.6 s); a freeze; then a lightning strike forward and down (0.16 s), the bill snapping open and shut; a slow
 * recovery, the foot stepping back, and it straightens up (–7 s).
 */
export function acechoPose(t: number, headYaw: number, a: GarzaAmount, R: GarzaRig): GarzaPose {
  const u = (((t * a.rate) % ACECHO) + ACECHO) % ACECHO
  const crouch = keyed(
    [
      [0, 0],
      [0.9, 1],
      [6.0, 1],
      [7.0, 0],
    ],
    u,
  )
  const coil = keyed(
    [
      [0.2, 0],
      [1.0, 1],
      [3.3, 1],
      [3.46, 0],
    ],
    u,
  )
  const strike = keyed(
    [
      [3.3, 0],
      [3.46, 1],
      [3.85, 1],
      [5.8, 0],
    ],
    u,
  )
  const neck = toward(toward(R.neckA, NECK.coil, a.head * coil), NECK.lunge, a.head * strike)
  const bill = lerp(lerp(R.billA, -0.32, coil * crouch), -0.75, strike)
  // the creeping step: the left foot lifted high and slowly forward, set down; stepped back at the end
  const stepOut = smooth(1.1, 2.6, u)
  const stepBack = smooth(5.9, 7.0, u)
  const lift = 0.13 * Math.sin(Math.PI * stepOut) + 0.07 * Math.sin(Math.PI * stepBack)
  const left: Foot = { dx: 0.02 + a.legs * 0.14 * (stepOut - stepBack), dy: a.legs * lift, dz: 0, curl: -a.legs * 6 * lift }
  const jaw = keyed(
    [
      [3.36, 0],
      [3.44, 0.3],
      [3.56, 0.3],
      [3.64, 0],
    ],
    u,
  )
  return {
    ...restPose(R),
    bob: -a.bob * 0.12 * crouch,
    pitch: a.bob * (-0.1 * crouch - 0.3 * strike),
    neck,
    bill: lerp(R.billA, bill, a.head),
    headYaw: headYaw * (1 - crouch),
    jaw: a.head * jaw,
    wing: [a.wings * 0.04 * crouch, a.wings * 0.04 * crouch],
    tail: a.tail * (0.05 * crouch + 0.1 * strike),
    feet: [left, { ...PLANTED, dx: -0.02 }],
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

/** The blinks: every 3–4 s at uneven gaps with the odd double blink, over one BLINK_PERIOD (s, repeating); each closes
 * fast, holds a moment and opens more slowly (the oso's). */
const BLINKS = [1.1, 4.4, 7.6, 7.92, 11.3]
const BLINK_PERIOD = 13.8
const BLINK = { close: 0.07, hold: 0.04, open: 0.13 }
/** how shut the eyes are at time t (0 open … 1 shut) */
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

/** Two-bone IK in the side plane: the thigh's and shank's angles that put the ankle at (x, y) from the hip at (hx, hy),
 * the hock bending back (a bird's). */
function legIK(L1: number, L2: number, hx: number, hy: number, x: number, y: number): [number, number] {
  const dx = x - hx
  const dy = y - hy
  const d = Math.min(L1 + L2 - 1e-4, Math.max(Math.abs(L1 - L2) + 1e-4, Math.hypot(dx, dy)))
  const phi = Math.atan2(dy, dx)
  const alpha = Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))))
  const a1 = phi - alpha
  const kx = hx + L1 * Math.cos(a1)
  const ky = hy + L1 * Math.sin(a1)
  return [a1, Math.atan2(y - ky, x - kx)]
}

const X_AXIS = new THREE.Vector3(1, 0, 0)
const Y_AXIS = new THREE.Vector3(0, 1, 0)
const Z_AXIS = new THREE.Vector3(0, 0, 1)
const _q = new THREE.Quaternion()
const _t = new THREE.Quaternion()
/** hanging down along the flank, face out, the leading edge forward */
const DOWN_Q = new THREE.Quaternion().setFromAxisAngle(X_AXIS, -DOWN_FLAP)
/** the folded turn the open wing opens from (the left), per rig: its span back along the plate from the shoulder to the
 * primaries' tips over the tail, its upper face out, so its leading edge lies low (the tecolote's) */
const FOLD_Q = new WeakMap<GarzaRig, THREE.Quaternion>()
const foldTurn = (R: GarzaRig) => {
  let q = FOLD_Q.get(R)
  if (!q) {
    const d = norm(sub(R.foldTip, R.shoulder))
    const up = norm(tangent([0, 0, 1], d))
    const le = cross(up, d)
    q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...le), new THREE.Vector3(...up), new THREE.Vector3(...d)))
    FOLD_Q.set(R, q)
  }
  return q
}

/**
 * The wings for a pose (the pato's): each folded plate (on the body's wing bone) lifted off the flank, and as the wing
 * starts to open lifted further and then swapped for the open wing (`open[side]`, a bone on the body bone at the
 * shoulder). That swings from the folded turn down along the flank, face out, then rises out to the side into its
 * stroke (`flap`), twisted so its face shows head-on, swept (`sweep`), undoing the body's pitch so it stays level; it
 * comes in from the flank to the shoulder and grows out along its span as it goes, and its hand (`hand[side]`, on the
 * open bone at the wrist) flexes. Folding runs the same way back. The right wing mirrors the left (z → −z).
 */
export function wingPose(bones: THREE.Bone[], open: [THREE.Bone, THREE.Bone], hand: [THREE.Bone, THREE.Bone], pose: GarzaPose, R: GarzaRig) {
  const bp = R.pivots[BODY_BONE]!
  const S0 = R.shoulder
  for (const side of [0, 1] as const) {
    const s = pose.spread[side]
    const m = side ? -1 : 1
    const shown = s >= WING_SWAP
    const fold = bones[BONES.indexOf(side ? 'wingR' : 'wingL')]!
    // − about x swings the left plate's lower edge out; the right mirrors
    fold.rotation.set(-m * (pose.wing[side] + FOLD_LIFT * Math.min(s, WING_SWAP)), 0, 0)
    fold.scale.setScalar(shown ? HIDDEN : 1)
    const ob = open[side]
    const hb = hand[side]
    if (!shown) {
      ob.scale.setScalar(HIDDEN)
      continue
    }
    const e = smooth(WING_SWAP, 1, s)
    // the swing down the flank, then the rise into the stroke
    const k = Math.max(0, (e - SWING) / (1 - SWING))
    if (k === 0) _q.copy(foldTurn(R)).slerp(DOWN_Q, e / SWING)
    else {
      _q.setFromAxisAngle(Z_AXIS, WING_TWIST * k)
      _t.setFromAxisAngle(Y_AXIS, pose.sweep * k)
      _q.premultiply(_t)
      _t.setFromAxisAngle(X_AXIS, -(DOWN_FLAP + (pose.flap[side] - DOWN_FLAP) * k))
      _q.premultiply(_t)
      _t.setFromAxisAngle(Z_AXIS, -pose.pitch * k)
      _q.premultiply(_t)
    }
    ob.position.set(S0[0] - bp[0], S0[1] - bp[1], m * (S0[2] + OPEN_OUT * (1 - smooth(SWING, 1, e))))
    ob.quaternion.set(m * _q.x, m * _q.y, _q.z, _q.w)
    ob.scale.set(1, 1, 0.55 + 0.45 * smooth(SWING, 0.9, e))
    _t.setFromAxisAngle(X_AXIS, -pose.hand[side] * k)
    hb.position.set(0, 0, m * R.wrist)
    hb.quaternion.set(m * _t.x, m * _t.y, _t.z, _t.w)
  }
}

/** Sets the rig's bones (in BONES order) to a pose (the wings: see wingPose). The neck's bones turn so each segment
 * lies at its absolute angle, the head so the bill does. */
export function applyPose(bones: THREE.Bone[], pose: GarzaPose, R: GarzaRig) {
  const body = bones[BODY_BONE]!
  const bp = R.pivots[BODY_BONE]!
  body.position.set(bp[0], bp[1] + pose.bob, 0)
  body.rotation.set(pose.roll, pose.yaw, pose.pitch, 'YXZ')
  body.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  let acc = pose.pitch
  for (let i = 0; i < NECK_BONES; i++) {
    const r = pose.neck[i]! - R.neckA[i]! - acc
    bones[NECK_BONE + i]!.rotation.set(0, pose.neckYaw / NECK_BONES, r)
    acc += r
  }
  bones[NECK_BONE]!.scale.set(1, 1 / pose.breath, 1)
  bones[HEAD_BONE]!.rotation.set(pose.tilt, pose.headYaw - pose.yaw, pose.bill - R.billA - acc, 'YZX')
  // − about z drops the lower mandible
  bones[JAW_BONE]!.rotation.set(0, 0, -pose.jaw)
  // the tail reaches back from its pivot: − about z lifts it, about y wags it
  bones[TAIL_BONE]!.rotation.set(0, pose.wag, -pose.tail)
  // the legs hang from the root at the hips, which ride the body's bob and roll (not its pitch: it turns about them)
  const L1 = Math.hypot(R.hock[0] - R.hip[0], R.hock[1] - R.hip[1])
  const L2 = Math.hypot(R.ankle[0] - R.hock[0], R.ankle[1] - R.hock[1])
  const thighA = Math.atan2(R.hock[1] - R.hip[1], R.hock[0] - R.hip[0])
  const shankA = Math.atan2(R.ankle[1] - R.hock[1], R.ankle[0] - R.hock[0])
  for (let s = 0; s < 2; s++) {
    const side = s === 0 ? 1 : -1
    const z = R.legZ * side
    const foot = pose.feet[s]!
    const hy = R.hip[1] + pose.bob - z * Math.sin(pose.roll)
    bones[THIGH + s]!.position.set(R.hip[0], hy, z * Math.cos(pose.roll))
    const [a1, a2] = legIK(L1, L2, R.hip[0], hy, R.ankle[0] + foot.dx, R.ankle[1] + foot.dy)
    // swung out (away from the middle) about the hip, the foot turned back level under it
    const out = -side * Math.atan2(foot.dz, hy - R.ankle[1])
    bones[THIGH + s]!.rotation.set(out, 0, a1 - thighA)
    bones[SHANK + s]!.rotation.set(0, 0, a2 - shankA - (a1 - thighA))
    bones[FOOT + s]!.rotation.set(-out, 0, foot.curl - (a2 - shankA))
  }
}
