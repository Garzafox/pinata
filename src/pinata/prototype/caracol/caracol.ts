// PROTOTYPE — el caracol, the piñata garden snail, built procedurally once, gliding, then posed by bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a long soft foot flat on the ground that tapers to a point
//             behind, a mantle collar rising into the shell's mouth, a neck along the foot's top into a rounded head,
//             two long upper tentacles (the eyes at their tips, seated flush in sockets) and two short lower ones, all
//             blended with smooth-min. The mouth (a short slit across the head's lower front, between the lower
//             tentacles, opening onto a dark pocket, with an inked stem down the lower lip: a T) is carved into it.
//             Snail space: +x forward (the head), +y up (the ground is y = 0), +z the snail's left.
//   shell   — a rigid part of its own: a tube swept along a growing log spiral (each whorl overlapping the last, the
//             crease between them blended soft and the suture carved in it), cut open at the aperture with a rolled
//             lip and a hollow inside, meshed on its own and riding one bone.
//   regions — two 3D grids of band regions (body and shell); the shell's markings are laid in the spiral's own
//             coordinates (along the whorl, round its tube), so they fit every shape. ../paper/tileMaterial.ts lays
//             paper tiles over both, one region per tile.
//   skin    — the body's vertices are weighted to 22 bones: stations along the foot (the sole's ripple and stretch),
//             the root (the whole body, which pulls into the shell), the neck, the head, the jaw (the lower lip) and a
//             telescoping chain per tentacle, so a tentacle shortens along its own length as it retracts.
//   variant — A the real garden snail (Cornu aspersum), B a toy (a huge ball shell on a short chubby body), C the
//             Mexican tree snail (Orthalicus princeps: a tall pointed cone carried tilted up and back on a slim body).
//             Every shape is compact (the whole snail ~1.6× the shell's length) with its shell sitting low on the foot,
//             its rear over the foot's end (a short flat tip behind), nothing soft bulging out under it.
//   palette — A amber with dark spiral bands and pale flames on grey-beige, B strawberry-and-cream stripes on mint,
//             C white with zig-zag flames in fuchsia, turquoise and marigold on violet: any palette on any shape.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

export const VARIANTS = ['A', 'B', 'C'] as const
export type Variant = (typeof VARIANTS)[number]

/** Paper tile size — the fox's paper (the caracol is built in fox units, on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell sizes: the body (fine enough for the thin tentacles and the mouth's slit) and the shell. */
const MESH_H = 0.009
const SHELL_H = 0.0095
/** The body's and the shell's simplification (the burro's: the surface moves at most ~half a cell, normals weighed). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.004, weights: { normal: 3, ink: 3, inkLine: 20 } }
const SHELL_SIMPLIFY: SimplifySettings = { error: 0.005, weights: { normal: 3, ink: 3 } }
/** vertices this close to the mouth's slit or its ink line keep the fine mesh */
const INK_KEEP = 0.014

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
const mirror = (v: V3, side: number): V3 => [v[0], v[1], v[2] * side]

// ── shape ───────────────────────────────────────────────────────────────────
/** The shell's spiral: a tube whose centre runs round the coil axis at R(θ) = R1·g^(θ/2π) (θ ≤ 0, 0 the aperture),
 * dropping h·R down the axis as it grows (the spire's height), the tube's radius k·R. */
interface ShellSpec {
  /** the aperture whorl's distance from the coil axis */
  R1: number
  /** growth per turn */
  g: number
  /** the tube's radius over its distance from the axis (≥ ~0.7: each whorl overlaps the last, no open umbilicus) */
  k: number
  /** the spire: how far down the axis the centre runs per unit of R */
  h: number
  turns: number
  /** the coil axis (toward the apex) and the aperture's facing, snail space */
  axis: V3
  facing: V3
  /** the aperture's centre across the body (z); its x is set by `rear`, its height so the shell's lowest point rests on
   * the foot */
  z: number
  /** where the shell's rearmost point sits (x): over the foot's tail end, which shows at most a short flat tip behind */
  rear: number
  /** how far the aperture's lowest rim sinks into the foot's top: the shell sits low on the back, nothing under it */
  sink: number
  /** how far the aperture's cut leans to face the ground (0: square across the tube): the opening lies down on the foot,
   * its upper edge running on as a hood over the neck, so the soft body inside never shows under the shell */
  tilt: number
  /** the lip's roll (tube radius, × the aperture's radius) */
  lip: number
}

interface Shape {
  /** the foot: half-widths along x (tail tip → front), its centre line's height and its height over its width */
  foot: { x: [number, number][]; y: number; flat: number }
  /** the neck along the foot's top from the shell's mouth into the head */
  neck: { pts: V3[]; r: number[] }
  head: { c: V3; r: V3 }
  /** upper (eye) tentacles: where the root sits (a direction from the head's centre, left side), the stalk's direction,
   * its length, radii at the root, middle and below the tip, and the tip's knob */
  upper: { at: V3; dir: V3; len: number; r: [number, number, number]; bulb: number }
  lower: { at: V3; dir: V3; len: number; r: [number, number]; bulb: number }
  /** the mouth: a direction from the head's centre to the lower front, and its half-width */
  mouth: { at: V3; w: number }
  shell: ShellSpec
  /** the eye's scale (Eye units) */
  eye: number
  /** the foot's bone stations (x) */
  stations: number[]
  /** the eat clip: how far the head nods down onto the leaf */
  eatNod: number
}

