// PROTOTYPE — la vaca, the piñata dairy cow, built procedurally once, standing, then posed by bones.
//   v3 variants (?variant=A|B|C, VACA_VARIANTS; buildVaca's 4th argument, baked separately): three structurally
//             different heads and necks on the same body — A hung head (a clear slim neck out of the shoulders, the head
//             hung from its end with the face ~45° down, a throat latch, a thin dewlap; cream head, eye patches),
//             B toy head (a short thick neck under a raised collar ruff, a domed skull with a short upright face and a
//             big pad; a forelock tuft), C proud head (a long neck rising ~30°, the head high, face ~50° down, a deep
//             dewlap; a chocolate head with a white blaze, the neck cream). The notes below predate them.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a long deep barrel (a rounded box with soft corners: a
//             straight topline, a square rump with gentle hip and pin bones, a deep chest and a belly swelling under
//             it), a short thick neck carried nearly level with a dewlap hanging under the throat, a big wedge head in
//             front of the chest (a wide poll, round jowls, the face narrowing under the eyes and flaring into a wide
//             nose pad), short ivory horns curving up from the poll's corners, broad cupped ears straight out sideways
//             under them, four sturdy legs (the hind ones with a thigh down to the stifle and a hock angled back) on
//             cloven hooves cut flat on the ground, a small udder between the hind legs and a thin tail hanging straight
//             down from a high tailhead, all blended with smooth-min. Eye sockets, the mouth (one narrow slit from cheek
//             to cheek under the nose pad, between small upper and lower lip beads, with a thin ink line, opening onto a
//             dark mouth pocket) and two comma nostrils on the nose pad's upper corners are carved into it.
//             Vaca space: +x forward (muzzle), +y up (the ground is y = 0), +z the vaca's left.
//             The mesher's even grid is then thinned (../paper/simplify.ts), with the mouth's and nostrils' ink and
//             shading pinned at full resolution.
//   regions — a 3D grid of regions painted per part (cream paper with big chocolate patches, a pink muzzle, inner ears
//             and udder, a festive collar round the neck); ../paper/tileMaterial.ts lays paper tiles over it, one
//             region per tile, so edges step like cut paper. Hooves and horns stay bare.
//   skin    — body vertices are weighted to 15 bones (root, neck, head, both ears, tail, an upper and a lower bone
//             per leg, and the jaw) by how near they are to each group of parts, so joints bend smoothly; the jaw
//             takes what lies under the mouth's slit, so the lips part along it.
//   flaps   — tile-sized paper sheets at the silhouette only (../paper/flaps.ts outline mode), sparse, plus fixed
//             paper cards: the tail's switch.
//   bell    — where the cencerro hangs (under the throat, on the collar); the stage hangs a lathe bell there.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps, seeded } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/**
 * The vaca is drawn in the numbers below at withers ≈ 1.0 and built this much bigger (withers ≈ 1.5, horn tips ≈ 2.2
 * in fox units): the heaviest animal in the garden, the fox reaching about its elbow. Only the field is scaled; the
 * mesher's cells, the paper's tiles and region cells and the flaps stay the fox's size in world units, so its paper
 * reads the same as every other animal's. Everything this file exports is in world units.
 */
export const VACA_SCALE = 1.5
/** Paper tile size — the fox's paper (world units; the vaca stands on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.0227
/** Mesher cell size: the burro's 0.011 in drawn units, so the mesh is as fine relative to the model as every other
 * animal's (at 0.011 world the 1.5× body had 2.25× the cells: ~92k triangles after simplifying, against 34–51k). */
const MESH_H = 0.011 * VACA_SCALE
/**
 * The body's simplification: the surface moves at most 0.004 (a quarter of a mesher cell), 136k → 46k triangles
 * (0.002 kept 75k; the other four-legged animals are 34–51k). The normals' weight is what the tiles need (below 8 the
 * paper along a colour edge picks up notches of the neighbouring plane's tiles).
 */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.004, weights: { normal: 8, planeBias: 4 } }
/** Vertices this close to an ink feature (nostril ink, the mouth's ink line) keep the fine mesh's spacing. */
const INK_KEEP = 0.03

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

/**
 * The legs are longer than the numbers below draw them: the heights between `from` and `to` (drawn units: the cannons,
 * knees and hocks, the tail's end and the teats) are stretched smoothly so everything above stands `by` higher, and the
 * belly-to-ground clearance is about the body's depth, as in side-holstein.jpg (drawn, the legs were ~0.85 of it: a
 * short-legged, dachshund cow). Only the field is warped; every lookup maps a built point back to the drawn numbers
 * (toDrawn) and every export maps a drawn point up to the built one (toWorld), so the head, the paint and the bones are
 * all still placed by the numbers below.
 */
const LEG_STRETCH = { from: 0.12, to: 0.42, by: 0.1 }
const stretchRamp = (y: number) => smooth(LEG_STRETCH.from, LEG_STRETCH.to, y)
/** drawn height → built height (drawn units): monotone, its slope 1 … 1.4 */
const liftY = (y: number) => y + LEG_STRETCH.by * stretchRamp(y)
/** built height (drawn units) → drawn height */
const dropY = (Y: number) => {
  if (Y <= LEG_STRETCH.from) return Y
  if (Y >= LEG_STRETCH.to + LEG_STRETCH.by) return Y - LEG_STRETCH.by
  let lo = Y - LEG_STRETCH.by
  let hi = Y
  for (let i = 0; i < 26; i++) {
    const m = (lo + hi) / 2
    if (liftY(m) < Y) lo = m
    else hi = m
  }
  return (lo + hi) / 2
}
/** a drawn point → world units (built VACA_SCALE bigger, the legs stretched), and back */
const toWorld = (p: V3): V3 => [p[0] * VACA_SCALE, liftY(p[1]) * VACA_SCALE, p[2] * VACA_SCALE]
const toDrawn = (w: V3): V3 => [w[0] / VACA_SCALE, dropY(w[1] / VACA_SCALE), w[2] / VACA_SCALE]

/** A box with rounded edges (radius r round a core box of half-extents b), stretched `sz` times side to side, so its
 * cross-section is a soft dome rather than a crate's square corners. */
function roundBox(name: string, c: V3, b: V3, r: number, k: number, sz = 1): Part {
  return {
    name,
    k,
    bc: c,
    br: (Math.hypot(...b) + r) * sz,
    dist(x, y, z) {
      const qx = Math.abs(x - c[0]) - b[0]
      const qy = Math.abs(y - c[1]) - b[1]
      const qz = Math.abs(z - c[2]) / sz - b[2]
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r
    },
    info(x, y, z, out) {
      out.t = ((x - c[0]) / (b[0] + r) + 1) / 2
      out.a = Math.atan2(z - c[2], y - c[1])
      out.r = Math.hypot(y - c[1], z - c[2])
    },
  }
}

/** A superellipsoid ((|x/rx|ⁿ + |y/ry|ⁿ)^(m/n) + |z/rz|ᵐ = 1): n = m = 2 is an ellipsoid, larger squarer, a box with
 * round corners and gently domed faces; `n` squares its side profile (x, y), `m` its section across (z). The distance
 * is the first-order estimate (the level's value over its gradient). */
function superEllipsoid(name: string, c: V3, r: V3, n: number, m: number, k: number): Part {
  return {
    name,
    k,
    bc: c,
    br: Math.hypot(...r),
    dist(x, y, z) {
      const q = [(x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]].map(Math.abs) as V3
      const A = q[0] ** n + q[1] ** n
      const F = (A ** (m / n) + q[2] ** m) ** (1 / m)
      if (F < 1e-9 || A < 1e-12) return F - 1
      // ∂F/∂q: F^(1−m) · A^(m/n−1) · qᵢ^(n−1) across x and y, F^(1−m) · q_z^(m−1) along z
      const a = F ** (1 - m) * A ** (m / n - 1)
      const g = Math.hypot((a * q[0] ** (n - 1)) / r[0], (a * q[1] ** (n - 1)) / r[1], (F ** (1 - m) * q[2] ** (m - 1)) / r[2])
      return (F - 1) / g
    },
    info(x, y, z, out) {
      out.t = ((x - c[0]) / r[0] + 1) / 2
      out.a = Math.atan2(z - c[2], y - c[1])
      out.r = Math.hypot(y - c[1], z - c[2])
    },
  }
}

// ── shape ───────────────────────────────────────────────────────────────────
/**
 * The barrel: a long, deep rounded box from the chest to the loin, stretched side to side (`sz`) so that from behind
 * its top is a soft wide dome falling away to the flanks, not a flat plateau with a rim; the topline runs straight from
 * the withers (y ≈ 1.02) on over the rump (below) to the tailhead; with the rump about 1.4 long and 0.58 wide.
 */
const BARREL = { c: [0.03, 0.785, 0] as V3, b: [0.41, 0.045, 0.04] as V3, r: 0.19, sz: 1.32 }
/**
 * The rump: the barrel stops short of it and a big superellipsoid (`n`) carries the hindquarter on: squarer than an
 * ellipsoid, so from the side the top rear corner at the pins is a soft corner over a rear that drops nearly upright
 * under the tailhead, and from behind the rump's top is broad at the hips with rounded corners (an ellipsoid's back fell
 * away in one round from the tailhead: a sausage's end from the side, a pear from behind), but not a box's hard edges
 * (the first draft's box end read as a brick's flat back). Across (`m` 2) it is round, so from behind the rump falls
 * away softly from the spine to the hooks (squarer across it read as a table top with hard shoulders at the hooks).
 */
const RUMP = { c: [-0.47, 0.765, 0] as V3, r: [0.29, 0.255, 0.3] as V3, n: 4, m: 2, k: 0.07 }
/** the belly hanging under it (lowest mid-body at y ≈ 0.45, rising to the flank before the udder and to the girth
 * behind the elbows; wider than the back: the barrel's spring) and the deep, broad chest in front */
const BELLY = { c: [-0.1, 0.695, 0] as V3, r: [0.42, 0.215, 0.36] as V3, k: 0.13 }
const BREAST = { c: [0.5, 0.69, 0] as V3, r: [0.17, 0.2, 0.335] as V3, k: 0.1 }
/** the hip bones (hooks): small soft masses at the rump's top front corners, a little under the topline and blended
 * wide (bigger and higher, they squared the rump's top off into a plateau with hard shoulders); the pin bones: smaller,
 * closer together at its top back corners, either side of the tail's root */
const HOOK = { c: [-0.43, 0.93, 0.19] as V3, r: [0.1, 0.05, 0.08] as V3, k: 0.12 }
const PIN = { c: [-0.68, 0.925, 0.11] as V3, r: [0.075, 0.052, 0.065] as V3, k: 0.07 }
/** the neck: short, thick, out of the shoulders forward and only a little up into the back of the head */
const NECK_PTS: V3[] = [
  [0.42, 0.8, 0],
  [0.65, 0.9, 0],
  [0.87, 1.01, 0],
]
const NECK_R = [0.245, 0.21, 0.18]
const BASE_NECK_R = [...NECK_R]
/** the dewlap: a soft fold of skin hanging under the neck in one continuous drape from under the jaw down to the
 * brisket: a long ellipsoid (thinner side to side than the neck) lying along the chord from the back of the jaw to the
 * brisket, its upper end filling the throat behind the jaw (without it the throat was a deep notch between jaw and neck)
 * and its lower edge bellying a little below the chord, so the under-neck profile is one gentle convex curve (hung
 * straight down it read as a lump at the brisket behind a pinched throat); nearly as wide as the neck's underside and
 * blended wide, so the neck's section is one soft oval (a thin keel under a round neck stepped the surface in, and the
 * collar's bands jogged across the step: an S-kink three-quarter) */
const DEWLAP = { c: [0.8, 0.61, 0] as V3, r: [0.24, 0.105, 0.14] as V3, along: norm([-0.85, -0.52, 0]), k: 0.1 }
/** the throat: the dewlap's upper end, a soft fill under the back of the jaw (lying along the jaw line), so the head's
 * underside runs from the chin back and a little up in one clean jaw line into the throat and on down the dewlap to the
 * brisket (without it the throat was a deep U notch between a round chin and the neck: a double chin on a thin throat);
 * narrower than the jaw, so head-on it hides under it */
const THROAT = { c: [1.04, 0.64, 0] as V3, r: [0.15, 0.085, 0.12] as V3, along: norm([-0.9, -0.42, 0]), k: 0.1 }
/** and a soft fill where the neck's underside, the dewlap's top and the throat meet (since the neck grew longer, a
 * dent there, on the throat's side, gathered the tiles into a whirl round a pit) */
const THROAT_FILL = { c: [0.85, 0.78, 0] as V3, r: [0.15, 0.12, 0.165] as V3, k: 0.1 }
/** v3: whether the variant has a throat / a throat fill; its raised collar ruff; its skull's dome factor */
let THROAT_ON = true
let FILL_ON = true
let RUFF: [number, number, number, number, number, number] | null = null
let DOME = 1

/** The head's frame: its centre (the cranium) and pitch (+ = muzzle up); the face slopes down ~46° from the poll to the
 * nose, a cow's wedge (level, the round pad read as a pig's snout pointing ahead). */
const HEAD_C: V3 = [1.03, 1.12, 0]
const HEAD_C0: V3 = [...HEAD_C]
let HEAD_PITCH = -0.8
/** the whole head is drawn this much bigger than its head-local numbers: cute, not realistic */
let HEAD_K = 1.16
/** the shape's settings over BASE_V (v2 r4's chosen B): `pitch` extra nose-down about the poll (rad), `neckDy` the
 * neck's end lower, `wedge` the cattle-wedge resculpt (0..1), `frame` the thick neck, dewlap and deep brisket (0..1) */
const SHAPE = { pitch: 0, neckDy: 0, wedge: 1, frame: 0 }
/** v2 r6: the baseline is r5's C (cattle carriage: the crest continues the topline, drops to the poll at withers
 * height, the head hung in front of the chest) with the neck fix: the neck's middle slim (NECK_R[1] 0.14) and raised by
 * as much (the crest stays), a small throat fill, so a throat latch shows behind B's deeper jowls, and A's dewlap as the
 * neck's underline. The settings: `pitch` extra nose-down about the poll (rad); `neckDx`/`neckDy` the neck's end (and the
 * head) forward/up; `pollDy` the poll up again over the neck's end; `midDy` the neck's mid point up; `neckR` added to the
 * neck's radii (withers, mid, end); `throat` the throat's size; `fill` the throat fill's size; `jowl` the jowls' depth;
 * `dewlap` [dx, dy, extra depth, width ×]; `collar` [cx, cy, dirx, diry] on the neck's axis; `grass` the eat tuft
 * [x, h]; `hood` a chocolate hood over the head and the neck up to the collar; `shoulder` a point-of-shoulder bulge */
type N3 = [number, number, number]
type N4 = [number, number, number, number]
/**
 * v3 (PROTOTYPE, ?variant=A|B|C): three structurally different heads and necks on the same body. Each one sets the
 * neck's spine explicitly ([x, y, r] at the withers, mid and end, drawn), the atlas (`poll`, the head's pivot), the extra
 * nose-down `pitch` over BASE_V's (the face slope is 46° + 12.6° + that·57°), the throat/fill/dewlap masses (drawn;
 * `throat` head-local; null = none), the jowls (`jowl` depth ×, `jowlDc` head-local shift), the skull (`dome` the
 * cranium and poll ×, `faceF` the face's length ×, `pad` the nose pad ×), a raised collar `ruff` (a lens round the
 * neck: [cx, cy, dirx, diry, thickness, radius], null = the collar is paint only), the collar's plane, the paint
 * (`paint`: patch = cream head with the chocolate eye patch; forelock = cream head with a chocolate forelock between the
 * horns; blaze = a chocolate head with a white blaze, the neck cream), the ears' direction, the eyes' extra up-tilt,
 * the graze [neck, nod] and the eat tuft [x, h].
 */
