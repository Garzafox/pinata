// PROTOTYPE — el cisne, the piñata swan (the black swan's slimmer build with curly coverts, in three colours), the
// proud glider of the garden pond: built procedurally once, standing, then posed by bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a big boat of a body carried level (a full round breast, a
//             long flat back, the stern rising to a short pointed tail), a very long neck in an S (as long as the body,
//             the photos' walking.jpg), a small head with a long flat bill, and short black legs set mid-body with big webbed feet (the pato's: three toes and a scalloped web). Eye
//             sockets are carved in the black lore; the bill is meshed whole and cut along its gape (splitBeak, the
//             garza's and the pato's), the mouth's inside its own dark geometry merged in.
//   wings   — rigid pieces meshed on their own (the garza's): folded, each the plate on the flank exactly as the body's
//             field shaped it (the shell between the body with and without it, so the standing bird is unchanged); lifted
//             whole and arched over the back for the busking display; opening to flap, they give way to a broad open
//             wing drawn in the wing's own frame and split at the wrist.
//   curls   — the black swan's curly ruffled coverts, small curled paper cards on the folded wings,
//             riding the wing bones (their tips in the palette's tissue tones).
//   variants — the user's picks (pass 4): one shape (pass 3's B, the black swan's build: a slimmer body, a long neck
//             in a clear S, curly coverts) in each of three colours, the permanent `variant` build argument BA (the
//             mute swan's white), BB (a toy's pearl pink and lavender), BC (the black swan's charcoal). The markings
//             are laid on the parts (the head's frame, the bill's own length, the plates' axes, tile rows), never at
//             absolute places.
//             Cisne space: +x forward (bill), +y up (the ground is y = 0), +z the cisne's left.
//   regions — body (back, flanks, tail), ivory (a scatter of warmer tiles through the white), light (neck and head),
//             covert (the soft blush over the folded wing's forewing), dark (the flight feathers: the folded tips and the
//             open hand), lore (the bare patch from the bill to the eye), leg (the bare legs and webbed
//             feet, papered too: the avestruz's lesson), and the bare bill (plain colour; its colour, nail, nostril,
//             gape line and the mouth's inside are ink).
//   skin    — 20 bones: root, body, seven neck bones along the S (smooth weights along the chain), head, jaw, the two
//             folded wings, tail, and a thigh, shank and foot per leg; only the nearest leg counts.
//   pose    — the neck is posed by the absolute angle of each of its seven segments and of the bill (the garza's: the
//             head can glide level while the neck works under it, and the dabble is aimed where the bill must go); the
//             legs by two-bone IK from foot targets on the ground.
import * as THREE from 'three'
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps, sampleSurface, seeded } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'

/** Paper tile size — the fox's paper (the cisne is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size: the webs and the bill's tip are 3 cells through at this size. */
const MESH_H = 0.011
/** The body's simplification: about half a mesher cell, the normals weighed 3 (the cerdo's, the pato's), the ink weighed
 * 3; only the gape's cut rim and the mouth's inside are pinned (see buildCisne). */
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
export const REGIONS = ['body', 'ivory', 'light', 'covert', 'dark', 'lore', 'leg', 'bill', 'nail'] as const
export type Region = (typeof REGIONS)[number]
/** no paper on the bill and its nail (the bill's colour, nostril and gape and the mouth are ink: cisneInk; the nail is
 * the bill's tip with the ink lifted off, so its edge is the ink's smooth one); the legs are papered */
export const BARE_REGIONS: Region[] = ['bill', 'nail']

/** The kept variants (pass 4, the user's picks: shape B in every palette): the shape, then the colours it wears — BA
 * the mute swan's white, BB a toy's pearl pink and lavender, BC the black swan's charcoal with a red bill. */
export const VARIANTS = ['BA', 'BB', 'BC'] as const
export type CisneVariant = (typeof VARIANTS)[number]
type CisneColours = 'A' | 'B' | 'C'

/** A palette: the paper's colour per region (the nail: the bill's tip), the curl cards' tones (the first the coverts'
 * own colour, the rest the tips'), the eye's iris, and the page's sky behind it. */
export interface CisnePalette {
  colors: Record<Region, Rgb>
  curls: Rgb[]
  iris: string
  sky: string
  /** the flight feathers also show as an edge along the folded wing's lower rear (the black swan's white primaries,
   * which a tip alone hides under the curls) */
  primaries?: boolean
}

const PALETTES: Record<CisneColours, CisnePalette> = {
  // A 'Cisne blanco': the mute swan's — white paper with a scatter of ivory tiles, the neck and head a warmer cream (a
  // swan's neck is often stained buff), the faintest blush on the forewing, an orange bill with a black nail and
  // lore, black legs; on a tinted sky (a white bird needs one). The curls in white and ivory (white curled
  // feathers, no tint).
  A: {
    colors: {
      body: [0xfb, 0xfa, 0xf5],
      ivory: [0xf2, 0xea, 0xd6],
      light: [0xf8, 0xf2, 0xe2],
      covert: [0xf8, 0xef, 0xe8],
      dark: [0xee, 0xec, 0xe8],
      lore: [0x22, 0x20, 0x26],
      leg: [0x2e, 0x2b, 0x32],
      bill: [0xf2, 0x76, 0x2a],
      nail: [0x22, 0x20, 0x26],
    },
    curls: [
      [0xfb, 0xfa, 0xf5],
      [0xf2, 0xea, 0xd6],
      [0xf7, 0xf1, 0xe6],
    ],
    iris: '#3a2a24',
    sky: '#cfe3f2',
  },
  // B 'Cisne perla': a toy's pastels — pearl pink paper with paler pearl tiles, a rose blush on the forewing, lavender
  // flight feathers, a peach bill with a coral nail, a deep plum lore, dusty lavender legs (pass 1's, exactly)
  B: {
    colors: {
      body: [0xf6, 0xd8, 0xe0],
      ivory: [0xfb, 0xe8, 0xec],
      light: [0xf9, 0xe2, 0xe6],
      covert: [0xf0, 0xbc, 0xcf],
      dark: [0xb6, 0xa2, 0xdc],
      lore: [0x5c, 0x3a, 0x6c],
      leg: [0x82, 0x6a, 0x98],
      bill: [0xfb, 0xae, 0x86],
      nail: [0xe4, 0x72, 0x6e],
    },
    curls: [
      [0xf6, 0xd8, 0xe0],
      [0xb6, 0xa2, 0xdc],
      [0xf0, 0xbc, 0xcf],
    ],
    iris: '#4a2c40',
    sky: '#e2e6f6',
  },
  // C 'Cisne negro': the black swan's — charcoal-black paper with browner tiles through it (its feathers' pale edges),
  // the neck a touch darker, white flight feathers, a red bill with a white band at the tip, a red eye; the curls'
  // tips in fuchsia and turquoise tissue (pass 1's, exactly)
  C: {
    colors: {
      body: [0x2c, 0x2a, 0x32],
      ivory: [0x40, 0x3a, 0x42],
      light: [0x26, 0x24, 0x2c],
      covert: [0x3a, 0x34, 0x40],
      dark: [0xf6, 0xf3, 0xec],
      lore: [0x26, 0x24, 0x2c],
      leg: [0x34, 0x30, 0x38],
      bill: [0xd8, 0x22, 0x36],
      nail: [0xf6, 0xf0, 0xe8],
    },
    curls: [
      [0x2c, 0x2a, 0x32],
      [0xe0, 0x2a, 0x8a],
      [0x2a, 0xb8, 0xb0],
    ],
    iris: '#c8202c',
    sky: '#d6e8f2',
    primaries: true,
  },
}

/** a variant's colours */
export const paletteOf = (v: CisneVariant): CisnePalette => PALETTES[v[1] as CisneColours]
export const cisnePaper = (v: CisneVariant): Paper => ({ colors: REGIONS.map((r) => paletteOf(v).colors[r]), tileW: TILE_W, tileH: TILE_H, vox: VOX })