export const SHAPES: Record<Variant, Shape> = {
  // the real garden snail: the whole snail ~1.6× the shell's length, a round shell about as high as it is wide (4
  // whorls, a low spire) sitting low on the foot, its rear over the foot's end (a short flat tip behind), the aperture
  // under its front opening forward onto the neck; long splayed eye stalks
  A: {
    foot: {
      x: [
        [-0.47, 0.012],
        [-0.4, 0.06],
        [-0.26, 0.108],
        [0.0, 0.13],
        [0.24, 0.124],
        [0.4, 0.114],
      ],
      y: 0.07,
      flat: 0.62,
    },
    neck: {
      pts: [
        [-0.12, 0.07, 0],
        [0.1, 0.105, 0],
        [0.24, 0.152, 0],
      ],
      r: [0.1, 0.104, 0.108],
    },
    head: { c: [0.355, 0.165, 0], r: [0.145, 0.122, 0.116] },
    upper: { at: [0.32, 0.86, 0.4], dir: [0.48, 1, 0.42], len: 0.36, r: [0.03, 0.023, 0.019], bulb: 0.029 },
    lower: { at: [0.8, -0.08, 0.55], dir: [1, -0.12, 0.8], len: 0.1, r: [0.022, 0.015], bulb: 0.016 },
    mouth: { at: [1, -0.6, 0], w: 0.042 },
    shell: { R1: 0.235, g: 2.15, k: 0.8, h: 1.25, turns: 4, axis: [-0.25, 0.3, 0.92], facing: [1, -0.3, 0], z: -0.06, rear: -0.42, sink: 0.04, tilt: 1.2, lip: 0.13 },
    eye: 0.42,
    stations: [-0.42, -0.26, -0.1, 0.06, 0.22, 0.38],
    eatNod: 0.17,
  },
  // a toy: a huge fat ball of a shell (3 fat whorls) sitting low on a short chubby foot, the whole snail ~1.6× the
  // shell, a big round head, big eyes on short thick stalks
  B: {
    foot: {
      x: [
        [-0.58, 0.03],
        [-0.5, 0.115],
        [-0.32, 0.172],
        [0.0, 0.185],
        [0.28, 0.176],
        [0.46, 0.16],
      ],
      y: 0.1,
      flat: 0.7,
    },
    neck: {
      pts: [
        [-0.12, 0.1, 0],
        [0.14, 0.155, 0],
        [0.3, 0.225, 0],
      ],
      r: [0.14, 0.146, 0.156],
    },
    head: { c: [0.47, 0.275, 0], r: [0.205, 0.2, 0.196] },
    upper: { at: [0.24, 0.9, 0.42], dir: [0.36, 1, 0.5], len: 0.21, r: [0.05, 0.046, 0.043], bulb: 0.058 },
    lower: { at: [0.82, -0.1, 0.55], dir: [1, -0.12, 0.85], len: 0.08, r: [0.034, 0.027], bulb: 0.028 },
    mouth: { at: [1, -0.5, 0], w: 0.05 },
    shell: { R1: 0.305, g: 2.8, k: 0.97, h: 0.78, turns: 2.8, axis: [-0.12, 0.2, 0.97], facing: [1, -0.3, 0], z: -0.04, rear: -0.53, sink: 0.05, tilt: 1.2, lip: 0.12 },
    eye: 0.82,
    stations: [-0.52, -0.34, -0.16, 0.02, 0.2, 0.42],
    eatNod: 0.2,
  },
  // the Mexican tree snail: a tall pointed cone (6 whorls, a high spire) carried tilted up and back (~35°) with its
  // aperture down on the foot, the foot running out under the raised apex to a short tip; slimmer, lower body, long
  // fine eye stalks; the whole snail ~1.6× the shell
  C: {
    foot: {
      x: [
        [-0.76, 0.01],
        [-0.67, 0.045],
        [-0.46, 0.085],
        [-0.16, 0.1],
        [0.1, 0.096],
        [0.26, 0.088],
      ],
      y: 0.062,
      flat: 0.6,
    },
    neck: {
      pts: [
        [-0.3, 0.05, 0],
        [-0.02, 0.085, 0],
        [0.12, 0.122, 0],
      ],
      r: [0.088, 0.086, 0.088],
    },
    head: { c: [0.215, 0.14, 0], r: [0.125, 0.1, 0.096] },
    upper: { at: [0.35, 0.88, 0.35], dir: [0.6, 1, 0.38], len: 0.4, r: [0.024, 0.019, 0.016], bulb: 0.024 },
    lower: { at: [0.82, -0.08, 0.55], dir: [1, -0.1, 0.8], len: 0.11, r: [0.017, 0.012], bulb: 0.013 },
    mouth: { at: [1, -0.6, 0], w: 0.036 },
    shell: { R1: 0.18, g: 1.5, k: 0.94, h: 4.6, turns: 6.5, axis: [-0.7, 0.7, 0.12], facing: [0.3, -1, 0.3], z: -0.12, rear: -0.7, sink: 0.04, tilt: 0.3, lip: 0.14 },
    eye: 0.36,
    stations: [-0.7, -0.51, -0.32, -0.13, 0.06, 0.24],
    eatNod: 0.15,
  },
}

/** the foot's half-width at x */
const footR = (s: Shape, x: number) => {
  const tab = s.foot.x
  if (x <= tab[0]![0]) return tab[0]![1]
  for (let i = 1; i < tab.length; i++) {
    const [x1, r1] = tab[i]!
    const [x0, r0] = tab[i - 1]!
    if (x <= x1) return r0 + ((r1 - r0) * (x - x0)) / (x1 - x0)
  }
  return tab[tab.length - 1]![1]
}
/** the foot's top at x */
const footTop = (s: Shape, x: number) => s.foot.y + s.foot.flat * footR(s, x)

// ── the shell's spiral ──────────────────────────────────────────────────────
export interface Spiral {
  /** the coil's axis point, its axis (toward the apex) and the plane's basis (E1 toward the aperture, E2 its facing) */
  O: V3
  U: V3
  E1: V3
  E2: V3
  spec: ShellSpec
  /** the spiral sampled from the apex (θ = −turns·2π) to the aperture (θ = 0, sample n0) and on past it under the
   * hood: centres, tube radii, angles, arc length */
  c: V3[]
  r: number[]
  th: number[]
  s: number[]
  n0: number
  /** the aperture: centre, the tube's direction there, radius; the cut's facing N (tipped toward the ground), cos of
   * its lean off T0, and the cut ellipse's axes (w across the lean, v along it) */
  mouth: V3
  T0: V3
  rho1: number
  N: V3
  cosA: number
  w: V3
  v: V3
}

const TAU = Math.PI * 2

export function spiral(spec: ShellSpec, s: Shape): Spiral {
  const U = norm(spec.axis)
  const E2 = norm(tangent(norm(spec.facing), U))
  const E1 = cross(E2, U)
  const R = (th: number) => spec.R1 * spec.g ** (th / TAU)
  const rel = (th: number): V3 => add(add(mul(E1, R(th) * Math.cos(th)), E2, R(th) * Math.sin(th)), U, -spec.h * R(th))
  const radius = (t: number) => Math.max(0.012, spec.k * R(t))
  // the tube's direction at the aperture, and the cut's facing: tipped toward the ground by `tilt`
  const T0 = norm(sub(rel(0.001), rel(-0.001)))
  const N = norm(add(T0, [0, -spec.tilt, 0]))
  const cosA = dot(N, T0)
  const tanA = Math.sqrt(Math.max(0, 1 - cosA * cosA)) / cosA
  const w = spec.tilt > 0 ? norm(cross(T0, N)) : norm(tangent(U, T0))
  const v = cross(N, w)
  // past the aperture the tube runs on as far as the cut's upper edge reaches (the hood)
  const step = TAU / 30
  const n0 = Math.ceil(spec.turns * 30)
  const ext = (radius(0) * tanA * 1.25) / R(0)
  const nx = Math.ceil(ext / step)
  const th: number[] = []
  for (let i = 0; i <= n0; i++) th.push(-spec.turns * TAU * (1 - i / n0))
  for (let j = 1; j <= nx; j++) th.push((ext * j) / nx)
  // place it: its rearmost point at `rear`
  let O = sub([0, 0, spec.z], rel(0))
  let back = Infinity
  for (const t of th) back = Math.min(back, O[0] + rel(t)[0] - radius(t))
  O = add(O, [spec.rear - back, 0, 0])
  // seat it: the aperture's lowest rim point `sink` into the foot's top (the opening lies down on the foot), the rest
  // wherever that puts it, but never through the ground
  const M = add(O, rel(0))
  let rimLow = Infinity
  let rimX = 0
  for (let k = 0; k < 48; k++) {
    const f = (k / 48) * TAU
    const q = add(add(M, w, radius(0) * Math.cos(f)), v, (radius(0) / cosA) * Math.sin(f))
    if (q[1] < rimLow) {
      rimLow = q[1]
      rimX = q[0]
    }
  }
  // (the whorls behind the cut, and the rim)
  let low = rimLow
  const thCut = (-radius(0) * (1.2 + tanA)) / R(0)
  for (const t of th) if (t <= thCut) low = Math.min(low, O[1] + rel(t)[1] - radius(t))
  const dy = Math.max(footTop(s, rimX) - spec.sink - rimLow, 0.02 - low)
  O = add(O, [0, dy, 0])
  const c = th.map((t) => add(O, rel(t)))
  const r = th.map(radius)
  const sArr = [0]
  for (let i = 1; i < c.length; i++) sArr.push(sArr[i - 1]! + len(sub(c[i]!, c[i - 1]!)))
  return { O, U, E1, E2, spec, c, r, th, s: sArr, n0, mouth: c[n0]!, T0, rho1: r[n0]!, N, cosA, w, v }
}

/** How a shell point sits on the spiral: angle θ, arc length s (along the centre line), the angle round the tube a
 * (0 = away from the axis, + toward the apex), the tube's radius there, and the gap to the next whorl's surface. */
interface ShellInfo {
  th: number
  s: number
  a: number
  rho: number
  /** |d1 − d2|: small along the suture */
  suture: number
  /** on the hollow's wall, or the lip */
  inside: boolean
  lip: boolean
}

/** The suture: a groove carved along the crease between whorls (depth and half-width). */
const SUTURE = { depth: 0.008, w: 0.012 }

