// PROTOTYPE — el bobo, the piñata blue-footed booby (Sula nebouxii, the piquero / bobo de patas azules of the Gulf of
// California and Isla Isabel), the clown of the garden's shore: built procedurally once, standing, then posed by bones.
// Built from a copy of the garza (../garza/garza.ts): its bill meshed whole and split along the gape, the mouth's inside
// as its own dark geometry, the folded wings cut from the body's field as rigid pieces that swap for an open wing, the
// five-bone neck posed by each segment's absolute angle, the legs by two-bone IK.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a torpedo body tilted breast-up, a thick neck holding the
//             head back over the breast, a cone-shaped dagger bill running straight from the forehead (no hook), a
//             pointed tail lying under the crossed wing tips, short legs and BIG webbed feet (three front toes joined by
//             a thin sculpted web, turned out). Eye sockets are carved in; the bill is meshed whole and cut along its
//             gape (splitBeak), the mouth's inside its own dark geometry merged in.
//   wings   — rigid pieces meshed on their own (the garza's): folded, each the plate on the flank exactly as the body's
//             field shaped it; opening, it gives way to a long narrow open wing drawn in the wing's own frame and split
//             at the wrist.
//   shape   — the real booby ('Piquero', the user's pick): an upright torpedo, a thick S-neck, a long dagger bill, long
//             wings crossing over a pointed tail, big blue feet.
//   variants — the three kept colourings of that one shape (the user's picks), the `variant` build argument
//             (?variant=): AA the real booby's (a white head flecked brown by tile, a brown back with pale scalloped
//             feather edges, white belly, nape and rump patches, a dark tail, a blue-grey bill and face skin, turquoise
//             feet), AB pastel (oatmeal and cocoa, a cream belly, baby-blue feet), AC an alebrije (violet-black,
//             turquoise wing bars, marigold dots, blue feet). Every marking is laid on its part (the plate's axes, the
//             body's frame, the neck's own axis, the head's eye and bill frame).
//             Bobo space: +x forward (bill), +y up (the ground is y = 0), +z the bobo's left.
//   skin    — 18 bones: root, body, five neck bones (smooth weights along the chain), head, jaw, the two folded wings,
//             tail, a thigh, shank and foot per leg.
import * as THREE from 'three'
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, hitSurface, smin, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'

/** Paper tile size — the fox's paper (the bobo is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size: finer than the garza's (the bobo is less than half its height: the bill's tip and the webs stay
 * 2–3 cells through). */
const MESH_H = 0.009
/** The body's simplification: about half a mesher cell, the normals weighed 3, the ink weighed 3; only the gape's cut
 * rim and the mouth's inside are pinned (see buildBobo). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0045, weights: { normal: 3, ink: 3, shade: 2 } }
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
/** distance from p to the segment ab */
const segDist = (p: V3, a: V3, b: V3) => {
  const ab = sub(b, a)
  const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
  return dist3(...p, add(a, ab, k))
}

// ── paint regions and palettes ──────────────────────────────────────────────
export const REGIONS = ['body', 'covert', 'light', 'head', 'fleck', 'nape', 'tail', 'skin', 'bill', 'foot', 'dot'] as const
export type Region = (typeof REGIONS)[number]
/** no paper on the bill and the bare face skin round the eye (the bill's colour, nostril and gape and the mouth are
 * ink: boboInk); the feet are bare skin too but papered (the avestruz's rule: bare legs in plain colour read as smooth) */
export const BARE_REGIONS: Region[] = ['bill', 'skin']

/** The kept variants (the user's picks): shape A, the real booby, in each of the three colourings. */
export const VARIANTS = ['AA', 'AB', 'AC'] as const
export type BoboVariant = (typeof VARIANTS)[number]

/** A palette: the paper's colour per region, and which markings it lays on the parts: flecks on the head and neck
 * (the share of tile cells, streaks two cells tall), pale scalloped feather edges on the back and wings, turquoise bars
 * across the wings, dots on the back and wings, a white nape patch and a white rump patch. */
export interface BoboColours {
  colors: Record<Region, Rgb>
  fleck: number
  scallops: boolean
  bars: boolean
  dots: boolean
  nape: boolean
  rump: boolean
  /** the eye's iris */
  iris: string
  /** the page's sky behind it */
  sky: string
}

export const PALETTES: Record<BoboVariant, BoboColours> = {
  // AA 'Patas azules': the real booby's — a white head and neck streaked with brown flecks, a brown back and wings with
  // pale scalloped edges, white belly and nape and rump patches, a dark brown tail, a blue-grey bill and face skin,
  // turquoise feet
  AA: {
    colors: {
      body: [0x6e, 0x4c, 0x34],
      covert: [0xd8, 0xc6, 0xaa],
      light: [0xf7, 0xf4, 0xec],
      head: [0xf1, 0xea, 0xdc],
      fleck: [0x86, 0x64, 0x48],
      nape: [0xfd, 0xfb, 0xf6],
      tail: [0x3c, 0x2a, 0x1f],
      skin: [0x4e, 0x63, 0x86],
      bill: [0x76, 0x8c, 0xa6],
      foot: [0x2e, 0xb8, 0xd8],
      dot: [0xd8, 0xc6, 0xaa],
    },
    fleck: 0.17,
    scallops: true,
    bars: false,
    dots: false,
    nape: true,
    rump: true,
    iris: '#f2e7a2',
    sky: '#cfe4f2',
  },
  // AB 'Pastel': oatmeal and cocoa — an oatmeal head with a few cocoa flecks, a cocoa back with cream scallops, a cream
  // belly, baby-blue bill, skin and feet
  AB: {
    colors: {
      body: [0x9a, 0x6c, 0x55],
      covert: [0xf1, 0xe2, 0xc8],
      light: [0xfc, 0xf3, 0xe2],
      head: [0xe9, 0xd9, 0xbe],
      fleck: [0xa8, 0x7c, 0x62],
      nape: [0xff, 0xf8, 0xea],
      tail: [0x7a, 0x52, 0x40],
      skin: [0x9c, 0xb8, 0xd6],
      bill: [0xa8, 0xc2, 0xdc],
      foot: [0x8c, 0xcd, 0xf0],
      dot: [0xf1, 0xe2, 0xc8],
    },
    fleck: 0.08,
    scallops: true,
    bars: false,
    dots: false,
    nape: true,
    rump: true,
    iris: '#f6efc4',
    sky: '#d6e8f3',
  },
  // AC 'Alebrije': violet-black with a deep violet underside, turquoise bars across the wings, marigold dots on the back
  // and wings, a marigold nape patch, a lilac bill and face skin, cobalt-blue feet
  AC: {
    colors: {
      body: [0x34, 0x22, 0x52],
      covert: [0x2a, 0xb8, 0xb0],
      light: [0x5a, 0x3a, 0x86],
      head: [0x3e, 0x29, 0x62],
      fleck: [0x3e, 0x29, 0x62],
      nape: [0xf4, 0xa8, 0x1c],
      tail: [0x1f, 0x15, 0x34],
      skin: [0x8a, 0x78, 0xb4],
      bill: [0xbf, 0xb6, 0xd8],
      foot: [0x2f, 0x7e, 0xe6],
      dot: [0xf4, 0xa8, 0x1c],
    },
    fleck: 0,
    scallops: false,
    bars: true,
    dots: true,
    nape: true,
    rump: false,
    iris: '#f6c94a',
    sky: '#d2e6f2',
  },
}

export const boboPaper = (variant: BoboVariant): Paper => ({ colors: REGIONS.map((r) => PALETTES[variant].colors[r]), tileW: TILE_W, tileH: TILE_H, vox: VOX })

/**
 * The bill in its own frame (BeakFrame): `o` inside the face at the gape's height, `pitch` (rad, − = tip down), `len`
 * from o to the tip; along it (0 … 1 of len) its half-width `w`, its top `top` and its underside `bot` (v, over and
 * under the gape plane, on the middle line); its tip rounded in plan by `tipR`. In section a lens (the garza's): each
 * mandible ends in a thin edge at the gape. `nostril`: how far out (× the half-width) the nostril sits on the top.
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

/** The open wing (at wing scale 1), along its span z from the root (inside the body) to the tip: the leading edge x and
 * the trailing edge (the feathers' tips notched finely: pitch, depth; the primaries' from `from`); the half-thickness at
 * the root and the tip, the rims' rounding; where the hand is hinged (z: the wing is cut there). */
interface OpenWing {
  z: [number, number]
  le: [number, number][]
  te: [number, number][]
  sec: { pitch: number; depth: number }
  prim: { pitch: number; depth: number; from: number }
  th: [number, number]
  rim: number
  wrist: number
  /** its twist about the span as it opens (rad, the leading edge up, so its face shows head-on; less for a hand swept
   * far back, whose tip the twist would otherwise drop under the feet) */
  twist: number
}

/** The tail: a flat plate from `root` (inside the rear) back along `angle` (rad below the horizontal, pointing back),
 * its planform a closed outline in (u along it, z across), its half-thickness at the root and the tip. */
interface Tail {
  root: V3
  angle: number
  outline: [number, number][]
  th: [number, number]
}