export type VacaVariant = 'A' | 'B' | 'C'
type N2 = [number, number]
interface VariantSpec {
  name: string
  earX: number
  pitch: number
  poll: N2
  neck: [N3, N3, N3]
  throat: { c: N2; r: V3; along: N2 } | null
  fill: { c: N2; r: V3 } | null
  dewlap: { c: N2; r: V3; along: N2; k: number }
  jowl: number
  jowlDc: N2
  dome: number
  faceF: number
  pad: number
  ruff: [number, number, number, number, number, number] | null
  collar: N4
  paint: 'patch' | 'forelock' | 'blaze'
  earDir: N2
  eyeUp: number
  graze: N2
  grass: N2
  shoulder: number
}
export const VACA_VARIANTS: Record<VacaVariant, VariantSpec> = {
  // A · hung head: a clear neck out of the shoulders at the topline, slim behind the skull, descending a little; the
  // head hung from its end, the face ~45° nose-down, the pad at mid-chest height well ahead of the brisket; the deep
  // jowl hangs below the slim neck end (the throat latch), the dewlap a thin fold as the neck's underline
  A: {
    name: 'Hung head',
    earX: 0,
    pitch: 0.23,
    poll: [1.11, 0.85],
    neck: [
      [0.42, 0.8, 0.25],
      [0.78, 0.87, 0.135],
      [1.08, 0.89, 0.085],
    ],
    throat: null,
    fill: null,
    dewlap: { c: [0.77, 0.6], r: [0.16, 0.045, 0.08], along: [-0.668, -0.744], k: 0.08 },
    jowl: 1.1,
    jowlDc: [0, 0],
    dome: 1,
    faceF: 1,
    pad: 1,
    ruff: null,
    collar: [0.8, 0.886, 0.998, 0.05],
    paint: 'patch',
    earDir: [-0.9, -0.25],
    eyeUp: -0.15,
    graze: [-0.4, 0.4],
    grass: [1.36, 0.24],
    shoulder: 1,
  },
  // B · toy head: a short thick neck mostly under a raised collar ruff (a rounded lens in the three stripes, proud of
  // the neck: a toy's neck joint); a compact dome of a head, big forehead, a short broad face held nearly upright
  // (~63° down), a big round pad under the eyes; the bell hangs from the ruff
  B: {
    name: 'Toy head',
    earX: 0,
    pitch: -0.08,
    poll: [0.905, 1.056],
    neck: [
      [0.42, 0.8, 0.25],
      [0.64, 0.92, 0.2],
      [0.84, 1.0, 0.165],
    ],
    throat: null,
    fill: null,
    dewlap: { c: [0.72, 0.72], r: [0.12, 0.05, 0.09], along: [-0.6, -0.8], k: 0.08 },
    jowl: 0.8,
    jowlDc: [0.06, 0.03],
    dome: 1.2,
    faceF: 0.72,
    pad: 1.15,
    ruff: [0.83, 0.995, 0.928, 0.371, 0.065, 0.235],
    collar: [0.771, 0.972, 0.928, 0.371],
    paint: 'forelock',
    earDir: [-0.5, 0.45],
    eyeUp: 0,
    graze: [-1.0, 1.0],
    grass: [1.0, 0.22],
    shoulder: 1,
  },
  // C · proud head: a long tapering neck rising ~30° out of the shoulders, a deep dewlap curve from the jaw to the
  // brisket; the head carried high (poll above the withers), the face ~50° down; chocolate head with a white blaze,
  // the brown ending at the throat latch
  C: {
    name: 'Proud head',
    earX: 0,
    pitch: 0.15,
    poll: [1.01, 1.17],
    neck: [
      [0.42, 0.82, 0.25],
      [0.72, 1.0, 0.155],
      [0.98, 1.2, 0.1],
    ],
    throat: null,
    fill: null,
    dewlap: { c: [0.8, 0.74], r: [0.26, 0.06, 0.085], along: [-0.5, -0.866], k: 0.09 },
    jowl: 1,
    jowlDc: [0, 0],
    dome: 1,
    faceF: 1,
    pad: 1,
    ruff: null,
    collar: [0.66, 0.96, 0.857, 0.514],
    paint: 'blaze',
    earDir: [-0.85, -0.1],
    eyeUp: -0.1,
    graze: [-0.8, 0.5],
    grass: [1.2, 0.23],
    shoulder: 1,
  },
}
let VAR: VariantSpec = VACA_VARIANTS.A
/** Switches the module's head and neck numbers to a variant (module state: one variant per page). */
export function setVacaVariant(v: VacaVariant = 'A') {
  if (VAR === VACA_VARIANTS[v]) return
  VAR = VACA_VARIANTS[v] ?? VACA_VARIANTS.A
  applyShape()
}
/** v2 r3 baseline = r2's A (carriage: pitch −0.22, neck end −0.08 → now −0.12 for a level crest, head +0.04 forward)
 * on r1's B head (0.8, face ×0.78, dy −0.05) and C's barrel; plus B's eyes (wedge's eye numbers) and C's brisket/throat */
const BASE_V = { skull: 0.8, grass: [1.03, 0.3] as const, head: 0.8, face: 0.78, dy: -0.05, belly: 0.08, breast: 0.048, udder: 0.042, legs: 0.06, pitch: -0.22, neckDy: -0.12, headDx: 0.04, collar: [0.74, 0.835, 0.99, 0.08] as const, eyeW: 1, mass: 0.6 }
/** the head size (vs the old head) and face shortening */
let HR = 1
/** the r2 head-shape resculpt (0..1) */
let WEDGE = 0
let FACE_F = 1
const FACE_X0 = 0.05
/** the eyes' and the mouth's scale (r3 A keeps them at the r2 size on a smaller skull) */
let FEAT = 1
/** r3 B: the skull's width and depth factors (a long narrow wedge) */
const SLIM = { w: 1, d: 1 }
export const vacaHeadScale = () => FEAT
let HC = Math.cos(HEAD_PITCH)
let HS = Math.sin(HEAD_PITCH)
/** head-local (x forward along the face, y up off the face, z left) → vaca space */
const hdir = (l: V3): V3 => [l[0] * HC - l[1] * HS, l[0] * HS + l[1] * HC, l[2]]
const hat = (l: V3): V3 => add(HEAD_C, hdir([l[0] > FACE_X0 ? FACE_X0 + (l[0] - FACE_X0) * FACE_F : l[0], l[1], l[2]]), HEAD_K)
const hr = (r: V3): V3 => mul(r, HEAD_K)
/** vaca space → head-local */
const hlocal = (p: V3): V3 => {
  const q = mul(sub(p, HEAD_C), 1 / HEAD_K)
  const x = q[0] * HC + q[1] * HS
  return [x > FACE_X0 ? FACE_X0 + (x - FACE_X0) / FACE_F : x, -q[0] * HS + q[1] * HC, q[2]]
}
const HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
/** how much further (head-local) the face runs from under the eyes to the nose pad than the first drafts had: a cow's
 * long face, a wedge from the poll to the nose (shorter, the pad sat right under the eyes and head-on the head read as a
 * round ball with a pig's snout disc); everything from the pad forward (the pad, the jaw's front, the mouth, the
 * tongue) is placed this much further along */
const SNOUT = 0.1
/** the nose pad (head-local centre and radii): wide and deep, flaring out past the narrower face above it (head-on at
 * least as wide as the face at the eyes: the wedge's broad end) */
const MUZZLE_END: V3 = [0.4 + SNOUT, -0.04, 0]
const MUZZLE_R: V3 = [0.11, 0.128, 0.165]
/** the pad's flare: widest across the nostrils, above the mouth (flared as wide at the mouth's height, the pad's
 * belly hid the smile three-quarter) */
const FLARE = { c: [0.425 + SNOUT, 0.0, 0] as V3, r: [0.085, 0.09, 0.19] as V3 }
/** the face tube and the jaw are squeezed side to side to this much of their round width, so under the eyes the head
 * is narrower than the forehead above and the pad below */
let FACE_SQUEEZE = 0.8
/** the jaw only a little (squeezed as much, the lower lip was a thin sliver of the pad's underside either side of the
 * open mouth, a shell's wall) */
const JAW_SQUEEZE = 0.92
/** the jowls (head-local centre, radii, blend): round and deep at the back of the jaw, narrow side to side */
const JOWL = { c: [-0.05, -0.15, 0] as V3, r: [0.16, 0.15, 0.135] as V3, k: 0.1 }
/** the lower jaw: a tapering tube from under the jowls forward to a full chin under the nose pad, reaching nearly as
 * far forward as the pad so the lower lip is thick all along when the mouth opens, [head-local x, y, radius] at each
 * end */
const JAW_TUBE: [number, number, number][] = [
  [0.04, -0.14, 0.112],
  [0.38 + SNOUT, -0.155, 0.1],
]
/** the jaw's blend: wide enough that the pad and the lower lip make one convex muzzle (the mouth's line then faces
 * out, where it reads as a smile from above and head-on; tucked under, it faced the ground) */
const JAW_K = 0.12
/** the chin: a round mass under the front of the lower lip (head-local centre, radii, blend), so opened the lower jaw
 * is a thick jaw with a chin under the lip, not a thin flat shelf (a duck's bill) */
const CHIN = { c: [0.43 + SNOUT, -0.205, 0] as V3, r: [0.095, 0.055, 0.085] as V3, k: 0.06 }
/**
 * The pink muzzle mask: the nose pad and the lips only, painted from the sculpted parts' own distance (the pad and its
 * flare within `pad` of their ellipsoids, the lower lip within `pad` of LIPS), so its edge follows the pad's curve all
 * round, off any tile plane. The bridge above the pad, the jowls, the chin and the throat stay cream (an arch reaching
 * up the bridge and back under the jaw made the whole front of the head pink: a hippo's or a pig's face, not a cow's).
 */
const MASK = { pad: 0.02 }
/** the lower lip's pink (head-local centre and radii): the front of the jaw just under the mouth line */
const LIPS = { c: [0.43 + SNOUT, -0.17, 0] as V3, r: [0.085, 0.035, 0.12] as V3 }
let MUZZLE = ellipsoid('muzzleEnd', hat(MUZZLE_END), hr(MUZZLE_R), 0.095, HEAD_AXES)
let MUZZLE_FLARE = ellipsoid('muzzleEnd', hat(FLARE.c), hr(FLARE.r), 0.08, HEAD_AXES)
let LIPS_MASK = ellipsoid('lips', hat(LIPS.c), hr(LIPS.r), 0, HEAD_AXES)
/** (`name`: the part the paint found nearest; wherever the pad itself is nearest it is pink, whatever the blends did to
 * the surface there) */
const inMask = (name: string, p: V3, jit: number) =>
  name === 'muzzleEnd' || Math.min(MUZZLE.dist(...p), MUZZLE_FLARE.dist(...p), LIPS_MASK.dist(...p)) + jit * 0.5 < MASK.pad
/** the nose pad's deeper-pink centre: the front of the pad, round the nostrils */
let PAD_CENTRE = ellipsoid('padCentre', hat([0.47 + SNOUT, -0.01, 0]), hr([0.075, 0.085, 0.115]), 0, HEAD_AXES)

/** leg keys, and each leg's hip → … → pastern (left legs at +z) */
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const LEG_X: Record<LegKey, number> = { FL: 0.44, FR: 0.44, BL: -0.5, BR: -0.5 }
const LEG_Z = { F: 0.235, B: 0.21 }
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
/** where the knee (the hind leg's hock) is in legPts: the lower leg's bone turns there; the fetlock's */
const KNEE_I = 3
const FETLOCK_I = 5
/**
 * [x offset, y, radius]: the fore leg a straight sturdy column (a muscled forearm tapering to the knee → cannon →
 * fetlock → pastern); the hind leg from the hip down through a full gaskin that tapers steadily (the thigh's mass
 * carried on down past the stifle: a gaskin that dropped straight from the thigh's bulge to a slim peg read as a pinch
 * under the thigh), angled clearly back to the hock (y ≈ 0.31, the lower leg's rearmost point), then the cannon
 * slanting a little forward (~20°) to the fetlock, as in side-holstein.jpg (upright under a round hock cap it read as
 * a column with a knot; much further forward it stood sickle-hocked, crouching). LEG_STRETCH lengthens all of it below
 * the gaskin.
 */
const LEG_SHAPE: Record<'F' | 'B', [number, number, number][]> = {
  F: [
    [0, 0.62, 0.128],
    [0.005, 0.53, 0.113],
    [0.008, 0.43, 0.098],
    [0.01, 0.29, 0.068],
    [0.012, 0.19, 0.056],
    [0.016, 0.115, 0.064],
    [0.022, 0.09, 0.062],
  ],
  B: [
    [0, 0.7, 0.13],
    [-0.04, 0.52, 0.108],
    [-0.1, 0.41, 0.076],
    [-0.178, 0.31, 0.05],
    [-0.13, 0.2, 0.045],
    [-0.09, 0.115, 0.057],
    [-0.08, 0.09, 0.062],
  ],
}
const legPts = (k: LegKey): V3[] => LEG_SHAPE[k[0] as 'F' | 'B'].map(([dx, y]): V3 => [LEG_X[k] + dx, y, LEG_Z[k[0] as 'F' | 'B'] * legSide(k)])
const legR = (k: LegKey) => LEG_SHAPE[k[0] as 'F' | 'B'].map(([, , r]) => r)
/** the knee's round cap in front / the point of the hock behind (offset from the joint point, radii) */
const JOINT: Record<'F' | 'B', { at: V3; r: V3; k: number }> = {
  F: { at: [0.016, 0.006, 0], r: [0.078, 0.08, 0.082], k: 0.04 },
  // (a slim upright point, tightly blended, so the hock is a corner in the leg's back line between the gaskin sloping
  // back to it and the cannon slanting forward under it; a round cap blended wide read as a ball, a knot on a column)
  B: { at: [-0.03, 0.022, 0], r: [0.03, 0.05, 0.024], k: 0.022 },
}
/** the fetlock's swell over the hoof (at legPts' FETLOCK_I): slim side to side, so from behind the lower leg is a
 * column rather than a string of round knots */
const FETLOCK = { r: [0.07, 0.05, 0.06] as V3, k: 0.03 }
/** the hind leg's thigh (offset from the hip point, z outward, radii): the hindquarter's mass hanging below the barrel,
 * carrying the rump's square back outline (the buttock) down behind to the gaskin, and the stifle's round front
 * bulging forward under the flank at about the belly's height */
const THIGH = { at: [-0.07, -0.07, -0.01] as V3, r: [0.165, 0.175, 0.1] as V3, k: 0.08 }
const STIFLE = { at: [0.07, -0.19, 0.045] as V3, r: [0.078, 0.095, 0.08] as V3, k: 0.07 }
/** the hoof: a short, slightly flared cone, its sole cut flat on the ground and its toe a little forward; its top is
 * where the bare hoof starts; a cleft down its front splits it into two toes */
const HOOF = { top: 0.088, rTop: 0.068, rSole: 0.08, toe: 0.02 }
const CLEFT = { w: 0.011, flare: 0.12, back: -0.015, top: 0.078, k: 0.005 }
/** the cleft's baked shadow: how much darker the hoof gets in and beside it, over this half-width (so the notch reads on
 * the dark horn from the front and three-quarter, where a bare slot showed only as a slightly darker line) */
const CLEFT_SHADE = { dark: 0.55, w: 0.03 }
/** legs are unioned with each other this softly (enough to close slivers, far too little to grow a web), and that
 * union is blended onto the body by LEG_K */
const LEG_UNION_K = 0.008
const LEG_K = 0.07

/** the ears: broad oval leaves, fullest past half-way, out sideways under the horns (raked back a little, so from the
 * side each shows as a leaf reaching back rather than a disc end-on) */