function shellField(sp: Spiral) {
  const segs = sp.c.slice(1).map((b, i) => tube('whorl', [sp.c[i]!, b], [sp.r[i]!, sp.r[i + 1]!], 0))
  const n = segs.length
  // the hollow: the last half turn's tube at 0.8 of its radius (and on under the hood), run on out past its end
  const cav0 = Math.floor(sp.n0 * (1 - 0.5 / sp.spec.turns))
  const cavPts = sp.c.slice(cav0)
  const cavR = sp.r.slice(cav0).map((r) => r * 0.8)
  const last = sp.c[sp.c.length - 1]!
  cavPts.push(add(last, norm(sub(last, sp.c[sp.c.length - 2]!)), sp.rho1 * 1.2))
  cavR.push(sp.rho1 * 0.8)
  const cavity = tube('cavity', cavPts, cavR, 0)
  // the lip: a ring rolled round the aperture's cut (an ellipse where the cut leans across the tube)
  const lipR = sp.rho1 * sp.spec.lip
  const lipC = add(sp.mouth, sp.N, -lipR * 0.4)
  const ringA = sp.rho1 * 0.93
  const ringB = ringA / sp.cosA
  const torus = (p: V3) => {
    const q = sub(p, lipC)
    const a = dot(q, sp.w)
    const b = dot(q, sp.v)
    const g = Math.hypot(a / ringA, b / ringB)
    // (the distance to the ellipse, to first order)
    const d = g < 1e-6 ? -ringA : (g - 1) / (Math.hypot(a / (ringA * ringA), b / (ringB * ringB)) / g)
    return Math.hypot(d, dot(q, sp.N)) - lipR
  }
  /** the nearest whorl segment, and the nearest on another whorl (half a turn away or more) */
  const near = (p: V3) => {
    let d1 = 1e9
    let i1 = 0
    for (let i = 0; i < n; i++) {
      const g = segs[i]!
      if (len(sub(p, g.bc)) - g.br > d1) continue
      const d = g.dist(p[0], p[1], p[2])
      if (d < d1) {
        d1 = d
        i1 = i
      }
    }
    let d2 = 1e9
    for (let i = 0; i < n; i++) {
      if (Math.abs(sp.th[i]! - sp.th[i1]!) < Math.PI) continue
      const g = segs[i]!
      if (len(sub(p, g.bc)) - g.br > d2) continue
      d2 = Math.min(d2, g.dist(p[0], p[1], p[2]))
    }
    return { d1, d2, i1 }
  }
  /** the end of the tube is cut open across the aperture (only near it: whorls further round lie beyond its plane) */
  const s0 = sp.s[sp.n0]! - sp.rho1 * (1.2 + Math.sqrt(1 - sp.cosA * sp.cosA) / sp.cosA)
  const cut0 = Math.max(0, sp.s.findIndex((x) => x >= s0) - 1)
  const endCut = (p: V3, i1: number) => (i1 >= cut0 ? dot(sub(p, sp.mouth), sp.N) : -1)
  const field: Field = (x, y, z) => {
    const p: V3 = [x, y, z]
    const { d1, d2, i1 } = near(p)
    const rho = sp.r[i1]!
    // the whorls blended into one coil, the suture carved along the crease
    let d = smin(d1, d2, 0.12 * rho)
    if (d2 < 0.08) d += SUTURE.depth * Math.exp(-(((d1 - d2) / SUTURE.w) ** 2))
    d = -smin(-d, -endCut(p, i1), 0.01)
    d = smin(d, torus(p), 0.016)
    return -smin(-d, cavity.dist(x, y, z), 0.012)
  }
  const info = (p: V3, out: ShellInfo) => {
    const { d1, d2, i1 } = near(p)
    const g = segs[i1]!
    const pi: PartInfo = { t: 0, a: 0, r: 0 }
    g.info(p[0], p[1], p[2], pi)
    const u = pi.t
    out.th = sp.th[i1]! + (sp.th[i1 + 1]! - sp.th[i1]!) * u
    out.s = sp.s[i1]! + (sp.s[i1 + 1]! - sp.s[i1]!) * u
    out.rho = sp.r[i1]! + (sp.r[i1 + 1]! - sp.r[i1]!) * u
    const c = add(sp.c[i1]!, sub(sp.c[i1 + 1]!, sp.c[i1]!), u)
    const er = add(mul(sp.E1, Math.cos(out.th)), sp.E2, Math.sin(out.th))
    const v = sub(p, c)
    out.a = Math.atan2(dot(v, sp.U), dot(v, er))
    out.suture = d2 < 0.08 ? Math.abs(d1 - d2) : 1
    out.inside = cavity.dist(p[0], p[1], p[2]) < 0.014
    out.lip = torus(p) < 0.014 || endCut(p, i1) > -0.02
  }
  // bounds
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  sp.c.forEach((q, i) => {
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k]!, q[k]! - sp.r[i]! - 0.04)
      max[k] = Math.max(max[k]!, q[k]! + sp.r[i]! + 0.04)
    }
  })
  return { field, info, min, max, torus, endCut: (p: V3) => endCut(p, near(p).i1) }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['shell', 'band', 'flame', 'flame2', 'flame3', 'lip', 'inside', 'body', 'sole', 'tentacle', 'ridge'] as const
export type Region = (typeof REGIONS)[number]

export interface Colours {
  colors: Record<Region, Rgb>
  /** the suture's ink */
  suture: Rgb
  /** the eye's rim */
  rim: string
}
export const PALETTES: Record<Variant, Colours> = {
  // the real snail: amber-brown with dark spiral bands broken by pale flames, a cream lip, grey-beige skin, darker stalks
  A: {
    colors: {
      shell: [0xb4, 0x7a, 0x38],
      band: [0x4c, 0x2c, 0x18],
      flame: [0xee, 0xd2, 0x92],
      flame2: [0xee, 0xd2, 0x92],
      flame3: [0xee, 0xd2, 0x92],
      lip: [0xf6, 0xee, 0xdc],
      inside: [0x6c, 0x42, 0x26],
      body: [0xa2, 0x98, 0x88],
      sole: [0xd2, 0xca, 0xb8],
      tentacle: [0x6e, 0x66, 0x5c],
      ridge: [0xc6, 0xbc, 0xa8],
    },
    suture: [0x3a, 0x22, 0x14],
    rim: '#4a443c',
  },
  // the toy: strawberry-and-cream stripes round the whorls, a white lip, a mint body with deeper mint stalks
  B: {
    colors: {
      shell: [0xfb, 0xee, 0xda],
      band: [0xf0, 0x52, 0x7a],
      flame: [0xf7, 0x9c, 0xb6],
      flame2: [0xf0, 0x52, 0x7a],
      flame3: [0xf0, 0x52, 0x7a],
      lip: [0xff, 0xf8, 0xf2],
      inside: [0xd8, 0x7a, 0x92],
      body: [0xa4, 0xe2, 0xc2],
      sole: [0xd6, 0xf4, 0xe4],
      tentacle: [0x58, 0xb8, 0x94],
      ridge: [0xcc, 0xf2, 0xde],
    },
    suture: [0xb8, 0x2c, 0x50],
    rim: '#2e7a5e',
  },
  // the alebrije: a white shell with zig-zag flames in fuchsia, turquoise and marigold, a violet body
  C: {
    colors: {
      shell: [0xf8, 0xf5, 0xee],
      band: [0x6a, 0x3a, 0xa8],
      flame: [0xe8, 0x2a, 0x8c],
      flame2: [0x1c, 0xb8, 0xb8],
      flame3: [0xfb, 0xa8, 0x1e],
      lip: [0xf2, 0xe2, 0xf6],
      inside: [0x6e, 0x40, 0x98],
      body: [0x8e, 0x62, 0xc8],
      sole: [0xc6, 0xaa, 0xea],
      tentacle: [0x58, 0x36, 0x92],
      ridge: [0xb8, 0x96, 0xe6],
    },
    suture: [0x5a, 0x2c, 0x86],
    rim: '#3a2066',
  },
}
export const caracolPaper = (palette: Variant): Paper => ({
  colors: REGIONS.map((r) => PALETTES[palette].colors[r]),
  tileW: TILE_W,
  tileH: TILE_H,
  vox: VOX,
})
/** the suture line's ink on the shell: dark where the gap between whorls is under a few thousandths */
export const sutureInk = (palette: Variant): Ink => [{ below: 0, color: PALETTES[palette].suture }]
/** The mouth's ink: a dark plum crease along the shut slit, near black deeper in (the open mouth's pocket). */
export const MOUTH_INK: Ink = [
  { below: 0.0028, color: [0x4a, 0x26, 0x2c] },
  { below: -0.0045, color: [0x22, 0x0e, 0x12] },
  { below: -0.02, color: [0x0a, 0x04, 0x05] },
]

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}
const frac = (x: number) => x - Math.floor(x)
/** a triangle wave, −1 … 1, period 2 */
const tri = (x: number) => 1 - 2 * Math.abs(frac(x / 2 + 0.25) * 2 - 1)