/**
 * The bill in its own frame (BeakFrame): `o` inside the face at the gape's height, `pitch` (rad, − = tip down), `len`
 * from o to the tip; along it (0 … 1 of len) its half-width `w`, its top `top` and its underside `bot` (v, over and
 * under the gape plane, on the middle line); its tip rounded in plan by `tipR`.
 * In section it is a lens, never a box: from the rim (the gape's edge, v = 0) the top rises over `dome` (a depth in
 * from the outline) to its full height as 1 − (1 − x)^`p`, and the underside over `domeLow`, so the upper and lower
 * mandibles each end in a thin edge at the gape; the whole solid inflated by `round`. `nostril`: how far out (× the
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
   * (the rest — the breast, the stern and tail, the folded wings — is laid out in the body's own frame from these) */
  C: V3
  tilt: number
  L: number
  Rd: number
  Rw: number
  /** the neck's S: 8 points from inside the breast to the back of the head (7 segments, a bone each), and its radii */
  neck: V3[]
  neckR: number[]
  /** a small skull and the face tapering into the bill, in the head's frame (see headLayout) */
  head: { c: V3; r: V3 }
  face: { c: V3; r: V3; tilt: number }
  headTilt: number
  bill: Bill
  /** the eyes: cast from `from` along `dir` (the left one; z mirrored for the right) */
  eye: { from: V3; dir: V3 }
  /** the lore patch, in the bill's frame: from the eye (its u, `back` of it) forward to the bill, under a top line */
  lore: { back: number; top: number }
  /** the legs: hip (inside the belly) → hock (just under the belly) → ankle (just over the foot); z out from the middle;
   * the thigh's and shank's radii; the foot's scale (toes and web) */
  leg: { hip: [number, number]; hock: [number, number]; ankle: [number, number]; z: number; thighR: [number, number, number]; shankR: [number, number]; foot: number }
  /** the tail: its length and half-width (× the body's), and its lift (rad) */
  tail: { len: number; w: number; lift: number }
  /** the open wing's size (× OPEN) */
  wing: number
  /** the eye's size (the stage reads it) */
  eyeScale: number
}

/**
 * The head, in its frame: centre `hc` (the skull's middle), turned so its long axis runs along the bill (pitch `pitch`),
 * at scale `s`; the bill's length `bill`. The skull is a narrow egg with a flat crown, the
 * face tapers forward into the bill's root under a forehead that slopes straight into the bill (the swan's wedge), the
 * eyes sit on the face's sides just behind the bill's root, over the gape.
 */
function headLayout(hc: V3, pitch: number, s: number, bill: number) {
  const u: V3 = [Math.cos(pitch), Math.sin(pitch), 0]
  const v: V3 = [-Math.sin(pitch), Math.cos(pitch), 0]
  const at = (a: number, b: number): V3 => add(add(hc, u, a * s), v, b * s)
  const o = at(0.118, -0.03)
  const w = (bill / 0.25) ** 0.3
  return {
    head: { c: hc, r: [0.115 * s, 0.078 * s, 0.074 * s] as V3 },
    headTilt: pitch + 0.12,
    face: { c: at(0.07, -0.022), r: [0.085 * s, 0.056 * s, 0.056 * s] as V3, tilt: pitch - 0.05 },
    bill: {
      o,
      pitch,
      len: bill,
      w: [
        [0, 0.044 * s],
        [0.35, 0.036 * s * w],
        [0.75, 0.034 * s * w],
        [1, 0.032 * s * w],
      ] as [number, number][],
      top: [
        [0, 0.048 * s],
        [0.3, 0.03 * s],
        [0.75, 0.022 * s],
        [1, 0.017 * s],
      ] as [number, number][],
      bot: [
        [0, -0.034 * s],
        [0.4, -0.022 * s],
        [1, -0.014 * s],
      ] as [number, number][],
      tipR: 0.03 * s,
      round: 0.004,
      dome: 0.02 * s,
      domeLow: 0.018 * s,
      p: 2,
      nostril: 0.5,
    },
    eye: { from: at(0.05, -0.006), dir: norm([0.22 * u[0] + 0.1 * v[0], 0.22 * u[1] + 0.1 * v[1], 0.96]) },
    lore: { back: 0.022 * s, top: 0.014 * s },
  }
}

/**
 * The neck's S as 8 points (the bones' joints) from `base`, `len` long: its heading (degrees from +x in the side plane)
 * along its length (0 … 1) from `angles`, integrated, so the curve bends smoothly and the joints sit at equal steps.
 */
function sNeck(base: V3, len: number, angles: [number, number][]): V3[] {
  const N = 700
  let x = base[0]
  let y = base[1]
  const out: V3[] = [[x, y, 0]]
  for (let i = 0; i < N; i++) {
    const a = (lerpTable(angles, (i + 0.5) / N) * Math.PI) / 180
    x += (Math.cos(a) * len) / N
    y += (Math.sin(a) * len) / N
    if ((i + 1) % (N / 7) === 0) out.push([x, y, 0])
  }
  return out
}

/** A chain's points and radii refined by Catmull-Rom (`n` steps a segment), so a tube through them bends as a curve,
 * not a string of cones (the clear S's joints turn up to 40°). */
function refined(pts: V3[], radii: number[], n: number): { pts: V3[]; radii: number[] } {
  const P: V3[] = []
  const R: number[] = []
  const at = (i: number) => pts[Math.min(pts.length - 1, Math.max(0, i))]!
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    for (let k = 0; k < n; k++) {
      const t = k / n
      const t2 = t * t
      const t3 = t2 * t
      P.push([0, 1, 2].map((c) => 0.5 * (2 * p1[c]! + (-p0[c]! + p2[c]!) * t + (2 * p0[c]! - 5 * p1[c]! + 4 * p2[c]! - p3[c]!) * t2 + (-p0[c]! + 3 * p1[c]! - 3 * p2[c]! + p3[c]!) * t3)) as V3)
      R.push(radii[i]! + (radii[i + 1]! - radii[i]!) * t)
    }
  }
  P.push(pts[pts.length - 1]!)
  R.push(radii[radii.length - 1]!)
  return { pts: P, radii: R }
}

/** The shape (pass 1's C, pass 2-3's B: the black swan's build, black-swan.jpg, black-swan-running.jpg): a slim, long
 * body, a long neck in a clear S (pass 3; to x 0.97 forward, back to 0.56; segment angles 26° 40° 85° 124° 131° 102°
 * 42°), the coverts curled. (Pass 4 deleted shape A, the mute swan's build with the knobbed bill.) */
const SHAPE: Shape = {
  C: [0, 0.67, 0],
  tilt: 0.05,
  L: 0.8,
  Rd: 0.29,
  Rw: 0.3,
  neck: sNeck([0.48, 0.8, 0], 1.92, [
    [0, 24],
    [0.18, 28],
    [0.36, 86],
    [0.5, 128],
    [0.64, 136],
    [0.8, 102],
    [0.93, 38],
    [1, 16],
  ]),
  neckR: [0.15, 0.114, 0.09, 0.079, 0.074, 0.071, 0.07, 0.07],
  ...headLayout([0.845, 2.25, 0], -0.34, 0.96, 0.26),
  leg: { hip: [0.08, 0.5], hock: [0.02, 0.27], ankle: [0.06, 0.075], z: 0.14, thighR: [0.085, 0.064, 0.044], shankR: [0.04, 0.035], foot: 1.85 },
  tail: { len: 0.3, w: 0.45, lift: 0.35 },
  wing: 1.0,
  eyeScale: 0.42,
}

/** the eye's size (the stage's EyeStyle) */
export const EYE_SCALE = SHAPE.eyeScale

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
const LEG_SUB = { thigh: 0, shank: 1, toe: 2, web: 3 } as const
/** the three front toes: [direction angle (rad, 0 = forward, + = outward), length (× the foot's scale)] */
const TOES: [number, number][] = [
  [0, 0.2],
  [0.5, 0.18],
  [-0.5, 0.18],
]
const TOE_R: [number, number] = [0.022, 0.016]
/** the web's half-thickness: a slab 3 mesh cells through */
const WEB_TH = 0.0165
/** the legs are joined to each other with only a hair of blend (the fox's), then that union onto the body */
const LEG_UNION_K = 0.008
const LEG_K = 0.05

/**
 * One leg (side +1 = left) as a single part (the pato's): the thigh from the hip down to the hock (mostly inside the
 * belly), the short shank to the ankle, and the big webbed foot: three toes fanned forward joined by a thin web whose
 * front edge is scalloped between the toes' tips, and a nub of a hind toe. The sole is cut flat on y = 0.
 */