const EAR_LEN = 0.34
/** (a slim stalk at the root, the leaf past it: from the side the leaf then stands off the skull with a shadowed gap
 * under it, rather than a round disc pressed flat onto the cheek) */
const EAR_R: [number, number][] = [
  [0, 0.04],
  [0.2, 0.05],
  [0.42, 0.088],
  [0.66, 0.094],
  [0.85, 0.074],
  [1, 0.032],
]
/** front-to-back thickness as a fraction of the width: a thick leaf, so the cup has a real rim */
const EAR_FLAT = 0.62
/** the front face's cup: a tube running out along the ear just in front of it, sunk in (fractions of the ear's radius
 * there), so it is narrower than the face and leaves a raised rim all round */
const EAR_CUP = { r: 0.62, depth: 0.62 }
/** how much darker the cup's deepest point is (baked into the body's `shade`) */
const EAR_CUP_SHADE = { dark: 0.3, depth: 0.03 }
/** the pink hollow: wherever the cup's carve is what shapes the ear (the cup nearer than the uncarved ear's surface,
 * by `margin`: the crease where the rim's top turns down into the hollow, so the rim keeps the ear's colour and the
 * whole hollow, walls and all, is one clean pink oval), and within `near` of the cup's surface (not the ear's back).
 * The air over the hollow is pink too: a tile's centre laid on its plane lands there, and a depth test (deeper than
 * some distance under the uncarved surface) painted those cells the ear's colour: brown streaks across the hollow and
 * a brown edge along its top on the chocolate ear. */
const EAR_PINK = { margin: 0.003, near: 0.012 }
const inHollow = (e: { solid: Part; cup: Part }, p: V3) => {
  const c = e.cup.dist(...p)
  return c < EAR_PINK.near && c + e.solid.dist(...p) < -EAR_PINK.margin
}
/** the hollow's tiles all lie on the forward plane (its walls face up, down and out as much as forward, and the planes'
 * seam ran across the cup as a torn line of shards) */
const EAR_HOLLOW_BIAS = 0.7

/** the horns: from the poll's two top corners out sideways, then curving up and a little forward and in, tapering to a
 * blunt point: [offset from the root (per side z), radius] */
const HORN_ROOT: V3 = [-0.12, 0.1, 0.11]
/** (the first stretch leaves the poll's corner steeply, up and out: lying out along the poll's top, its blend spread
 * into a wide ivory flare with cut tiles round it) */
const HORN_PTS: [V3, number][] = [
  [[0, 0, 0], 0.04],
  [[0.006, 0.055, 0.07], 0.038],
  [[0.018, 0.095, 0.13], 0.034],
  [[0.032, 0.15, 0.152], 0.026],
  [[0.042, 0.2, 0.14], 0.017],
  [[0.046, 0.225, 0.125], 0.012],
]
const HORN_K = 0.016
/** the horns' tips are tan: above `y` over the root (drawn; the tip's last ~30 %) the bare 'hornTip' region. A level
 * height, not a length along the horn: the tiles' rows run level, so each row samples the region at one height and the
 * edge is a clean ring round the horn, never a staircase (the upper horn stands nearly upright). Then the tan darkens
 * smoothly toward the point (a baked `shade`, by `dark` at the tip, from `from` of the way along). A shade alone over
 * the ivory only greyed it: khaki, not tan. */
const HORN_TIP = { y: 0.155, dark: 0.45, from: 0.7, to: 0.98 }
/** only what stands this far off the skull is painted as horn: the fillet round its root keeps the poll's paper (less
 * left a bare ivory disc round each root) */
const HORN_OFF = 0.042

/** the tail: a thin round cord from a high tailhead between the pins, flush with the rump (it starts inside it, no
 * cap on top), a soft short bend over the rump's back round, then hanging straight down against the buttocks (in the
 * groove between the thighs) to about the hocks (the switch is paper cards) */
const TAIL_ROOT: V3 = [-0.7, 0.93, 0]
const TAIL_PTS: V3[] = [
  [-0.675, 0.91, 0],
  [-0.733, 0.905, 0],
  [-0.768, 0.865, 0],
  [-0.78, 0.78, 0],
  [-0.784, 0.6, 0],
  [-0.784, 0.44, 0],
  [-0.784, 0.37, 0],
]
const TAIL_R = [0.024, 0.02, 0.017, 0.015, 0.014, 0.014, 0.014]
/** the tail joins the rump with this little blend, so it hangs clear of the thighs */
const TAIL_K = 0.014

/** the udder between the hind legs under the belly, and its four teats */
const UDDER = { c: [-0.4, 0.47, 0] as V3, r: [0.125, 0.085, 0.105] as V3, k: 0.07 }
const TEAT = { x: 0.05, z: 0.048, top: 0.43, bottom: 0.375, r: [0.019, 0.015] as [number, number] }

/** bone pivots */
const NECK_PIVOT: V3 = [0.46, 0.86, 0]
/** the head's pivot: the atlas, behind the skull at about the ears' height (at the poll's top, nodding up swung the
 * throat and jaw far forward and the skin under the jaw stretched into slivers) */
const POLL: V3 = [0.89, 1.07, 0]
const POLL0: V3 = [...POLL]

/** the cup's depth along the ear (0 root … 1 tip): none at the root and the tip */
const earCupEnv = (u: number) => smooth(0.12, 0.35, u) * (1 - smooth(0.78, 0.97, u))

interface Ear {
  part: Part
  /** the ear before its cup is carved (how deep a point sits in the cup), and the cup itself */
  solid: Part
  cup: Part
  base: V3
  /** its direction (out along the ear) */
  dir: V3
}

/** One ear: a round cone chain straight out sideways (drooping a little), flattened front to back, face cupped. */
function earPart(side: 1 | -1): Ear {
  // rooted on the skull's sides, just below and behind the horns
  const base = hat([-0.15 + VAR.earX, 0.02, 0.145 * side])
  // (r5: flatter and less raked, so in profile the leaf stands off behind the skull)
  const d = norm([VAR.earDir[0], VAR.earDir[1], side])
  // the cupped face looks forward (and a touch up)
  const fv = norm(tangent([1, 0.12, 0], d))
  const n = 10
  const pts: V3[] = []
  const radii: number[] = []
  for (let s = 0; s <= n; s++) {
    const u = s / n
    // the leaf droops a little more toward its tip
    pts.push(add(add(base, d, EAR_LEN * FEAT * u), [0, -0.035 * FEAT * u * u, 0]))
    radii.push(lerpTable(EAR_R, u) * FEAT)
  }
  const solid = squashed(tube(side === 1 ? 'earL' : 'earR', pts, radii, 0.05, fv), base, fv, EAR_FLAT)
  // the cup: a tube a little narrower than the ear, just in front of its face and sunk into it, deepest mid-ear and
  // fading out at the root and the tip
  const cupR = radii.map((R) => R * EAR_CUP.r)
  const cupPts = pts.map((p, s): V3 => add(p, fv, radii[s]! * EAR_FLAT + cupR[s]! - radii[s]! * EAR_CUP.depth * earCupEnv(s / n)))
  const cup = tube('cup', cupPts, cupR, 0)
  return { part: { ...solid, dist: (x, y, z) => -smin(-solid.dist(x, y, z), cup.dist(x, y, z), 0.014) }, solid, cup, base, dir: d }
}

let EARS = [earPart(1), earPart(-1)] as const

/** the height (drawn) above which the horns are tan */
let HORN_TIP_Y = hat(HORN_ROOT)[1] + HORN_TIP.y * FEAT

/** One horn: a tapering tube out of the poll's corner, curving up. */
function hornPart(side: 1 | -1): Part {
  const root = hat([HORN_ROOT[0], HORN_ROOT[1], HORN_ROOT[2] * side])
  const pts = HORN_PTS.map(([o]) => add(root, [o[0], o[1], o[2] * side], FEAT))
  return tube(side === 1 ? 'hornL' : 'hornR', pts, HORN_PTS.map(([, r]) => r * FEAT), HORN_K)
}

/** A leg: the tapered tube with its knee (hock) swelling, the hind leg's thigh and stifle, and its hoof blended on, the
 * sole cut flat and the cleft carved down the hoof's front (one part, so the union between legs stays tiny). */
function legPart(k: LegKey): Part {
  const pts = legPts(k)
  const leg = tube(`leg${k}`, pts, legR(k), LEG_K)
  const j = JOINT[k[0] as 'F' | 'B']
  const knee = ellipsoid('knee', add(pts[KNEE_I]!, j.at), j.r, 0)
  const hind = k[0] === 'B'
  const side = legSide(k)
  const thigh = hind ? ellipsoid('thigh', add(pts[0]!, [THIGH.at[0], THIGH.at[1], THIGH.at[2] * side]), THIGH.r, 0) : null
  const stifle = hind ? ellipsoid('stifle', add(pts[0]!, [STIFLE.at[0], STIFLE.at[1], STIFLE.at[2] * side]), STIFLE.r, 0) : null
  const fetlock = ellipsoid('fetlock', pts[FETLOCK_I]!, FETLOCK.r, 0)
  const [x, , z] = pts[pts.length - 1]!
  const hoof = tube('hoof', [[x + HOOF.toe, 0.03, z], [x, HOOF.top, z]], [HOOF.rSole, HOOF.rTop], 0)
  return {
    ...leg,
    br: leg.br + 0.12,
    dist: (px, py, pz) => {
      let d = smin(leg.dist(px, py, pz), knee.dist(px, py, pz), j.k)
      if (thigh) d = smin(d, thigh.dist(px, py, pz), THIGH.k)
      if (stifle) d = smin(d, stifle.dist(px, py, pz), STIFLE.k)
      d = smin(d, fetlock.dist(px, py, pz), FETLOCK.k)
      d = smin(d, hoof.dist(px, py, pz), 0.025)
      // the cleft: a V notch down the hoof's front half (wider toward the toe), splitting it into two toes
      if (py < CLEFT.top + 0.02 && px > x + CLEFT.back - 0.02) {
        const slot = Math.max(Math.abs(pz - z) - CLEFT.w - CLEFT.flare * Math.max(0, px - x - 0.04), x + CLEFT.back - px, py - CLEFT.top)
        d = -smin(-d, slot, CLEFT.k)
      }
      return -smin(-d, py, 0.01)
    },
  }
}

/** Everything but the legs and the tail (which are blended on after, see cowField). */
function bodyParts(): Part[] {
  const parts: Part[] = []
  parts.push(roundBox('barrel', BARREL.c, BARREL.b, BARREL.r, 0, BARREL.sz))
  parts.push(superEllipsoid('rump', RUMP.c, RUMP.r, RUMP.n, RUMP.m, RUMP.k))
  parts.push(ellipsoid('belly', BELLY.c, BELLY.r, BELLY.k))
  parts.push(ellipsoid('breast', BREAST.c, BREAST.r, BREAST.k))
  for (const side of [1, -1]) {
    parts.push(ellipsoid('hook', [HOOK.c[0], HOOK.c[1], HOOK.c[2] * side], HOOK.r, HOOK.k))
    parts.push(ellipsoid('pin', [PIN.c[0], PIN.c[1], PIN.c[2] * side], PIN.r, PIN.k))
  }
  parts.push(tube('neck', NECK_PTS, NECK_R, 0.12))
  // r6 C: the point of the shoulder, its own soft round at the chest's front corners
  if (SHOULDER > 0) for (const z of [1, -1]) parts.push(ellipsoid('breast', [0.6, 0.78, 0.2 * z], [0.1 * SHOULDER, 0.12 * SHOULDER, 0.09 * SHOULDER], 0.08))
  parts.push(ellipsoid('dewlap', DEWLAP.c, DEWLAP.r, DEWLAP.k, [DEWLAP.along, [-DEWLAP.along[1], DEWLAP.along[0], 0], [0, 0, 1]]))
  if (THROAT_ON) parts.push(ellipsoid('dewlap', THROAT.c, THROAT.r, THROAT.k, [THROAT.along, [-THROAT.along[1], THROAT.along[0], 0], [0, 0, 1]]))
  if (FILL_ON) parts.push(ellipsoid('dewlap', THROAT_FILL.c, THROAT_FILL.r, THROAT_FILL.k))
  // (blended wide into the neck, so the throat and the poll are soft, not a pinched crease)
  parts.push(ellipsoid('cranium', HEAD_C, hr(mul([0.19, 0.17 * SLIM.d, 0.19 * SLIM.w], DOME)), 0.14, HEAD_AXES))
  // the wide flat poll between the horns
  parts.push(ellipsoid('poll', hat([-0.08 + 0.02 * WEDGE, (0.09 + 0.01 * WEDGE) * DOME, 0]), hr(mul([0.1 + 0.02 * WEDGE, 0.09 - 0.015 * WEDGE, (0.2 + 0.07 * WEDGE) * SLIM.w], DOME)), 0.08 - 0.03 * WEDGE, HEAD_AXES))
  // round deep jowls at the back of the jaw: deep from the side, but pulled in side to side, so head-on the head
  // narrows under the eyes (a wide jowl there made the head a straight-walled can from the poll to the jaw)
  parts.push(ellipsoid('jowl', hat(JOWL.c), hr(JOWL.r), JOWL.k, HEAD_AXES))
  // the face narrows under the eyes (a round tube squeezed side to side), then flares into the wide nose pad
  const faceTube = tube('face', [hat([0.06, 0.0, 0]), hat([0.3 + SNOUT, -0.015, 0])], [0.15 * HEAD_K * SLIM.d, 0.108 * HEAD_K * SLIM.d], 0.07, hdir([0, 1, 0]))
  parts.push(squashed(faceTube, HEAD_C, [0, 0, 1], FACE_SQUEEZE))
  parts.push(MUZZLE, MUZZLE_FLARE)
  // the lower jaw: full at the jowls, tapering to a tight chin tucked under the pad, blended into both
  const jaw = tube('chin', JAW_TUBE.map(([x, y]) => hat([x, y, 0])), JAW_TUBE.map(([, , r], i) => r * HEAD_K * (i === 0 ? SLIM.d : 1)), JAW_K, hdir([0, 1, 0]))
  parts.push(squashed(jaw, HEAD_C, [0, 0, 1], JAW_SQUEEZE))
  parts.push(ellipsoid('chin', hat(CHIN.c), hr(CHIN.r), CHIN.k, HEAD_AXES))
  parts.push(hornPart(1), hornPart(-1))
  for (const e of EARS) parts.push(e.part)
  // v3 B: the collar ruff, a rounded lens round the neck standing proud of it, blended on after the head (only a
  // little, so it keeps its edge: a toy's neck joint)
  if (RUFF) {
    const d = norm([RUFF[2], RUFF[3], 0])
    parts.push(ellipsoid('ruff', [RUFF[0], RUFF[1], 0], [RUFF[4], RUFF[5], RUFF[5]], 0.025, [d, [-d[1], d[0], 0], [0, 0, 1]]))
  }
  parts.push(ellipsoid('udder', UDDER.c, UDDER.r, UDDER.k))
  for (const sx of [1, -1])
    for (const sz of [1, -1])
      parts.push(tube('teat', [[UDDER.c[0] + TEAT.x * sx, TEAT.top, TEAT.z * sz], [UDDER.c[0] + TEAT.x * sx * 1.1, TEAT.bottom, TEAT.z * sz * 1.1]], TEAT.r, 0.025))
  return parts
}

/** The tail's tube (blended on last, only a little). */
const tailPart = () => tube('tail', TAIL_PTS, TAIL_R, TAIL_K)

/** The body's field: the body parts blended in order, the legs unioned with each other (LEG_UNION_K), then that
 * union blended onto the body (LEG_K), then the tail over it (TAIL_K, so it hangs clear of the thighs). */