/** The shell's paint, in the spiral's own coordinates (so each palette's markings fit every shape). */
function shellRegion(palette: Variant, sp: Spiral, q: ShellInfo, jit: number): Region {
  if (q.inside) return 'inside'
  if (q.lip) return 'lip'
  // the apex's first turn is plain: the markings would be finer than a tile there
  const apex = q.th < -sp.spec.turns * TAU + TAU * 0.7
  if (palette === 'A') {
    // pale flames across the whorl (spaced along it in absolute units, wavering round the tube), breaking dark bands
    // that follow the whorl round its periphery
    const f = frac((q.s + jit * 0.6) / 0.16 + 0.09 * Math.sin(3 * q.a))
    if (!apex && f < 0.3 && q.a > -1.3) return 'flame'
    // (each band at least two tiles wide; the smaller whorls keep only the middle one)
    if (q.rho < 0.07) return 'shell'
    const half = Math.max(0.15, 0.024 / q.rho)
    const bands = q.rho < 0.12 ? [0.35] : [0.95, 0.35, -0.3]
    for (const c of bands) if (Math.abs(q.a - c + jit / q.rho) < half) return 'band'
    return 'shell'
  }
  if (palette === 'B') {
    // candy stripes round the whorl (following it), each at least two tiles wide
    if (apex) return 'shell'
    const w = Math.max(0.5, 0.06 / q.rho)
    const i = Math.floor((q.a + Math.PI + (jit * 0.5) / q.rho) / w)
    return i % 2 ? 'band' : 'shell'
  }
  // C: zig-zag flames across the whorl in three colours turn by turn, on white
  if (apex) return 'shell'
  const z = q.s + 0.035 * tri(q.a / 0.32) + jit * 0.4
  const k = Math.floor(z / 0.15)
  if (frac(z / 0.15) > 0.42) return 'shell'
  return (['flame', 'flame2', 'flame3'] as const)[((k % 3) + 3) % 3]!
}

/** The body's paint: grey skin, the sole's edge paler (two tile rows from the ground), the stalks darker toward
 * their tips, a pale ridge along the neck's top. */
function bodyRegion(s: Shape, name: string, info: PartInfo, jit: number, p: V3): Region {
  if (name.startsWith('tent')) return info.t + jit * 2 > 0.28 ? 'tentacle' : 'body'
  if (p[1] < 2 * TILE_H && (name === 'foot' || name === 'neck' || name === 'head')) return 'sole'
  if (name === 'neck' && Math.abs(info.a) + jit * 0.6 < 0.28 && p[0] < s.head.c[0] - 0.05 && p[0] > s.neck.pts[0]![0] + 0.06) return 'ridge'
  return 'body'
}

function regionAt(tiles: Tiles, p: V3): Region {
  const [ni, nj, nk] = tiles.dims
  const i = Math.min(ni - 1, Math.max(0, Math.floor((p[0] - tiles.min[0]) / VOX)))
  const j = Math.min(nj - 1, Math.max(0, Math.floor((p[1] - tiles.min[1]) / VOX)))
  const k = Math.min(nk - 1, Math.max(0, Math.floor((p[2] - tiles.min[2]) / VOX)))
  return REGIONS[tiles.data[i + ni * (j + nj * k)]!]!
}

const gridDims = (min: V3, max: V3): V3 => [0, 1, 2].map((i) => Math.ceil((max[i]! - min[i]!) / VOX) + 1) as V3

function paintBody(s: Shape, parts: Part[], min: V3, max: V3): Tiles {
  const dims = gridDims(min, max)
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
          if (len(sub(p, q.bc)) - q.br > best) continue
          const d = q.dist(...p)
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part) continue
        part.info(...p, info)
        const jit = (hash(i, j, k, 1) - 0.5) * TILE_H
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(bodyRegion(s, part.name, info, jit, p))
      }
  return { data, min, dims }
}

function paintShell(palette: Variant, sp: Spiral, sh: ReturnType<typeof shellField>): Tiles {
  const { min, max } = sh
  const dims = gridDims(min, max)
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const q: ShellInfo = { th: 0, s: 0, a: 0, rho: 0, suture: 1, inside: false, lip: false }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        if (Math.abs(sh.field(...p)) > VOX * 2.5) continue
        sh.info(p, q)
        const jit = (hash(i, j, k, 3) - 0.5) * TILE_H
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(shellRegion(palette, sp, q, jit))
      }
  return { data, min, dims }
}

// ── bones ───────────────────────────────────────────────────────────────────
/** base · shell · root (the body) · six foot stations · neck · head · jaw · upper tentacles (root, middle, tip) ·
 * lower tentacles (root, tip) */
export const BONES = [
  'base',
  'shell',
  'root',
  'f0',
  'f1',
  'f2',
  'f3',
  'f4',
  'f5',
  'neck',
  'head',
  'jaw',
  'uL0',
  'uL1',
  'uL2',
  'uR0',
  'uR1',
  'uR2',
  'lL0',
  'lL1',
  'lR0',
  'lR1',
] as const
export const BONE_PARENT: number[] = [-1, 0, 0, 2, 2, 2, 2, 2, 2, 2, 9, 10, 10, 12, 13, 10, 15, 16, 10, 18, 10, 20]
export const SHELL_BONE = 1
export const ROOT_BONE = 2
export const STATION0 = 3
export const NECK_BONE = 9
export const HEAD_BONE = 10
export const JAW_BONE = 11
/** the upper tentacles' chains [left, right] (root, middle, tip) and the lower ones' (root, tip) */
export const UPPER: [number, number, number][] = [
  [12, 13, 14],
  [15, 16, 17],
]
export const LOWER: [number, number][] = [
  [18, 19],
  [20, 21],
]
/** where along an upper tentacle its middle and tip bones sit (t), and the lower one's tip */
const UPPER_KNOTS = [0, 0.45, 0.78]
const LOWER_KNOTS = [0, 0.55]

const dominant = (w: Float64Array) => {
  let best = 0
  for (let i = 1; i < w.length; i++) if (w[i]! > w[best]!) best = i
  return best
}

/** weights of a chain over t: piecewise linear between its knots, held past the ends */
function chainWeights(knots: number[], t: number, out: number[]) {
  out.fill(0)
  if (t <= knots[0]!) return void (out[0] = 1)
  for (let i = 1; i < knots.length; i++)
    if (t <= knots[i]!) {
      const k = (t - knots[i - 1]!) / (knots[i]! - knots[i - 1]!)
      out[i - 1] = 1 - k
      out[i] = k
      return
    }
  out[knots.length - 1] = 1
}

// ── face ────────────────────────────────────────────────────────────────────
/** how deep the eye sits in its socket, and the socket sphere's centre out from the surface (× eye scale) */
const EYE_SINK = 0.028
const SOCKET_OUT = 0.036
const SOCKET_R = 0.074
/**
 * The mouth: a short slit across the head's lower front, its half-height `h` (1.5 mesher cells, so the lips stay
 * apart), running in `depth` to a pocket that grows `grow` per unit in and rises `rise` per unit, so the shut mouth
 * shows only a dark line and the open one a dark hollow behind the lips.
 */