function legPart(S: Shape, side: 1 | -1): Part {
  const L = S.leg
  const z = L.z * side
  const hip: V3 = [L.hip[0], L.hip[1], z * 0.95]
  const hock: V3 = [L.hock[0], L.hock[1], z]
  const ankle: V3 = [L.ankle[0], L.ankle[1], z]
  const fs = L.foot
  const pieces: { part: Part; sub: number; k: number }[] = [
    { part: tube('thigh', [hip, add(hip, sub(hock, hip), 0.45), hock], L.thighR, 0), sub: LEG_SUB.thigh, k: 0 },
    { part: tube('shank', [add(hock, [0.004, 0.015, 0]), ankle], L.shankR, 0), sub: LEG_SUB.shank, k: 0.024 },
  ]
  const foot: V3 = [ankle[0], 0.026, z]
  const tips: [number, number][] = []
  for (const [a, len0] of TOES) {
    const len = len0 * fs
    const d: V3 = [Math.cos(a), 0, Math.sin(a) * side]
    const tip: V3 = [foot[0] + d[0] * len, 0.018, z + d[2] * len]
    tips.push([tip[0], tip[2]])
    pieces.push({ part: tube('toe', [foot, add(foot, sub(tip, foot), 0.5), tip], [TOE_R[0] * Math.sqrt(fs), 0.019 * Math.sqrt(fs), TOE_R[1] * Math.sqrt(fs)], 0), sub: LEG_SUB.toe, k: 0.012 })
  }
  // the small hind toe, a nub behind the ankle
  pieces.push({ part: tube('toe', [foot, [foot[0] - 0.05 * fs, 0.014, z]], [0.018, 0.011], 0), sub: LEG_SUB.toe, k: 0.01 })
  // the web: from just behind the toes' root out to their tips, its front edge sagging back between them in scallops
  const [mid, outer, inner] = tips as [[number, number], [number, number], [number, number]]
  const scallop = (a: [number, number], b: [number, number], n: number): [number, number][] => {
    const out: [number, number][] = []
    for (let i = 1; i < n; i++) {
      const k = i / n
      const sag = 0.028 * fs * Math.sin(Math.PI * k)
      out.push([a[0] + (b[0] - a[0]) * k - sag, a[1] + (b[1] - a[1]) * k])
    }
    return out
  }
  // (points in order round the outline, z increasing across the front)
  const lz: [number, number] = outer[1] < inner[1] ? outer : inner
  const hz: [number, number] = outer[1] < inner[1] ? inner : outer
  const web: [number, number][] = [[foot[0] - 0.02 * fs, foot[2]], [lz[0] - 0.01, lz[1]], ...scallop(lz, mid, 6), [mid[0] + 0.004, mid[1]], ...scallop(mid, hz, 6), [hz[0] - 0.01, hz[1]]]
  const web2 = outlineSdf(web)
  const WR = 0.009
  const webPart: Part = {
    name: 'web',
    k: 0,
    bc: [foot[0] + 0.1 * fs, 0.015, z],
    br: 0.25 * fs,
    dist(x, y, zz) {
      const a = web2(x, zz) + WR
      const b = Math.abs(y - WEB_TH) - WEB_TH + WR
      return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - WR
    },
    info(_x, _y, _z, out) {
      out.t = 0
      out.a = 0
      out.r = 0
    },
  }
  pieces.push({ part: webPart, sub: LEG_SUB.web, k: 0.01 })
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
 * flank from the shoulder back (a swan's folded wing covers most of the flank and the back's sides), the tips lying
 * high on the stern's sides and meeting over the tail. */
const plateOf = (S: Shape) => ({
  c: bodyAt(S, -0.12, 0.32, 0.62 * S.Rw),
  r: [0.95 * S.L, 0.72 * S.Rd, 0.5 * S.Rw] as V3,
  // (rising toward the stern: a swan carries the back of its folded wings high)
  tilt: S.tilt - 0.12,
  tip: [bodyAt(S, -0.85, 0.62, 0.5 * S.Rw), bodyAt(S, -1.28, 0.8, 0.14 * S.Rw)] as [V3, V3],
  tipR: [0.3 * S.Rd, 0.12 * S.Rd] as [number, number],
})

/** The body's parts, in blend order (the bill comes last, see buildCisne); `wings`: with the folded wings' plates (the
 * field the folded wing pieces are cut from, see wingPieces) or without (the body under them). */
function bodyParts(S: Shape, wings: boolean): Part[] {
  const parts: Part[] = []
  // the boat: the long torso, a full round breast low in front, the stern tapering and rising to the short pointed tail
  parts.push(ellipsoid('torso', S.C, [S.L, S.Rd, S.Rw], 0, tilted(S.tilt)))
  parts.push(ellipsoid('chest', bodyAt(S, 0.5, -0.05), [0.52 * S.L, 0.97 * S.Rd, 0.96 * S.Rw], 0.14, tilted(S.tilt)))
  parts.push(tube('rear', [bodyAt(S, -0.3, 0.08), bodyAt(S, -0.92, 0.32), bodyAt(S, -1.18, 0.55)], [0.9 * S.Rd, 0.6 * S.Rd, 0.3 * S.Rd], 0.12))
  // the short pointed tail, cocked up off the stern and flattened
  const T = S.tail
  const t0 = bodyAt(S, -1.12, 0.55)
  const tc = bodyAt(S, -1.18 - T.len, 0.62 + T.len * T.lift * 2)
  parts.push(squashed(tube('tail', [t0, add(t0, sub(tc, t0), 0.6), tc], [0.3 * S.Rd, 0.2 * S.Rd, 0.09 * S.Rd], 0.06), tc, [0, 1, 0], 0.55))
  // the folded wings: a plate proud of each upper flank (a small blend, so its lower edge shows as a step), the
  // primaries' tips tapering back over the stern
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
  const neck = refined(S.neck, S.neckR, 4)
  parts.push(tube('neck', neck.pts, neck.radii, 0.12))
  parts.push(ellipsoid('head', S.head.c, S.head.r, 0.06, tilted(S.headTilt)))
  parts.push(ellipsoid('face', S.face.c, S.face.r, 0.05, tilted(S.face.tilt)))
  return parts
}

/** The whole field: the body's parts blended in order, the legs unioned with each other, then onto the body. */
function cisneField(parts: Part[], legs: Part[]): Field {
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
  /** the eye's centre (the left one) in the bill's frame, for the lore */
  eyeL: V3
  /** where the nail starts (u in the bill's frame) */
  nailU: number
  /** painting the wing pieces' paper (not the body's), and the palette's white primaries edge the folded wing there
   * (see CisnePalette) */
  piece: boolean
  primaries: boolean
}

/** the share of the white's cells that take the ivory (one region per tile, so a scatter of warmer tiles) */
const IVORY = 0.22

/**
 * Band layout, every marking laid on its part (so it fits every shape and pose). `jit` is ±half a tile per region cell
 * (band edges step); `h` a cell's own random draw (the ivory scatter).
 */
function regionOf(name: string, info: PartInfo, jit: number, h: number, p: V3, ctx: PaintCtx): Region {
  const { S } = ctx
  if (name === 'legL' || name === 'legR') {
    // bare black below the belly's line (a tile row edge under the belly), the body's white on the thigh inside it
    const cuff = Math.floor((S.C[1] - 0.86 * S.Rd) / TILE_H) * TILE_H
    if (info.a !== LEG_SUB.thigh || p[1] < cuff) return 'leg'
    return 'body'
  }
  if (name === 'head' || name === 'face' || name === 'bill') {
    const l = toL(ctx.F, p)
    // the bare bill a tile inside its root line (see the bill's ink), so no bare tile pokes out onto the face
    // (the nail's colour reaches a little under the bill's ink, so where the ink lifts off it is the nail's)
    if (name === 'bill' && l[0] > ctx.nailU - 0.03) return 'nail'
    if (name === 'bill' && l[0] > ctx.billRoot(l[1]) + 0.03) return 'bill'
    // the lore: from just behind the eye forward to the bill, under a line rising from over the eye to the bill's top
    // at its root, down to under the gape (both measured in the bill's frame, so it fits every head)
    const e = ctx.eyeL
    const top = e[1] + S.lore.top + 0.42 * Math.max(0, l[0] - e[0])
    if (l[0] > e[0] - S.lore.back + jit * 0.3 && l[1] < top + jit * 0.2 && l[1] > e[1] - 0.05 - 0.3 * Math.max(0, l[0] - e[0])) return 'lore'
    return h < IVORY * 0.5 ? 'ivory' : 'light'
  }
  if (name === 'neck') {
    // the neck's cream, its base (blended into the breast) the body's white; a scatter of ivory through both
    if (info.t < 0.1 + jit) return h < IVORY ? 'ivory' : 'body'
    return h < IVORY * 0.6 ? 'ivory' : 'light'
  }
  if (name === 'wingL' || name === 'wingR') {
    // on the plate's own axes: the blush over the forewing (its front top), the flight feathers' tips dark
    const W = plateOf(S)
    const q: V3 = [p[0] - W.c[0], p[1] - W.c[1], 0]
    const ax = tilted(W.tilt)
    const along = dot(q, ax[0]) / W.r[0]
    const up = dot(q, ax[1]) / W.r[1]
    // (the flight feathers on the wing pieces only: the body's cells by the plate show once the wing lifts)
    if (ctx.piece && along < -1.08 + jit * 2) return 'dark'
    // (pass 4, palette C) the primaries' edge: the plate's lower part from mid-wing back, widening to the tip
    if (ctx.piece && ctx.primaries && along < -0.3 + jit * 2 && up < -0.42 + 0.42 * Math.min(1, (-0.3 - along) / 0.7) + jit * 2) return 'dark'
    if (along > 0.25 + jit * 2 && up > -0.35 + jit * 2) return 'covert'
    return h < IVORY ? 'ivory' : 'body'
  }
  return h < IVORY ? 'ivory' : 'body'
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
  return REGIONS.indexOf(regionOf(part.name, cellInfo, jit, hash(i, j, k, 2), p, ctx))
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
/** the neck's bones: seven along the S, so its bends spread smoothly (the avestruz's crumpled on too few) */
export const NECK_BONES = 7
/** root · body (pivoting at the hips) · seven neck bones along the S · head · jaw · wings · tail · thigh, shank and foot
 * per leg */
export const BONES = [
  'root',
  'body',
  ...Array.from({ length: NECK_BONES }, (_, i) => `neck${i + 1}`),
  'head',
  'jaw',
  'wingL',
  'wingR',
  'tail',
  'thighL',
  'thighR',
  'shankL',
  'shankR',
  'footL',
  'footR',
] as const
export const BODY_BONE = 1
/** the first neck bone (the seven follow in order) */
export const NECK_BONE = 2
export const HEAD_BONE = NECK_BONE + NECK_BONES
export const JAW_BONE = HEAD_BONE + 1
const WING_L = JAW_BONE + 1
const WING_R = WING_L + 1
export const TAIL_BONE = WING_R + 1
const THIGH = TAIL_BONE + 1
const SHANK = THIGH + 2
const FOOT = SHANK + 2
/** (the thighs hang from the root, not the body, so the body's pitch never swings the feet: see applyPose) */
export const BONE_PARENT: number[] = [
  -1,
  0,
  ...Array.from({ length: NECK_BONES }, (_, i) => 1 + i),
  NECK_BONE + NECK_BONES - 1,
  HEAD_BONE,
  BODY_BONE,
  BODY_BONE,
  BODY_BONE,
  0,
  0,
  THIGH,
  THIGH + 1,
  SHANK,
  SHANK + 1,
]

/** The rig a pose needs: every bone's rest pivot, the legs' joints (side plane) and how far out they sit, the neck's
 * segments at rest (their angles from +x in the side plane, and lengths), the bill (its rest angle, frame, the gape's
 * corners and tip, for the weed), the wings' shoulder, the folded primaries' tip and the wrist (see wingPose), and the
 * dabble's neck that puts the bill's tip in the weed (see dabbleFit). */
export interface CisneRig {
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
  dabble: number
}

/** where the jaw hinges, in the bill's frame: just behind and a hair under the gape's corners (`back`), so the lower
 * mandible drops as a V from the corners */
const JAW_HINGE_L: [number, number] = [-0.02, -0.006]

function rigFrom(S: Shape, F: BeakFrame, back: number, tipU: number): CisneRig {
  const L = S.leg
  const W = plateOf(S)
  // the folded plate hinges along its top edge, at the shoulder's front: lifted, its lower edge swings out and up
  const wingPivot = (side: 1 | -1): V3 => {
    const p = bodyAt(S, -0.04 + 0.92 * 0.6, 0.22 + 0.74 * 0.55)
    return [p[0], p[1], W.c[2] * 0.7 * side]
  }
  const pivots: V3[] = [
    [0, 0, 0],
    [L.hip[0], L.hip[1], 0],
    ...S.neck.slice(0, NECK_BONES),
    S.neck[NECK_BONES]!,
    toW(F, back + JAW_HINGE_L[0], JAW_HINGE_L[1], 0),
    wingPivot(1),
    wingPivot(-1),
    bodyAt(S, -1.1, 0.34),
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
  const shoulder = bodyAt(S, 0.55, 0.5, 0.55 * S.Rw)
  const rig: CisneRig = {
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
    dabble: 0,
  }
  rig.dabble = dabbleFit(rig)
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

/** Bone weights (all 20) for a rest-pose point; `jawShare` is how much of the head's weight the jaw takes there, unless
 * the vertex's own share `jaw` is given (not NaN). The neck's share runs along the chain: the nearest point on the S
 * (its length along it) blends smoothly from bone to bone across each joint. */
function skinner(S: Shape, rig: CisneRig, parts: Part[], jawShare: (p: V3) => number) {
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
    w[WING_L] = e[3]! / sum
    w[WING_R] = e[4]! / sum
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
export const cisneInk = (v: CisneVariant): Ink => [
  { below: 0.012, color: paletteOf(v).colors.bill },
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
/** the nail's share of the bill's length (from the tip) */
const NAIL = 0.15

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
    // on the face's sides just behind the bill's root, over the gape, in the lore, turned a little forward so both
    // show past the bill from the front
    const { p, n } = hitSurface(f, S.eye.from, [S.eye.dir[0], S.eye.dir[1], S.eye.dir[2] * side])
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
  /** the nail: the bill's last NAIL of its length, where the ink lifts off (the paper under it is the nail's colour) */
  const nailU = tipU - NAIL * (tipU - back)
  const inkAt = (p: V3) => {
    const d = bill.dist(...p)
    if (d > 0.03) return 1
    const l = toL(F, p)
    // (only on the bill itself: its fillet into the face stays the face's paper; lifted off over the nail)
    const out = Math.max(billRoot(l[1]) - l[0], d - 0.004, l[0] - nailU)
    let ink = 0.012 + Math.min(0.05, Math.max(BILL_INK - 0.012, BILL_INK_SLOPE * out))
    if (ink > BILL_INK + 0.0005) return ink
    // (the ink rises evenly through the slit's edge, a radius each way, so the edge falls between the vertices)
    ink = Math.min(ink, 0.006 + 0.003 * nostrilE(l))
    return Math.max(0.0045, Math.min(BILL_INK, ink))
  }
  /** the gape's line (the `inkLine` for tileMaterial) along `line`: from a little in front of one corner round the tip
   * and back along the other side. (buildCisne draws it along the meshed cut rim itself, see rimLine.) */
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
      // (and gone over the nail: there it would be ringed by the bill's colour)
      const u = toL(F, q)[0]
      best = [off[0], off[1], off[2], LINE_W + 0.006 * fade + 0.1 * smooth(nailU - 0.012, nailU + 0.002, u)]
    }
    return best
  }
  const lineC = toW(F, (back + tipU) / 2, 0, 0)
  const lineR = (tipU - back) / 2 + 0.06
  /** the nostril's vertices (a cell round the slit) are pinned: a slit a few cells across, simplified, went jagged */
  const inOval = (p: V3) => bill.dist(...p) < 0.01 && nostrilE(toL(F, p)) < 1.4
  return { eyes, carve, inkAt, lineAtOf, jawShare, side, back, tipU, onBill, billRoot, inOval, nailU }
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
/** the share of sampled flaps kept, per bone (BONES order): a sparse fringe along the folded wings' edges over the back
 * and on the tail only; none on the body's smooth boat, the neck (it bends a lot), the head, the legs */
const FLAP_KEEP = BONES.map((_, i) => (i === WING_L || i === WING_R ? 0.24 : i === TAIL_BONE ? 0.4 : 0))
/** regions that may carry flaps (never the face, the neck, the lore, the bill or the legs) */
const FLAP_REGIONS: Region[] = ['body', 'ivory', 'covert', 'dark']

/**
 * The flaps over `geo` (the body, or the left folded wing plate: `wing`), each on its bone: the body's by their skin
 * (only where one bone holds ≥ 95%), the plate's all on the left wing's bone (and mirrored onto the right's).
 * `hidden(p)`: under something (the body under the plates, the plate's inside), no flap.
 */
function bodyFlaps(S: Shape, geo: THREE.BufferGeometry, tiles: Tiles, pal: CisnePalette, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, hidden: (p: V3) => boolean, wing: boolean, out: Flap[][]) {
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

/**
 * The black swan's curly coverts: small paper cards rooted on the folded plate's upper half (the left; mirrored
 * onto the right), pointing back along the wing and curled up at their tips, ruffled by a jitter in their lift and
 * heading; most in the coverts' own colour, the rest in the palette's tissue tones. They ride the wing bones, so they go
 * with the plate when it lifts (and hide with it when the open wing swaps in).
 */
function curlCards(S: Shape, plate: THREE.BufferGeometry, body: Field, pal: CisnePalette, out: Flap[][]) {
  const rand = seeded(41)
  const W = plateOf(S)
  const ax = tilted(W.tilt)
  const mirror = (a: V3): V3 => [a[0], a[1], -a[2]]
  for (const { p, n } of sampleSurface(plate, CURL_DENSITY, rand)) {
    const r1 = rand()
    const r2 = rand()
    const r3 = rand()
    // the outer face only (not the plate's cut inside), its upper half, from the forewing back over the stern
    if (body(...p) < 0.003 || n[1] < 0.05) continue
    const q: V3 = [p[0] - W.c[0], p[1] - W.c[1], 0]
    const along = dot(q, ax[0]) / W.r[0]
    const up = dot(q, ax[1]) / W.r[1]
    if (along > 0.55 || along < -1.05 || up < -0.15) continue
    const dir = norm([-1, 0.15 + 0.3 * (r1 - 0.5), 0.5 * n[2] + 0.4 * (r2 - 0.5)])
    // (the tissue tones only toward the stern, where the curls are longest)
    const color = r3 < 0.72 || along > 0.1 ? pal.curls[0]! : pal.curls[1 + Math.floor(rand() * (pal.curls.length - 1))]!
    const f: Flap = { p: add(p, n, -0.002), n, dir, lift: 0.15 + 0.3 * r1, color, scale: 0.85 + 0.35 * r2 }
    out[WING_L]!.push(f)
    out[WING_R]!.push({ ...f, p: mirror(f.p), n: mirror(f.n), dir: mirror(f.dir) })
  }
}
/** curl cards per unit² of the plate's surface (only its outer upper half keeps them) */
const CURL_DENSITY = 200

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
/** how many region cells under the body's lattice the open wing's paper starts (its midsurface 4 cells above that) */
const OPEN_DROP = 20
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
/**
 * The busk: the folded plate lifts off the flank (`lift`, rad) up to `swap` of the arch, then gives way to the open wing
 * raised over the back as a sail: its span rising back from the shoulder at `rise` (rad over the horizontal) and leaning
 * out (`out`), its upper face turned out and tipped up (`face`), shrunk to `scale` (a half-folded wing), its hand
 * curving back down over the stern (`hand`, rad in the wing's plane) and drooping (`droop`).
 */
const ARCH = { lift: 0.5, swap: 0.12, rise: 0.72, out: 0.3, face: 0.45, scale: 0.68, hand: 0.1, droop: 0.05 }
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
 * The open wing's colours at a point of the open frame (z ≥ 0, scale `k`): above, the body colour at the root, the
 * blush along the arm's leading edge (the coverts), the body colour behind it, then the flight feathers on the hand
 * (the 'dark' region, off-white in the mute swan's palette); under, the body colour over the arm and the flight
 * feathers on the hand.
 */
function openRegion(x: number, y: number, z: number, openY: number, k: number): Region {
  const wrist = WRIST * k
  if (y < openY) return z < wrist ? 'body' : 'dark'
  if (z < 0.14 * k) return 'body'
  if (z < wrist + 0.06 * k) {
    const le = lerpTable(OPEN.le, z / k) * k
    return le - x < 0.16 * k ? 'covert' : 'body'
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

export interface CisneWings {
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
function wingPieces(S: Shape, withWings: Field, body: Field, shadeField: Field, parts: Part[], b: { min: V3; max: V3 }, ctx: PaintCtx, simplify: boolean): { wings: CisneWings; plate: THREE.BufferGeometry } {
  const k = S.wing
  const plateField: Field = (x, y, z) => {
    const a = withWings(x, y, z)
    const c = body(x, y, z)
    return Math.max(a, -c - SHELL_IN, a - c + SHELL_EPS, -z)
  }
  const plates = parts.filter((q) => q.name === 'wingL')
  const lo: V3 = [Infinity, Infinity, -MESH_H]
  const hi: V3 = [-Infinity, -Infinity, 0.5]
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
  // (on a lattice plane well under the ground, so its cells never meet the body's: the feet stand where the open wing's
  // root would lie at y = 0)
  const dj = OPEN_DROP
  const openY = b.min[1] - (dj - 4) * VOX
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
  const min: V3 = [b.min[0], b.min[1] - dj * VOX, b.min[2] - dk * VOX]
  const dims: V3 = [Math.ceil((Math.max(0.5, hi[0]) - min[0]) / VOX) + 1, Math.ceil((hi[1] - min[1]) / VOX) + 1, Math.ceil((zMax - min[2]) / VOX) + 1]
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const allPlates = parts.filter(isWing)
  const plateLow = b.min[1] - 0.001
  for (let kk = 0; kk < nk; kk++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (kk + 0.5) * VOX]
        let r = -1
        if (p[1] > plateLow) {
          // (the plates' cells as the body painted them, the same cell and jitter)
          if (allPlates.some((q) => dist3(...p, q.bc) < q.br + 0.08)) r = cellRegion(parts, p, i, j - dj, kk - dk, ctx)
        } else if (Math.abs(p[1] - openY) < 0.06) r = REGIONS.indexOf(openRegion(p[0], p[1], Math.abs(p[2]), openY, k))
        if (r >= 0) data[i + ni * (j + nj * kk)] = r
      }
  return { wings: { geo, tiles: { data, min, dims }, openY }, plate }
}

// ── assemble ──────────────────────────────────────────────────────────────
export interface Cisne {
  /** the whole body, skinned to BONES; it carries `ink`, `inkLine` and `shade` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  /** silhouette flaps per bone (the folded plates' on the wing bones) */
  flaps: Flap[][]
  /** the curly coverts' cards per bone (shape C; empty for the others) */
  curls: Flap[][]
  rig: CisneRig
  /** the wing pieces (their own paper: `wings.tiles`) */
  wings: CisneWings
  /** the bill's tip (rest pose), for the weed */
  billTip: V3
}

/** the meshing box: from the tail to the bill's tip, the ground to over the head, out past the feet */
function bounds(S: Shape, F: BeakFrame): { min: V3; max: V3 } {
  let top = S.head.c[1] + Math.max(...S.head.r) + 0.06
  S.neck.forEach((p, i) => (top = Math.max(top, p[1] + S.neckR[i]! + 0.04)))
  const tip = toW(F, S.bill.len, 0, 0)
  const tail = bodyAt(S, -1.25 - S.tail.len * 1.5, 0)
  return { min: [tail[0] - 0.06, -0.03, -0.47], max: [Math.max(tip[0], S.C[0] + S.L + 0.1) + 0.05, top, 0.47] }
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

/** `variant`: the colours (BA, BB, BC) the one shape wears; `simplify`: null keeps the mesher's full grid. */
export function buildCisne(variant: CisneVariant, eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Cisne {
  const S = SHAPE
  const pal = paletteOf(variant)
  const F = beakFrame(S)
  const bill = billPart(S, F)
  // the field with the folded plates (the standing bird's surface) and without them (the body under them)
  const partsW = [...bodyParts(S, true), bill]
  const parts = [...bodyParts(S, false), bill]
  const legs = [legPart(S, 1), legPart(S, -1)]
  const plainW = cisneField(partsW, legs)
  const plain = cisneField(parts, legs)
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
  const b = bounds(S, F)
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
  const ctx: PaintCtx = { S, F, billRoot: fc.billRoot, eyeL: toL(F, fc.eyes[0]!.p), nailU: fc.nailU, piece: false, primaries: pal.primaries ?? false }
  const tiles = paint(allW, b.min, dims, ctx, (p) => under(p) > UNDER)
  const { wings, plate } = wingPieces(S, plainW, plain, fW, allW, b, { ...ctx, piece: true }, simplify !== null)
  // the flaps are scattered over the full meshes, so they sit the same with or without simplification
  const flaps: Flap[][] = BONES.map(() => [])
  bodyFlaps(S, body, tiles, pal, flapSettings, weights, (p) => under(p) > 0.004, false, flaps)
  bodyFlaps(S, plate, wings.tiles, pal, flapSettings, weights, (p) => plain(...p) < 0.002, true, flaps)
  const curls: Flap[][] = BONES.map(() => [])
  curlCards(S, plate, plain, pal, curls)
  const simple = simplify ? simplifyMesh(body, { ...simplify, weights: { ...simplify.weights, jaw: JAW_WEIGHT } }, lock) : body
  simple.deleteAttribute('jaw')
  return { body: simple, tiles, eyes: fc.eyes, flaps, curls, rig, wings, billTip: toW(F, fc.tipU, 0, 0) }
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

export interface CisnePose {
  /** the body's lift (model units), roll (rad, + = leans onto its left), turn about y (rad, + = toward its left) and
   * pitch (rad, + = breast up) */
  bob: number
  roll: number
  yaw: number
  pitch: number
  /** the breath (1 = at rest; puffed up in the busk) */
  breath: number
  /** the neck: each of its seven segments' absolute angle (rad from +x in the side plane, the ground's frame: the body's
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
  /** each wing [left, right]: folded, lifted off the flank (rad); both folded wings raised and arched over the back (the
   * busk, 0 … 1); opened out to the side (0 folded … 1 open) and, open, its stroke (rad, + = up), its hand flexed at
   * the wrist (rad, + = up); both swept (rad, + = the tips forward). See wingPose. */
  wing: [number, number]
  arch: number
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

const STAND: [Foot, Foot] = [
  { dx: 0.02, dy: 0, dz: 0, curl: 0 },
  { dx: -0.02, dy: 0, dz: 0, curl: 0 },
]

/** Standing: square on its feet, the neck in its resting S, the bill as built. */
export const restPose = (R: CisneRig): CisnePose => ({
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
  arch: 0,
  spread: [0, 0],
  flap: [0, 0],
  hand: [0, 0],
  sweep: 0,
  tail: 0,
  wag: 0,
  feet: STAND,
})

/** How much of each motion (1 = as designed, 0 = still) and the rate (× the clip's). */
export interface CisneAmount {
  legs: number
  head: number
  wings: number
  tail: number
  bob: number
  rate: number
}

export const CISNE_AMOUNT: CisneAmount = { legs: 1, head: 1, wings: 1, tail: 1, bob: 1, rate: 1 }

/** The neck's shapes, as turns of each segment (base → head) from the resting S, so they suit every shape's neck:
 * stretched up tall (alert, walking, flapping), drawn back into the shoulders with the head bowed (the busk), curled
 * down onto the breast (preening) and curled tighter (the idle's neck curls). The turns grow gently from joint to joint,
 * so the bend spreads along the whole neck. */
const NECK = {
  extend: [0.35, 0.25, 0.05, -0.1, -0.1, 0.05, 0.15],
  busk: [0.5, 0.5, 0.38, 0.15, -0.15, -0.45, -0.65],
  preen: [0.15, 0.4, 0.5, 0.45, 0.15, -0.55, -1.15],
  curl: [-0.15, 0.1, 0.3, 0.35, 0.15, -0.25, -0.5],
}
/** the dabble's neck: each segment's absolute angle, a long arc forward and down to the weed */
const DIP = [0.45, 0.1, -0.35, -0.75, -1.1, -1.35, -1.45]
/** a neck turned from the rest by `off` × k */
const turned = (R: CisneRig, off: number[], k: number) => R.neckA.map((a, i) => a + off[i]! * k)
/** a neck part way from one shape to another */
const toward = (a: number[], b: number[], k: number) => a.map((x, i) => x + (b[i]! - x) * k)
const lerp = (a: number, b: number, k: number) => a + (b - a) * k

/** the dabbling bill's angle (rad: steeply down, a little forward) and the body's tip forward over its feet */
const DABBLE_BILL = -1.2
const DABBLE_PITCH = -0.1
/** the weed's height the bill's tip reaches into */
export const WEED_Y = 0.07

/** Where a rest-pose point riding the head goes (x, y in the side plane, yaw and roll ignored) for a body pitch and
 * bob and the neck's and bill's absolute angles: forward kinematics down the chain. */
export function headPoint(R: CisneRig, pitch: number, bob: number, neck: number[], bill: number, rest: V3): [number, number] {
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

/** the bill's tip (rest pose) */
export const billTipOf = (R: CisneRig): V3 => add(R.bill.o, R.bill.u, R.bill.tipU)

/** How far toward DIP the neck bends (0 … 1, bisected by forward kinematics) so the bill's tip, angled down, reaches
 * the weed with the body tipped DABBLE_PITCH. */
function dabbleFit(R: CisneRig): number {
  const tip = billTipOf(R)
  const y = (k: number) => headPoint(R, DABBLE_PITCH, 0, toward(R.neckA, DIP, k), DABBLE_BILL, tip)[1]
  if (y(1) > WEED_Y) return 1
  let lo = 0
  let hi = 1
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2
    if (y(m) > WEED_Y) lo = m
    else hi = m
  }
  return (lo + hi) / 2
}

/** one full stride (s: a step with each foot), the step's length, how high a foot lifts, how far it swings out, how far
 * its toes droop as it lifts, the share of the stride a foot is planted; the waddle's roll and turn (rad) */
const STRIDE = { t: 1.1, len: 0.24, lift: 0.1, out: 0.04, curl: 0.5, stance: 0.56 }
const WADDLE = { roll: 0.075, yaw: 0.05 }

/** A foot through one stride (u 0 … 1): planted and sliding back under the body, then lifted, swung out and forward
 * with its webbed toes drooping, and set down flat (the pato's). */
function strideFoot(u: number, a: number): Foot {
  if (u < STRIDE.stance) return { dx: a * STRIDE.len * (0.5 - u / STRIDE.stance), dy: 0, dz: 0, curl: 0 }
  const v = (u - STRIDE.stance) / (1 - STRIDE.stance)
  const s = Math.sin(Math.PI * v)
  return {
    dx: a * STRIDE.len * (-0.5 + v * v * (3 - 2 * v)),
    dy: a * STRIDE.lift * s ** 0.8,
    dz: a * STRIDE.out * s,
    curl: -a * STRIDE.curl * Math.sin(Math.PI * Math.min(1, v * 1.35)) ** 1.5,
  }
}

/**
 * The waddle, on the spot: heavy, deliberate steps of the short legs under the middle, the planted foot sliding back
 * while the other lifts, swings out and forward and sets down flat; the big body rolls over the planted foot and turns
 * with it; the neck carried a little taller, swaying the head forward and back with each step while it stays level;
 * the tail wags.
 */
export function walkPose(t: number, headYaw: number, a: CisneAmount, R: CisneRig): CisnePose {
  const u = ((((t * a.rate) / STRIDE.t) % 1) + 1) % 1
  // the left foot's stance is centred on u = stance / 2, the right's half a stride later
  const ph = 2 * Math.PI * (u - STRIDE.stance / 2)
  const thrust = Math.sin(4 * Math.PI * u - 0.6)
  const neck = turned(R, NECK.extend, 0.4 * a.head).map((x, i) => x + a.head * 0.05 * thrust * (i < 3 ? 1 : -0.6))
  return {
    ...restPose(R),
    bob: -a.bob * (0.006 + 0.012 * (0.5 + 0.5 * Math.cos(4 * Math.PI * (u - 0.03)))),
    roll: a.bob * WADDLE.roll * Math.cos(ph),
    yaw: a.bob * WADDLE.yaw * Math.sin(ph),
    pitch: a.bob * 0.012 * Math.sin(4 * Math.PI * u),
    neck,
    bill: R.billA + 0.04 * a.head,
    headYaw: headYaw - a.head * 0.5 * WADDLE.yaw * Math.sin(ph),
    // the head stays about level while the body rolls under it
    tilt: -a.bob * 0.6 * WADDLE.roll * Math.cos(ph),
    wing: [a.wings * 0.02 * (1 + Math.sin(4 * Math.PI * u)), a.wings * 0.02 * (1 + Math.sin(4 * Math.PI * u + 1))],
    tail: a.tail * 0.05 * Math.sin(4 * Math.PI * u - 1),
    wag: a.tail * 0.18 * Math.sin(ph - 0.9),
    feet: [strideFoot(u, a.legs), strideFoot((u + 0.5) % 1, a.legs)],
  }
}

/** one glide (s), and the paddle: one stroke of a foot (s), the power stroke's share of it, its reach (dx: forward,
 * back), the feet's float off the ground and the recovery's lift */
export const SWIM = 6.4
const PADDLE = { t: 1.6, power: 0.45, fwd: 0.1, back: -0.2, float: 0.13, lift: 0.05 }

/** A foot through one paddle (u 0 … 1): the power stroke pushes back with the web spread flat; the recovery draws it
 * forward again with the toes folded (− curl), a little higher. */
function paddleFoot(u: number, a: number): Foot {
  if (u < PADDLE.power) {
    const k = u / PADDLE.power
    return { dx: a * lerp(PADDLE.fwd, PADDLE.back, k * k * (3 - 2 * k)), dy: PADDLE.float, dz: a * 0.02 * Math.sin(Math.PI * k), curl: 0.1 * a }
  }
  const k = (u - PADDLE.power) / (1 - PADDLE.power)
  return { dx: a * lerp(PADDLE.back, PADDLE.fwd, k * k * (3 - 2 * k)), dy: PADDLE.float + a * PADDLE.lift * Math.sin(Math.PI * k), dz: 0, curl: -a * 0.55 * Math.sin(Math.PI * Math.min(1, k * 1.2)) }
}

/**
 * The glide (there's no water in the stage: it glides on the spot as if afloat): the body settled a little lower and
 * carried level, bobbing gently on a slow swell and surging forward a hair with each foot's power stroke; the feet
 * paddling in turn beneath it, off the ground; the neck in a proud S, swaying slowly, the head turning to look about;
 * the wings a touch raised (the swan's half-busk while swimming), the tail flicking.
 */
export function swimPose(t: number, headYaw: number, a: CisneAmount, R: CisneRig): CisnePose {
  const u = (((t * a.rate) % SWIM) + SWIM) % SWIM
  const p = (((t * a.rate) / PADDLE.t) % 1 + 1) % 1
  const swell = Math.sin((2 * Math.PI * u) / SWIM)
  const surge = Math.sin(2 * Math.PI * 2 * p)
  const sway = Math.sin((2 * Math.PI * u) / SWIM + 0.8)
  const neck = turned(R, NECK.curl, a.head * (0.25 + 0.2 * sway)).map((x, i) => x + a.head * 0.03 * surge * (i < 3 ? -1 : 1))
  return {
    ...restPose(R),
    bob: a.bob * (-0.05 + 0.014 * swell),
    pitch: a.bob * (0.015 * swell + 0.01 * surge),
    roll: a.bob * 0.02 * Math.sin((4 * Math.PI * u) / SWIM),
    neck,
    neckYaw: a.head * 0.18 * sway,
    bill: R.billA - 0.06 * a.head * sway,
    headYaw: headYaw + a.head * 0.25 * Math.sin((2 * Math.PI * u) / SWIM - 0.6),
    tilt: a.head * 0.06 * sway,
    arch: a.wings * 0.06,
    tail: a.tail * (0.06 + 0.03 * surge),
    wag: a.tail * 0.12 * Math.sin((2 * Math.PI * 3 * u) / SWIM),
    feet: [paddleFoot(p, a.legs), paddleFoot((p + 0.5) % 1, a.legs)],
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
 * Standing about: looks round; curls the neck down to preen its breast (–2.9 s), nibbling at the feathers with the bill
 * a little open (–5.0 s), and back up (–5.8 s); the neck curls tighter and uncurls twice, slowly (–9 s); a wing ruffle
 * (both plates lift and settle, the body shaking) near the end. The eyes blink (the stage).
 */
export function idlePose(t: number, headYaw: number, a: CisneAmount, R: CisneRig): CisnePose {
  const u = (((t * a.rate) % IDLE) + IDLE) % IDLE
  const look = LOOKS[Math.floor(t / LOOK_HOLD) % LOOKS.length]!
  const breath = Math.sin((2 * Math.PI * t) / 3.4)
  const preen = keyed(
    [
      [2.0, 0],
      [2.9, 1],
      [5.0, 1],
      [5.8, 0],
    ],
    u,
  )
  const curl = smooth(5.9, 6.6, u) * (1 - smooth(8.6, 9.2, u)) * (0.6 + 0.4 * Math.sin(2 * Math.PI * ((u - 5.9) / 1.6) - Math.PI / 2))
  const nibble = smooth(3.0, 3.2, u) * (1 - smooth(4.8, 5.0, u))
  const shuffle = smooth(9.4, 9.6, u) * (1 - smooth(10.1, 10.5, u))
  const shiver = shuffle * Math.sin(2 * Math.PI * 9 * u)
  const neck = turned(R, NECK.curl, a.head * curl).map((x, i) => x + a.head * preen * NECK.preen[i]!)
  const busy = Math.max(preen, curl)
  return {
    ...restPose(R),
    bob: a.bob * (0.003 * breath - 0.02 * preen + 0.006 * shuffle),
    breath: 1 + a.bob * (0.012 * breath + 0.02 * shuffle),
    pitch: a.bob * (-0.04 * preen + 0.01 * breath + 0.03 * shuffle),
    roll: a.bob * 0.03 * shiver,
    neck,
    neckYaw: a.head * 0.5 * preen,
    bill: R.billA + a.head * (look[1] * (1 - busy) - 0.75 * preen - 0.25 * curl + 0.12 * nibble * Math.sin(2 * Math.PI * 5 * u)),
    headYaw: headYaw * (1 - busy) + a.head * (look[0] * (1 - busy) + 0.35 * preen),
    tilt: a.head * (look[2] * (1 - busy) + 0.25 * preen),
    jaw: a.head * 0.16 * nibble * (0.5 + 0.5 * Math.sin(2 * Math.PI * 4 * u)),
    wing: [a.wings * (0.15 * shuffle + 0.05 * shiver + 0.06 * nibble), a.wings * (0.15 * shuffle + 0.05 * shiver)],
    tail: a.tail * (0.03 * breath + 0.08 * shuffle),
    wag: a.tail * 0.14 * shiver,
  }
}

/** one dabble (s) */
export const EAT = 6.2

/**
 * Eating: it dips the long neck forward and down in one smooth arc to the paper weed (–1.0 s), the body tipping a little
 * over its feet; dabbles in it, the bill opening wide and snapping shut in quick bites while the head shakes a little
 * side to side and tugs (–4.0 s); lifts the head halfway, chewing with the bill parted (–5.0 s), and rises back to its S.
 */
export function eatPose(t: number, headYaw: number, a: CisneAmount, R: CisneRig): CisnePose {
  const u = (((t * a.rate) % EAT) + EAT) % EAT
  const dip = keyed(
    [
      [0, 0],
      [1.0, 1],
      [4.0, 1],
      [4.4, 0.55],
      [5.0, 0.55],
      [5.8, 0],
    ],
    u,
  )
  const dabbling = smooth(1.0, 1.15, u) * (1 - smooth(3.85, 4.0, u))
  const chewing = smooth(4.3, 4.45, u) * (1 - smooth(4.95, 5.2, u))
  // the bites: open wide fast, hold a moment, snap shut (one each 0.42 s)
  const b = ((u - 1.05) / 0.42) % 1
  const bite = b < 0.35 ? smooth(0, 0.35, b) : b < 0.55 ? 1 : 1 - smooth(0.55, 0.75, b)
  const jaw = dabbling * (0.12 + 0.36 * bite) + chewing * (0.06 + 0.07 * Math.abs(Math.sin(2 * Math.PI * 2.5 * u)))
  const neck = toward(R.neckA, DIP, R.dabble * dip * a.head)
  const tug = dabbling * Math.sin(2 * Math.PI * 1.2 * u)
  return {
    ...restPose(R),
    pitch: a.bob * DABBLE_PITCH * dip,
    bob: -a.bob * 0.01 * dip,
    neck: neck.map((x, i) => x + a.head * 0.03 * tug * (i > 3 ? 1 : 0)),
    bill: lerp(R.billA, DABBLE_BILL, a.head * Math.min(1, dip / 0.55) * (dip > 0.55 || u < 2 ? 1 : 1)) + 0.04 * a.head * dabbling * bite,
    headYaw: headYaw * (1 - dip) + a.head * 0.1 * tug,
    jaw: a.head * jaw,
    wing: [a.wings * 0.03 * dip, a.wings * 0.03 * dip],
    tail: a.tail * (0.1 * dip + 0.03 * tug),
    wag: a.tail * 0.12 * tug,
  }
}

/** one wing-flapping display (s) */
export const FLAP = 5.4
/** the beats: the stroke's top and bottom (rad), the downstroke's share of a beat, one beat (s), how many, from when */
const BEAT = { top: 1.15, bottom: -0.55, down: 0.42, period: 0.6, n: 4, from: 0.85 }

/**
 * Flapping (the swan's stretch on the bank): it rears up, the breast lifting and the neck stretching up tall (–0.5 s),
 * the wings lift off the flanks, swing out and open to the top of the stroke (–0.85 s), beat four deep strokes (each
 * downstroke lifting the body and the feet a little, the hand lagging) (–3.25 s), fold back onto the flanks (–3.75 s),
 * a shake of the feathers as the neck settles back (–4.3 s).
 */
export function flapPose(t: number, headYaw: number, a: CisneAmount, R: CisneRig): CisnePose {
  const u = (((t * a.rate) % FLAP) + FLAP) % FLAP
  const rise = keyed(
    [
      [0, 0],
      [0.5, 1],
      [3.5, 1],
      [4.3, 0],
    ],
    u,
  )
  const open = keyed(
    [
      [0.3, 0],
      [0.85, 1],
      [3.25, 1],
      [3.75, 0],
    ],
    u,
  )
  const end = BEAT.from + BEAT.n * BEAT.period
  let stroke = BEAT.top * smooth(0.3, 0.8, u) * (1 - smooth(end, 3.7, u))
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
      hand = -0.5 * s
      sweep = -0.1 * s
    }
  }
  const shake = smooth(3.65, 3.75, u) * (1 - smooth(4.05, 4.25, u)) * Math.sin(2 * Math.PI * 11 * u)
  const w = a.wings
  const lift = a.bob * 0.04 * push
  const foot: Foot = { dx: 0, dy: lift, dz: 0, curl: -a.legs * 0.3 * push }
  return {
    ...restPose(R),
    bob: a.bob * 0.03 * rise + lift,
    pitch: a.bob * (0.22 * rise - 0.04 * push),
    roll: a.bob * 0.03 * shake,
    breath: 1 + a.bob * 0.03 * rise,
    neck: turned(R, NECK.extend, a.head * rise),
    bill: R.billA + a.head * (0.25 * rise + 0.05 * push),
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

/** one busking display (s) */
export const BUSK = 6.4

/**
 * Busking, the mute swan's threat display: it puffs up, raises both folded wings and arches them over its back like
 * sails, draws the neck back into the shoulders with the head bowed, bill down (–1.2 s); surges forward in a few slow
 * pushes, the arch pulsing with each (–4.6 s); then lowers the wings, smooths down and lifts the head (–6 s).
 */
export function buskPose(t: number, headYaw: number, a: CisneAmount, R: CisneRig): CisnePose {
  const u = (((t * a.rate) % BUSK) + BUSK) % BUSK
  const up = keyed(
    [
      [0, 0],
      [1.2, 1],
      [4.6, 1],
      [6.0, 0],
    ],
    u,
  )
  const pulse = smooth(1.2, 1.5, u) * (1 - smooth(4.3, 4.6, u)) * (0.5 - 0.5 * Math.cos((2 * Math.PI * (u - 1.2)) / 1.1))
  return {
    ...restPose(R),
    bob: a.bob * (0.02 * up - 0.01 * pulse),
    pitch: a.bob * (0.05 * up - 0.03 * pulse),
    breath: 1 + a.bob * (0.06 * up + 0.015 * pulse),
    neck: turned(R, NECK.busk, a.head * (up - 0.15 * pulse)),
    bill: R.billA + a.head * (-0.45 * up + 0.08 * pulse),
    headYaw: headYaw * (1 - up),
    jaw: 0,
    arch: a.wings * (up - 0.12 * pulse),
    tail: a.tail * (0.25 * up + 0.05 * pulse),
    wag: a.tail * 0.08 * pulse * Math.sin(2 * Math.PI * 3 * u),
    feet: [
      { dx: 0.02 + a.legs * 0.05 * pulse, dy: 0, dz: 0, curl: 0 },
      { dx: -0.02 - a.legs * 0.05 * pulse, dy: 0, dz: 0, curl: 0 },
    ],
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
const FOLD_Q = new WeakMap<CisneRig, THREE.Quaternion>()
const foldTurn = (R: CisneRig) => {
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

/** the busk's turn of the open wing (the left), per rig: its span rising back from the shoulder over the back, leaning
 * out, its upper face out and tipped up (see ARCH) */
const BUSK_Q = new WeakMap<CisneRig, THREE.Quaternion>()
const buskTurn = (R: CisneRig) => {
  let q = BUSK_Q.get(R)
  if (!q) {
    const span = norm([-Math.cos(ARCH.rise), Math.sin(ARCH.rise), ARCH.out])
    const up = norm(tangent([0, ARCH.face, 1], span))
    const le = cross(up, span)
    q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...le), new THREE.Vector3(...up), new THREE.Vector3(...span)))
    BUSK_Q.set(R, q)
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
export function wingPose(bones: THREE.Bone[], open: [THREE.Bone, THREE.Bone], hand: [THREE.Bone, THREE.Bone], pose: CisnePose, R: CisneRig) {
  const bp = R.pivots[BODY_BONE]!
  const S0 = R.shoulder
  for (const side of [0, 1] as const) {
    const s = pose.spread[side]
    const m = side ? -1 : 1
    const shown = s >= WING_SWAP
    const fold = bones[BONES.indexOf(side ? 'wingR' : 'wingL')]!
    const busk = !shown && pose.arch >= ARCH.swap
    // − about x swings the left plate's lower edge out; the right mirrors
    fold.rotation.set(-m * (pose.wing[side] + FOLD_LIFT * Math.min(s, WING_SWAP) + (ARCH.lift / ARCH.swap) * Math.min(pose.arch, ARCH.swap)), 0, 0)
    fold.scale.setScalar(shown || busk ? HIDDEN : 1)
    const ob = open[side]
    const hb = hand[side]
    if (busk) {
      // the sail: from the folded turn up into the busk's, growing from the folded span to the half-folded wing
      const e = smooth(ARCH.swap, 1, pose.arch)
      _q.copy(foldTurn(R)).slerp(buskTurn(R), e)
      ob.position.set(S0[0] - bp[0], S0[1] - bp[1], m * (S0[2] + OPEN_OUT * (1 - e)))
      ob.quaternion.set(m * _q.x, m * _q.y, _q.z, _q.w)
      const k = ARCH.scale
      ob.scale.set(lerp(0.9, k, e), lerp(0.9, k, e), lerp(0.5, k, e))
      _t.setFromAxisAngle(Y_AXIS, ARCH.hand * e)
      _q.setFromAxisAngle(X_AXIS, -ARCH.droop * e)
      _t.multiply(_q)
      hb.position.set(0, 0, m * R.wrist)
      hb.quaternion.set(m * _t.x, m * _t.y, _t.z, _t.w)
      continue
    }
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
export function applyPose(bones: THREE.Bone[], pose: CisnePose, R: CisneRig) {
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