function cowField(body: Part[], legs: Part[], tail: Part): Field {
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
export const REGIONS = ['cream', 'choc', 'pink', 'deeppink', 'hotpink', 'yellow', 'turquoise', 'hoof', 'horn', 'hornTip'] as const
export type Region = (typeof REGIONS)[number]
export const PALETTE: Record<Region, Rgb> = {
  // warm cream-white paper, rich chocolate patches
  cream: [0xf6, 0xee, 0xdd],
  choc: [0x5b, 0x34, 0x24],
  pink: [0xf4, 0xa7, 0xb9],
  deeppink: [0xe8, 0x83, 0x9c],
  hotpink: [0xee, 0x2a, 0x8a],
  yellow: [0xfb, 0xcc, 0x1e],
  turquoise: [0x1c, 0xbd, 0xbd],
  hoof: [0x48, 0x30, 0x27],
  horn: [0xee, 0xdc, 0xb2],
  hornTip: [0xb8, 0x92, 0x60],
}
/** regions without paper (plain colour) */
export const BARE_REGIONS: Region[] = ['hoof', 'horn', 'hornTip']
export const VACA_PAPER = (tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTE[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})
const STRIPES: Region[] = ['turquoise', 'hotpink', 'yellow']

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/**
 * The chocolate patches: big round blobs in body space (centre, radius), cut by the body's surface into irregular
 * rounded patches, their edges wobbled by a slow noise and stepped tile by tile. Different on each side: on the left a
 * big one round the eye and ear, the shoulder and the flank; on the right the shoulder, the rear flank and the thigh;
 * one over the rump crossing the tailhead and one across the back.
 */
const EYE_PATCH: V3[] = [[-0.02, 0.04, 0.2], [0.06, 0.04, 0.2], [0.08, 0.1, 0.19], [0.09, 0.14, 0.13], [-0.1, 0.05, 0.18], [-0.05, -0.02, 0.19]]
const EYE_PATCH_R = [0.1, 0.1, 0.12, 0.11, 0.1, 0.08]
/** v3 A: the right eye's patch too (a smaller one, no ear), so the classic eye patch shows three-quarter and head-on */
const headPatches = () => (VAR.paint === 'patch' ? [EYE_PATCH.slice(0, 4).map((c, i) => ({ c: hat([c[0], c[1], -c[2]]), r: EYE_PATCH_R[i]! * 0.9 }))] : [])
const patchesNow = () => ([
  // round the left eye, up onto the brow and back to the ear's root: one patch with the chocolate ear (apart, with a
  // cream gap between them, they read as two blobs); v3 B: a forelock between the horns instead (a round tuft patch
  // over the poll, dipping onto the forehead)
  VAR.paint === 'forelock'
    ? [{ c: hat([-0.1, 0.24 * DOME, 0]), r: 0.13 }, { c: hat([0.0, 0.23 * DOME, 0]), r: 0.08 }]
    : EYE_PATCH.map((c, i) => ({ c: hat(c), r: EYE_PATCH_R[i]! })),
  ...headPatches(),
  // over the rump, across the tailhead
  [{ c: [-0.66, 0.95, 0.02], r: 0.22 }, { c: [-0.52, 0.86, 0.2], r: 0.15 }, { c: [-0.7, 0.8, -0.14], r: 0.12 }],
  // the left flank: a big lobed blotch
  [{ c: [0.02, 0.82, 0.3], r: 0.2 }, { c: [-0.16, 0.7, 0.3], r: 0.15 }, { c: [0.14, 0.94, 0.26], r: 0.12 }, { c: [0.1, 0.64, 0.3], r: 0.1 }],
  // the left shoulder, up onto the neck
  [{ c: [0.44, 0.92, 0.26], r: 0.14 }, { c: [0.56, 1.0, 0.18], r: 0.1 }, { c: [0.38, 0.78, 0.3], r: 0.09 }],
  // the right rear flank
  [{ c: [-0.3, 0.74, -0.3], r: 0.19 }, { c: [-0.12, 0.84, -0.28], r: 0.12 }, { c: [-0.4, 0.6, -0.28], r: 0.12 }],
  // the right shoulder
  [{ c: [0.34, 0.86, -0.3], r: 0.16 }, { c: [0.24, 0.72, -0.3], r: 0.1 }, { c: [0.46, 0.96, -0.22], r: 0.09 }],
  // across the back
  [{ c: [0.08, 1.06, -0.1], r: 0.16 }, { c: [-0.1, 1.04, -0.05], r: 0.1 }],
  // the right thigh
  [{ c: [-0.56, 0.52, -0.25], r: 0.12 }, { c: [-0.48, 0.44, -0.24], r: 0.08 }],
] as { c: V3; r: number }[][]).map((lobes, i) =>
  // (the body's were placed on a narrower barrel: pushed out with its sides)
  i <= headPatches().length ? lobes.map((b) => ({ ...b, r: b.r * HR })) : lobes.map((b) => ({ ...b, c: [b.c[0], b.c[1], b.c[2] * 1.26] as V3 })),
)
let PATCHES = patchesNow()
/** a slow wobble (about ±0.15) for the patches' edges */
const wobble = (p: V3) =>
  0.07 * Math.sin(9.1 * p[0] + 1.7) * Math.sin(8.3 * p[1] + 0.4) + 0.05 * Math.sin(7.3 * p[2] + 2.1 + 5.1 * p[0]) + 0.035 * Math.sin(11.7 * p[1] - 6.3 * p[2])
const patched = (p: V3, jit: number) => {
  const w = wobble(p) + jit * 0.8
  // each patch is a smooth union of its lobes (a soft min of their normalised distances), so lobes flow together
  for (const lobes of PATCHES) {
    let d = Infinity
    for (const b of lobes) d = smin(d, dist3(...p, b.c) / b.r, 0.35)
    if (d + w < 1) return true
  }
  return false
}

/** the collar: bands across this direction (the neck's own axis, forward and up), starting past the point `c` on the
 * neck's axis a little behind the jowls, each `band` wide: a ring round the neck (tilted further forward, its lower
 * edge ran under the jaw's back, and where the throat's crease under the jowl crossed it the bands jogged: an S-step) */
const COLLAR = { c: [0.54, 0.857, 0] as V3, dir: norm([0.88, 0.47, 0]), band: 0.042, under: 0.2 }
/** (four bands, each over two tiles wide: five of barely more than a tile stepped into each other across the neck's
 * diagonal and read as chevrons, scrambled where the neck lowers) */
const COLLAR_BANDS: Region[] = ['turquoise', 'hotpink', 'yellow']
const collarS = (p: V3) => dot(sub(p, COLLAR.c), COLLAR.dir)
const COLLAR_PARTS = new Set(['neck', 'dewlap', 'ruff'])

const HEAD_PARTS = new Set(['cranium', 'poll', 'jowl', 'face', 'muzzleEnd', 'chin'])
/** r6 C: the chocolate hood (head and the neck ahead of the collar, over a cream throat); the shoulder bulge's size */
let HOOD = false
let SHOULDER = 0

/** Region layout. `jit` is ±half a tile (model units) per region cell, so every boundary steps. */
function regionOf(name: string, info: PartInfo, jit: number, p: V3): Region {
  const [, y] = p
  if (name.startsWith('leg')) {
    if (y < HOOF.top) return 'hoof'
    // legs cream below the knees
    return y > 0.42 && patched(p, jit) ? 'choc' : 'cream'
  }
  if (name === 'hornL' || name === 'hornR') return y > HORN_TIP_Y ? 'hornTip' : 'horn'
  // (the udder's own round only: its blend forward and up into the belly stays the belly's paper, not a pink streak
  // running forward along the belly; its back, seen from behind between the hind legs, pink)
  if (name === 'teat' || (name === 'udder' && p[1] < UDDER.c[1] + 0.015 && p[0] - UDDER.c[0] < UDDER.r[0] * 0.62)) return 'pink'
  // the tail chocolate, so it reads against the cream buttocks it hangs down
  if (name === 'tail') return 'choc'
  if (name === 'earL' || name === 'earR') {
    // the cup's hollow is pink; the raised rim round it and the back take the ear's colour
    if (inHollow(EARS[name === 'earL' ? 0 : 1], p)) return 'pink'
    // the left ear chocolate (a patch of its own, next to the eye's); v3 C: both, with the chocolate head
    return name === 'earL' || VAR.paint === 'blaze' ? 'choc' : 'cream'
  }
  if (HEAD_PARTS.has(name)) {
    // the pink muzzle: inside the mask's ellipsoid, so its edge curves round the pad (see MASK)
    if (inMask(name, p, jit)) return PAD_CENTRE.dist(...p) + jit * 0.4 < 0 ? 'deeppink' : 'pink'
  }
  // the collar: whole bands round the neck just behind the head (no jitter: clean rings)
  if (COLLAR_PARTS.has(name)) {
    const s = collarS(p)
    // (r4: a strap round the neck only, not down the dewlap's drape: a sash)
    if (s > 0 && s < COLLAR_BANDS.length * COLLAR.band && (name === 'ruff' || p[1] > COLLAR.c[1] - COLLAR.under)) return COLLAR_BANDS[Math.floor(s / COLLAR.band)]!
    if (name === 'ruff') return COLLAR_BANDS[s <= 0 ? 0 : COLLAR_BANDS.length - 1]!
  }
  // v3 C: the chocolate head (to the throat latch; the neck stays cream) with a white blaze down the middle of the face
  // from the forehead to the pad, wider on the forehead, and a cream chin
  // (the neck's end and the dewlap's top reach into the skull's back and the cheek: brown there too, up to a line from
  // behind the poll down to the throat latch)
  if (HOOD && (name === 'neck' || name === 'dewlap') && hlocal(p)[0] + jit * 0.3 > -0.3 && hlocal(p)[1] > -0.38) return 'choc'
  if (HOOD && HEAD_PARTS.has(name)) {
    const l = hlocal(p)
    // (the jaw's tube is named chin: only its front, under the lower lip, is cream; the jaw and jowls brown)
    if (name === 'chin') return l[0] + jit * 0.5 > 0.36 ? 'cream' : 'choc'
    const w = 0.085 - 0.035 * smooth(0.0, 0.3, l[0])
    return l[0] > -0.14 && l[1] > -0.02 && Math.abs(l[2]) + jit * 0.4 < w ? 'cream' : 'choc'
  }
  return patched(p, jit) ? 'choc' : 'cream'
}

/** `bare` is the body's field without the horns: only what stands off it is the horns'. The grid is in world units
 * (VOX cells, like every animal's), the parts in the drawn numbers. */
function paint(parts: Part[], min: V3, dims: V3, bare: Field): Tiles {
  const S = VACA_SCALE
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p = toDrawn([min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX])
        // (cells a little way off the surface are painted too: a tile's centre, laid back on its plane, can land a few
        // cells out where the surface curves hard, and an unpainted cell there showed as a stray cream tile)
        let best = (VOX * 5) / S
        let part: Part | null = null
        for (const q of parts) {
          if (dist3(...p, q.bc) - q.br > best) continue
          if ((q.name === 'hornL' || q.name === 'hornR') && bare(...p) < HORN_OFF) continue
          const d = q.dist(...p)
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part) continue
        // (the air over an ear's hollow is the hollow's, whatever part is nearest: the skull's, near the root)
        const ear = EARS.find((e) => dist3(...p, e.solid.bc) < e.solid.br + 0.02 && e.part.dist(...p) < 0.02 && inHollow(e, p))
        if (ear) {
          data[i + ni * (j + nj * k)] = REGIONS.indexOf('pink')
          continue
        }
        part.info(...p, info)
        const jit = ((hash(i, j, k, 1) - 0.5) * TILE_H) / S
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
/** the jaw's hinge (head-local): well behind the mouth's corners, level with the slit, so the whole lower jaw (not just
 * a sliver of lip) swings down and a touch back, and the mouth opens wide at the front and little at the corners */
const JAW_HINGE: V3 = [0.15 + SNOUT / 2, -0.1, 0]
/** The jaw's rest: slid up (head-local, drawn units) by the slit's whole gap, so the lower lip presses against the
 * upper all along and the mouth reads closed as a fine line (turning it up, as the llama does, shuts only the front of
 * the cow's long mouth: the sides stayed a dark slot); the eat and moo clips open it from there. */
let JAW_SHUT = 0.021

/** root · neck · head · ears · tail · upper legs (at the hips) · lower legs (at the knees / hocks) · jaw */
export const BONES = ['root', 'neck', 'head', 'earL', 'earR', 'tail', 'upFL', 'upFR', 'upBL', 'upBR', 'lowFL', 'lowFR', 'lowBL', 'lowBR', 'jaw'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 2, 0, 0, 0, 0, 0, 6, 7, 8, 9, 2]
/** each bone's pivot, in rest-pose vaca space (drawn numbers; BONE_PIVOT is the built size) */
const pivotsNow = (): V3[] => [
  [0, 0, 0],
  NECK_PIVOT,
  POLL,
  EARS[0].base,
  EARS[1].base,
  TAIL_ROOT,
  ...LEGS.map((k) => legPts(k)[0]!),
  ...LEGS.map((k) => legPts(k)[KNEE_I]!),
  hat(JAW_HINGE),
]
/** each bone's pivot, in rest-pose world space */
export let BONE_PIVOT: V3[] = pivotsNow().map(toWorld)
export const NECK_BONE = 1
export const HEAD_BONE = 2
export const TAIL_BONE = 5
export const JAW_BONE = 14

/** skinning groups: parts that move together */
const GROUP_OF: Record<string, number> = {
  barrel: 0,
  rump: 0,
  belly: 0,
  breast: 0,
  hook: 0,
  pin: 0,
  udder: 0,
  teat: 0,
  neck: 1,
  dewlap: 1,
  ruff: 1,
  cranium: 2,
  poll: 2,
  jowl: 2,
  face: 2,
  muzzleEnd: 2,
  chin: 2,
  hornL: 2,
  hornR: 2,
  earL: 3,
  earR: 4,
  tail: 5,
  ...Object.fromEntries(LEGS.map((k, i) => [`leg${k}`, 6 + i] as const)),
}
const GROUPS = 10
/** how quickly a vertex's weight falls off with its distance to a group, past the nearest one */
const SKIN_TAU = 0.03
/**
 * Between the neck and the head the skin's share of each is set by how far along the neck it is (collarS), not by
 * which part is nearer: all neck up to `pad` in front of the collar (so the strap rides the neck bone alone and never
 * shears: it forked in the moo and broke into chevrons down the lowered neck when its edge followed the head), then
 * the head's share rising smoothly over `ramp` to all head at the jowls and the jaw. A nod then bends the whole stretch
 * of neck in front of the collar a little, instead of the few cells between the collar and the head's parts a lot
 * (there the moo's and the graze's nods drew the throat's and cheek's tiles out into long slivers: scales, feathers).
 */
const HEAD_RAMP = { pad: 0.02, ramp: 0.2 }
const COLLAR_LEN = COLLAR_BANDS.length * COLLAR.band

/** Bone weights (all 15) for a rest-pose point on the body; `jawShare` is how much of the head's weight the jaw takes
 * there (see face). */
function skinner(parts: Part[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const e = new Float64Array(GROUPS)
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
    // the neck's and the head's shares, by how far along the neck (see HEAD_RAMP)
    const hn = e[1]! + e[2]!
    const a = smooth(COLLAR_LEN + HEAD_RAMP.pad, COLLAR_LEN + HEAD_RAMP.pad + HEAD_RAMP.ramp, collarS(p))
    e[1] = hn * (1 - a)
    e[2] = hn * a
    w.fill(0)
    for (let g = 0; g < 6; g++) w[g] = e[g]! / sum
    // each leg splits between its upper and lower bone at the knee (hock)
    for (let i = 0; i < 4; i++) {
      const lw = e[6 + i]! / sum
      const ky = legPts(LEGS[i]!)[KNEE_I]![1]
      const low = smooth(ky + 0.05, ky - 0.05, p[1])
      w[6 + i] = lw * (1 - low)
      w[10 + i] = lw * low
    }
    // the jaw: whatever of the head lies under the mouth's slit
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
/** how deep the eye sits in its socket (× eye scale; the eyeball's front just under the surface, not bulging past the
 * forehead's outline from the side) */
const EYE_SINK = 0.034
/**
 * The socket: a round crater whose sphere is centred this far out from the surface (here a little under it), with
 * this radius (× eye scale), blended by `k`: its wall nearly upright, the eye's rim (the stage's rimRadius, hugging the
 * eyeball) just proud of it at the rim's depth and its lip meeting the rim's outer edge. A wider, shallower crater left
 * a band of shadowed wall outside the rim, a second dark arc (spectacles).
 */
const SOCKET = { out: -0.0045, r: 0.0588, k: 0.01 }
/** where the eyes sit: rays from inside the head (head-local) out to the sides of the head, turned forward just enough
 * that both show head-on (turned further forward they sat on the face's front slope, and from the side the eye was a
 * disc on the profile line seen edge-on: a button) */
const EYE_FROM: V3 = [-0.02, 0.03, 0]
const EYE_DIR: V3 = [0.3, 0.3, 0.9]
/**
 * The mouth, per side: [head-local x, angle below the side direction (rad), groove radius] from the corner forward
 * along the pad's lower sides. Low, along the bottom of the pad where it meets the jaw, and a little lower toward the
 * back in the head's frame: the face slopes ~46°, so a line level in the head's frame (or rising to the corners) ran
 * from the chin halfway up the pad's side as a ~60° slash from the side; this one runs back nearly level (~25°) and
 * ends in a short upturned tick at the corner (the first sample, higher), a gentle smile from the side as head-on.
 */
const MOUTH_CTRL: [number, number, number][] = (
  [
    [0.325, -0.5, 0.0075],
    [0.35, -0.58, 0.009],
    [0.375, -0.58, 0.01],
    [0.4, -0.52, 0.01],
    [0.425, -0.45, 0.0095],
    [0.45, -0.38, 0.009],
  ] as [number, number, number][]
).map(([x, a, r]) => [x + SNOUT, a, r])
/** The mouth is ONE line: down one side, round the lower front of the pad and back up the other side. The front
 * arc's samples: [head-local x of the centre the rays leave from, how far round it turns (rad, each way), ray drop] */
const MOUTH_FRONT = { x: 0.39 + SNOUT, th: 1.0, drop: -0.25, steps: 10, r: 0.0085 }
/** the rays leave from this head-local height */
const MOUTH_Y = -0.075
/** samples along the finished line (smoothed and dropped back onto the surface) */
const MOUTH_STEPS = 72
/** the mouth's ink line: the amount added to the distance from it (see tileMaterial's `line`; more negative = wider).
 * The slit and its rounded lips take the surface away within about h + k of the line, so the band reaches just past
 * that, spilling a fine dark edge onto both lips where they meet shut (narrower, it only inked the hidden walls) */
const MOUTH_LINE = { side: -0.0185, front: -0.019 }
/** the upper lip's bead radius */
let LIP = 0.0105
/** the lower lip's bead: its radius, and how far under the slit's edge its centre sits */
const LOWER_LIP = { r: 0.0115, drop: 0.004 }
/** the upper lip's rolled edge: a bead laid along the slit's top edge after the slit is cut (the bead above is cut by
 * the slit, which left the upper lip's lower edge a straight plane cut with tiles hanging off it, open): its radius,
 * how far over the slit's mid-surface its centre sits and how far under the skin */
const ROLL = { r: 0.0125, up: 0.0145, in: 0.0065, k: 0.007 }
/** the lower lip's rolled edge, the upper's twin laid along the slit's bottom edge after the cut (its top `over` into
 * the gap): opened, the lower lip is a round pink bead with the chin's mass under it, not the pad's underside cut to a
 * thin shell with a dark rim (a scoop, a flap) */
const LOW_ROLL = { r: 0.0135, over: 0.001, in: 0.0065, k: 0.008 }
/**
 * The mouth opens: a thin slab cut in along the mouth line, into a shallow pocket under the pad's skin. Its
 * mid-surface runs through the line (head-local height, blended from the line's samples), so it breaks out of the
 * muzzle exactly along it. `h` is its half-height where it leaves the surface, down to `corner` × that at the corners
 * (over `taper` from them, where the jaw hardly moves, so the shut pose closes it all along: see JAW_SHUT), growing
 * by `grow` per unit of depth up to `hMax`; it reaches `depth` in under the surface (so the two sides' pockets never
 * meet: a slit right through would show the background from the side), only `depthCorner` of that at the corners
 * rising over `deepen` (so, opened, the pocket's back is a rounded bowl rather than a flat wall parallel to the
 * cheek), and `bowl` less near the lips than mid-way between them (a trough across), and ends at head-local x `back`
 * (the corners; `round` further forward at the pocket's top and bottom), with its edges rounded by `k`. Round the
 * front (head-local |z| under `frontZ[0]`, back to full depth by `frontZ[1]`) it reaches only `front` of the depth: the
 * pocket's back comes up to just behind the lips there, a septum between the two sides' pockets, which opened
 * stretches into a dark wall behind the front lips (a full-depth channel round the pad's front opened a window right
 * through the mouth from side to side: the background showed through the open moo in profile).
 */
const SLIT = {
  h: 0.0105,
  corner: 0.75,
  grow: 0.32,
  hMax: 0.034,
  depth: 0.06,
  depthCorner: 0.35,
  deepen: 0.1,
  back: 0.315 + SNOUT,
  round: 0.03,
  k: 0.012,
  taper: 0.07,
  bowl: 0.45,
  front: 0.22,
  frontZ: [0.03, 0.11] as [number, number],
}
/** the jaw's share of the head's weight: a step across the slit's mid-surface (head-local half-width `ramp` at the
 * slit, widening to `rampBack` behind the corners, where the cheek stretches instead of splitting), fading out
 * behind the corners from head-local x `fade[1]` back to `fade[0]` */
const JAW = {
  ramp: 0.004,
  rampBack: 0.08,
  fade: [0.11 + SNOUT / 2, 0.25 + SNOUT / 2] as [number, number],
  /** deep in the pocket (from `from` to `to` under the plain surface, drawn) the step reaches `ramp` further up the
   * head's side of the mid-surface: opened, the pocket's back wall then stretches evenly over several rows of the mesh
   * (a one-row step folded it into a crease down the middle: a black divider between two curtains) */
  deep: { ramp: 0.018, from: 0.025, to: 0.045 },
}
/** The mouth's and nostrils' ink: a dark crease along the groove's floor and the nostrils' insides, deeper where they
 * are sunk furthest, smooth-edged (per fragment, not per tile). */
export const MOUTH_INK: Ink = [
  // the lips: smooth lip pink (the lips' walls and the lower lip's rolled bead, and a fine rim along the ink line), so
  // the opened lips end in a clean round pink edge rather than paper tiles standing edge-on round a tight curve (a torn,
  // spiky rim)
  { below: 0.008, color: [0xee, 0x9a, 0xb0] },
  { below: 0.0028, color: [0x6a, 0x26, 0x3c] },
  { below: -0.0045, color: [0x2a, 0x0e, 0x18] },
  // the open mouth's back, deepest of all: a very dark maroon (near black, the burro's lesson, or the stretched pocket
  // floor catches the light and reads as a flat wall; a touch of red, with the tongue in front of it, so the open mouth
  // reads as a mouth's inside rather than a black cut-out)
  // (darker still since the moo's wide open: the pocket's back stretches into a tall sheet, and any light on it drew
  // dark-red streaks, a curtain)
  { below: -0.02, color: [0x1c, 0x05, 0x0b] },
  // the tongue on the pocket's floor (see TONGUE: its skin is given TONGUE_INK, below every wall's)
  // (its edge midway between the walls' floor and the tongue's own value: nearer the walls', the long stretched
  // triangles of the opened pocket's back wall caught it and the tongue's edge read as a row of dark fangs)
  { below: -0.06, color: [0xd8, 0x5a, 0x78] },
]
/** the pocket walls' ink never goes below this (the tongue's band starts under it) */
const WALL_INK_MIN = -0.045
/** the walls' ink: the lip band just inside the lips (to `lipTo` deep), then a plum rim (no paper on the slit's walls:
 * tiles round its tight curves stood edge-on as a torn edge), then the pocket's one dark from `dark` of the way to the
 * pocket's back */
const WALL_INK = { lip: 0.005, lipTo: [0.004, 0.008] as [number, number], rim: 0.001, dark: [0.35, 0.6] as [number, number] }
/** the pocket's inside (past its rim, not the tongue) is shaded as if it all faced this way (head-local: out of the
 * mouth, forward and down): opened, its back stretches into long triangles whose normals, bent every way by the
 * carve, drew streaks down it (a curtain) and a dark fold down the middle (a divider); lit as one surface it reads as
 * one even dark */
const POCKET_NORMAL = norm(hdir([1, -0.4, 0]))
/** the lips' ink (MOUTH_INK's lip band): the lips' rolled beads and the walls just off them, and within `bead` of it the
 * whole of either rolled bead; `lower` along the line on the lower lip */
const LIP_INK = { value: 0.005, bead: 0.004, lower: 0.024 }
/** the tongue's ink */
const TONGUE_INK = -0.075
/**
 * The tongue: a soft pink mass filling the pocket's floor (the jaw's side of the slit) from `from` in under the plain
 * surface and `drop` under the slit's mid-surface, only forward of the corners (head-local x `back`), its edges rounded
 * by `k`. Opened, the lower lip drops away from it and a pink tongue shows on the dark floor instead of one flat black
 * wedge; shut, it lies inside the pocket, under the upper wall.
 */
const TONGUE = { from: 0.026, drop: 0.012, back: 0.36 + SNOUT, k: 0.014 }
/** The nostrils: big commas on the nose pad's upper front corners, splayed outward: [direction from the pad's centre
 * (head-local, z per side), radii along / across / deep]. */
const NOSTRIL_AT: V3 = [0.64, 0.54, 0.5]
const NOSTRIL_HEAD: V3 = [0.026, 0.02, 0.026]
const NOSTRIL_TAIL: V3 = [0.04, 0.013, 0.02]
/** how much darker the nostrils' insides get (baked `shade`) */
const NOSTRIL_SHADE = { dark: 0.45, depth: 0.014 }

/** Eyes, nostrils and mouth, placed on the plain body field `f`; `carve` cuts them in, `inkAt` and `shadeAt` colour them. */
function face(f: Field, eyeScale: number) {
  const S = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    // on the forehead's sides, turned forward enough that both show from the front
    const { p, n } = hitSurface(f, hat(EYE_FROM), hdir([EYE_DIR[0], EYE_DIR[1], EYE_DIR[2] * side]))
    return { p: add(p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: norm([1, -0.25, 0]) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET.out) * S), r: SOCKET.r * S }))

  // nostrils: on the pad's upper front corners, the tail slanting up and outward (so from the front the pair splay)
  const up = hdir([0, 1, 0])
  const nostrils: Part[] = []
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, hat(MUZZLE_END), hdir(norm([NOSTRIL_AT[0], NOSTRIL_AT[1], NOSTRIL_AT[2] * side])))
    const along = norm(tangent(add(up, [0, 0, side], 0.8), n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.004), NOSTRIL_HEAD, 0, [along, across, n]))
    nostrils.push(ellipsoid('nostril', add(add(p, along, 0.033), n, 0.003), NOSTRIL_TAIL, 0, [along, across, n]))
  }

  // mouth: one narrow groove from the corner at one cheek, forward along the lower pad, round its lower front and back
  // to the other corner, with the upper lip swelling just over it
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
      const { p } = hitSurface(f, hat([ctrl(0, t), MOUTH_Y, 0]), hdir([0, Math.sin(ang), Math.cos(ang) * side]), 0.6)
      out.push({ p, r: ctrl(2, t) })
    }
    return out
  }
  rough.push(...sideLine(1))
  for (let i = 1; i < MOUTH_FRONT.steps; i++) {
    const th = MOUTH_FRONT.th * (1 - (2 * i) / MOUTH_FRONT.steps)
    const { p } = hitSurface(f, hat([MOUTH_FRONT.x, MOUTH_Y, 0]), hdir(norm([Math.cos(th), MOUTH_FRONT.drop, Math.sin(th)])), 0.6)
    rough.push({ p, r: MOUTH_FRONT.r })
  }
  rough.push(...sideLine(-1).reverse())
  // resampled evenly by length, smoothed (so the sides flow into the front arc) and dropped back onto the surface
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
  // the slit's mid-surface: the line's head-local height, blended by nearness across (x, z)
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
    // the lower lip's bead: just under the slit, so opened, the lower lip ends in a round pink edge (without it the
    // lower lip was the pad's underside cut thin, a shell's sharp wall either side of the dark pocket)
    lower.push(add(add(P, u, -(SLIT.h + LOWER_LIP.drop)), n, r * 0.25 - LIP * 0.3))
    // the ink runs a little under the groove's middle, on the lower lip's top edge: shut (the lower lip slid up
    // against the upper, see JAW_SHUT) that edge is the seam that shows from the side, above and head-on
    line[i] = add(p, u, -r * 0.45)
  })
  const lips: Part[] = [tube('lip', upper, radii.map((r) => Math.max(LIP, r * 0.8)), 0), tube('lip', lower, radii.map(() => LOWER_LIP.r), 0)]
  // (thinner toward the corners, where the slit narrows)
  const rollLip = tube('lip', roll, roll.map((_, i) => ROLL.r * (0.55 + 0.45 * Math.sin((Math.PI * i) / (roll.length - 1)))), 0)
  const lowRollLip = tube('lip', lowRoll, lowRoll.map((_, i) => LOW_ROLL.r * (0.5 + 0.5 * Math.sin((Math.PI * i) / (lowRoll.length - 1)))), 0)
  /** how much finer the mouth's ink line is along it (0 one corner … 1 the other), fading out at the corners */
  const lineTaper = (t: number) => {
    const mid = Math.abs(t - 0.5) * 2
    return MOUTH_LINE.side + (MOUTH_LINE.front - MOUTH_LINE.side) * (1 - smooth(0.12, 0.34, mid)) + 0.004 * smooth(0.94, 1, mid)
  }
  const mouthC: V3 = mul(line.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / line.length)
  const mouthR = Math.max(...line.map((q) => Math.hypot(...sub(q, mouthC)))) + 0.06
  /** the pocket's reach at the slit's mid-surface, before the bowl (see SLIT) */
  const reachAt = (l: V3) =>
    SLIT.depth *
    (SLIT.front + (1 - SLIT.front) * smooth(SLIT.frontZ[0], SLIT.frontZ[1], Math.abs(l[2]))) *
    (SLIT.depthCorner + (1 - SLIT.depthCorner) * smooth(SLIT.back, SLIT.back + SLIT.deepen, l[0]))
  /** the slit and its pocket: negative inside */
  const slit = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 1
    const l = hlocal(p)
    const depth = -f(...p)
    // (narrower toward the corners, where the jaw hardly moves, so the shut pose closes it all along)
    const h = Math.min(SLIT.hMax, SLIT.h * (SLIT.corner + (1 - SLIT.corner) * smooth(SLIT.back, SLIT.back + SLIT.taper, l[0])) + SLIT.grow * Math.max(0, depth))
    const off = Math.abs(l[1] - slitY(l[0], l[2])) * HEAD_K
    const dy = off - h
    // (shallower toward the lips than mid-way between them, so opened, the pocket's floor is a rounded trough, not a
    // flat wall with hard edges, and the lips have some thickness)
    const bowl = 1 - SLIT.bowl * Math.min(1, off / SLIT.hMax) ** 2
    const reach = bowl * reachAt(l)
    // the corners end in a round (further forward above and below the mid-surface), so the opened mouth's back edge is
    // a curve, not a straight upright cut
    const back = SLIT.back + SLIT.round * (off / SLIT.hMax) ** 2
    // the largest of the three (a smooth max): inside only where all say inside
    return -smin(smin(-dy, reach - depth, SLIT.k), -(back - l[0]) * HEAD_K, SLIT.k)
  }
  /** the tongue (negative inside; only meaningful inside the pocket, see TONGUE) */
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
    // (on the pocket's back wall the step is graded up the head's side, see JAW.deep)
    const up = ramp + JAW.deep.ramp * smooth(JAW.deep.from, JAW.deep.to, -f(...p))
    return smooth(-up, ramp, slitY(l[0], l[2]) - l[1]) * smooth(JAW.fade[0], JAW.fade[1], l[0])
  }
  /** The mouth's ink line at p (see tileMaterial's `line`): the offset to the nearest point of the line along the
   * surface, and the taper there. */
  /** how far p is from the mouth's line (1 if nowhere near) */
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
    // (the head's side only: opened, the lower lip is plain pink, not a lip edged in a dark rim; shut, the line on the
    // upper lip's rolled edge still draws the seam)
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

  /** the face carved into a field */
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      const p: V3 = [x, y, z]
      let d = base(x, y, z)
      for (const s of sockets) d = -smin(-d, dist3(x, y, z, s.c) - s.r, SOCKET.k)
      for (const l of lips) if (near(l, p, 0.05)) d = smin(d, l.dist(x, y, z), 0.016)
      d = -smin(-d, slit(p), 0.006)
      if (near(rollLip, p, 0.03)) d = smin(d, rollLip.dist(x, y, z), ROLL.k)
      if (near(lowRollLip, p, 0.03)) d = smin(d, lowRollLip.dist(x, y, z), LOW_ROLL.k)
      // (the tongue fills the pocket's floor: only where the slit carved, so nothing else changes)
      if (d > -0.01) d = smin(d, tongue(p), 0.006)
      for (const o of nostrils) if (near(o, p, 0.03)) d = -smin(-d, o.dist(x, y, z), 0.008)
      return d
    }
  /** The nostrils' ink (only past a little depth, so the rim still reads by shading) and the slit's walls (plum just
   * inside the lips, dark deeper), so the open mouth shows a dark pocket. */
  const inkAt = (p: V3) => {
    const depth = Math.max(0, -f(...p))
    const o = nearest(nostrils, p, 0.03)
    // (steeper outside the nostril, so the lip band above the plum is only a hairline round it)
    const n0 = o + 0.007 - 1.5 * depth
    const nose = o < 0.05 ? (n0 > MOUTH_INK[1]!.below ? MOUTH_INK[1]!.below + (n0 - MOUTH_INK[1]!.below) * 6 : n0) : 1
    // the lips' rolled beads: smooth lip pink all over (see LIP_INK)
    const low = near(lowRollLip, p, 0.02) ? lowRollLip.dist(...p) : 1
    const upD = near(rollLip, p, 0.02) ? rollLip.dist(...p) : 1
    // (and the lower lip's rim, along the line on the jaw's side: the upper's is the line's own lip band)
    const lowRim = lineDist(p) < LIP_INK.lower && jawShare(p) > 0.5
    if (slit(p) >= 0.008) return Math.min(low, upD) < LIP_INK.bead || lowRim ? Math.min(nose, LIP_INK.value) : nose
    // the walls: a thin plum rim just inside the lips, then the pocket's one dark (every wall vertex past the rim the
    // same value, so the long triangles of the opened pocket's back interpolate no band edges: a graded wall drew
    // dark-red streaks down it, a curtain); the tongue's skin its own band, below the walls'. (Lip pink on all the
    // shallow walls lit the mouth's corners, stretched open, as pale fangs.)
    // (how far in: by depth over the pocket's own reach there, so the shallow septum round the front darkens as fully as
    // the deep sides)
    const into = depth / reachAt(hlocal(p))
    let wall = Math.min(nose, WALL_INK.lip + (WALL_INK.rim - WALL_INK.lip) * smooth(WALL_INK.lipTo[0], WALL_INK.lipTo[1], depth))
    wall = wall + (WALL_INK_MIN - wall) * smooth(WALL_INK.dark[0], WALL_INK.dark[1], into)
    // (the lips' rolled edges keep the lip pink, eased in over a little way off the beads: a hard switch between
    // neighbouring vertices drew a jagged black rim along the lip)
    const lipD = Math.min(upD, low)
    wall = wall + (Math.max(wall, LIP_INK.value) - wall) * smooth(0.01, 0.002, lipD)
    // (only on the tongue itself, well inside the jaw's side and under the slit's mid-surface: the opened pocket's back
    // stretches between the head's and the jaw's walls, and a tongue edge there, interpolated along those long
    // triangles, drew pink stripes down it)
    const l = hlocal(p)
    const below = (slitY(l[0], l[2]) - l[1]) * HEAD_K
    const onTongue = smooth(0.004, 0, tongue(p)) * smooth(0.9, 0.99, jawShare(p)) * smooth(0.004, 0.009, below)
    return Math.min(wall, WALL_INK_MIN + (TONGUE_INK - WALL_INK_MIN) * onTongue)
  }
  /** a baked darkening deep in the nostrils */
  const shadeAt = (p: V3) => {
    if (nearest(nostrils, p, 0.03) > 0.01) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / NOSTRIL_SHADE.depth))
    return 1 - NOSTRIL_SHADE.dark * k * k * (3 - 2 * k)
  }
  /** how much of the pocket's inside p is (0 … 1 past its plum rim; the tongue not): its shading is flattened there
   * (see POCKET_NORMAL) */
  const pocketAt = (p: V3) => {
    if (slit(p) >= 0.008) return 0
    const into = -f(...p) / reachAt(hlocal(p))
    return smooth(WALL_INK.dark[0] - 0.15, WALL_INK.dark[0], into) * smooth(-0.002, 0.004, tongue(p))
  }
  const nose = hitSurface(f, hat(MUZZLE_END), hdir([1, 0.1, 0])).p
  return { eyes, nose, mouth: line, carve, inkAt, lineAt, shadeAt, jawShare, pocketAt }
}