// ── shape ───────────────────────────────────────────────────────────────────
interface Shape {
  /** the body: its centre, its axis's tilt (rad, breast up), its half-length along the axis, half-depth and half-width
   * (the breast, the tapering rear and the tail are laid out in the body's own frame from these, see bodyParts) */
  C: V3
  tilt: number
  L: number
  Rd: number
  Rw: number
  /** the chest's fullness (× the body's radii) and the rear's taper: the rear tube's points (body frame: half-lengths
   * along, half-depths up) and radii (× Rd) */
  chest: number
  rear: { at: [number, number][]; r: number[] }
  /** the neck: 6 points from inside the breast to the back of the head (5 segments, a bone each), and its radii */
  neck: V3[]
  neckR: number[]
  /** the skull, and the face tapering into the bill's root */
  head: { c: V3; r: V3 }
  face: { c: V3; r: V3 }
  bill: Bill
  /** the eyes: cast from the head's centre + `from` along `dir` (the left one; z mirrored for the right) */
  eye: { from: V3; dir: V3 }
  /** the bare face skin round the eye: how far (from the line between the eye and the bill's root) it reaches */
  skinR: number
  /** the legs: hip (inside the belly) → hock (the ankle, the joint that bends back) → ankle (the foot's joint, just over
   * the toes); z out from the middle; the tibia's radii, the tarsus's, the toes' radius, the middle toe's length, the
   * feet turned out (rad), and the web: its half-thickness and how far out between the toes it reaches (0 … 1) */
  leg: { hip: [number, number]; hock: [number, number]; ankle: [number, number]; z: number; tibiaR: [number, number, number, number]; tarsusR: [number, number]; toeR: number; toe: number; turn: number; web: { h: number; reach: number } }
  /** where the thigh's feathers end (y): below it the leg is bare */
  cuff: number
  /** the folded wing: the plate on each flank (the left: centre, radii, tilt about z) and its primaries' tips (two
   * points and radii) reaching back over the tail */
  plate: { c: V3; r: V3; tilt: number; tipA: V3; tipB: V3; tipR: [number, number] }
  /** the open wing */
  open: OpenWing
  tail: Tail
}

/** The shape — Piquero, the real blue-footed booby (side-standing.jpg, crown → sole 1.0): an upright torpedo, the breast held up
 * (~28°), a thick neck holding the head back over the breast, a bill 0.3 long running straight from the forehead, the
 * wings' line ~20° down to tips crossing over a pointed dark tail (body + tail ≈ 1.4 long), short legs, feet ≈ 0.24
 * long under the front half of the body. */