const SLIT = { h: 0.0135, grow: 0.35, hMax: 0.03, rise: 0.35, depth: 0.075, k: 0.007 }
const SLIT_INK = 4
/** the T's stem: an ink line down the lower lip from the slit's middle (its length × the head's size) */
const STEM = { len: 0.034, w: -0.0075 }
/** the jaw (the lower lip): hinged this far behind the slit (× head size), taking what lies under the slit's mid-plane */
const JAW_BACK = 0.1
/** the jaw's shut turn (rad): about the slit's gap over the hinge's distance to the lips */
const JAW_SHUT = 0.24

interface Face {
  eyes: EyeSpec[]
  /** the mouth's centre (rest), the bite point */
  mouth: V3
  carve: (f: Field) => Field
  inkAt: (p: V3) => number
  lineAt: (p: V3) => [number, number, number, number]
  jawShare: (p: V3) => number
  jawHinge: V3
  slitAt: (p: V3) => number
}

function face(s: Shape, f: Field, tips: { c: V3; dir: V3 }[]): Face {
  const S = s.eye
  // the eyes: flush in the upper tentacles' tip knobs, looking along the stalk
  const eyes: EyeSpec[] = tips.map(({ c, dir }) => {
    const { p, n } = hitSurface(f, c, dir, 0.3)
    const up = len(tangent([0, 1, 0], n)) > 0.2 ? norm(tangent([0, 1, 0], n)) : norm(tangent([-1, 0, 0], n))
    return { p: add(p, n, -EYE_SINK * S), n, up, fwd: n }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * S), r: SOCKET_R * S }))

  // the mouth's frame on the head's lower front
  const hs = s.head.r[1] / 0.124
  const { p: M, n: mn } = hitSurface(f, s.head.c, s.mouth.at, 0.5)
  const inward = mul(mn, -1)
  const up = norm(tangent([0, 1, 0], mn))
  const local = (p: V3): V3 => {
    const q = sub(p, M)
    return [dot(q, inward), dot(q, up), q[2]]
  }
  const W = s.mouth.w
  /** the slit and its pocket: negative inside */
  const slit = (p: V3) => {
    const [x, y, z] = local(p)
    if (x < -0.06 || x > SLIT.depth + 0.05 || Math.abs(z) > W + 0.05) return 1
    const xi = Math.max(0, x)
    const dy = Math.abs(y - SLIT.rise * xi) - Math.min(SLIT.hMax, SLIT.h + SLIT.grow * xi)
    // (its ends rounded by the smooth max)
    const dz = Math.abs(z) - W
    const dx = x - SLIT.depth
    // the largest of the three (a smooth max): inside only where all say inside
    return -smin(smin(-dy, -dz, SLIT.k), -dx, SLIT.k)
  }
  // the stem: a short line down the lower lip from the slit's middle
  const stemA = hitSurface(f, add(add(M, inward, 0.06), up, -SLIT.h - 0.004), mn, 0.3).p
  const stemB = hitSurface(f, add(add(M, inward, 0.06), up, -SLIT.h - STEM.len * hs), mn, 0.3).p
  const lineAt = (p: V3): [number, number, number, number] => {
    if (len(sub(p, M)) > 0.12) return [0.1, 0, 0, 0]
    const ab = sub(stemB, stemA)
    const k = Math.min(1, Math.max(0, dot(sub(p, stemA), ab) / dot(ab, ab)))
    const c = add(stemA, ab, k)
    const t = tangent(sub(c, p), gradient(f, ...p))
    // finer toward its foot
    return [t[0], t[1], t[2], STEM.w + 0.003 * k]
  }
  const jawHinge = add(add(M, inward, JAW_BACK * hs), up, 0.004)
  const jawShare = (p: V3) => {
    const [x, y, z] = local(p)
    if (x > JAW_BACK * hs + 0.02 || Math.abs(z) > W + 0.08) return 0
    const mid = SLIT.rise * Math.max(0, x)
    const below = smooth(0.004, -0.004, y - mid)
    const front = smooth(JAW_BACK * hs * 0.95, JAW_BACK * hs * 0.55, x)
    const wide = smooth(W + 0.07, W + 0.015, Math.abs(z))
    const low = smooth(-0.11 * hs, -0.06 * hs, y)
    return below * front * wide * low
  }
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      let d = base(x, y, z)
      for (const so of sockets) d = -smin(-d, Math.hypot(x - so.c[0], y - so.c[1], z - so.c[2]) - so.r, 0.008)
      return -smin(-d, slit([x, y, z]), 0.006)
    }
  const inkAt = (p: V3) => {
    if (slit(p) > 0.014) return 1
    const depth = Math.max(0, -f(...p))
    return 0.004 - SLIT_INK * depth
  }
  return { eyes, mouth: add(M, inward, 0.01), carve, inkAt, lineAt, jawShare, jawHinge, slitAt: slit }
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled outline flaps kept: a sparse fringe on the foot's and the neck's outline, a little on the
 * shell; none on the head, the tentacles or the jaw */
const FLAP_KEEP_BODY = 0.07
const FLAP_KEEP_SHELL = 0.05

// ── assemble ────────────────────────────────────────────────────────────────
export interface Caracol {
  /** the soft body, skinned to BONES; it carries `ink` (the mouth's slit) and `inkLine` (the T's stem) */
  body: THREE.BufferGeometry
  /** the shell, skinned whole to the shell bone; it carries `ink` (the suture) */
  shell: THREE.BufferGeometry
  tiles: Tiles
  shellTiles: Tiles
  eyes: EyeSpec[]
  /** silhouette flaps per bone */
  flaps: Flap[][]
  /** each bone's pivot (rest) */
  pivots: V3[]
  /** the mouth (rest): where the food goes */
  mouth: V3
  /** how far the shell drops to the ground when the snail hides */
  drop: number
}

/** The upper and lower tentacles: tubes from a root on the head (found on the head's surface), a slight forward bow,
 * a knob at the end (the upper ones' eye seats in it). */
function tentacles(s: Shape, f: Field) {
  const parts: Part[] = []
  const meta: { name: string; root: V3; tip: V3; dir: V3; len: number; upper: boolean; side: number }[] = []
  for (const side of [1, -1]) {
    for (const upper of [true, false]) {
      const t = upper ? s.upper : s.lower
      const root = add(hitSurface(f, s.head.c, mirror(t.at, side), 0.5).p, norm(mirror(t.at, side)), -0.012)
      const dir = norm(mirror(t.dir, side))
      const tip = add(root, dir, t.len)
      const name = `tent${upper ? 'U' : 'L'}${side === 1 ? 'L' : 'R'}`
      if (upper) {
        const u = s.upper
        // a gentle forward bow at the middle
        const mid = add(add(root, dir, u.len * 0.5), [1, 0, 0], u.len * 0.04)
        const below = add(root, dir, u.len * 0.86)
        parts.push(tube(name, [root, mid, below, tip], [u.r[0], u.r[1], u.r[2], u.bulb], 0.035, [0, 1, 0]))
      } else {
        const l = s.lower
        parts.push(tube(name, [root, add(root, dir, l.len * 0.6), tip], [l.r[0], l.r[1], l.bulb], 0.025, [0, 1, 0]))
      }
      meta.push({ name, root, tip, dir, len: t.len, upper, side })
    }
  }
  return { parts, meta }
}