// ── flaps ───────────────────────────────────────────────────────────────────
const tint = (rgb: Rgb, k: number): Rgb => [rgb[0] * k, rgb[1] * k, rgb[2] * k]
/** the share of sampled flaps kept, per bone (BONES order): a sparse fringe; the head, jaw and neck none, nor the ears
 * (their cupped rims turned flaps into ragged shards round the pink hollow) or the tail's cord (loose flakes along it:
 * its switch is cards) */
const FLAP_KEEP = [0.055, 0, 0, 0, 0, 0, 0.03, 0.03, 0.018, 0.018, 0, 0, 0, 0, 0]
/** and none on the body forward of this (drawn x): the shoulders and chest, which head-on make the outline either side
 * of the face, where flaps read as a crust of cracked shards */
const FRONT_CLEAR = 0.1
/** (above this drawn height: the fore legs below the elbows keep theirs) */
const FRONT_CLEAR_Y = 0.45
/** no fringe within this distance of the head's centre (the neck and shoulders just behind the jowls, seen past the
 * cheeks head-on) */
const HEAD_CLEAR = 0.64
/** nor within this distance of the hip bones (the rump's top corners: from behind, the flaps along the patch's edge
 * there stood up as a ragged cluster of shards) */
const HOOK_CLEAR = 0.17
/** regions that never get a fringe */
const NO_FLAP: Region[] = ['hoof', 'horn', 'hornTip', 'pink', 'deeppink', ...STRIPES]