const SHAPE: Shape = {
  C: [0, 0.44, 0],
  tilt: 0.5,
  L: 0.29,
  Rd: 0.165,
  Rw: 0.14,
  chest: 1,
  rear: {
    at: [
      [-0.35, 0],
      [-1.0, 0.1],
      [-1.3, 0.2],
    ],
    r: [0.82, 0.5, 0.25],
  },
  neck: [
    [0.06, 0.55, 0],
    [0.12, 0.63, 0],
    [0.145, 0.71, 0],
    [0.13, 0.78, 0],
    [0.105, 0.835, 0],
    [0.09, 0.875, 0],
  ],
  neckR: [0.12, 0.1, 0.088, 0.082, 0.08, 0.078],
  head: { c: [0.1, 0.91, 0], r: [0.1, 0.085, 0.078] },
  face: { c: [0.165, 0.9, 0], r: [0.07, 0.062, 0.058] },
  bill: {
    o: [0.19, 0.895, 0],
    pitch: -0.13,
    len: 0.28,
    w: [
      [0, 0.04],
      [0.3, 0.031],
      [0.7, 0.018],
      [1, 0.01],
    ],
    top: [
      [0, 0.046],
      [0.4, 0.031],
      [1, 0.012],
    ],
    bot: [
      [0, -0.038],
      [0.5, -0.024],
      [1, -0.009],
    ],
    tipR: 0.014,
    round: 0.003,
    dome: 0.016,
    domeLow: 0.014,
    p: 2,
    nostril: 0.6,
  },
  eye: { from: [0.05, 0.012, 0], dir: [0.5, 0.16, 0.85] },
  skinR: 0.026,
  leg: {
    hip: [0.04, 0.34],
    hock: [0.01, 0.18],
    ankle: [0.0, 0.045],
    z: 0.074,
    tibiaR: [0.062, 0.046, 0.032, 0.03],
    tarsusR: [0.029, 0.027],
    toeR: 0.019,
    toe: 0.23,
    turn: 0.3,
    web: { h: 0.012, reach: 0.95 },
  },
  cuff: 0.21,
  plate: { c: [-0.06, 0.462, 0.088], r: [0.3, 0.14, 0.07], tilt: 0.3, tipA: [-0.32, 0.372, 0.08], tipB: [-0.58, 0.3, 0.012], tipR: [0.045, 0.014] },
  open: {
    z: [-0.05, 1.0],
    le: [
      [-0.05, 0.06],
      [0.3, 0.09],
      [0.5, 0.1],
      [0.7, 0.06],
      [0.88, -0.02],
      [1.0, -0.12],
    ],
    te: [
      [-0.05, -0.17],
      [0.3, -0.19],
      [0.5, -0.17],
      [0.7, -0.15],
      [0.88, -0.13],
      [1.0, -0.13],
    ],
    sec: { pitch: 0.035, depth: 0.007 },
    prim: { pitch: 0.045, depth: 0.018, from: 0.62 },
    th: [0.012, 0.0075],
    rim: 0.005,
    wrist: 0.46,
    twist: 1.0,
  },
  tail: {
    root: [-0.29, 0.3, 0],
    angle: 0.12,
    outline: [
      [-0.02, -0.07],
      [0.15, -0.078],
      [0.42, -0.045],
      [0.62, 0],
      [0.42, 0.045],
      [0.15, 0.078],
      [-0.02, 0.07],
    ],
    th: [0.022, 0.012],
  },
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
 * The bill: a cone in its frame. In plan its half-width follows `w`, the tip rounded by `tipR`; in profile its top
 * follows `top` and its underside `bot`; in section a lens (see Bill): each mandible's side curves down to a thin edge at
 * the gape. info: t along it.
 */
function billPart(S: Shape, F: BeakFrame): BillPart {
  const B = S.bill
  const L = B.len
  const back = -0.06
  const cu = L - B.tipR
  /** the planform's signed distance (− inside) at (u, z), shrunk by `round` (the inflation gives it back) */
  const plan = (u: number, zz: number) => {
    const t = Math.min(1, Math.max(0, u / L))
    // (narrowing behind the face, so its root never pokes out of the cheeks)
    const w = lerpTable(B.w, t) * (1 - 0.45 * smooth(0.03, back, u)) - B.round
    const az = Math.abs(zz)
    let dp: number
    if (u <= cu) dp = az - w
    else {
      const r = Math.min(B.tipR, w)
      const dz = Math.max(az - (w - r), 0)
      dp = Math.hypot(u - cu, dz) - r
    }
    return Math.max(dp, back - u)
  }
  const top = (u: number, _zz: number, dIn: number) => {
    const t = Math.min(1, Math.max(0, u / L))
    return (lerpTable(B.top, t) - B.round) * domeOf(dIn / B.dome, B.p)
  }
  const dist = (x: number, y: number, z: number) => {
    const [u, v, zz] = toL(F, [x, y, z])
    const t = Math.min(1, Math.max(0, u / L))
    const dp = plan(u, zz)
    const dIn = -dp
    // the top and the underside as heights over the gape plane, each a distance by its slope (the underside never
    // above the gape plane)
    const hT = lerpTable(B.top, t) - B.round
    const hB = Math.max(0.0005, -lerpTable(B.bot, t) - B.round)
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
    k: 0.025,
    bc: mul(add(tip, root), 0.5),
    br: (L - back) / 2 + 0.1,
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
/** the toes: [direction angle (rad, 0 = forward, + = outward), length (× the middle toe's)]: three toes fanned forward,
 * joined by the web, and a short hind toe turned in */
const TOES: [number, number][] = [
  [-0.5, 0.86],
  [0, 1],
  [0.5, 0.88],
]
const HIND_TOE: [number, number] = [-2.3, 0.3]
/** the legs are joined to each other with only a hair of blend (the fox's), then that union onto the body */
const LEG_UNION_K = 0.008
const LEG_K = 0.045

/** The signed distance (− inside) to a closed outline, (x, z) points. The segments are binned by z: the inside test
 * reads only the bin at z, the nearest segment the bins outward from it until they lie further than the best found. */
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

/** a flat slab of half-thickness `h` (along y about `y0`) cut to a planform `d2` (signed, in its plane), its rims rounded
 * by `rim` */
const slab = (d2: number, dy: number, h: number, rim: number) => {
  const b = Math.abs(dy) - h + rim
  const a = d2 + rim
  return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - rim
}

/**
 * One leg (side +1 = left) as a single part: the tibia from the hip (inside the belly) down to the hock, the short
 * tarsus to the foot, three toes fanned forward and turned out, joined by a thin web whose edge scallops in between the
 * toes' tips (the toes stand a little proud of it as ridges), and a short hind toe. The soles are cut flat on y = 0.
 */
function legPart(S: Shape, side: 1 | -1): Part {
  const L = S.leg
  const z = L.z * side
  const hip: V3 = [L.hip[0], L.hip[1], z * 0.9]
  const hock: V3 = [L.hock[0], L.hock[1], z]
  const ankle: V3 = [L.ankle[0], L.ankle[1], z]
  const tib = (k: number) => add(hip, sub(hock, hip), k)
  const pieces: { part: Part; sub: number; k: number }[] = [
    { part: tube('thigh', [hip, tib(0.3), tib(0.7), hock], L.tibiaR, 0), sub: LEG_SUB.thigh, k: 0 },
    { part: tube('shank', [add(hock, [0.003, -0.01, 0]), ankle], L.tarsusR, 0), sub: LEG_SUB.shank, k: 0.02 },
  ]
  const foot: V3 = [ankle[0] - 0.012, L.toeR, z]
  const tips: [number, number][] = []
  for (const [a0, len0] of [...TOES, HIND_TOE]) {
    const a = a0 + L.turn
    const len = len0 * L.toe
    const d: V3 = [Math.cos(a), 0, Math.sin(a) * side]
    const tip: V3 = [foot[0] + d[0] * len, L.toeR * 0.85, z + d[2] * len]
    if (a0 !== HIND_TOE[0]) tips.push([tip[0], tip[2]])
    pieces.push({ part: tube('toe', [foot, add(foot, sub(tip, foot), 0.55), tip], [L.toeR * 1.1, L.toeR, L.toeR * 0.8], 0), sub: LEG_SUB.toe, k: 0.01 })
  }
  // the web: from just behind the foot's joint out to the toes' tips, its edge scalloped in between them; lying on the
  // ground under the toes
  const heel = (s: number): [number, number] => [foot[0] - 0.022, z + s * side * L.toeR * 1.4]
  const outline: [number, number][] = [heel(-1)]
  // (the tips in TOES order: from the inner toe to the outer one, on either side)
  tips.forEach((t, i) => {
    outline.push(t)
    const next = tips[i + 1]
    if (next) {
      const mid: [number, number] = [(t[0] + next[0]) / 2, (t[1] + next[1]) / 2]
      outline.push([foot[0] + (mid[0] - foot[0]) * L.web.reach, foot[2] + (mid[1] - foot[2]) * L.web.reach])
    }
  })
  outline.push(heel(1))
  const web2 = outlineSdf(outline)
  const webY = L.web.h + 0.001
  const webPart: Part = {
    name: 'web',
    k: 0,
    ...sphereOf([foot[0] - 0.05, 0, foot[2] - L.toe - 0.03], [foot[0] + L.toe + 0.03, 0.04, foot[2] + L.toe + 0.03]),
    dist: (x, y, zz) => slab(web2(x, zz) + 0.004, y - webY, L.web.h, 0.005),
    info(_x, _y, _z, out) {
      out.t = 1
      out.a = 0
      out.r = 0
    },
  }
  pieces.push({ part: webPart, sub: LEG_SUB.toe, k: 0.012 })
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
      return -smin(-d, y, 0.003)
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

/** The tail: a flat plate on its planform, thinning toward its end, in its own frame (u back along `angle`, z across,
 * v square to both, up). info: t along it. */
function tailPart(S: Shape): Part {
  const T = S.tail
  const back: V3 = [-Math.cos(T.angle), -Math.sin(T.angle), 0]
  const up: V3 = [-Math.sin(T.angle), Math.cos(T.angle), 0]
  const d2 = outlineSdf(T.outline)
  let uMax = 0
  let zMax = 0
  for (const [u, z] of T.outline) {
    uMax = Math.max(uMax, u)
    zMax = Math.max(zMax, Math.abs(z))
  }
  const local = (x: number, y: number) => {
    const q: V3 = [x - T.root[0], y - T.root[1], 0]
    return [dot(q, back), dot(q, up)] as const
  }
  const dist = (x: number, y: number, z: number) => {
    const [u, v] = local(x, y)
    const h = T.th[0] + (T.th[1] - T.th[0]) * Math.min(1, Math.max(0, u / uMax))
    // (far off the plate, its height alone)
    const b = Math.abs(v) - h
    if (b > 0.03) return b
    return slab(d2(u, z), v, h, Math.min(0.006, h * 0.6))
  }
  const tip = add(T.root, back, uMax)
  return {
    name: 'tail',
    k: 0.035,
    ...sphereOf([Math.min(T.root[0], tip[0]) - 0.03, Math.min(T.root[1], tip[1]) - 0.05, -zMax - 0.02], [Math.max(T.root[0], tip[0]) + 0.03, Math.max(T.root[1], tip[1]) + 0.05, zMax + 0.02]),
    dist,
    info(x, y, _z, out) {
      const [u] = local(x, y)
      out.t = u / uMax
      out.a = 0
      out.r = 0
    },
  }
}

/** The folded wing's plate and its primaries' tips (the left; z mirrored). */
const plateOf = (S: Shape) => S.plate

/** The body's parts, in blend order (the bill comes last, see buildBobo); `wings`: with the folded wings' plates (the
 * field the folded wing pieces are cut from, see wingPieces) or without (the body under them). */
function bodyParts(S: Shape, wings: boolean): Part[] {
  const parts: Part[] = []
  // the torpedo: the torso, a full breast in front, the rear tapering back into the tail
  parts.push(ellipsoid('torso', S.C, [S.L, S.Rd, S.Rw], 0, tilted(S.tilt)))
  parts.push(ellipsoid('chest', bodyAt(S, 0.45, 0.1), [0.55 * S.L * S.chest, 0.95 * S.Rd * S.chest, 0.97 * S.Rw * S.chest], 0.1, tilted(S.tilt)))
  parts.push(
    tube(
      'rear',
      S.rear.at.map(([a, b]) => bodyAt(S, a, b)),
      S.rear.r.map((r) => r * S.Rd),
      0.08,
    ),
  )
  parts.push(tailPart(S))
  // the folded wings: a plate proud of each upper flank (a small blend, so its lower edge shows as a step), the
  // primaries' tips tapering back over the tail
  const W = plateOf(S)
  for (const side of wings ? [1, -1] : []) {
    const name = side === 1 ? 'wingL' : 'wingR'
    const c: V3 = [W.c[0], W.c[1], W.c[2] * side]
    parts.push(ellipsoid(name, c, W.r, 0.03, tilted(W.tilt)))
    const tipA: V3 = [W.tipA[0], W.tipA[1], W.tipA[2] * side]
    const tipB: V3 = [W.tipB[0], W.tipB[1], W.tipB[2] * side]
    // (flattened across: the primaries lie on the rump, not round it)
    const t = tube(name, [tipA, tipB], W.tipR, 0)
    parts.push({ ...flattenZ(t, (tipA[2] + tipB[2]) / 2, 0.6), k: 0.025 })
  }
  parts.push(tube('neck', S.neck, S.neckR, 0.09))
  parts.push(ellipsoid('head', S.head.c, S.head.r, 0.06))
  parts.push(ellipsoid('face', S.face.c, S.face.r, 0.045))
  return parts
}

/** a part squashed across (z, about z0) by `f` (< 1 flatter); distances scaled back a little so it stays a field */
function flattenZ(p: Part, z0: number, f: number): Part {
  return {
    ...p,
    dist: (x, y, z) => p.dist(x, y, z0 + (z - z0) / f) * f,
    info: (x, y, z, out) => p.info(x, y, z0 + (z - z0) / f, out),
  }
}

/** The whole field: the body's parts blended in order, the legs unioned with each other, then onto the body. */
function boboField(parts: Part[], legs: Part[]): Field {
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

// ── paint ───────────────────────────────────────────────────────────────────
const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

interface PaintCtx {
  S: Shape
  P: BoboColours
  F: BeakFrame
  /** where the bill's bare colour starts, in its frame (u at height v) */
  billRoot: (v: number) => number
  /** the eye's centre (the left one) and where the gape leaves the face (u, in the bill's frame) */
  eye: V3
  back: number
}

/** The scallops: feathers on a staggered grid in a surface's own (along, up) coordinates (m), each with a pale U-shaped
 * margin at its rear end (along −); a feather is about 3 × 3 tiles so the margin steps cleanly. */
const FEATHER = { w: 0.14, h: 0.09 }
function scallop(a: number, b: number): boolean {
  const row = Math.floor(b / FEATHER.h)
  const off = (((row % 2) + 2) % 2) * 0.5
  const fa = a / FEATHER.w + off
  const u = fa - Math.floor(fa)
  const v = b / FEATHER.h - row
  return u < 0.3 - 0.34 * (2 * v - 1) ** 2
}
/** The dots: one per cell of a jittered grid (most cells), radius ≥ 0.05 (2 × 2 tiles or more), in a surface's own
 * (along, up) coordinates. */
const DOT = { w: 0.17, h: 0.13, r: 0.05 }
function dotAt(a: number, b: number, seed: number): boolean {
  const ci = Math.floor(a / DOT.w)
  const cj = Math.floor(b / DOT.h)
  for (let di = -1; di <= 1; di++)
    for (let dj = -1; dj <= 1; dj++) {
      const i = ci + di
      const j = cj + dj
      if (hash(i, j, seed, 5) > 0.72) continue
      const cx = (i + 0.5 + (hash(i, j, seed, 6) - 0.5) * 0.4) * DOT.w
      const cy = (j + 0.5 + (hash(i, j, seed, 7) - 0.5) * 0.4) * DOT.h
      if (Math.hypot(a - cx, b - cy) < DOT.r) return true
    }
  return false
}

/** the plate's own coordinates at p (the left; z folded): along its axis and up it (m), and along as a fraction of its
 * half-length (− toward the tips) */
function plateCoords(S: Shape, p: V3): { a: number; b: number; al: number } {
  const W = plateOf(S)
  const ax = tilted(W.tilt)
  const q: V3 = [p[0] - W.c[0], p[1] - W.c[1], 0]
  const a = dot(q, ax[0])
  return { a, b: dot(q, ax[1]), al: a / W.r[0] }
}

/** the back's and wings' pattern at a surface point (`a`, `b`: its own coordinates in m) over the base region */
function pattern(P: BoboColours, a: number, b: number, seed: number, base: Region): Region {
  if (P.dots && dotAt(a, b, seed)) return 'dot'
  if (P.scallops && scallop(a, b)) return 'covert'
  return base
}

/** the head's and neck's streaked paper: the base colour with flecks by tile cell, each streak two cells tall */
const flecked = (P: BoboColours, i: number, j: number, k: number): Region => (hash(i, Math.floor(j / 2), k, 3) < P.fleck ? 'fleck' : 'head')

/**
 * Band layout, every marking laid on its part (so it fits every shape and pose). `jit` is ±half a tile per region cell
 * (band edges step).
 */
function regionOf(name: string, info: PartInfo, jit: number, p: V3, ctx: PaintCtx, cell: [number, number, number]): Region {
  const { S, P } = ctx
  if (name === 'legL' || name === 'legR') {
    // the feathered thigh over the cuff (the belly's), the bare blue leg and foot under it, papered
    if (info.a !== LEG_SUB.thigh || p[1] < S.cuff) return 'foot'
    return 'light'
  }
  if (name === 'bill') {
    const l = toL(ctx.F, p)
    // the bare bill a tile inside its root line (see the bill's ink), so no bare tile pokes out onto the face
    if (l[0] > ctx.billRoot(l[1]) + 0.025) return 'bill'
  }
  if (name === 'head' || name === 'face' || name === 'bill') {
    // the bare face skin: round the eye and forward to the bill's root along the gape
    const e: V3 = [ctx.eye[0], ctx.eye[1], Math.abs(ctx.eye[2])]
    const q: V3 = [p[0], p[1], Math.abs(p[2])]
    const root = toW(ctx.F, ctx.back + 0.015, 0.004, 0)
    const rootSide: V3 = [root[0], root[1], Math.min(e[2], lerpTable(S.bill.w, 0) * 0.9)]
    if (segDist(q, e, rootSide) < S.skinR + jit * 0.25) return 'skin'
    return flecked(P, ...cell)
  }
  if (name === 'neck') {
    const a = Math.abs(info.a)
    // the white front runs up from the breast; a pale patch at the nape's base (P.nape); the rest the head's streaks
    if (info.t < 0.42 + jit && a < 1.55) return 'light'
    if (P.nape && info.t < 0.4 + jit && info.t > 0.06 && a > 2.2) return 'nape'
    if (info.t < 0.1) return 'body'
    return flecked(P, ...cell)
  }
  if (name === 'wingL' || name === 'wingR') {
    // on the plate's own axes: the primaries' tips dark; the alebrije's bars across the wing; the scallops and dots
    const { a, b, al } = plateCoords(S, p)
    if (al < -0.95 + jit * 2) return 'tail'
    if (P.bars && ((al > 0.12 + jit && al < 0.4 + jit) || (al > -0.5 + jit && al < -0.25 + jit))) return 'covert'
    // (the scallops on the coverts, the wing's front half; the flight feathers behind them plain)
    if (al < -0.2 + jit) return P.dots && dotAt(a, b, 11) ? 'dot' : 'body'
    return pattern(P, a, b, 11, 'body')
  }
  if (name === 'tail') return 'tail'
  // the torso: light below the folded wings and over the whole breast, the back the body colour (patterned); a pale
  // rump patch over the tail's root (P.rump)
  const { d, n } = axes(S)
  const q = sub(p, S.C)
  const along = dot(q, d)
  const up = dot(q, n)
  if (up < 0.25 * S.Rd + jit * 0.5 || along > 0.45 * S.L + jit) return 'light'
  if (P.rump && along < -0.85 * S.L + jit) return 'nape'
  return pattern(P, along, up + Math.abs(p[2]), 13, 'body')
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
  return REGIONS.indexOf(regionOf(part.name, cellInfo, jit, p, ctx, [i, j, k]))
}

const isWing = (q: Part) => q.name === 'wingL' || q.name === 'wingR'

/** The body's paper: every cell from its nearest part, except under the folded wings (`under`), where the flank's own
 * colour runs on (it shows when a wing lifts or opens). */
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
/** root · body (pivoting at the hips) · five neck bones · head · jaw · wings · tail · thigh, shank and foot per leg */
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
 * dip's body pitch and neck that put the bill on the fish (see strikeFit). */
export interface BoboRig {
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
  twist: number
  strikePitch: number
  strikeMix: number
}

/** where the jaw hinges, in the bill's frame: just behind and a hair under the gape's corners (`back`), so the lower
 * mandible drops as a V from the corners */
const JAW_HINGE_L: [number, number] = [-0.015, -0.005]

function rigFrom(S: Shape, F: BeakFrame, back: number, tipU: number): BoboRig {
  const L = S.leg
  const W = plateOf(S)
  // the wing's shoulder: the plate's front top
  const ax = tilted(W.tilt)
  const sh = add(add([W.c[0], W.c[1], 0], ax[0], 0.62 * W.r[0]), ax[1], 0.32 * W.r[1])
  const wingPivot = (side: 1 | -1): V3 => [sh[0], sh[1], W.c[2] * side]
  const pivots: V3[] = [
    [0, 0, 0],
    [L.hip[0], L.hip[1], 0],
    ...S.neck.slice(0, 5),
    S.neck[5]!,
    toW(F, back + JAW_HINGE_L[0], JAW_HINGE_L[1], 0),
    wingPivot(1),
    wingPivot(-1),
    S.tail.root,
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
  const shoulder: V3 = [sh[0], sh[1], 0.75 * W.c[2]]
  const rig: BoboRig = {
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
    foldTip: W.tipB,
    wrist: S.open.wrist,
    twist: S.open.twist,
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
const SKIN_TAU = 0.025
/** the neck's weights blend from one bone to the next over this much of its length either side of each joint */
const NECK_BLEND = 0.035

/** Bone weights (all 18) for a rest-pose point; `jawShare` is how much of the head's weight the jaw takes there, unless
 * the vertex's own share `jaw` is given (not NaN). The neck's share runs along the chain. */
function skinner(S: Shape, rig: BoboRig, parts: Part[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const cum = [0]
  for (const l of rig.neckLen) cum.push(cum[cum.length - 1]! + l)
  /** the length along the neck of its nearest point to p */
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
      const shank = smooth(rig.hock[1] + 0.025, rig.hock[1] - 0.015, p[1])
      const foot = smooth(rig.ankle[1] + 0.01, rig.ankle[1] - 0.01, p[1])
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
export const boboInk = (variant: BoboVariant): Ink => [
  { below: 0.012, color: PALETTES[variant].colors.bill },
  { below: 0.006, color: [0x26, 0x24, 0x2c] },
  { below: 0.0, color: [0x5c, 0x26, 0x34] },
  { below: -0.008, color: [0x24, 0x10, 0x16] },
  { below: -0.02, color: [0x9c, 0x56, 0x62] },
]
/** the bill's colour never drops into the nostril's band */
const BILL_INK = 0.009
/** the closed gape's line: the amount added to the distance from it, so the dark band is a hairline (under 0.006) */
const LINE_W = 0.0042
/** the nostril: a short slit along the bill near its root (radii along the bill, and across) */
const NOSTRIL: [number, number] = [0.018, 0.005]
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
  for (let u = back; u < 2 * S.bill.len; u += 0.003) {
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
    // on the face's sides at the bill's root, turned forward (the booby stares down its bill) so both show from the front
    const { p, n } = hitSurface(f, add(S.head.c, S.eye.from), [S.eye.dir[0], S.eye.dir[1], S.eye.dir[2] * side])
    return { p: add(p, n, -EYE_SINK * sc), n, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * sc), r: 0.078 * sc }))
  const { side, back, tipU: tipField } = billOutline(S, f, F)
  // the gape is cut to the tip
  const cutEnd = tipField + 0.01
  const tipU = Math.min(tipField, cutEnd)
  const billMid = toW(F, S.bill.len * 0.5, 0, 0)
  /** on the bill itself (where the mesh is cut along the gape) */
  const onBill = (l: V3, d: number) => l[0] >= back && l[0] < cutEnd && d < 0.008
  /** how much of the head's weight at p the jaw takes: all of it under the gape on the bill (a clean step, the mesh is
   * cut there), a ramp round it on the bill's own fillet, none behind the hinge or past the cut's end */
  const jawShare = (p: V3) => {
    if (dist3(...p, billMid) > S.bill.len * 0.75 + 0.08) return 0
    const l = toL(F, p)
    const d = bill.dist(...p)
    const below = onBill(l, d) ? (l[1] < 0 ? 1 : 0) : smooth(0.005, -0.012, l[1])
    return below * smooth(back + JAW_HINGE_L[0] + 0.003, back + 0.01, l[0]) * smooth(0.014, 0.005, d) * smooth(cutEnd + 0.002, cutEnd - 0.008, l[0])
  }
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      let d = base(x, y, z)
      for (const s of sockets) if (dist3(x, y, z, s.c) < s.r + 0.03) d = -smin(-d, dist3(x, y, z, s.c) - s.r, 0.016)
      return d
    }
  /** where the bare bill starts (u) at height v: the face skin reaches a little further forward over the top */
  const billRoot = (v: number) => back + 0.02 + 0.35 * Math.max(0, v)
  /** the nostril: a short slit on the upper mandible's side near its root */
  const L = S.bill.len
  const nostrilU = back + 0.2 * (L - back)
  const nostrilZ = lerpTable(S.bill.w, nostrilU / L) * S.bill.nostril
  const nostrilV = bill.topAt(nostrilU, nostrilZ)
  const nostrilE = (l: V3) => Math.hypot((l[0] - nostrilU) / NOSTRIL[0], Math.hypot(l[1] - nostrilV, Math.abs(l[2]) - nostrilZ) / NOSTRIL[1]) - 1
  const inkAt = (p: V3) => {
    const d = bill.dist(...p)
    const l = toL(F, p)
    if (d > 0.03) return 1
    // (only on the bill itself: its fillet into the face stays the face's paper)
    const out = Math.max(billRoot(l[1]) - l[0], d - 0.004)
    let ink = 0.012 + Math.min(0.05, Math.max(BILL_INK - 0.012, BILL_INK_SLOPE * out))
    if (ink > BILL_INK + 0.0005) return ink
    ink = Math.min(ink, 0.006 + 0.003 * nostrilE(l))
    return Math.max(0.0045, Math.min(BILL_INK, ink))
  }
  const lineC = toW(F, (back + tipU) / 2, 0, 0)
  const lineR = (tipU - back) / 2 + 0.05
  /** the gape's line (the `inkLine` for tileMaterial) along `line` */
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
      const fade = smooth(back + 0.025, back + 0.01, toL(F, q)[0])
      best = [off[0], off[1], off[2], LINE_W + 0.006 * fade]
    }
    return best
  }
  /** the nostril's vertices (a cell round the slit) are pinned */
  const inOval = (p: V3) => bill.dist(...p) < 0.008 && nostrilE(toL(F, p)) < 1.4
  return { eyes, carve, inkAt, lineAtOf, jawShare, side, back, tipU, cutEnd, onBill, billRoot, inOval }
}

/** The meshed gape's rim in plan (its upper copies): per 3 mm of u from `back`, the rim's half-width, and where its tip
 * is. The mouth's sheets are laid out on it. */
function rimSide(geo: THREE.BufferGeometry, cut: Int8Array, F: BeakFrame, back: number): { side: [number, number][]; tipU: number } {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const bins: [number, number][] = []
  let tipU = back
  for (let i = 0; i < cut.length; i++) {
    if (cut[i] !== 1) continue
    const l = toL(F, [pos.getX(i), pos.getY(i), pos.getZ(i)])
    if (l[0] < back) continue
    tipU = Math.max(tipU, l[0])
    const b = Math.floor((l[0] - back) / 0.003)
    const had = bins[b]
    if (!had || Math.abs(l[2]) > had[1]) bins[b] = [l[0], Math.abs(l[2])]
  }
  return { side: bins.filter((x): x is [number, number] => !!x), tipU }
}

/** The meshed gape's rim as a polyline (its upper copies, `cut` = +1, or the lower's, −1), from a little in front of one
 * corner round the tip and back along the other side. */
function rimLine(geo: THREE.BufferGeometry, cut: Int8Array, F: BeakFrame, back: number, side: 1 | -1): V3[] {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const pts: { p: V3; a: number }[] = []
  for (let i = 0; i < cut.length; i++) {
    if (cut[i] !== side) continue
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const l = toL(F, p)
    if (l[0] < back + 0.008) continue
    pts.push({ p, a: Math.atan2(l[2], l[0] - (back - 0.2)) })
  }
  pts.sort((x, y) => y.a - x.a)
  const line: V3[] = []
  for (const { p } of pts) if (!line.length || dist3(...p, line[line.length - 1]!) > 0.003) line.push(p)
  return line
}

/**
 * Cuts the mesh along the bill's gape (the plane v = 0 of its frame): every triangle of the bill crossing it
 * (`inBill`) is split there, and each cut edge's new vertex is doubled, one copy for each side. Returns the new
 * geometry and each vertex's side of the cut (+1 the upper copy, −1 the lower, 0 elsewhere). (The garza's.)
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
 * The mouth's inside (the garza's), hidden in the closed bill and showing only as it opens: the roof (on the head) and
 * the floor (on the jaw), a pink tongue on the floor, small sheets closing only the corners near the hinge (the V stays
 * open to the camera from the side), and a deep wall across the throat.
 */
function mouthParts(F: BeakFrame, side: [number, number][], back: number, tipU: number, f: Field): MouthPiece {
  const m: MouthPiece = { pos: [], nrm: [], idx: [], jaw: [], ink: [], shade: [] }
  let tuck = false
  const vert = (l: V3, n: V3, jaw: number, ink: number, shade: number) => {
    if (tuck) for (let i = 0; i < 30 && Math.abs(l[2]) > 0.003 && f(...toW(F, l[0], l[1], l[2])) > -0.0025; i++) l = [l[0], l[1], l[2] * 0.97]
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
    const fc = cross(sub(P(b), P(a)), sub(P(c), P(a)))
    if (dot(fc, N) >= 0) m.idx.push(a, b, c)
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
  const deep = (u: number) => 0.55 + 0.45 * smooth(back, back + 0.5 * len, u)
  const outline: [number, number][] = []
  for (const [u, z] of side) {
    if (u <= back + 0.002 || u >= tipU - 0.003) continue
    const last = outline[outline.length - 1]
    if (!last || Math.hypot(u - last[0], z - last[1]) > (u > tipU - 0.03 ? 0.005 : 0.011)) outline.push([u, z])
  }
  outline.push([tipU - 0.001, 0])
  const RING = [0.998, 0.93, 0.8, 0.45, 0, -0.45, -0.8, -0.93, -0.998]
  const across = (r: number, c: number): V3 => [outline[c]![0], 0, outline[c]![1] * RING[r]!]
  const ringInk = (r: number, c: number) => {
    const [u, z] = outline[c]!
    const depth = Math.min(z * (1 - Math.abs(RING[r]!)), tipU - u)
    return BILL_INK + (MOUTH_ROSE - BILL_INK) * smooth(0.006, 0.012, depth)
  }
  grid(RING.length, outline.length, across, [0, -1, 0], () => 0, ringInk, (_r, c) => deep(outline[c]![0]))
  grid(RING.length, outline.length, across, [0, 1, 0], () => 1, ringInk, (_r, c) => deep(outline[c]![0]))
  // the tongue: a low rounded pad on the floor toward the throat
  const tu0 = back + 0.015
  const tu1 = back + 0.6 * len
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
      const endK = Math.sin(Math.PI * Math.min(1, (u - tu0) / (tu1 - tu0) + 0.001))
      const w = halfZ(u) * 0.55 * Math.sqrt(Math.max(0, 1 - ((u - tu1) / (tu1 - tu0)) ** 8)) * (0.6 + 0.4 * Math.min(1, endK * 3))
      const h = 0.008 * Math.sqrt(Math.max(0, 1 - a * a)) * Math.min(1, ((tu1 - u) / (tu1 - tu0)) * 4)
      return [u, 0.0012 + h, a * w]
    },
    (r) => norm([0, 1, -(-1 + (2 * r) / (TR - 1)) * 0.6]),
    () => 1,
    () => MOUTH_TONGUE,
    (_r, c) => 0.75 + 0.25 * (c / (TC - 1)),
  )
  // the corners: a small sheet each side standing in the gape near the hinge, only over the first stretch of the gape
  const rows = 7
  const cols = 7
  const u0 = back - 0.003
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
        return [u, 0.0025 * (1 - (2 * r) / (rows - 1)), s * sideZ(u) * 0.93]
      },
      [0, 0, s],
      (r) => r / (rows - 1),
      () => MOUTH_DEEP,
      () => 0.7,
    )
  // the throat: a wall across the back, facing forward, curving back into the head at its ends
  const zb = sideZ(back + 0.005)
  grid(
    rows,
    11,
    (r, c) => {
      const k = (c / 5 - 1) * 1.15
      const out = Math.max(0, Math.abs(k) - 1)
      return [back - 0.002 - 0.04 * out, 0.0025 * (1 - (2 * r) / (rows - 1)), zb * k]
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
/** the share of sampled flaps kept, per bone (BONES order): the folded wing tips and the tail's edge only */
const FLAP_KEEP = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.35, 0.35, 0.4, 0, 0, 0, 0, 0, 0]
/** regions that may carry flaps */
const FLAP_REGIONS: Region[] = ['body', 'covert', 'tail', 'dot']

/**
 * The flaps over `geo` (the body, or the left folded wing plate: `wing`), each on its bone: the body's by their skin
 * (only the tail's, where it holds ≥ 95%), the plate's only toward its tips, all on the left wing's bone (and mirrored
 * onto the right's). `hidden(p)`: under something, no flap.
 */
function bodyFlaps(S: Shape, geo: THREE.BufferGeometry, tiles: Tiles, P: BoboColours, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, hidden: (p: V3) => boolean, wing: boolean, out: Flap[][]) {
  const { d } = axes(S)
  const toward = norm([-d[0], -d[1] - 0.2, 0])
  const boneOf = (p: V3) => (wing ? BONES.indexOf('wingL') : dominant(weights(p)))
  const flaps = outlineFlaps(
    geo,
    s,
    (p) => {
      const r = regionAt(tiles, p)
      if (!FLAP_REGIONS.includes(r) || hidden(p)) return null
      // the wing plate's back half (the tips) only
      if (wing && plateCoords(S, p).al > -0.3) return null
      const b = boneOf(p)
      if (!wing && (b !== TAIL_BONE || weights(p)[b]! < 0.95)) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? P.colors[r] : null
    },
    () => toward,
    wing ? 29 : 23,
  )
  const mirror = (a: V3): V3 => [a[0], a[1], -a[2]]
  for (const f of flaps) {
    f.scale *= 0.85
    const b = boneOf(f.p)
    out[b]!.push(f)
    if (wing) out[b + 1]!.push({ ...f, p: mirror(f.p), n: mirror(f.n), dir: mirror(f.dir), spin: -(f.spin ?? 0), tilt: -(f.tilt ?? 0) })
  }
}

// ── wings ───────────────────────────────────────────────────────────────────
/**
 * Each wing is rigid pieces meshed on their own (the garza's). Folded, it is the plate on the flank exactly as the
 * body's field shapes it: the shell between the field with the plates and the field without them. As it starts to open
 * it gives way to the open wing, drawn in the wing's own frame and split at the wrist. The open frame: the shoulder at
 * the origin, the span along +z (the left wing), the leading edge toward +x, the upper face toward +y; its midsurface on
 * a plane between two rows of region cells (`openY`), so the upper face and the underwing take their own colours.
 */
const SHELL_IN = 0.025
const SHELL_EPS = 0.003
/** under a plate standing this proud, the body's paper is the flank's own */
const UNDER = 0.005
/** the flank under a plate is sunk this much (where the plate stands SINK_AT proud and more) */
const SINK = 0.008
const SINK_AT: [number, number] = [0.003, 0.012]
/** the open wing's mesher cell and its thinning; the folded plates are thinned like the body */
const WING_H = 0.0055
const WING_SIMPLIFY: SimplifySettings = { error: 0.005, weights: { normal: 1 } }
const PLATE_SIMPLIFY: SimplifySettings = { error: 0.0045, weights: { normal: 3, shade: 2 } }
/** below this much spread the folded plate shows, above it the open wing */
const WING_SWAP = 0.16
/** opening, the open wing starts this much further out (on the flank, where the plate was) and comes in to the shoulder */
const OPEN_OUT = 0.06
/** opening, the wing first swings down along the flank, face out (to this stroke, rad), then rises and spreads; this
 * share of the opening is the swing */
const DOWN_FLAP = -1.25
const SWING = 0.45
/** folded, the plate also lifts off the flank this much (rad) as the wing starts to open, before the swap */
const FOLD_LIFT = 1.0
/** a hidden piece's bone scale (it shrinks to a point inside the body) */
const HIDDEN = 1e-4

/** The open wing's outline in the open frame's (x, z): the leading edge out to the tip, then back along the trailing
 * edge, notched between the feathers' tips. */
function openOutline(O: OpenWing): [number, number][] {
  const le = (z: number) => lerpTable(O.le, z)
  const te = (z: number) => lerpTable(O.te, z)
  const [z0, z1] = O.z
  const pts: [number, number][] = []
  for (let z = z0; z < z1 - 0.004; z += 0.006) pts.push([le(z), z])
  pts.push([(le(z1) + te(z1)) / 2, z1 + 0.004])
  for (let z = z1 - 0.004; z > z0; z -= 0.0025) {
    const prim = z >= O.wrist
    const f = prim ? O.prim : O.sec
    const q = (((((prim ? z1 : O.wrist) - z) / f.pitch) % 1) + 1) % 1
    const chord = le(z) - te(z)
    const depth = prim ? f.depth * smooth(O.prim.from, O.prim.from + 0.2, z) + O.sec.depth : f.depth
    pts.push([te(z) + depth * Math.min(1, chord / 0.08) * (1 - Math.sqrt(Math.max(0, 1 - (q * 2 - 1) ** 2))), z])
  }
  pts.push([te(z0), z0])
  return pts
}

/** The open wing's field (the left) in the open frame, its midsurface on y = `openY`: a slab thinning toward the tip,
 * cut to its outline, with rounded rims. */
function openWingField(openY: number, O: OpenWing): Field {
  const d2 = outlineSdf(openOutline(O))
  const [z0, z1] = O.z
  const half = (z: number) => O.th[0] + (O.th[1] - O.th[0]) * Math.min(1, Math.max(0, (z - z0) / (z1 - z0)))
  return (x, y, z) => {
    const b = Math.abs(y - openY) - half(z) + O.rim
    if (b > 0.02) return b
    const a = d2(x, z) + O.rim
    return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - O.rim
  }
}

/**
 * The open wing's colours at a point of the open frame (z ≥ 0), banded ACROSS the wing: above, the body colour (AC's
 * a turquoise bar across the arm, AA's and AB's pale scalloped coverts over the arm) and the dark primaries on the
 * hand; under, a pale underwing over the arm, the dark flight feathers on the hand.
 */
function openRegion(x: number, y: number, z: number, openY: number, O: OpenWing, P: BoboColours): Region {
  const w = O.wrist
  if (y < openY) return z < w ? 'light' : 'tail'
  if (z < 0.08) return 'body'
  if (z < w + 0.05) {
    if (P.bars && z > 0.35 * w && z < 0.7 * w) return 'covert'
    return pattern(P, z, x, 17, 'body')
  }
  return 'tail'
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

export interface BoboWings {
  /** [plate left, plate right, arm left, arm right, hand left, hand right] merged, bound to WING_BONES */
  geo: THREE.BufferGeometry
  tiles: Tiles
  openY: number
}

/**
 * The wings: the folded plates cut from the field with them (`withWings`) and without (`body`), their occlusion as the
 * body's (`shadeField`); the open wing; and their paper on the body's own lattice. Returns the left plate unthinned
 * too, for its flaps.
 */
function wingPieces(S: Shape, withWings: Field, body: Field, shadeField: Field, parts: Part[], b: { min: V3; max: V3 }, ctx: PaintCtx, simplify: boolean): { wings: BoboWings; plate: THREE.BufferGeometry } {
  const O = S.open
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
    const pos = plate.attributes.position as THREE.BufferAttribute
    const nrm = plate.attributes.normal as THREE.BufferAttribute
    const shade = new Float32Array(pos.count)
    for (let i = 0; i < pos.count; i++) {
      const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      if (body(...p) < -0.005) {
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
  const open = openWingField(openY, O)
  const wrist = O.wrist
  let teMin = Infinity
  let leMax = -Infinity
  for (const [, x] of O.te) teMin = Math.min(teMin, x)
  for (const [, x] of O.le) leMax = Math.max(leMax, x)
  const olo: V3 = [teMin - 0.04, openY - 0.025, O.z[0] - 0.02]
  const ohi: V3 = [leMax + 0.03, openY + 0.025, O.z[1] + 0.03]
  const arm = surfaceNets((x, y, z) => Math.max(open(x, y, z), z - wrist), olo, [ohi[0], ohi[1], wrist + 0.02], WING_H)
  // (the hand a hair thinner and reaching in under the arm, so no seam opens at the wrist as it flexes)
  const hand = surfaceNets((x, y, z) => Math.max(open(x, y, z) + 0.0012, wrist - 0.012 - z), [olo[0], olo[1], wrist - 0.03], ohi, WING_H)
  const [plateGeo, armGeo, handGeo] = [
    simplify ? simplifyMesh(plate, PLATE_SIMPLIFY) : plate,
    simplify ? simplifyMesh(arm, WING_SIMPLIFY) : arm,
    simplify ? simplifyMesh(hand, WING_SIMPLIFY) : hand,
  ] as [THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry]
  const geo = mergedPieces([plateGeo, mirrored(plateGeo), armGeo, mirrored(armGeo), handGeo, mirrored(handGeo)])
  // the paper: the body's lattice, reaching out to both wing tips and down to the open wing
  const zMax = O.z[1] + 0.1
  const dk = Math.ceil((zMax + b.min[2]) / VOX)
  const min: V3 = [Math.min(b.min[0], teMin - 0.1), b.min[1], b.min[2] - dk * VOX]
  // (the x range shifted by whole cells only, so the plates' cells stay the body's)
  min[0] = b.min[0] - Math.ceil((b.min[0] - min[0]) / VOX) * VOX
  const di = Math.round((b.min[0] - min[0]) / VOX)
  const dims: V3 = [Math.ceil((Math.max(0.5, leMax + 0.1) - min[0]) / VOX) + 1, Math.ceil((hi[1] - min[1]) / VOX) + 1, Math.ceil((zMax - min[2]) / VOX) + 1]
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
          if (allPlates.some((q) => dist3(...p, q.bc) < q.br + 0.08)) r = cellRegion(parts, p, i - di, j, kk - dk, ctx)
        } else if (Math.abs(p[1] - openY) < 0.05) r = REGIONS.indexOf(openRegion(p[0], p[1], Math.abs(p[2]), openY, O, ctx.P))
        if (r >= 0) data[i + ni * (j + nj * kk)] = r
      }
  return { wings: { geo, tiles: { data, min, dims }, openY }, plate }
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Bobo {
  /** the whole body, skinned to BONES; it carries `ink`, `inkLine` and `shade` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  /** silhouette flaps per bone (the folded plates' on the wing bones) */
  flaps: Flap[][]
  rig: BoboRig
  /** the wing pieces (their own paper: `wings.tiles`) */
  wings: BoboWings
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
  min[2] = Math.max(min[2]!, -0.4)
  max[2] = Math.min(max[2]!, 0.4)
  min[0] = Math.max(min[0]!, -1.1)
  max[0] = Math.min(max[0]!, 0.8)
  max[1] = Math.min(max[1]!, 1.25)
  return { min, max }
}

/**
 * Baked occlusion (the `shade` attribute): the field sampled a few steps out along each vertex's normal; where it is
 * nearer than the step (another surface over this one) the paper darkens: under the wing plates' edges, where the
 * legs meet the belly, between the toes, round the neck's base. [step, weight]; the head and the bill are left out.
 */
const AO_STEPS: [number, number][] = [
  [0.01, 0.5],
  [0.02, 0.3],
  [0.034, 0.2],
]
const AO_K = 0.9
const AO_MIN = 0.5

/** `variant`: the colouring (see VARIANTS); `eyeScale` the eyes' (and sockets') size; `simplify`: null keeps the
 * mesher's full grid. */
export function buildBobo(variant: BoboVariant, eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Bobo {
  const S = SHAPE
  const P = PALETTES[variant]
  const F = beakFrame(S)
  const bill = billPart(S, F)
  const billParts = [bill]
  // the field with the folded plates (the standing bird's surface) and without them (the body under them)
  const partsW = [...bodyParts(S, true), ...billParts]
  const parts = [...bodyParts(S, false), ...billParts]
  const legs = [legPart(S, 1), legPart(S, -1)]
  const plainW = boboField(partsW, legs)
  const plain = boboField(parts, legs)
  const plates = partsW.filter(isWing)
  const nearPlate = (x: number, y: number, z: number) => plates.some((q) => dist3(x, y, z, q.bc) < q.br + 0.05)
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
  const b = bounds(allW, 0.025)
  const rig = rigFrom(S, F, fc.back, fc.tipU)
  // the bill meshed whole, then cut along its gape; the mouth's inside merged in
  const { geo: whole, cut } = splitBeak(surfaceNets(f, b.min, b.max, MESH_H), F, (c) => {
    const l = toL(F, c)
    return fc.onBill(l, bill.dist(...c)) && Math.abs(l[2]) < lerpTable(S.bill.w, l[0] / S.bill.len) + 0.015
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
  // pinned: only the gape's cut rim (both copies), the nostrils and the mouth's inside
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
  const ctx: PaintCtx = { S, P, F, billRoot: fc.billRoot, eye: fc.eyes[0]!.p, back: fc.back }
  const tiles = paint(allW, b.min, dims, ctx, (p) => under(p) > UNDER)
  const { wings, plate } = wingPieces(S, plainW, plain, fW, allW, b, ctx, simplify !== null)
  // the flaps are scattered over the full meshes, so they sit the same with or without simplification
  const flaps: Flap[][] = BONES.map(() => [])
  bodyFlaps(S, body, tiles, P, flapSettings, weights, (p) => under(p) > 0.004, false, flaps)
  bodyFlaps(S, plate, wings.tiles, P, flapSettings, weights, (p) => plain(...p) < 0.002, true, flaps)
  const simple = simplify ? simplifyMesh(body, { ...simplify, weights: { ...simplify.weights, jaw: JAW_WEIGHT } }, lock) : body
  simple.deleteAttribute('jaw')
  return { body: simple, tiles, eyes: fc.eyes, flaps, rig, wings }
}

// ── pose ────────────────────────────────────────────────────────────────────
/** A foot's target: the ankle moved (dx, dy) from its rest place and swung out (dz, away from the middle), and the
 * toes curled (rad, − = toes down, + = toes up, the dance's showing of the sole). */
export interface Foot {
  dx: number
  dy: number
  dz: number
  curl: number
}

export interface BoboPose {
  /** the body's lift (model units), roll (rad, + = leans onto its left), turn about y (rad, + = toward its left) and
   * pitch (rad, + = breast up) */
  bob: number
  roll: number
  yaw: number
  pitch: number
  /** the breath (1 = at rest) */
  breath: number
  /** the neck: each of its five segments' absolute angle (rad from +x in the side plane, the ground's frame: the body's
   * pitch is undone), and the bill's (+ = tip up) */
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
   * its stroke (rad, + = up), its hand flexed at the wrist (rad, + = up); both swept (rad, + = the tips forward) */
  wing: [number, number]
  /** both folded wings' tips raised (rad: the plate turned about the shoulder, tips up; the courtship's) */
  wingUp: number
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
const STAND: [Foot, Foot] = [PLANTED, PLANTED]

/** Standing: square on its feet, the neck in its resting S, the bill level. */
export const restPose = (R: BoboRig): BoboPose => ({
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
  wingUp: 0,
  spread: [0, 0],
  flap: [0, 0],
  hand: [0, 0],
  sweep: 0,
  tail: 0,
  wag: 0,
  feet: STAND,
})

/** How much of each motion (1 = as designed, 0 = still) and the rate (× the clip's). */
export interface BoboAmount {
  legs: number
  head: number
  wings: number
  tail: number
  bob: number
  rate: number
}

export const BOBO_AMOUNT: BoboAmount = { legs: 1, head: 1, wings: 1, tail: 1, bob: 1, rate: 1 }

/** The neck's shapes, each segment's absolute angle (base → head): stretched up (alert), hunched into the shoulders,
 * dipped down to the ground ahead (the eat's reach and its steepest), pointed at the sky (the courtship) and pulled
 * back in flight. The resting S is the rig's own (R.neckA). */
const NECK = {
  extend: [1.25, 1.45, 1.6, 1.7, 1.55],
  hunch: [0.7, 1.9, 1.2, 2.3, 1.6],
  strike: [-0.2, -0.75, -1.15, -1.35, -1.4],
  reach: [0.45, -0.1, -0.45, -0.7, -0.85],
  sky: [1.45, 1.52, 1.56, 1.58, 1.58],
  flight: [0.8, 1.7, 1.2, 2.0, 1.4],
}
/** a neck part way from one shape to another */
const toward = (a: number[], b: number[], k: number) => a.map((x, i) => x + (b[i]! - x) * k)
const lerp = (a: number, b: number, k: number) => a + (b - a) * k

/** the dipped bill's angle (rad: steeply down), the crouch into the dip and the body's pitch */
const STRIKE_BILL = -1.2
const STRIKE_BOB = -0.03
const STRIKE_PITCH = -0.35
/** the fish's centre above the ground (a fish lying on its side in the puddle) */
export const FISH_Y = 0.035

/** Where a rest-pose point riding the head goes (x, y in the side plane, yaw and roll ignored) for a body pitch and
 * bob and the neck's and bill's absolute angles: forward kinematics down the chain. */
export function headPoint(R: BoboRig, pitch: number, bob: number, neck: number[], bill: number, rest: V3): [number, number] {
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
export const gripOf = (R: BoboRig): V3 => {
  const u = R.bill.back + 0.8 * (R.bill.tipU - R.bill.back)
  return add(R.bill.o, R.bill.u, u)
}

/** the dipped neck: `mix` of the way from a forward reach to the steep dip */
const struckNeck = (mix: number) => toward(NECK.reach, NECK.strike, mix)

/** The dip that brings the grip down to the fish, checked by forward kinematics: with the body tipped STRIKE_PITCH, how
 * steep the neck dips (0 … 1 of the way from NECK.reach to NECK.strike); a neck too short even at its steepest tips the
 * body further. */
function strikeFit(R: BoboRig): { mix: number; pitch: number } {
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
 * its toes curl as it lifts, the share of the stride a foot is planted: short quick steps, each foot lifted high */
const STRIDE = { t: 0.95, len: 0.12, lift: 0.085, out: 0.02, curl: 0.5, stance: 0.5 }

/** A foot through one stride (u 0 … 1): planted and sliding back under the body, then lifted high (the big web
 * flopping, toes down), swung forward and slapped down flat. */
function strideFoot(u: number, a: number): Foot {
  if (u < STRIDE.stance) return { dx: a * STRIDE.len * (0.5 - u / STRIDE.stance), dy: 0, dz: 0, curl: 0 }
  const v = (u - STRIDE.stance) / (1 - STRIDE.stance)
  const s = Math.sin(Math.PI * v)
  return {
    dx: a * STRIDE.len * (-0.5 + v * v * (3 - 2 * v)),
    dy: a * STRIDE.lift * s ** 0.7,
    dz: a * STRIDE.out * s,
    curl: -a * STRIDE.curl * Math.sin(Math.PI * Math.min(1, v * 1.2)),
  }
}

/**
 * The waddle, on the spot: short quick steps, each big foot lifted high and slapped down, the whole body rocking from
 * side to side over the planted foot (roll and a little turn), the head bobbing forward with each step and held level
 * against the rock, the wings and tail stirring.
 */
export function walkPose(t: number, headYaw: number, a: BoboAmount, R: BoboRig): BoboPose {
  const u = ((((t * a.rate) / STRIDE.t) % 1) + 1) % 1
  // the left foot's stance is centred on u = stance / 2, the right's half a stride later
  const ph = 2 * Math.PI * (u - STRIDE.stance / 2)
  const bobHead = Math.sin(4 * Math.PI * u - 0.5)
  const neck = toward(R.neckA, NECK.extend, 0.2 * a.head).map((x, i) => x + a.head * 0.06 * bobHead * (i < 2 ? 1 : -0.6))
  return {
    ...restPose(R),
    bob: a.bob * (0.008 * Math.cos(4 * Math.PI * u) - 0.004),
    // the rock: the body leans over the planted foot (left foot planted → lean left)
    roll: a.bob * 0.13 * Math.cos(ph),
    yaw: a.bob * 0.07 * Math.sin(ph),
    pitch: a.bob * 0.015 * Math.sin(4 * Math.PI * u),
    neck,
    bill: R.billA - 0.03 * a.head,
    headYaw: headYaw - a.head * 0.06 * Math.sin(ph),
    // the head stays level while the body rolls under it
    tilt: -a.bob * 0.1 * Math.cos(ph),
    wing: [a.wings * (0.04 + 0.04 * Math.max(0, -Math.cos(ph))), a.wings * (0.04 + 0.04 * Math.max(0, Math.cos(ph)))],
    tail: a.tail * 0.05 * Math.sin(4 * Math.PI * u - 1),
    wag: a.tail * 0.12 * Math.sin(ph - 0.9),
    feet: [strideFoot(u, a.legs), strideFoot((u + 0.5) % 1, a.legs)],
  }
}

/** Looks round: [yaw, nod, tilt] targets the head turns to and holds (the stage damps toward them): the booby's cocked
 * head, one eye then the other on you. */
const LOOKS: [number, number, number][] = [
  [0, 0, 0],
  [0.35, -0.05, 0.35],
  [0.3, 0.06, 0.1],
  [-0.1, 0, -0.3],
  [-0.4, -0.1, -0.15],
  [-0.2, 0.05, 0.3],
  [0.12, -0.08, 0],
]
const LOOK_HOLD = 1.4
/** one idle cycle (s) */
export const IDLE = 9

/**
 * Standing about: the head bobs (a few quick nods) and tilts, one eye then the other; the neck settles into the
 * shoulders and comes back up; a slow breath; a ruffle (both wings lift a little, the body shaking) near the end; a
 * foot shuffled. The eyes blink (the stage).
 */
export function idlePose(t: number, headYaw: number, a: BoboAmount, R: BoboRig): BoboPose {
  const u = (((t * a.rate) % IDLE) + IDLE) % IDLE
  const look = LOOKS[Math.floor(t / LOOK_HOLD) % LOOKS.length]!
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  const hunch = keyed(
    [
      [3.6, 0],
      [4.6, 1],
      [6.0, 1],
      [6.8, 0],
    ],
    u,
  )
  // the head bobs: quick nods
  const nods = smooth(1.0, 1.1, u) * (1 - smooth(2.4, 2.6, u)) * Math.sin(2 * Math.PI * 3 * (u - 1))
  const shuffle = smooth(7.2, 7.4, u) * (1 - smooth(7.9, 8.3, u))
  const shiver = shuffle * Math.sin(2 * Math.PI * 9 * u)
  const step = Math.sin(Math.PI * smooth(8.2, 8.7, u))
  const neck = toward(R.neckA, NECK.hunch, a.head * 0.6 * hunch).map((x, i) => x + a.head * 0.08 * nods * (i < 2 ? 1 : -0.5))
  return {
    ...restPose(R),
    bob: a.bob * (0.003 * breath - 0.015 * hunch + 0.005 * shuffle),
    breath: 1 + a.bob * 0.012 * breath,
    pitch: a.bob * (0.04 * hunch + 0.01 * breath + 0.03 * shuffle),
    roll: a.bob * (0.03 * shiver + 0.05 * step),
    neck,
    bill: R.billA + a.head * (look[1] - 0.05 * hunch + 0.06 * nods),
    headYaw: headYaw + a.head * look[0],
    tilt: a.head * look[2],
    wing: [a.wings * (0.2 * shuffle + 0.06 * shiver), a.wings * (0.2 * shuffle + 0.06 * shiver)],
    tail: a.tail * (0.03 * breath + 0.08 * shuffle),
    wag: a.tail * 0.12 * shiver,
    feet: [PLANTED, { dx: a.legs * 0.03 * step, dy: a.legs * 0.05 * step, dz: 0, curl: -a.legs * 0.3 * step }],
  }
}

/** one meal (s) */
export const EAT = 5.6
/** the fish through the meal (clip time, s): picked up as the bill closes on it, flipped head first, slid into the bill
 * and swallowed */
export const FISH = { pick: 1.3, toss: [2.2, 2.5] as [number, number], slide: [2.6, 3.05] as [number, number] }

/** The fish at time t of the eat clip: shown (until swallowed), held in the bill (from the pick), and how far through
 * its flip and its slide into the mouth (0 … 1). */
export function fishAt(t: number, rate = 1): { shown: boolean; held: boolean; toss: number; slide: number } {
  const u = (((t * rate) % EAT) + EAT) % EAT
  return { shown: u < FISH.slide[1], held: u >= FISH.pick, toss: smooth(FISH.toss[0], FISH.toss[1], u), slide: smooth(FISH.slide[0], FISH.slide[1], u) }
}

/**
 * Eating: it eyes the fish at its feet (–0.5 s), the head dips down to it, the body tipping over its feet, the bill
 * opening as it comes (–1.15 s) and closing on the fish (1.3 s); it lifts it, the bill tipping up (–2.2 s), flips it
 * head first with the bill wide open (–2.5 s), and the fish slides in (–3.05 s); a gulp runs up the neck and back as it
 * swallows, the head settling back (–4.6 s). The fish and the puddle are the stage's (see fishAt).
 */
export function eatPose(t: number, headYaw: number, a: BoboAmount, R: BoboRig): BoboPose {
  const u = (((t * a.rate) % EAT) + EAT) % EAT
  const look = keyed(
    [
      [0, 0],
      [0.5, 1],
      [0.7, 1],
      [0.9, 0],
    ],
    u,
  )
  const dip = keyed(
    [
      [0.6, 0],
      [1.2, 1],
      [1.5, 1],
      [2.2, 0],
    ],
    u,
  )
  const up = keyed(
    [
      [1.7, 0],
      [2.2, 1],
      [3.2, 1],
      [4.4, 0],
    ],
    u,
  )
  const flick = smooth(2.15, 2.25, u) * (1 - smooth(2.3, 2.5, u))
  // the gulp: a ripple up the neck and back down
  const gulpOn = smooth(3.0, 3.1, u) * (1 - smooth(3.9, 4.2, u))
  let neck = toward(R.neckA, struckNeck(R.strikeMix), a.head * dip)
  neck = toward(neck, NECK.extend, a.head * 0.7 * up)
  neck = neck.map((x, i) => x + a.head * 0.08 * gulpOn * Math.sin(2 * Math.PI * 2.4 * (u - 3.0) + i * 0.9))
  let bill = lerp(R.billA, -0.5, look)
  bill = lerp(bill, STRIKE_BILL, dip)
  bill = lerp(bill, 0.85, up) + 0.3 * flick
  const pitch = lerp(lerp(0, R.strikePitch, dip), 0.08, up)
  const jaw = keyed(
    [
      [0.95, 0],
      [1.15, 0.38],
      [1.3, 0.08],
      [2.15, 0.08],
      [2.3, 0.55],
      [2.85, 0.55],
      [3.05, 0.02],
      [3.35, 0],
      [3.45, 0.08],
      [3.6, 0],
    ],
    u,
  )
  return {
    ...restPose(R),
    bob: a.bob * STRIKE_BOB * dip,
    pitch: a.bob * pitch,
    neck,
    bill: lerp(R.billA, bill, a.head),
    headYaw: headYaw * (1 - Math.max(look, dip, up)),
    jaw: a.head * jaw,
    wing: [a.wings * 0.06 * dip, a.wings * 0.06 * dip],
    tail: a.tail * 0.18 * dip,
    wag: a.tail * 0.08 * gulpOn * Math.sin(2 * Math.PI * 4 * u),
  }
}

/** one wing-flapping display (s) */
export const FLAP = 5
/** the beats: the stroke's top and bottom (rad), the downstroke's share of a beat, one beat (s), how many, from when */
const BEAT = { top: 1.15, bottom: -0.55, down: 0.42, period: 0.5, n: 4, from: 0.85 }

/**
 * Flapping: the neck pulls back and the body tips up a little (–0.5 s), the long wings lift off the flanks, swing out
 * and open to the top of the stroke (–0.85 s), beat four strokes (each downstroke lifting the body and the feet a little,
 * the hand lagging) (–2.85 s), fold back onto the flanks (–3.4 s), a shake of the feathers (–3.9 s).
 */
export function flapPose(t: number, headYaw: number, a: BoboAmount, R: BoboRig): BoboPose {
  const u = (((t * a.rate) % FLAP) + FLAP) % FLAP
  const rise = keyed(
    [
      [0, 0],
      [0.5, 1],
      [3.2, 1],
      [3.9, 0],
    ],
    u,
  )
  const open = keyed(
    [
      [0.3, 0],
      [0.85, 1],
      [2.9, 1],
      [3.4, 0],
    ],
    u,
  )
  const end = BEAT.from + BEAT.n * BEAT.period
  let stroke = BEAT.top * smooth(0.3, 0.8, u) * (1 - smooth(end, 3.35, u))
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
  const shake = smooth(3.3, 3.4, u) * (1 - smooth(3.7, 3.9, u)) * Math.sin(2 * Math.PI * 11 * u)
  const w = a.wings
  const lift = a.bob * 0.03 * push
  const foot: Foot = { dx: 0, dy: lift, dz: 0, curl: -a.legs * 0.3 * push }
  return {
    ...restPose(R),
    bob: a.bob * 0.01 * rise + lift,
    pitch: a.bob * (0.1 * rise - 0.04 * push),
    roll: a.bob * 0.03 * shake,
    breath: 1 + a.bob * 0.03 * rise,
    neck: toward(R.neckA, NECK.flight, a.head * 0.6 * rise),
    bill: R.billA + a.head * (0.1 * rise + 0.05 * push),
    headYaw: headYaw * (1 - rise),
    wing: [w * 0.06 * shake, w * 0.06 * shake],
    spread: [w * open, w * open],
    flap: [w * stroke, w * stroke],
    hand: [w * hand, w * hand],
    sweep: w * sweep,
    tail: a.tail * (0.12 * rise + 0.08 * push),
    wag: a.tail * 0.1 * shake,
    feet: [foot, foot],
  }
}

/** one courtship dance (s) */
export const CORTEJO = 9.5

/**
 * The courtship (el cortejo): the booby's parade, each blue foot lifted high and slow in turn, toes up to show it off,
 * the body rocking over the other foot and the head bowing to it (–4.6 s, four lifts); then sky-pointing: the neck and
 * bill stretched straight up at the sky, the tail cocked up, the wings tilted out and up off the flanks with their tips
 * still crossed (–8.4 s); then it settles.
 */
export function cortejoPose(t: number, headYaw: number, a: BoboAmount, R: BoboRig): BoboPose {
  const u = (((t * a.rate) % CORTEJO) + CORTEJO) % CORTEJO
  // the parade: four slow lifts, left, right, left, right, each over 1.1 s from 0.2 s
  const LIFT = 1.1
  const k = Math.max(0, u - 0.2) / LIFT
  const n = Math.floor(k)
  const ph = k - n
  const lifting = n < 4 ? Math.sin(Math.PI * ph) ** 1.4 : 0
  const left = n % 2 === 0
  const parade = 1 - smooth(4.4, 4.9, u)
  const sky = keyed(
    [
      [4.6, 0],
      [5.4, 1],
      [7.9, 1],
      [8.8, 0],
    ],
    u,
  )
  const lift: Foot = { dx: a.legs * 0.05 * lifting, dy: a.legs * 0.13 * lifting, dz: a.legs * 0.03 * lifting, curl: a.legs * 0.8 * lifting }
  const feet: [Foot, Foot] = left ? [lift, PLANTED] : [PLANTED, lift]
  // leaning onto the planted foot, the head bowing toward the lifted one
  const lean = (left ? -1 : 1) * lifting * parade
  const bow = lifting * parade
  let neck = toward(R.neckA, NECK.hunch, a.head * 0.25 * bow)
  neck = toward(neck, NECK.sky, a.head * sky)
  return {
    ...restPose(R),
    bob: a.bob * (0.01 * sky - 0.006 * bow),
    roll: a.bob * 0.12 * lean,
    yaw: a.bob * 0.06 * lean,
    pitch: a.bob * (0.1 * sky - 0.03 * bow),
    neck,
    bill: lerp(R.billA - 0.25 * bow * a.head, 1.5, a.head * sky),
    headYaw: headYaw * (1 - Math.max(sky, bow)) + a.head * 0.25 * lean,
    tilt: a.head * 0.15 * lean,
    wing: [a.wings * 0.55 * sky, a.wings * 0.55 * sky],
    wingUp: a.wings * 0.35 * sky,
    tail: a.tail * 0.6 * sky,
    wag: a.tail * 0.05 * lean,
    feet,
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
 * fast, holds a moment and opens more slowly. */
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
 * primaries' tips over the tail, its upper face out */
const FOLD_Q = new WeakMap<BoboRig, THREE.Quaternion>()
const foldTurn = (R: BoboRig) => {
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
 * The wings for a pose (the garza's): each folded plate (on the body's wing bone) lifted off the flank, and as the wing
 * starts to open lifted further and then swapped for the open wing (`open[side]`, a bone on the body bone at the
 * shoulder), which swings from the folded turn down along the flank, then rises out to the side into its stroke,
 * twisted so its face shows head-on, swept, undoing the body's pitch; its hand flexes at the wrist. The right wing
 * mirrors the left.
 */
export function wingPose(bones: THREE.Bone[], open: [THREE.Bone, THREE.Bone], hand: [THREE.Bone, THREE.Bone], pose: BoboPose, R: BoboRig) {
  const bp = R.pivots[BODY_BONE]!
  const S0 = R.shoulder
  for (const side of [0, 1] as const) {
    const s = pose.spread[side]
    const m = side ? -1 : 1
    const shown = s >= WING_SWAP
    const fold = bones[BONES.indexOf(side ? 'wingR' : 'wingL')]!
    // − about x swings the left plate's lower edge out; the right mirrors
    fold.rotation.set(-m * (pose.wing[side] + FOLD_LIFT * Math.min(s, WING_SWAP)), 0, -pose.wingUp)
    fold.scale.setScalar(shown ? HIDDEN : 1)
    const ob = open[side]
    const hb = hand[side]
    if (!shown) {
      ob.scale.setScalar(HIDDEN)
      continue
    }
    const e = smooth(WING_SWAP, 1, s)
    const k = Math.max(0, (e - SWING) / (1 - SWING))
    if (k === 0) _q.copy(foldTurn(R)).slerp(DOWN_Q, e / SWING)
    else {
      _q.setFromAxisAngle(Z_AXIS, R.twist * k)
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
export function applyPose(bones: THREE.Bone[], pose: BoboPose, R: BoboRig) {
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
    const out = -side * Math.atan2(foot.dz, hy - R.ankle[1])
    bones[THIGH + s]!.rotation.set(out, 0, a1 - thighA)
    bones[SHANK + s]!.rotation.set(0, 0, a2 - shankA - (a1 - thighA))
    bones[FOOT + s]!.rotation.set(-out, 0, foot.curl - (a2 - shankA))
  }
}