function bodyParts(s: Shape, sp: Spiral) {
  const parts: Part[] = []
  // the foot: a tube along x, flattened, its sole cut flat on the ground (the whole body is, at the end)
  const fx = s.foot.x
  const footPts: V3[] = fx.map(([x]) => [x, s.foot.y, 0])
  const foot = tube('foot', footPts, fx.map(([, r]) => r), 0, [0, 1, 0])
  parts.push(squashed(foot, [0, s.foot.y, 0], [0, 1, 0], s.foot.flat))
  // the mantle collar: a soft plug filling the shell's mouth (a tube along the aperture's facing, just narrower than
  // the hollow so it never shows through the shell's wall), cut off flat at the aperture's cut, which lies down on the
  // foot: nothing soft bulges out under the shell
  const rootP = add(sp.mouth, sp.T0, -sp.rho1 * 0.5)
  // (it runs on along the whorl under the hood, so the hood's hollow is full of body right to its lip)
  const hood = sp.c.slice(sp.n0)
  const plug = tube(
    'mantle',
    [add(rootP, sp.T0, -sp.rho1 * 0.3), rootP, ...hood],
    [sp.rho1 * 0.72, sp.rho1 * 0.72, ...sp.r.slice(sp.n0).map((r) => r * 0.74)],
    0.03,
  )
  // (cut off flat at the aperture's cut, which lies on the foot)
  parts.push({ ...plug, dist: (x, y, z) => Math.max(plug.dist(x, y, z), dot(sub([x, y, z], sp.mouth), sp.N)) })
  // the neck along the foot's top, from inside the shell's mouth into the head (no higher than the foot's back under
  // the shell)
  const neck0: V3 = [Math.min(s.neck.pts[0]![0], rootP[0]), s.neck.pts[0]![1], 0]
  parts.push(tube('neck', [neck0, ...s.neck.pts.slice(1)], s.neck.r, 0.08, [0, 1, 0]))
  parts.push(ellipsoid('head', s.head.c, s.head.r, 0.1))
  return { parts, rootP }
}

const GROUP_OF: Record<string, number> = { foot: 0, mantle: 1, neck: 2, head: 3, tentUL: 4, tentUR: 5, tentLL: 6, tentLR: 7 }
const GROUPS = 8
const SKIN_TAU = 0.025

function skinner(s: Shape, parts: Part[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const chain = [0, 0, 0]
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  const tents = ['tentUL', 'tentUR', 'tentLL', 'tentLR'].map((n) => parts.find((q) => q.name === n)!)
  const st = s.stations
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (len(sub(p, q.bc)) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    // the foot: between its stations by x
    const wf = e[0]! / sum
    const x = p[0]
    if (x <= st[0]!) w[STATION0] = wf
    else if (x >= st[st.length - 1]!) w[STATION0 + st.length - 1] = wf
    else
      for (let i = 1; i < st.length; i++)
        if (x <= st[i]!) {
          const k = (x - st[i - 1]!) / (st[i]! - st[i - 1]!)
          w[STATION0 + i - 1] = wf * (1 - k)
          w[STATION0 + i] = wf * k
          break
        }
    w[ROOT_BONE] = e[1]! / sum
    w[NECK_BONE] = e[2]! / sum
    w[HEAD_BONE] = e[3]! / sum
    // the tentacles: along their chains
    tents.forEach((q, i) => {
      const wt = e[4 + i]! / sum
      if (wt < 1e-5) return
      q.info(...p, info)
      if (i < 2) {
        chainWeights(UPPER_KNOTS, info.t, chain)
        UPPER[i]!.forEach((b, j) => (w[b]! += wt * chain[j]!))
      } else {
        chainWeights(LOWER_KNOTS, info.t, chain)
        LOWER[i - 2]!.forEach((b, j) => (w[b]! += wt * chain[j]!))
      }
    })
    // the lower lip: the jaw takes all of it, whatever else held it
    const j = jawShare(p)
    if (j > 1e-4) {
      for (let b = 0; b < w.length; b++) w[b]! *= 1 - j
      w[JAW_BONE] = w[JAW_BONE]! + j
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
    let sum = 0
    for (let j = 0; j < 4; j++) sum += w[order[j]!]!
    for (let j = 0; j < 4; j++) {
      idx[v * 4 + j] = order[j]!
      wt[v * 4 + j] = w[order[j]!]! / sum
    }
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4))
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wt, 4))
}