/**
 * Silhouette flaps over the body, grouped by the bone they ride on, thinned per bone (FLAP_KEEP). None on the face,
 * the muzzle, the horns, the hooves, the udder, the ear cups, the collar or the belly's underside, so those outlines
 * stay calm. The legs' and tail's hang down, the ears' point out along them, the rest lie down and back.
 */
function bodyFlaps(body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[]): Flap[][] {
  const toward = norm([-1, -0.45, 0])
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => dist3(...p, a.p) < a.r)) return null
      const q = toDrawn(p)
      if (dist3(q[0], q[1], Math.abs(q[2]), HOOK.c) < HOOK_CLEAR) return null
      const r = regionAt(tiles, p)
      if (NO_FLAP.includes(r)) return null
      const w = weights(p)
      const b = dominant(w)
      // none on the face or the cheeks: nothing the head or jaw moves, nor the neck just behind the jowls (the ears
      // keep theirs)
      if (b !== 3 && b !== 4 && (w[HEAD_BONE]! + w[JAW_BONE]! > 0.02 || dist3(...p, toWorld(HEAD_C)) < HEAD_CLEAR * HR * VACA_SCALE)) return null
      if (b !== 3 && b !== 4 && p[0] > FRONT_CLEAR * VACA_SCALE && p[1] > liftY(FRONT_CLEAR_Y) * VACA_SCALE) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? PALETTE[r] : null
    },
    (p) => {
      const b = dominant(weights(p))
      if (b === 3 || b === 4) return EARS[b - 3]!.dir
      return b === TAIL_BONE || b >= 6 ? [0, -1, 0] : toward
    },
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    // the belly's underside: no fringe, a clean edge between the legs
    if (b === 0 && f.n[1] < -0.5) continue
    if (b === 0 && f.n[1] > 0.75) {
      // the very top of the back: a few, tiny and lying flat (a full-size one stood up off the straight topline as a
      // spike; with none at all the cow was nearly fringe-free next to the burro)
      if (hash(Math.round(f.p[0] * 991), Math.round(f.p[2] * 991), 3, 11) > 0.5) continue
      f.scale *= 0.55
      f.lift *= 0.3
    } else if (f.n[1] > 0.6 || b === 3 || b === 4) {
      // the top of the back and head, and the ears: small and nearly flat, so the outline stays smooth
      f.scale *= 0.65
      f.lift *= 0.5
    }
    out[b]!.push(f)
  }
  return out
}

/** the switch: rings of paper cards round the tail's end, hanging down past it */
const SWITCH = { rings: 4, around: 9, top: 0.44, step: 0.028 }
const SWITCH_COLORS: Region[] = ['choc', 'choc', 'hotpink', 'choc', 'yellow', 'choc']

/** Fixed paper cards (../paper/flaps.ts surface mode): the tail's switch, mostly chocolate with a few hot-pink and
 * yellow cards. Grouped by bone. */
function paperCards(): Flap[][] {
  const out: Flap[][] = BONES.map(() => [])
  const rand = seeded(29)
  const [tx, , tz] = TAIL_PTS[TAIL_PTS.length - 1]!
  for (let r = 0; r < SWITCH.rings; r++) {
    const y = SWITCH.top - r * SWITCH.step
    const rad = TAIL_R[TAIL_R.length - 1]! * (1 - 0.15 * r)
    const around = SWITCH.around - r
    for (let i = 0; i < around; i++) {
      const th = ((i + (r % 2) * 0.5) / around) * Math.PI * 2 + rand() * 0.25
      const nrm: V3 = [Math.cos(th), 0, Math.sin(th)]
      out[TAIL_BONE]!.push({
        p: toWorld([tx + nrm[0] * rad * 0.8, y, tz + nrm[2] * rad * 0.8]),
        n: nrm,
        dir: [0, -1, 0],
        lift: 0.12 + rand() * 0.18 + 0.05 * r,
        color: tint(PALETTE[SWITCH_COLORS[Math.floor(rand() * SWITCH_COLORS.length)]!], 0.92 + rand() * 0.14),
        scale: 1.05 + rand() * 0.3,
      })
    }
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Vaca {
  /** the whole body, skinned to BONES; it carries `ink` (the nostrils, the mouth's pocket), `inkLine` (the mouth),
   * `shade` (the ear cups' and nostrils' baked shadow) and `planeBias` (the face's tiles face forward) for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  /** silhouette flaps per bone */
  flaps: Flap[][]
  /** the tail switch's cards per bone */
  cards: Flap[][]
  /** where the bell's strap meets the collar under the throat (rest pose) and the surface's normal there */
  bell: { p: V3; n: V3 }
  /** the mouth's line, corner to corner round the pad's lower front (rest pose) */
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
  // nothing reaches below the ground or past the ears' spread
  min[1] = Math.max(min[1]!, -0.04)
  min[2] = Math.max(min[2]!, -0.6)
  max[2] = Math.min(max[2]!, 0.6)
  return { min, max }
}

/**
 * How strongly the face's tiles prefer the plane facing forward (x): the face slopes ~45°, where the up and forward
 * planes tie and would scatter tiles of both; from the brow (head-local x FACE_SPAN[0..1]) down to the nose pad
 * (FACE_SPAN[2..3]) the forward plane wins, so rows run straight across the face head-on.
 */
const FACE_BIAS = 0.8
const FACE_SPAN: [number, number, number, number] = [-0.28, -0.16, 0.58 + SNOUT, 0.68 + SNOUT]
/** the side plane gets this share of the face's push too: the forward plane then beats the up plane by the whole push
 * (the pad's top shoulder, facing up, kept up-plane tiles in a V of streaks head-on) but the side plane only by the
 * rest, so on the pad's flanks the seam stays near where the skin turns sideways (the whole push there laid forward
 * tiles on skin facing nearly sideways: a row of slivers along the pad's side) */
const FACE_SIDE = 0.7
const BELLY_BIAS = 0.3
const EAR_BIAS = 0.25
/** the neck's sides keep their tiles on the side plane (z), so the collar's bands don't sit where three planes meet */
const NECK_BIAS = 0.3

/** `simplify`: null keeps the mesher's full grid (for comparison, ?mesh=full). */
export function buildVaca(eyeScale0: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null, variant: VacaVariant = 'A'): Vaca {
  setVacaVariant(variant)
  const eyeScale = eyeScale0 * FEAT
  const core = bodyParts()
  const legs = LEGS.map(legPart)
  const tail = tailPart()
  const parts = [...core, ...legs, tail]
  const plain = cowField(core, legs, tail)
  const hornless = cowField(
    core.filter((q) => q.name !== 'hornL' && q.name !== 'hornR'),
    legs,
    tail,
  )
  const horns = core.filter((q) => q.name === 'hornL' || q.name === 'hornR')
  const hornInfo: PartInfo = { t: 0, a: 0, r: 0 }
  const { eyes, nose, mouth, carve, inkAt, lineAt, shadeAt, jawShare, pocketAt } = face(plain, eyeScale)
  const f = carve(plain)
  // built VACA_SCALE times the drawn size: the field is scaled and meshed in world units, and every attribute below
  // is looked up at the vertex's drawn position (the ink and the mouth's line stay in drawn units, so they grow with
  // the head, and their bands in MOUTH_INK are the same for both)
  const S = VACA_SCALE
  const drawn = toDrawn
  const fw: Field = (x, y, z) => S * f(x / S, dropY(y / S), z / S)
  const bd = bounds(parts, 0.04)
  const b = { min: mul(bd.min, S), max: mul(add(bd.max, [0, LEG_STRETCH.by, 0]), S) }
  const body = surfaceNets(fw, b.min, b.max, MESH_H)
  const weightsDrawn = skinner(parts, jawShare)
  const weights = (p: V3) => weightsDrawn(drawn(p))
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const bias = new Float32Array(pos.count * 3)
  // the ink bands and the baked shade are interpolated between vertices: where they are, the vertices stay put
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p = drawn([pos.getX(i), pos.getY(i), pos.getZ(i)])
    ink[i] = inkAt(p)
    inkLine.set(lineAt(p), i * 4)
    // the ear cups darken toward their deepest point, and the nostrils inside
    let sh = shadeAt(p)
    for (const e of EARS) {
      if (dist3(...p, e.solid.bc) > e.solid.br) continue
      const k = Math.min(1, Math.max(0, -e.solid.dist(...p) / EAR_CUP_SHADE.depth))
      sh = Math.min(sh, 1 - EAR_CUP_SHADE.dark * k * k * (3 - 2 * k))
    }
    // the hooves' clefts
    if (p[1] < HOOF.top)
      for (const k of LEGS) {
        const [hx, , hz] = legPts(k)[legPts(k).length - 1]!
        if (p[0] < hx + CLEFT.back || Math.abs(p[0] - hx) > 0.15) continue
        sh = Math.min(sh, 1 - CLEFT_SHADE.dark * smooth(CLEFT_SHADE.w, 0, Math.abs(p[2] - hz)) * smooth(HOOF.top, CLEFT.top - 0.01, p[1]))
      }
    // (the horns' darker tips are a smooth gradient, not locked: the simplified mesh interpolates it just as well)
    const locked = sh < 0.999
    for (const h of horns) {
      if (dist3(...p, h.bc) > h.br + 0.02 || h.dist(...p) > 0.004 || hornless(...p) < HORN_OFF * 0.5) continue
      h.info(...p, hornInfo)
      sh = Math.min(sh, 1 - HORN_TIP.dark * smooth(HORN_TIP.from, HORN_TIP.to, hornInfo.t))
    }
    shade[i] = sh
    const w = weightsDrawn(p)
    const hx = hlocal(p)[0]
    // the face (the head's and jaw's own skin) lays its tiles on the forward plane rather than the up plane (the face
    // slopes ~45°, where the two tie): only where it faces up the head (the brow, the bridge, the pad's top); under the
    // jaw, facing the ground, the forward plane stood edge-on to the surface and its tiles stuck out as pointed shards
    // along the throat. The side plane gets the same push, so between forward and side (the pad's upper flanks) the
    // surface's own facing decides and the seam runs where the two planes truly tie (pushing forward alone, then
    // fading the push out on the flanks, left a band where forward still won at 60° off the skin: a V of raised shards
    // along the pad's top corners head-on)
    const up = dot([nrm.getX(i), nrm.getY(i), nrm.getZ(i)], HEAD_AXES[1])
    const face = FACE_BIAS * (w[HEAD_BONE]! + w[JAW_BONE]!) * smooth(FACE_SPAN[0], FACE_SPAN[1], hx) * (1 - smooth(FACE_SPAN[2], FACE_SPAN[3], hx)) * smooth(-0.35, 0.05, up)
    bias[i * 3] = face
    // the ears' cupped fronts keep theirs on the forward plane (the hollow's walls, facing forward and sideways about
    // equally, scattered tiles of both planes: ragged shards round the pink)
    // (only out along the ear, not at its root: there the skull's side, facing sideways, took forward-plane tiles and
    // they stood out from the side as a star of shards round the ear's root)
    for (const [k, e] of EARS.entries()) {
      if (dist3(...p, e.solid.bc) > e.solid.br) continue
      const along = smooth(0.1, 0.28, dot(sub(p, e.base), e.dir) / EAR_LEN)
      bias[i * 3] = bias[i * 3]! + along * EAR_BIAS * w[3 + k]! * smooth(-0.1, 0.3, nrm.getX(i))
      // (the hollow and the rim's inner lip: near the cup's surface, never the ear's back; and only where the skin
      // faces forward at all: the cup's walls facing out along the ear, seen from the side, keep their own planes, or
      // forward-plane tiles stood edge-on there as shards)
      bias[i * 3] = bias[i * 3]! + along * EAR_HOLLOW_BIAS * smooth(0.03, 0.006, e.cup.dist(...p)) * smooth(0.25, 0.6, nrm.getX(i))
    }
    // the belly's sides keep theirs on the side plane (z) down to where it turns under
    bias[i * 3 + 2] = FACE_SIDE * face + BELLY_BIAS * w[0]! * smooth(0.6, 0.5, p[1]) + NECK_BIAS * w[1]!
    // the pocket's inside is lit as one surface facing out of the mouth (see POCKET_NORMAL)
    const pk = pocketAt(p)
    if (pk > 0) {
      const n = norm(add(mul([nrm.getX(i), nrm.getY(i), nrm.getZ(i)], 1 - pk), POCKET_NORMAL, pk))
      nrm.setXYZ(i, n[0], n[1], n[2])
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
  const tiles = paint(parts, b.min, dims, hornless)
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), { p: nose, r: 0.16 }, ...mouth.map((p) => ({ p, r: 0.05 }))].map((a) => ({ p: toWorld(a.p), r: a.r * S }))
  // the flaps are scattered over the full mesh, so they sit the same with or without simplification
  const flaps = bodyFlaps(body, tiles, flapSettings, weights, avoid)
  // the bell hangs from the collar's lowest point, under the throat
  const axis = add(COLLAR.c, COLLAR.dir, COLLAR_LEN / 2)
  const downward = norm([COLLAR.dir[1], -COLLAR.dir[0], 0])
  // (r6: under a cut-in neck the first exit is the throat latch, with the dewlap sheet right under it, which buried the
  // bell: it hangs from the lowest surface in that column instead, the dewlap's or the brisket's edge)
  // (v3: only the first stretch of body under the collar, across thin gaps such as the dewlap's fold, never on down to
  // the brisket or a leg far below a raised neck)
  let last = 0
  for (let t = 0; t < 0.8; t += 0.004) {
    if (f(...add(axis, downward, t)) < 0) last = t
    else if (last > 0 && t - last > 0.05) break
  }
  const hang = hitSurface(f, add(axis, downward, Math.max(0, last - 0.01)), downward, 0.1)
  return {
    body: simplify ? simplifyMesh(body, simplify, lock) : body,
    tiles,
    eyes: eyes.map((e) => ({ ...e, p: toWorld(e.p) })),
    flaps,
    cards: paperCards(),
    bell: { p: toWorld(hang.p), n: hang.n },
    mouth: mouth.map(toWorld),
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface VacaPose {
  /** whole-body bob (model units) and breath (a tiny vertical swell, about the ground) */
  bob: number
  breath: number
  /** the body's roll about the ground line under it (rad, + = leaning toward the vaca's left): the weight shifting
   * over the planted legs */
  roll: number
  /** neck raise and head nod (rad, + = up), head turn (+ = toward the vaca's left) */
  neck: number
  nod: number
  headYaw: number
  /** per ear [left, right]: swing back (rad) and droop (rad, + = the tip down) */
  earBack: [number, number]
  earDroop: [number, number]
  /** tail: swing to the side (rad) and lift back (rad) */
  tailSwing: number
  tailLift: number
  /** per leg FL, FR, BL, BR: hip swing (+ = forward) and knee bend (+ = hoof back; a hind leg's hock flexes with −) */
  hip: [number, number, number, number]
  knee: [number, number, number, number]
  /** the jaw: open (rad, + = the lower lip drops) and a sideways grind (rad, + = toward the vaca's left) */
  jaw: number
  jawSide: number
}

/** A clean standing pose: square on its legs, ears out, the tail hanging straight. */
export const FROZEN: VacaPose = {
  bob: 0,
  breath: 1,
  roll: 0,
  neck: 0,
  nod: 0,
  headYaw: 0,
  earBack: [0, 0],
  earDroop: [0, 0],
  tailSwing: 0,
  tailLift: 0,
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
  jaw: 0,
  jawSide: 0,
}

/** one stride (s): slow and heavy */
const STRIDE = 1.4
/** leg phases (FL, FR, BL, BR): a lateral-sequence walk, each hoof a quarter stride after the last — left hind, left
 * fore, right hind, right fore */
const LEG_PHASE = [-Math.PI / 2, Math.PI / 2, 0, Math.PI]

/** How much of each motion (1 = as designed, 0 = still) and the stride rate (× the walk's). */
export interface VacaAmount {
  legs: number
  head: number
  ears: number
  tail: number
  bob: number
  rate: number
}

export const VACA_AMOUNT: VacaAmount = { legs: 1, head: 1, ears: 1, tail: 1, bob: 1, rate: 1 }

/** The walk cycle on the spot, with a slow breath under it: the head nods low with each step, the tail sways. */
export function walkPose(t: number, headYaw = 0, a: VacaAmount = VACA_AMOUNT): VacaPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const hip = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.3 : 0.26) * Math.sin(ph + o)) as VacaPose['hip']
  // the knee folds while the leg swings forward (hip angle rising), lifting the hoof clear; the hind leg's hock flexes
  // the other way (its cannon swings forward under the gaskin, the hoof lifting forward)
  const knee = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.8 : -0.55) * Math.max(0, Math.cos(ph + o)) ** 1.3) as VacaPose['knee']
  const slow = Math.sin(2 * Math.PI * 0.23 * t)
  return {
    // lowest twice a stride, as the weight passes over each fore leg
    bob: -a.bob * 0.01 * (1 - Math.cos(2 * ph)),
    breath: 1 + 0.008 * Math.sin((2 * Math.PI * t) / 3.8),
    // leaning away from the side whose legs are swinging (the left pair swings around ph ≈ π/4), over the planted pair
    roll: -a.bob * 0.022 * Math.sin(ph + Math.PI / 4),
    // (a clear nod, the muzzle dipping ~0.1 with each step: at half this it hardly read in a strip of frames)
    // (a little less since the face grew longer: at the lowest nod the chin came down onto the bell)
    neck: a.head * (-0.04 + 0.08 * Math.sin(2 * ph + 1.1)),
    nod: a.head * 0.15 * Math.sin(2 * ph + 0.3),
    headYaw: headYaw + a.head * 0.05 * Math.sin(ph),
    // the ears swing a little with each step (lagging the nod) and drift slowly
    earBack: [a.ears * (0.08 + 0.08 * Math.sin(2 * ph - 0.6) + 0.04 * slow), a.ears * (0.08 + 0.08 * Math.sin(2 * ph - 0.2) - 0.04 * slow)],
    earDroop: [a.ears * 0.08 * Math.sin(2 * ph - 1.2), a.ears * 0.08 * Math.sin(2 * ph - 0.9)],
    tailSwing: a.tail * 0.22 * Math.sin(ph + 0.9),
    tailLift: a.tail * 0.03 * (1 + Math.sin(2 * ph)),
    hip,
    knee,
    jaw: 0,
    jawSide: 0,
  }
}

/** an ear flick: a quick swing out and a slower settle, once every `period` s at phase `at` */
const flick = (t: number, period: number, at: number) => {
  const x = ((t % period) / period - at) * period
  return x > 0 ? Math.exp(-x * 5) * Math.min(1, x * 18) : 0
}

/**
 * Standing about, chewing the cud: the jaw grinding sideways with a small open, slow looks round, the ears flicking one
 * after the other, the tail swishing at a fly now and then.
 */