/** `simplify`: null keeps the mesher's full grid (?mesh=full). */
export function buildCaracol(variant: Variant, palette: Variant, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Caracol {
  const s = SHAPES[variant]
  const sp = spiral(s.shell, s)
  const { parts: core, rootP } = bodyParts(s, sp)
  const coreField = fieldOf(core)
  const { parts: tparts, meta } = tentacles(s, coreField)
  const parts = [...core, ...tparts]
  const plain = fieldOf(parts)
  const fc = face(
    s,
    plain,
    meta.filter((m) => m.upper).map((m) => ({ c: m.tip, dir: m.dir })),
  )
  const carved = fc.carve(plain)
  // nothing below the ground: the sole is cut flat
  const f: Field = (x, y, z) => -smin(-carved(x, y, z), y, 0.012)

  // ── the body mesh ──
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - 0.03)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + 0.03)
    }
  min[1] = Math.max(min[1]!, -0.02)
  const body = surfaceNets(f, min, max, MESH_H)
  const weights = skinner(s, parts, fc.jawShare)
  const pos = body.attributes.position as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    ink[i] = fc.inkAt(p)
    const l = fc.lineAt(p)
    inkLine.set(l, i * 4)
    lock[i] = (ink[i]! < INK_KEEP && ink[i]! > -INK_KEEP) || Math.hypot(l[0], l[1], l[2]) < INK_KEEP ? 1 : 0
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  addSkin(body, weights)
  const tiles = paintBody(s, parts, min, max)

  // ── the shell mesh ──
  const sh = shellField(sp)
  const shell = surfaceNets(sh.field, sh.min, sh.max, SHELL_H)
  const spos = shell.attributes.position as THREE.BufferAttribute
  const sInk = new Float32Array(spos.count)
  const sLock = new Uint8Array(spos.count)
  const q: ShellInfo = { th: 0, s: 0, a: 0, rho: 0, suture: 1, inside: false, lip: false }
  const apexTh = -sp.spec.turns * TAU + TAU * 0.35
  for (let i = 0; i < spos.count; i++) {
    const p: V3 = [spos.getX(i), spos.getY(i), spos.getZ(i)]
    sh.info(p, q)
    // the suture: a thin dark line along the crease, none on the lip or inside, nor up at the apex's tiny turns
    sInk[i] = q.inside || q.lip || q.th < apexTh ? 1 : q.suture * 0.6 - 0.0035
    // the lip's cut edge keeps the fine mesh (thinned, its underside shreds)
    sLock[i] = Math.abs(sh.endCut(p)) < 0.012 || sh.torus(p) < 0.006 ? 1 : 0
  }
  shell.setAttribute('ink', new THREE.BufferAttribute(sInk, 1))
  const sIdx = new Uint16Array(spos.count * 4)
  const sW = new Float32Array(spos.count * 4)
  for (let i = 0; i < spos.count; i++) {
    sIdx[i * 4] = SHELL_BONE
    sW[i * 4] = 1
  }
  shell.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sIdx, 4))
  shell.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sW, 4))
  const shellTiles = paintShell(palette, sp, sh)

  // ── pivots ──
  const pivots: V3[] = BONES.map(() => [0, 0, 0] as V3)
  pivots[SHELL_BONE] = rootP
  pivots[ROOT_BONE] = rootP
  s.stations.forEach((x, i) => (pivots[STATION0 + i] = [x, 0, 0]))
  pivots[NECK_BONE] = [s.neck.pts[1]![0], s.foot.y, 0]
  pivots[HEAD_BONE] = add(s.head.c, [-s.head.r[0] * 0.55, -s.head.r[1] * 0.35, 0])
  pivots[JAW_BONE] = fc.jawHinge
  for (const m of meta) {
    const i = (m.side === 1 ? 0 : 1)
    if (m.upper) UPPER[i]!.forEach((b, j) => (pivots[b] = add(m.root, m.dir, m.len * UPPER_KNOTS[j]!)))
    else LOWER[i]!.forEach((b, j) => (pivots[b] = add(m.root, m.dir, m.len * LOWER_KNOTS[j]!)))
  }

  // ── flaps ──
  const pal = PALETTES[palette].colors
  const eyeAvoid = fc.eyes.map((e) => e.p)
  const bodyFlaps = outlineFlaps(
    body,
    flapSettings,
    (p) => {
      if (eyeAvoid.some((e) => len(sub(p, e)) < 0.1) || len(sub(p, fc.mouth)) < 0.12 || fc.slitAt(p) < 0.02) return null
      const r = regionAt(tiles, p)
      if (r !== 'body' && r !== 'ridge') return null
      const b = dominant(weights(p))
      if (b === HEAD_BONE || b === JAW_BONE || b >= 12) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP_BODY ? pal[r] : null
    },
    () => [-1, -0.2, 0],
    17,
  )
  const shellFlaps = outlineFlaps(
    shell,
    flapSettings,
    (p) => {
      const r = regionAt(shellTiles, p)
      if (r === 'lip' || r === 'inside') return null
      return hash(Math.round(p[0] * 991), Math.round(p[1] * 991), Math.round(p[2] * 991), 5) < FLAP_KEEP_SHELL ? pal[r] : null
    },
    () => [0, -1, 0],
    23,
  )
  const flaps: Flap[][] = BONES.map(() => [])
  for (const fl of bodyFlaps) {
    // the sole's underside: none
    if (fl.n[1] < -0.4) continue
    if (fl.n[1] > 0.6) {
      fl.scale *= 0.7
      fl.lift *= 0.5
    }
    flaps[dominant(weights(fl.p))]!.push(fl)
  }
  for (const fl of shellFlaps) {
    fl.scale *= 0.85
    flaps[SHELL_BONE]!.push(fl)
  }

  // the hidden shell rests on the ground
  let low = Infinity
  for (let i = 0; i < spos.count; i++) low = Math.min(low, spos.getY(i))
  const drop = Math.max(0, low - 0.004)

  return {
    body: simplify ? simplifyMesh(body, simplify, lock) : body,
    shell: simplify ? simplifyMesh(shell, SHELL_SIMPLIFY, sLock) : shell,
    tiles,
    shellTiles,
    eyes: fc.eyes,
    flaps,
    pivots,
    mouth: fc.mouth,
    drop,
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface CaracolPose {
  /** the foot stretched along its length (about the shell; 1 = rest) */
  stretch: number
  /** the sole's ripple: its phase (rad) and size (0 = still) */
  wavePhase: number
  wave: number
  /** neck raise and head nod (rad, + = up), head turn (+ = toward the snail's left) */
  neck: number
  nod: number
  headYaw: number
  /** the shell's rock (rad: roll about x, pitch about z) and lift */
  shellRock: [number, number]
  shellLift: number
  /** per tentacle [left, right]: lean back (rad), splay outward (rad) and how far out it is (1 = out, 0 = in) */
  upPitch: [number, number]
  upSplay: [number, number]
  upExt: [number, number]
  lowPitch: [number, number]
  lowSplay: [number, number]
  lowExt: [number, number]
  /** the lower lip drops (rad) */
  jaw: number
  /** 0 out … 1 pulled into the shell */
  hide: number
}

export const FROZEN: CaracolPose = {
  stretch: 1,
  wavePhase: 0,
  wave: 0,
  neck: 0,
  nod: 0,
  headYaw: 0,
  shellRock: [0, 0],
  shellLift: 0,
  upPitch: [0, 0],
  upSplay: [0, 0],
  upExt: [1, 1],
  lowPitch: [0, 0],
  lowSplay: [0, 0],
  lowExt: [1, 1],
  jaw: 0,
  hide: 0,
}

/** How much of each motion (1 = as designed) and the rate (× the clip's). */
export interface CaracolAmount {
  waves: number
  stretch: number
  shell: number
  tentacles: number
  head: number
  jaw: number
  rate: number
}
export const CARACOL_AMOUNT: CaracolAmount = { waves: 1, stretch: 1, shell: 1, tentacles: 1, head: 1, jaw: 1, rate: 1 }

/** one glide cycle (s): slow */
const GLIDE = 2.6

/** A smooth, steady glide on the spot: a faint muscle ripple runs along the foot from tail to head, the body never
 * pumps, stretches or bobs, the head stays level (only a slow look round), the shell rides steady with a slight sway,
 * the eye stalks sway gently feeling the way. */
export function glidePose(t: number, headYaw = 0, a: CaracolAmount = CARACOL_AMOUNT): CaracolPose {
  const ph = (TAU * t * a.rate) / GLIDE
  return {
    ...FROZEN,
    wavePhase: ph * 2,
    wave: a.waves,
    headYaw: headYaw + a.head * 0.05 * Math.sin(ph * 0.25),
    shellRock: [a.shell * 0.014 * Math.sin(ph * 0.5 + 0.4), 0],
    upPitch: [a.tentacles * (-0.1 + 0.05 * Math.sin(ph * 0.5)), a.tentacles * (-0.1 + 0.05 * Math.sin(ph * 0.5 + 1.3))],
    upSplay: [a.tentacles * 0.05 * Math.sin(ph * 0.35), a.tentacles * 0.05 * Math.sin(ph * 0.35 + 2)],
    lowPitch: [a.tentacles * 0.06 * Math.sin(ph * 0.5), a.tentacles * 0.06 * Math.sin(ph * 0.5 + 1.5)],
    lowSplay: [0, 0],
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

/** one idle loop (s) */
const IDLE = 6
/**
 * Resting: a slow breath in the foot, the eye stalks feeling about (each bends its own way, held, then another), the
 * right one drawing in halfway and stretching out again, the short lower ones tapping down.
 */
export function idlePose(t: number, headYaw = 0, a: CaracolAmount = CARACOL_AMOUNT): CaracolPose {
  const u = (t * a.rate) % IDLE
  const breath = Math.sin((TAU * t) / 3.4)
  const look = (o: number) => keyed([[0, 0], [0.8, 1], [1.8, 1], [2.4, -0.6], [3.4, -0.6], [4.2, 0.4], [5.2, 0.4], [6, 0]], (u + o) % IDLE)
  const retract = keyed([[1.6, 1], [2.2, 0.5], [3.0, 0.5], [3.8, 1]], u)
  const tap = (o: number) => Math.max(0, Math.sin(TAU * ((u + o) / 1.5))) ** 3
  return {
    ...FROZEN,
    stretch: 1 + a.stretch * 0.008 * breath,
    neck: a.head * (0.02 * breath + 0.04 * look(0.5)),
    nod: a.head * 0.03 * look(1.1),
    headYaw: headYaw + a.head * 0.12 * look(0.2),
    shellRock: [a.shell * 0.012 * breath, 0],
    upPitch: [a.tentacles * (-0.25 * look(0) + 0.05), a.tentacles * (0.2 * look(1.5) - 0.05)],
    upSplay: [a.tentacles * 0.22 * look(2.3), a.tentacles * -0.18 * look(0.9)],
    upExt: [1, 1 - a.tentacles * (1 - retract)],
    lowPitch: [a.tentacles * 0.35 * tap(0), a.tentacles * 0.35 * tap(0.7)],
    lowSplay: [a.tentacles * 0.1 * look(1), a.tentacles * 0.1 * look(2)],
  }
}

/** one meal (s): head up, down onto the leaf, four nibbles, up chewing, a pause */
export const EAT = 6.4
/** the nibbles: when each opens (s) — the leaf loses a bite as each one shuts */
export const NIBBLES = [1.55, 2.25, 2.95, 3.65]
/** how long a nibble opens and shuts (s) */
const NIBBLE = { open: 0.28, shut: 0.16 }
/** the jaw: wide for each nibble, a little while chewing */
const JAW_OPEN = { bite: 0.68, chew: 0.3 }

/**
 * Eating a paper leaf: the head lifts and the eye stalks lean forward (–0.7 s), it lowers onto the leaf's edge
 * (–1.4 s), nibbles four times (the lower lip pulling down wide, a dark mouth, then shutting with a small tug), and
 * comes back up, chewing.
 */
export function eatPose(t: number, headYaw = 0, a: CaracolAmount = CARACOL_AMOUNT, nod = 0.17): CaracolPose {
  const u = (t * a.rate) % EAT
  const down = keyed([[0.7, 0], [1.4, 1], [4.1, 1], [4.8, 0]], u)
  const lift = keyed([[0, 0], [0.6, 1], [1.2, 0], [4.4, 0], [4.9, 0.6], [5.6, 0]], u)
  let bite = 0
  let tug = 0
  for (const at of NIBBLES) {
    const x = u - at
    if (x < 0 || x > NIBBLE.open + NIBBLE.shut + 0.2) continue
    bite = Math.max(bite, x < NIBBLE.open ? smooth(0, NIBBLE.open, x) : 1 - smooth(NIBBLE.open, NIBBLE.open + NIBBLE.shut, x))
    tug = Math.max(tug, smooth(NIBBLE.open, NIBBLE.open + 0.1, x) * (1 - smooth(NIBBLE.open + 0.1, NIBBLE.open + 0.3, x)))
  }
  const chewOn = smooth(4.6, 4.8, u) * (1 - smooth(5.6, 5.9, u))
  const chew = chewOn * (0.5 - 0.5 * Math.cos(TAU * 2.2 * (u - 4.6)))
  const breath = Math.sin((TAU * t) / 3.4)
  return {
    ...FROZEN,
    stretch: 1 + a.stretch * (0.008 * breath + 0.02 * down),
    neck: a.head * (0.07 * lift - 0.03 * down),
    nod: a.head * (0.05 * lift - nod * down + 0.03 * tug),
    headYaw: headYaw * (1 - down),
    shellRock: [a.shell * 0.01 * breath, a.shell * 0.02 * down],
    upPitch: [a.tentacles * (-0.15 * down - 0.1 * lift), a.tentacles * (-0.15 * down - 0.1 * lift)],
    upSplay: [a.tentacles * 0.06 * down, a.tentacles * 0.06 * down],
    lowPitch: [a.tentacles * (0.12 * down), a.tentacles * (0.12 * down)],
    lowSplay: [a.tentacles * 0.25 * down, a.tentacles * 0.25 * down],
    jaw: a.jaw * (JAW_OPEN.bite * bite + JAW_OPEN.chew * chew),
  }
}

/** one hide (s) */
export const HIDE = 6
/**
 * Hiding: the tentacles draw in along their own length (–0.8 s), the body pulls back into the shell, which settles on
 * the ground (–1.8 s), holds, then peeks out (–4.2 s) and the tentacles stretch out again (–5.2 s).
 */
export function hidePose(t: number, headYaw = 0, a: CaracolAmount = CARACOL_AMOUNT): CaracolPose {
  const u = (t * a.rate) % HIDE
  const tin = keyed([[0, 0], [0.8, 1], [4.1, 1], [5.2, 0]], u)
  const body = keyed([[0.5, 0], [1.8, 1], [3.0, 1], [4.2, 0]], u)
  // a little shudder as it settles
  const settle = Math.exp(-(((u - 1.85) / 0.12) ** 2))
  return {
    ...FROZEN,
    neck: -0.08 * tin * a.head,
    nod: -0.05 * tin * a.head,
    headYaw: headYaw * (1 - tin),
    upExt: [1 - tin * a.tentacles, 1 - tin * a.tentacles],
    lowExt: [1 - tin * a.tentacles, 1 - tin * a.tentacles],
    upPitch: [0.25 * tin, 0.25 * tin],
    shellRock: [a.shell * 0.04 * settle, a.shell * -0.03 * settle],
    hide: body,
  }
}

/** Sets the rig's bones (in BONES order) to a pose; `pivots` are the model's rest pivots, `drop` its hidden shell's
 * drop. */
export function applyPose(bones: THREE.Bone[], pose: CaracolPose, pivots: V3[], drop: number) {
  const P = (i: number) => pivots[i]!
  const local = (i: number): V3 => {
    const pp = BONE_PARENT[i]! < 0 ? ([0, 0, 0] as V3) : P(BONE_PARENT[i]!)
    return sub(P(i), pp)
  }
  const sink = -drop * smooth(0.25, 1, pose.hide)
  const shell = bones[SHELL_BONE]!
  shell.position.set(...local(SHELL_BONE))
  shell.position.y += pose.shellLift + sink
  shell.rotation.set(pose.shellRock[0], 0, pose.shellRock[1])
  // the body follows the shell down as it hides, shrinking into its mouth
  const root = bones[ROOT_BONE]!
  root.position.set(...local(ROOT_BONE))
  root.position.y += sink
  const k = 1 - 0.92 * pose.hide
  root.scale.setScalar(k)
  // the foot's stations: stretched about the shell, each rippling faintly (a few thousandths forward and back, its
  // back swelling a hair: a subtle wave down the sole, never a pump)
  const n = 6
  for (let i = 0; i < n; i++) {
    const b = bones[STATION0 + i]!
    const l = local(STATION0 + i)
    const x = P(STATION0 + i)[0]
    const ph = pose.wavePhase - 9 * x
    b.position.set(l[0] * pose.stretch + pose.wave * 0.003 * Math.sin(ph), l[1], l[2])
    const bulge = 1 + pose.wave * 0.018 * (0.5 + 0.5 * Math.sin(ph + 0.7))
    b.scale.set(1, bulge, 1 + (bulge - 1) * 0.3)
  }
  const neck = bones[NECK_BONE]!
  const nl = local(NECK_BONE)
  neck.position.set(nl[0] * pose.stretch, nl[1], nl[2])
  neck.rotation.set(0, 0, pose.neck)
  const head = bones[HEAD_BONE]!
  head.position.set(...local(HEAD_BONE))
  head.rotation.set(0, -pose.headYaw, pose.nod, 'YZX')
  const jaw = bones[JAW_BONE]!
  jaw.position.set(...local(JAW_BONE))
  // (shut, the lower lip is pressed up against the upper one: JAW_SHUT closes the slit's gap at the front)
  jaw.rotation.set(0, 0, JAW_SHUT - pose.jaw)
  // the tentacles telescope: each bone's offset from its parent shrinks with the extension, so the stalk shortens along
  // its own length; the tip (and its eye) shrinks only over the last part, so it ends as a small bump on the head
  for (let side = 0; side < 2; side++) {
    const sgn = side === 0 ? 1 : -1
    const up = UPPER[side]!
    const e = Math.max(0, Math.min(1, pose.upExt[side]!))
    const ue = 0.08 + 0.92 * e
    up.forEach((b, j) => {
      const bone = bones[b]!
      const l = local(b)
      if (j === 0) bone.position.set(...l)
      else bone.position.set(l[0] * ue, l[1] * ue, l[2] * ue)
      // the bend spread along the stalk
      const share = j === 0 ? 0.5 : 0.25
      bone.rotation.set(sgn * pose.upSplay[side]! * share, 0, pose.upPitch[side]! * share)
      bone.scale.setScalar(j === 2 ? 0.25 + 0.75 * smooth(0, 0.45, e) : 1)
    })
    const lo = LOWER[side]!
    const le = Math.max(0, Math.min(1, pose.lowExt[side]!))
    lo.forEach((b, j) => {
      const bone = bones[b]!
      const l = local(b)
      const f = 0.1 + 0.9 * le
      if (j === 0) bone.position.set(...l)
      else bone.position.set(l[0] * f, l[1] * f, l[2] * f)
      bone.rotation.set(sgn * pose.lowSplay[side]! * 0.5, 0, -pose.lowPitch[side]! * 0.5)
      bone.scale.setScalar(j === 1 ? 0.35 + 0.65 * smooth(0, 0.5, le) : 1)
    })
  }
}