export function idlePose(t: number, headYaw = 0, a: VacaAmount = VACA_AMOUNT): VacaPose {
  const looks: [number, number][] = [
    [0, 0],
    [0.3, 0.04],
    [0.3, -0.06],
    [-0.2, 0.02],
    [0, 0.08],
  ]
  const hold = 2.2
  const i = Math.floor(t / hold)
  const k = Math.min(1, (t - i * hold) / 0.6)
  const ease = k * k * (3 - 2 * k)
  const from = looks[(i + looks.length - 1) % looks.length]!
  const to = looks[i % looks.length]!
  const look = [from[0] + (to[0] - from[0]) * ease, from[1] + (to[1] - from[1]) * ease]
  // the cud: about 1.3 chews a second, each a small open and a sideways grind
  const cp = 2 * Math.PI * 1.3 * t
  const sw = (t % 3.4) / 3.4
  const swish = Math.sin(sw * Math.PI * 4) * Math.exp(-(((sw - 0.3) / 0.16) ** 2))
  const breath = Math.sin((2 * Math.PI * t) / 3.6)
  const fl = [flick(t, 3.1, 0.2), flick(t, 4.3, 0.6)]
  return {
    ...FROZEN,
    bob: a.bob * -0.005 * (1 - breath),
    breath: 1 + a.bob * 0.012 * breath,
    neck: a.head * (0.02 * breath + 0.3 * look[1]!),
    nod: a.head * look[1]!,
    headYaw: headYaw + a.head * look[0]!,
    earBack: [a.ears * 0.45 * fl[0]!, a.ears * 0.45 * fl[1]!],
    earDroop: [a.ears * (-0.25 * fl[0]! + 0.04 * Math.sin(t * 0.9)), a.ears * (-0.25 * fl[1]! + 0.04 * Math.sin(t * 0.7 + 1))],
    tailSwing: a.tail * 0.45 * swish,
    tailLift: a.tail * 0.08 * Math.abs(swish),
    jaw: a.head * 0.06 * (0.5 - 0.5 * Math.cos(cp)),
    jawSide: a.head * 0.07 * Math.sin(cp - 0.8),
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

/** one graze (s): down, three bites, back up, chewing, and a moment's pause before the next */
const EAT = 6.8
/** the grazing reach: the neck lowered well down and the head nodded back up against it (rad), so the face slopes
 * ~46° down (as at rest) and the muzzle reaches forward to the top of a tall tuft (the head bent no further against
 * the neck than it must: bent back 0.8, the throat's skin crumpled and the cheek's drew out into slivers): the jaw then
 * drops down and
 * back under the pad as a wedge, as in the moo, seen from the side and three-quarter (with the face ~60–70° down it
 * swung back toward the chest, out of sight behind the pad, and the bite read as an arched hole in the muzzle's side);
 * the fore legs splay a little, one ahead of the other */
const GRAZE = { neck: -0.62, nod: 0.62, hipF: [0.1, -0.06] as [number, number] }
/** the grass tuft the vaca grazes: its centre (x, world, on the ground) and its height (its tips reach into the open
 * mouth) */
export const GRASS = { x: 1.39 * VACA_SCALE, h: 0.4 * VACA_SCALE }
/** how wide the jaw opens (rad): for each bite, and while chewing */
const JAW_OPEN = { bite: 0.44, chew: 0.12 }

/**
 * Grazing: the neck lowers and the head noses down into a tuft of grass (–0.9 s), the mouth opening as it arrives;
 * three bites, each a wide open, a snap shut and a tug up (–2.9 s); the head comes up with the mouthful (–3.6 s) and
 * chews with a sideways grind (–6.0 s); ears relaxed, a tail swish.
 */
export function eatPose(t: number, headYaw = 0, a: VacaAmount = VACA_AMOUNT): VacaPose {
  const u = (t * a.rate) % EAT
  const down = keyed(
    [
      [0, 0],
      [0.9, 1],
      [2.95, 1],
      [3.6, 0],
    ],
    u,
  )
  // the bites: the jaw opens wide as the muzzle presses in, snaps shut, and the head tugs up a little
  let bite = 0
  let tug = 0
  for (const at of [0.7, 1.4, 2.1]) {
    const x = u - at
    if (x < 0 || x > 0.7) continue
    bite = Math.max(bite, x < 0.3 ? smooth(0, 0.3, x) : 1 - smooth(0.3, 0.4, x))
    tug = Math.max(tug, smooth(0.35, 0.45, x) * (1 - smooth(0.45, 0.7, x)))
  }
  // chewing with the head up: the jaw opening a little and grinding sideways, about twice a second
  const chewOn = smooth(3.4, 3.7, u) * (1 - smooth(5.7, 6.0, u))
  const cp = 2 * Math.PI * 1.8 * (u - 3.4)
  const chewOpen = chewOn * (0.5 - 0.5 * Math.cos(cp))
  const grind = chewOn * Math.sin(cp - 0.8)
  const wg = smooth(4.6, 4.7, u) * (1 - smooth(5.3, 5.5, u))
  const breath = Math.sin((2 * Math.PI * t) / 3.6)
  return {
    ...FROZEN,
    bob: a.bob * -0.005 * (1 - breath),
    breath: 1 + a.bob * 0.012 * breath,
    neck: a.head * (GRAZE.neck * down + 0.07 * tug + 0.02 * chewOpen),
    nod: a.head * (GRAZE.nod * down + 0.1 * tug - 0.03 * chewOpen + 0.04 * chewOn),
    headYaw: headYaw * (1 - down) + a.head * 0.05 * grind,
    // the ears droop, relaxed, while it grazes, and twitch back on each tug
    earBack: [a.ears * (0.1 * down + 0.15 * tug), a.ears * (0.1 * down + 0.15 * tug)],
    earDroop: [a.ears * (0.2 * down), a.ears * (0.2 * down)],
    tailSwing: a.tail * 0.45 * wg * Math.sin(2 * Math.PI * 3 * u),
    tailLift: a.tail * 0.06 * wg,
    hip: [a.legs * GRAZE.hipF[0] * down, a.legs * GRAZE.hipF[1] * down, 0, 0],
    jaw: a.head * (JAW_OPEN.bite * bite + JAW_OPEN.chew * chewOpen),
    jawSide: a.head * 0.06 * grind,
  }
}

/** one moo (s): up, the long held moo, down, and a pause */
const MOO = 5.2
/** the moo's reach: neck raised and head nodded up (rad) so the muzzle stretches up and forward (the face near level,
 * clearly lifted from the rest pose even from the side; the neck does most of the lifting, since the head bent far up
 * against it stretched the throat's tiles into slivers), the jaw's open, and the ears swung back and drooped (rad) */
const MOO_POSE = { neck: 0.48, nod: 0.42, jaw: 0.4, earBack: 0.55, earDroop: 0.2 }

/**
 * Mooing: the head lifts and stretches forward (–0.8 s), the mouth opens wide and holds a long moo with a slight
 * tremble (–3.4 s), the ears swing back, then the mouth closes and the head settles (–4.4 s).
 */
export function mooPose(t: number, headYaw = 0, a: VacaAmount = VACA_AMOUNT): VacaPose {
  const u = (t * a.rate) % MOO
  const up = keyed(
    [
      [0.1, 0],
      [0.8, 1],
      [3.5, 1],
      [4.4, 0],
    ],
    u,
  )
  const open = keyed(
    [
      [0.55, 0],
      [0.95, 1],
      [3.3, 1],
      [3.7, 0],
    ],
    u,
  )
  const tremble = open * 0.04 * Math.sin(2 * Math.PI * 7 * u)
  const breath = Math.sin((2 * Math.PI * t) / 3.6)
  return {
    ...FROZEN,
    bob: a.bob * (-0.005 * (1 - breath) + 0.006 * up),
    breath: 1 + a.bob * (0.012 * breath + 0.02 * open),
    neck: a.head * MOO_POSE.neck * up,
    nod: a.head * (MOO_POSE.nod * up + 0.3 * tremble),
    headYaw: headYaw * (1 - up),
    earBack: [a.ears * MOO_POSE.earBack * up, a.ears * MOO_POSE.earBack * up],
    earDroop: [a.ears * MOO_POSE.earDroop * up, a.ears * MOO_POSE.earDroop * up],
    tailSwing: a.tail * 0.1 * Math.sin(2 * Math.PI * 0.6 * u),
    tailLift: a.tail * 0.1 * up,
    jaw: a.head * (MOO_POSE.jaw * open + tremble),
    jawSide: 0,
  }
}

/** the jaw bone's rest position under the head's, slid up to shut the mouth (JAW_SHUT) */
let JAW_REST: V3 = add(sub(BONE_PIVOT[JAW_BONE]!, BONE_PIVOT[HEAD_BONE]!), hdir([0, 1, 0]), JAW_SHUT * VACA_SCALE)

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: VacaPose) {
  const [root, neck, head, earL, earR, tail] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  root.position.y = pose.bob * VACA_SCALE
  root.rotation.set(pose.roll, 0, 0)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  neck.rotation.set(0, 0, pose.neck)
  head.rotation.set(0, -pose.headYaw, pose.nod, 'YZX')
  // the ears stick out sideways: about y swings one forward or back, about x tips it up or down
  earL.rotation.set(pose.earDroop[0], -pose.earBack[0], 0)
  earR.rotation.set(-pose.earDroop[1], pose.earBack[1], 0)
  // the tail hangs below its pivot: about x swings it to the side, − about z lifts it back off the rump
  tail.rotation.set(pose.tailSwing, 0, -pose.tailLift)
  for (let i = 0; i < 4; i++) {
    bones[6 + i]!.rotation.set(0, 0, pose.hip[i]!)
    bones[10 + i]!.rotation.set(0, 0, -pose.knee[i]!)
  }
  // − about z drops the lower lip
  bones[JAW_BONE]!.position.set(...JAW_REST)
  bones[JAW_BONE]!.rotation.set(0, pose.jawSide, -pose.jaw, 'YZX')
}

// ── the head and body numbers ──────────────────────────────────────────────────────
const cp = <T,>(o: T): T => JSON.parse(JSON.stringify(o)) as T
const BASE = {
  neckEnd: [...NECK_PTS[2]!] as V3,
  neckMid: [...NECK_PTS[1]!] as V3,
  throat: { c: [...THROAT.c] as V3, r: [...THROAT.r] as V3 },
  belly: BELLY.c[1],
  breast: cp({ c: BREAST.c, r: BREAST.r }),
  udder: UDDER.c[1],
  teat: [TEAT.top, TEAT.bottom] as const,
  dewlap: cp({ c: DEWLAP.c, r: DEWLAP.r }),
  fill: cp({ c: THROAT_FILL.c, r: THROAT_FILL.r }),
  mouth: cp({ SLIT: { h: SLIT.h, hMax: SLIT.hMax, k: SLIT.k }, ROLL, LOW_ROLL, LOWER_LIP, MOUTH_LINE, LIP, JAW_SHUT }),
  face: cp({ MUZZLE_R, FLARE: FLARE.r, JOWL: { c: JOWL.c, r: JOWL.r }, EYE_FROM, EYE_DIR, HORN_ROOT, FACE_SQUEEZE }),
  collar: cp({ c: COLLAR.c, dir: COLLAR.dir }),
  bellyR: [...BELLY.r] as V3,
  barrelSz: BARREL.sz,
  rumpZ: RUMP.r[2],
  rumpY: RUMP.r[1],
  hookZ: HOOK.c[2],
  pinZ: PIN.c[2],
  legZ: { ...LEG_Z },
}
const put = (dst: number[], src: number[]) => src.forEach((v, i) => (dst[i] = v))
/** Sets the module's head and body numbers (once, at load). */
function applyShape() {
  const t = SHAPE
  const b = BASE_V
  HR = b.head * b.skull
  FEAT = b.head
  // B: a longer nasal bridge (face ×0.78 → ×1.0) on a shorter, flat-polled cranium
  HEAD_K = 1.16 * HR
  WEDGE = t.wedge
  SLIM.w = 1
  SLIM.d = 1 - 0.15 * t.wedge
  const V = VAR
  // v3: the neck's spine and the atlas straight from the variant
  put(POLL, [V.poll[0], V.poll[1], 0])
  V.neck.forEach(([x, y], i) => put(NECK_PTS[i]!, [x, y, 0]))
  // the head scaled about the poll, then pitched nose-down about it
  const pitch = b.pitch + t.pitch + V.pitch
  HEAD_PITCH = -0.8 + pitch
  HC = Math.cos(HEAD_PITCH)
  HS = Math.sin(HEAD_PITCH)
  const rel = [(HEAD_C0[0] - POLL0[0]) * HR, (HEAD_C0[1] - POLL0[1]) * HR]
  const [pc, ps] = [Math.cos(pitch), Math.sin(pitch)]
  HEAD_C[0] = POLL[0] + rel[0]! * pc - rel[1]! * ps
  HEAD_C[1] = POLL[1] + rel[0]! * ps + rel[1]! * pc
  put(HEAD_AXES[0], hdir([1, 0, 0]))
  put(HEAD_AXES[1], hdir([0, 1, 0]))
  FACE_F = (b.face + 0.24 * t.wedge) * V.faceF
  // the throat (head-local), the throat fill and the dewlap (drawn), or none
  THROAT_ON = V.throat !== null
  if (V.throat) {
    put(THROAT.c, hat([V.throat.c[0], V.throat.c[1], 0]))
    put(THROAT.r, mul(V.throat.r, HEAD_K))
    put(THROAT.along, norm(hdir([V.throat.along[0], V.throat.along[1], 0])))
  }
  FILL_ON = V.fill !== null
  if (V.fill) {
    put(THROAT_FILL.c, [V.fill.c[0], V.fill.c[1], 0])
    put(THROAT_FILL.r, V.fill.r)
  }
  put(DEWLAP.c, [V.dewlap.c[0], V.dewlap.c[1], 0])
  put(DEWLAP.r, V.dewlap.r)
  put(DEWLAP.along, norm([V.dewlap.along[0], V.dewlap.along[1], 0]))
  DEWLAP.k = V.dewlap.k
  SHOULDER = V.shoulder
  HOOD = V.paint === 'blaze'
  // the barrel (r1's C, deeper); r3 C: deeper still and much wider (ribs, chest, hips, rump), legs set wider
  const g = 0
  const fr = t.frame
  // r5: C's deeper barrel grafted (belly −0.06 more, brisket/breast −0.04 and deeper, udder −0.04, legs 0.03)
  BELLY.c[1] = BASE.belly - b.belly - 0.06
  put(BELLY.r, [BASE.bellyR[0], BASE.bellyR[1] + 0.02 * g, BASE.bellyR[2] + 0.14 * g])
  BARREL.sz = BASE.barrelSz + 0.4 * g
  RUMP.r[2] = BASE.rumpZ + 0.11 * g
  RUMP.r[1] = BASE.rumpY + 0.02 * g
  HOOK.c[2] = BASE.hookZ + 0.06 * g
  PIN.c[2] = BASE.pinZ + 0.03 * g
  LEG_Z.F = BASE.legZ.F + 0.05 * g
  LEG_Z.B = BASE.legZ.B + 0.06 * g
  UDDER.c[1] = BASE.udder - b.udder - 0.04
  TEAT.top = BASE.teat[0] - b.udder - 0.04
  TEAT.bottom = BASE.teat[1] - b.udder - 0.04
  LEG_STRETCH.by = 0.03
  // A's nose-down head: the graze nods it up as much more, so the open mouth still meets the grass
  GRAZE.neck = V.graze[0]
  GRAZE.nod = V.graze[1]
  // the mouth's fine detail at the features' scale (r3 A: not shrunk with the skull)
  const m = BASE.mouth
  // r4: the mouth's line and lips at the skull's scale (a thin soft smile); the opening's reach at the features'
  const MS = HR
  // r5: the line and lips at the features' scale again (r3's readable smile)
  const ML = FEAT
  SLIT.h = m.SLIT.h * MS
  SLIT.hMax = m.SLIT.hMax * FEAT
  SLIT.k = m.SLIT.k * MS
  for (const [dst, src] of [[ROLL, m.ROLL], [LOW_ROLL, m.LOW_ROLL], [LOWER_LIP, m.LOWER_LIP], [MOUTH_LINE, m.MOUTH_LINE]] as const)
    for (const k of Object.keys(src)) (dst as Record<string, number>)[k] = (src as Record<string, number>)[k]! * ML
  LIP = m.LIP * ML
  JAW_SHUT = m.JAW_SHUT * MS
  // B's eyes (up, forward, turned ~15° to the front) and poll corners as horn roots (without its width); r3 B slims the
  // face below the eyes and the jowls (the pad stays wide)
  const f = BASE.face
  const w = b.eyeW
  const sl = 0
  const wd = t.wedge
  // B: the face narrows under the eyes, then flares into a wide deep muzzle; deep round jowls at the jaw's back
  FACE_SQUEEZE = f.FACE_SQUEEZE - 0.2 * wd
  put(MUZZLE_R, mul([f.MUZZLE_R[0] * (1 + 0.1 * wd), f.MUZZLE_R[1] * (1 + 0.18 * wd), f.MUZZLE_R[2] * (1 + 0.15 * wd)], V.pad))
  put(FLARE.r, mul([f.FLARE[0], f.FLARE[1] * (1 + 0.1 * wd), f.FLARE[2] * (1 + 0.15 * wd)], V.pad))
  put(JOWL.c, [f.JOWL.c[0] - 0.02 * wd + V.jowlDc[0], f.JOWL.c[1] - 0.03 * wd + V.jowlDc[1], 0])
  put(JOWL.r, [f.JOWL.r[0] * (1 + 0.1 * wd), f.JOWL.r[1] * (1 + 0.15 * wd) * V.jowl, f.JOWL.r[2] * (1 - 0.1 * wd)])
  put(EYE_FROM, [f.EYE_FROM[0] + 0.0 * w, f.EYE_FROM[1] + 0.04 * w, 0])
  // (r3 B's slightly more forward eye yaw grafted into the baseline; A's pitch turns them down, so a touch up)
  put(EYE_DIR, [f.EYE_DIR[0] + 0.16 * w, f.EYE_DIR[1] + 0.05 * w + 0.12 + V.eyeUp, f.EYE_DIR[2] - 0.1 * w - 0.06])
  put(HORN_ROOT, [f.HORN_ROOT[0] + V.earX, f.HORN_ROOT[1] + 0.01 + 0.01 * wd, f.HORN_ROOT[2] + 0.02 + 0.04 * wd])
  // C's deeper brisket and fuller throat; r4 C: a thick short neck widening into the shoulders, a big dewlap
  const s2 = b.mass + 0.9 * fr
  put(NECK_R, V.neck.map(([, , r]) => r))
  put(BREAST.c, [BASE.breast.c[0] + 0.02 * s2, BASE.breast.c[1] - b.breast - 0.02 * s2 - 0.04, 0])
  put(BREAST.r, [BASE.breast.r[0] + 0.04 * s2 + 0.02 * g, BASE.breast.r[1] + 0.04 * s2 + 0.02, BASE.breast.r[2] + 0.02 * s2 + 0.12 * g])
  put(COLLAR.c, [V.collar[0], V.collar[1], 0])
  put(COLLAR.dir, norm([V.collar[2], V.collar[3], 0]))
  RUFF = V.ruff
  DOME = V.dome
  GRASS.x = V.grass[0] * VACA_SCALE
  GRASS.h = V.grass[1] * VACA_SCALE
  MUZZLE = ellipsoid('muzzleEnd', hat(MUZZLE_END), hr(MUZZLE_R), 0.095, HEAD_AXES)
  MUZZLE_FLARE = ellipsoid('muzzleEnd', hat(FLARE.c), hr(FLARE.r), 0.08, HEAD_AXES)
  LIPS_MASK = ellipsoid('lips', hat(LIPS.c), hr(LIPS.r), 0, HEAD_AXES)
  PAD_CENTRE = ellipsoid('padCentre', hat([0.47 + SNOUT, -0.01, 0]), hr([0.075, 0.085, 0.115]), 0, HEAD_AXES)
  EARS = [earPart(1), earPart(-1)] as const
  HORN_TIP_Y = hat(HORN_ROOT)[1] + HORN_TIP.y * FEAT
  PATCHES = patchesNow()
  BONE_PIVOT = pivotsNow().map(toWorld)
  JAW_REST = add(sub(BONE_PIVOT[JAW_BONE]!, BONE_PIVOT[HEAD_BONE]!), hdir([0, 1, 0]), JAW_SHUT * VACA_SCALE)
}
applyShape()

/** (scratch tooling: the variant's parts, for quick profile slices without a full build) */
export function vacaDebugParts(variant: VacaVariant = 'A'): Part[] {
  setVacaVariant(variant)
  return [...bodyParts(), ...LEGS.map(legPart), tailPart()]
}
