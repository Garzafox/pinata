// PROTOTYPE — el cocodrilo, the piñata crocodile, built procedurally once, standing in its high walk, then posed by bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a long, low, wide body slung between four short splayed
//             legs (elbows and knees out to the side, feet planted under them, round toe nubs with claw tips), a thick
//             tail as long as head and body together, flattened side to side and tapering to a point, and a big flat
//             head: a wide, flat-topped skull with two domed eye turrets standing up out of it (a low ridge between
//             them), a long flat snout ending in a nostril dome, and a lower jaw under it running back past the eyes.
//             Rows of scute lumps grow out of the topline from the shoulders back: two rows down the back and the tail
//             that merge into one tall ridge-like crest toward the tip. All blended with smooth-min. Eye sockets in the turrets, two comma nostrils on the dome, and the mouth are carved in:
//             one long line from the snout's tip back under each eye, kinking up into a smile at the corner, under an
//             upper-lip bead with a few blunt tooth nubs, opening onto a dark pocket (the burro's slit) so the lower jaw
//             can drop.
//             Cocodrilo space: +x forward (snout), +y up (the ground is y = 0), +z the cocodrilo's left. Fox units.
//   regions — a 3D grid of band regions painted per part (jade body, cream-yellow belly, throat and jaw underside, a
//             hot-pink crest, an orange and turquoise collar behind the head and three rings round the tail, cream
//             claws and white teeth bare); ../paper/tileMaterial.ts lays paper tiles over it, one region per tile.
//   skin    — body vertices are weighted to 17 bones (root, chest, hips, head, four tail bones, an upper and a lower
//             bone per leg, the jaw); the spine's share is split along its length, so the body and tail bend in an S;
//             the jaw takes what lies under the mouth's slit, so only the lower jaw drops.
//   flaps   — tile-sized paper sheets at the silhouette only (../paper/flaps.ts outline mode): on the body's sides,
//             the tail's outline and the crest, never on the head, belly or legs, nor where the skin is shared.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (the cocodrilo is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size. */
const MESH_H = 0.011
/** The body's simplification: the burro's (the surface moves at most 0.002, the normals weigh 8, the planes' bias 4). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.002, weights: { normal: 8, planeBias: 4 } }
/** Vertices this close to an ink feature (the nostrils, the mouth's line and pocket, round the teeth) keep the fine
 * mesh's spacing. */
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
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// ── shape ───────────────────────────────────────────────────────────────────
/** The mugger: a broad blunt U snout about as long as the skull, small domed eye turrets set well back on a wide, flat
 * skull (so head-on the snout's plank dominates), a stocky body and a thick tail, a tall scute crest. Head-local
 * numbers (x forward, y up, z left; the head is level). */
interface Shape {
  /** the head's scale (its head-local numbers are drawn this much bigger) and its centre (the skull's) */
  headK: number
  headC: V3
  /** the flat skull (wide and low, so head-on it reads as a plank, not a dome) and the wide jaw muscles at its back
   * (left; mirrored) */
  skull: { c: V3; r: V3 }
  cheek: { c: V3; r: V3 }
  /** the upper snout: the x of its end point (its round cap adds the end radius), its half-width at the base and the
   * end, and its height over its width (a flat snout) */
  snout: { end: number; r: [number, number]; flat: number }
  /** the lower jaw's height over its width */
  jawFlat: number
  /** the nostril dome at the snout's tip: its radii */
  dome: V3
  /** the eye turrets: their centre (left: set apart, so each stands up on its own over the skull's flat top instead of
   * the pair merging into one dome), and their radii (along, up, across) */
  turret: { c: V3; r: V3 }
  /** the ridge across the skull between the turrets: its half-length across, radius, height and x */
  brow: { half: number; r: number; y: number; x: number }
  /** which way the eyes look out of their turrets (z per side): forward, a little up and out, so both show from the
   * front */
  eyeDir: V3
  /** the mouth's corner (head-local x), under the eye */
  corner: number
  /** the torso's half-width and its height over its width, and the belly's radii */
  body: { r: number; flat: number; belly: V3 }
  /** the tail's radii along TAIL_PTS */
  tail: number[]
  /** the legs' thickness (× the base radii) */
  leg: number
  /** the scutes' height (× the base heights) */
  crest: number
}

const SHAPE: Shape = {
  headK: 1,
  headC: [0.62, 0.362, 0],
  // wider and lower: a plank
  skull: { c: [0, -0.006, 0], r: [0.15, 0.047, 0.17] },
  // the jaw muscles tucked in under the skull's edge, so head-on the outline is the plank, not round cheeks
  cheek: { c: [-0.05, -0.045, 0.096], r: [0.12, 0.056, 0.074] },
  snout: { end: 0.35, r: [0.14, 0.126], flat: 0.38 },
  // a thin lower jaw: head-on no fat second lip under the snout
  jawFlat: 0.36,
  dome: [0.05, 0.03, 0.064],
  // small turrets, well back on the skull (the eyes over the jaw's hinge, as a crocodile's)
  turret: { c: [-0.07, 0.052, 0.098], r: [0.072, 0.07, 0.064] },
  brow: { half: 0.09, r: 0.016, y: 0.046, x: -0.06 },
  eyeDir: [0.8, 0.45, 0.42],
  corner: -0.1,
  body: { r: 0.2, flat: 0.66, belly: [0.36, 0.11, 0.19] },
  tail: [0.165, 0.128, 0.092, 0.058, 0.024],
  leg: 1.08,
  crest: 1.2,
}

/** The head's frame: head-local (x forward, y up, z left; the head is level) ↔ cocodrilo space. */
interface Head {
  K: number
  C: V3
  at: (l: V3) => V3
  local: (p: V3) => V3
}
const headFrame = (s: Shape): Head => ({
  K: s.headK,
  C: s.headC,
  at: (l) => add(s.headC, l, s.headK),
  local: (p) => mul(sub(p, s.headC), 1 / s.headK),
})

/** the torso's axis (chest → hips), at this height; the neck from the chest into the back of the skull */
const TORSO: [V3, V3] = [
  [0.4, 0.29, 0],
  [-0.18, 0.29, 0],
]
const NECK_PTS: V3[] = [
  [0.34, 0.3, 0],
  [0.54, 0.334, 0],
]
const NECK_R = [0.16, 0.13]
/** the neck's height over its width: flat, so from the front it never domes up behind the skull */
const NECK_FLAT = 0.7
/** the tail: out from the hips, the back nearly level, sloping gently down to its tip */
const TAIL_PTS: V3[] = [
  [-0.12, 0.3, 0],
  [-0.4, 0.275, 0],
  [-0.68, 0.225, 0],
  [-0.93, 0.165, 0],
  [-1.14, 0.11, 0],
]
/** the tail's width over its height (a crocodile's tail is deep and flattened side to side) */
const TAIL_FLAT = 0.68

/** where the upper snout starts (head-local x) */
const SNOUT_FROM = 0.06
/** the lower jaw: from under the cheeks (`from` behind the mouth's corner) forward to just short of the snout's end; its half-width is the snout's less
 * `inset`, its top `overlap` over the snout's underside (they blend into one head, the mouth carved between) */
const JAW_PART = { from: -0.05, inset: 0.012, overlap: 0.012 }

/** leg keys (left legs at +z) */
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
/** each leg's shoulder/hip → elbow/knee → wrist/ankle (left): the upper bone runs out sideways and down, the elbow and
 * knee stand out from the body, the lower bone drops to a foot planted under them */
const LEG_PTS: Record<'F' | 'B', V3[]> = {
  F: [
    [0.33, 0.25, 0.13],
    [0.315, 0.19, 0.25],
    [0.34, 0.048, 0.265],
  ],
  B: [
    [-0.13, 0.25, 0.13],
    [-0.085, 0.19, 0.27],
    [-0.14, 0.048, 0.285],
  ],
}
const LEG_R: Record<'F' | 'B', number[]> = { F: [0.07, 0.05, 0.041], B: [0.09, 0.058, 0.045] }
const legPts = (k: LegKey): V3[] => LEG_PTS[k[0] as 'F' | 'B'].map(([x, y, z]) => [x, y, z * legSide(k)])
/** the foot: a flat pad under the wrist, four round toe nubs spread round its front and outer edge (angles from
 * straight ahead toward the outside, rad), each ending in a small claw */
const PAD: Record<'F' | 'B', { c: V3; r: V3 }> = {
  F: { c: [0.352, 0.022, 0.272], r: [0.05, 0.022, 0.046] },
  B: { c: [-0.118, 0.022, 0.29], r: [0.064, 0.022, 0.05] },
}
const TOES: Record<'F' | 'B', number[]> = { F: [-0.5, 0.02, 0.52, 1.05], B: [-0.3, 0.12, 0.52, 0.92] }
const TOE_R = 0.017
const CLAW_R: V3 = [0.013, 0.009, 0.01]
/** the legs' union with each other (only closes slivers; no web), and their blend onto the body */
const LEG_UNION_K = 0.008
const LEG_K = 0.05

/** the elbow's / knee's place along its leg (0 shoulder … 1 wrist), where the upper bone hands over to the lower */
const elbowT = (k: LegKey) => {
  const [a, b, c] = legPts(k) as [V3, V3, V3]
  const l1 = Math.hypot(...sub(b, a))
  return l1 / (l1 + Math.hypot(...sub(c, b)))
}

/** A part made of sub-parts blended together; `sub` says which one is nearest (for painting). */
interface Compound extends Part {
  sub(x: number, y: number, z: number): number
}

/** One leg: the tapered limb, the foot pad, the toe nubs and their claws, blended into one piece, the sole cut flat.
 * Sub-parts: 0 limb, 1 pad, then the toes, then the claws. */
function legPart(k: LegKey, thick: number): Compound {
  const side = legSide(k)
  const fb = k[0] as 'F' | 'B'
  const limb = tube(`leg${k}`, legPts(k), LEG_R[fb].map((r) => r * thick), 0, [0, -1, 0])
  const pc: V3 = [PAD[fb].c[0], PAD[fb].c[1], PAD[fb].c[2] * side]
  const pad = ellipsoid('pad', pc, PAD[fb].r, 0)
  const toes: Part[] = []
  const claws: Part[] = []
  for (const a of TOES[fb]) {
    const along: V3 = [Math.cos(a), 0, Math.sin(a) * side]
    const across = cross(along, [0, 1, 0])
    const c: V3 = [pc[0] + along[0] * PAD[fb].r[0] * 1.15, 0.018, pc[2] + along[2] * PAD[fb].r[2] * 1.15]
    // long along its own direction, so each reads as a finger-tip nub, spread apart from the next
    toes.push(ellipsoid('toe', c, [TOE_R * 1.5, TOE_R, TOE_R], 0, [along, [0, 1, 0], across]))
    claws.push(ellipsoid('claw', add(add(c, along, TOE_R * 1.45), [0, -0.005, 0]), CLAW_R, 0, [along, [0, 1, 0], across]))
  }
  const subs = [limb, pad, ...toes, ...claws]
  const raw = (x: number, y: number, z: number) => {
    let d = smin(limb.dist(x, y, z), pad.dist(x, y, z), 0.03)
    for (const t of toes) d = smin(d, t.dist(x, y, z), 0.006)
    for (const c of claws) d = smin(d, c.dist(x, y, z), 0.004)
    return -smin(-d, y, 0.008)
  }
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const s of subs)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i]!, s.bc[i]! - s.br)
      hi[i] = Math.max(hi[i]!, s.bc[i]! + s.br)
    }
  return {
    name: `leg${k}`,
    k: LEG_K,
    bc: mul(add(lo, hi), 0.5),
    br: Math.hypot(...sub(hi, lo)) / 2,
    dist: raw,
    info: (x, y, z, out) => limb.info(x, y, z, out),
    sub: (x, y, z) => {
      let best = 0
      let bd = Infinity
      subs.forEach((s, i) => {
        const d = s.dist(x, y, z)
        if (d < bd) {
          bd = d
          best = i
        }
      })
      return best
    },
  }
}
const FIRST_CLAW = 2 + 4

/**
 * A flattened tube along head-local points (their y the axis's height as drawn), each cross-section an ellipse
 * `radius` wide and `flat` × that high. (Squashing moves the axis toward the squash's centre, so the points are lifted
 * back first.) PartInfo.a is 0 at the underside.
 */
function flatTube(h: Head, name: string, pts: V3[], radii: number[], flat: number, k: number): Part {
  const c = h.at(pts[0]!)
  const raw = pts.map((l) => {
    const w = h.at(l)
    return [w[0], c[1] + (w[1] - c[1]) / flat, w[2]] as V3
  })
  return squashed(
    tube(
      name,
      raw,
      radii.map((r) => r * h.K),
      k,
      [0, -1, 0],
    ),
    c,
    [0, 1, 0],
    flat,
  )
}

/** the upper snout's half-width at head-local x, and its underside's height there (the mouth runs along it) */
const snoutR = (s: Shape, x: number) => s.snout.r[0] + (s.snout.r[1] - s.snout.r[0]) * Math.min(1, Math.max(0, (x - SNOUT_FROM) / (s.snout.end - SNOUT_FROM)))
const snoutBottom = (s: Shape, x: number) => -snoutR(s, x) * s.snout.flat

/** The head's parts (each blended into what came before): skull, jaw muscles, upper snout, nostril dome, lower jaw,
 * turrets. */
function headParts(s: Shape, h: Head): Part[] {
  const parts: Part[] = []
  const ell = (name: string, c: V3, r: V3, k: number) => ellipsoid(name, h.at(c), mul(r, h.K), k * h.K)
  parts.push(ell('skull', s.skull.c, s.skull.r, 0.06))
  parts.push(ell('cheekL', s.cheek.c, s.cheek.r, 0.06))
  parts.push(ell('cheekR', [s.cheek.c[0], s.cheek.c[1], -s.cheek.c[2]], s.cheek.r, 0.06))
  // the upper snout: flat, its top easing down from the skull's toward the tip
  parts.push(flatTube(h, 'snout', [[SNOUT_FROM, 0, 0], [s.snout.end, 0, 0]], [s.snout.r[0], s.snout.r[1]], s.snout.flat, 0.08 * h.K))
  // the nostril dome on top of the tip
  const tip = s.snout.end + s.snout.r[1]
  parts.push(ell('dome', [tip - s.dome[0] * 0.95, s.snout.r[1] * s.snout.flat * 0.7, 0], s.dome, 0.035))
  // the lower jaw, a little narrower than the snout, running back under the cheeks (a crocodile's mouth runs back past
  // its eyes)
  const jawPts: V3[] = []
  const jawR: number[] = []
  for (const x of [s.corner + JAW_PART.from, SNOUT_FROM, (SNOUT_FROM + s.snout.end) / 2, s.snout.end - 0.005]) {
    const r = snoutR(s, Math.max(x, SNOUT_FROM)) - JAW_PART.inset
    jawPts.push([x, snoutBottom(s, x) + JAW_PART.overlap - r * s.jawFlat, 0])
    jawR.push(r)
  }
  parts.push(flatTube(h, 'jaw', jawPts, jawR, s.jawFlat, 0.05 * h.K))
  // the low ridge across the skull between the turrets, then the eye turrets: round domes standing up out of the
  // skull's back corners, clear of each other
  const B = s.brow
  parts.push(tube('brow', [h.at([B.x, B.y, B.half]), h.at([B.x, B.y + 0.004, 0]), h.at([B.x, B.y, -B.half])], [B.r * h.K, B.r * h.K * 0.85, B.r * h.K], 0.025 * h.K, [0, 1, 0]))
  for (const side of [1, -1])
    parts.push(ell(side === 1 ? 'turretL' : 'turretR', [s.turret.c[0], s.turret.c[1], s.turret.c[2] * side], s.turret.r, 0.028))
  return parts
}

function coreParts(s: Shape, h: Head): Part[] {
  const parts: Part[] = []
  // a wide, low torso (wider than tall), the belly hanging low between the legs, the hips carrying into the tail
  parts.push(squashed(tube('torso', TORSO, [s.body.r, s.body.r * 1.02], 0, [0, -1, 0]), TORSO[0], [0, 1, 0], s.body.flat))
  parts.push(ellipsoid('belly', [0.1, 0.235, 0], s.body.belly, 0.08))
  parts.push(ellipsoid('hips', [-0.12, 0.285, 0], [0.15, 0.12, s.body.r * 0.85], 0.08))
  parts.push(squashed(tube('neck', NECK_PTS, NECK_R, 0.08, [0, -1, 0]), [0, 0.31, 0], [0, 1, 0], NECK_FLAT))
  parts.push(...headParts(s, h))
  parts.push(squashed(tube('tail', TAIL_PTS, s.tail, 0.1, [0, -1, 0]), [0, 0, 0], [0, 0, 1], TAIL_FLAT))
  return parts
}

/** The scutes: broad lumps grown out of the topline (dropped onto the core from above). Each is an ellipsoid whose
 * widest part is buried under the skin (so above it the lump only narrows: no undercut, no mushroom cap), blended
 * `CREST_K` into the back so it rises out of it on soft shoulders. Two rows from the shoulders down the back and the
 * tail (none on the neck, so head-on nothing pink stands over the skull), drawing together on the tail and merging
 * into one row of tall, close-set lumps that blend into each other: a scalloped ridge, tallest two thirds of the way
 * down and easing off at the tip. */
const CREST_K = 0.02
/** the lumps per stretch: the step between them along x, their half-length, height and half-width */
const SCUTE = {
  back: { step: 0.08, len: 0.034, h: 0.05, w: 0.032 },
  tail2: { step: 0.08, len: 0.029, h: 0.036, w: 0.025 },
  tail1: { step: 0.072, len: 0.03, h: 0.058, w: 0.021 },
}
/** only what stands this far off the core is painted as crest */
const CREST_OFF = 0.01
function crestParts(f: Field, s: Shape): Part[] {
  const out: Part[] = []
  const lump = (x: number, z: number, len: number, height: number, width: number, k = CREST_K) => {
    const { p, n } = hitSurface(f, [x, 1.2, z], [0, -1, 0], 1.2)
    const along = norm(tangent([1, 0, 0], n))
    const side = cross(along, n)
    const H = height * s.crest
    // the centre a little under the skin (its widest part buried), its top H over it
    out.push(ellipsoid('scute', add(p, n, -H * 0.15), [len, H * 1.15, width], k, [along, n, side]))
  }
  // the back: two rows from the shoulders, growing to full height over the first few; each lump shorter than the
  // step between them, so a gap of green skin stays between one scute and the next (lumps that touch paint as one
  // jagged pink band)
  // from just behind the collar (none on the neck: head-on, lumps there stood up between the eyes like a bow), as tall
  // and broad as the tail's first lumps (on the wide back smaller ones read as nothing), the first two a little lower
  for (let x = 0.34; x > -0.12; x -= SCUTE.back.step) {
    const g = 0.7 + 0.3 * smooth(0.34, 0.2, x)
    for (const z of [0.062, -0.062]) lump(x, z, SCUTE.back.len, SCUTE.back.h * g, SCUTE.back.w)
  }
  // the tail's two rows drawing together; then one row, the tall crest
  for (let x = -0.16; x > -0.58; x -= SCUTE.tail2.step) {
    const zz = 0.052 * (1 - smooth(-0.26, -0.6, x))
    for (const z of [zz, -zz]) lump(x, z, SCUTE.tail2.len, SCUTE.tail2.h + 0.01 * smooth(-0.2, -0.56, x), SCUTE.tail2.w)
  }
  for (let x = -0.64; x > -1.1; x -= SCUTE.tail1.step) lump(x, 0, SCUTE.tail1.len, SCUTE.tail1.h - 0.02 * smooth(-0.85, -1.1, x), SCUTE.tail1.w, 0.016)
  return out
}

/** The whole body field: the core (with its crest) and the legs' union blended onto it. */
function assemble(parts: Part[]): Field {
  const legs = parts.filter((p) => p.name.startsWith('leg'))
  const body = fieldOf(parts.filter((p) => !legs.includes(p)))
  return (x, y, z) => {
    const d = body(x, y, z)
    let l = Infinity
    for (const p of legs) {
      if (Math.hypot(x - p.bc[0], y - p.bc[1], z - p.bc[2]) - p.br > Math.min(l, d + LEG_K)) continue
      l = smin(l, p.dist(x, y, z), LEG_UNION_K)
    }
    return smin(d, l, LEG_K)
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['jade', 'cream', 'pink', 'orange', 'turquoise', 'yellow', 'claw'] as const
export type Region = (typeof REGIONS)[number]
export const PALETTE: Record<Region, Rgb> = {
  // a leaf / jade green
  jade: [0x34, 0xb2, 0x6a],
  // pale cream-yellow: belly, throat and the jaw's underside
  cream: [0xfb, 0xee, 0xae],
  pink: [0xee, 0x2a, 0x8a],
  orange: [0xfa, 0x84, 0x1c],
  turquoise: [0x1c, 0xbd, 0xbd],
  yellow: [0xfb, 0xcc, 0x1e],
  claw: [0xf4, 0xe6, 0xc4],
}
/** regions without paper (plain colour): the claws (the teeth are white ink: see MOUTH_INK) */
export const BARE_REGIONS: Region[] = ['claw']
export const COCODRILO_PAPER = (tileScale = 1): Paper => ({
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

/** the tail's rings: [from, to) along x (whole region cells, no jitter, so each is a clean ring), turquoise then
 * orange, three pairs */
const TAIL_RINGS: { x: [number, number]; color: Region }[] = [-0.4, -0.64, -0.86].flatMap((x0) => [
  { x: [x0, x0 - 2 * VOX] as [number, number], color: 'turquoise' as Region },
  { x: [x0 - 2 * VOX, x0 - 4 * VOX] as [number, number], color: 'orange' as Region },
])
/** how far round from the underside (rad, 0 = straight down) the cream reaches, on the body, neck and tail; on the
 * lower jaw; on the jaw muscles (their angle runs from straight up) */
const UNDER = { body: 0.98, tail: 0.85, jaw: 1.2, cheek: 2.25 }
/** …and only where the body's real surface faces down at least this much (its normal's y below it): a part's own angle
 * alone let the cream creep up the flank where the legs and the jaw's back blend in. Jaw; body and tail; the throat and
 * chest (there only the true underside, so its edge stays on the underside's tile plane: across a plane seam it tore) */
const CREAM_NY = { head: -0.68, body: -0.55, throat: -0.8 }

/** from here forward (x) the cream's edge has no jitter */
const THROAT_X = 0.2

const HEAD_PARTS = new Set(['skull', 'cheekL', 'cheekR', 'snout', 'dome', 'jaw', 'brow', 'turretL', 'turretR'])

interface PaintCtx {
  /** the body without its crest: only what stands off it is crest */
  core: Field
  /** the collar's bands along x: orange then turquoise */
  collar: [number, number, number]
}
/** parts the collar paints: behind the jaw's corner only (not the jaw itself, whose round back end reaches under it) */
const COLLAR_PARTS = new Set(['neck', 'torso', 'skull', 'cheekL', 'cheekR'])
/** the collar's lower end (a tile-row boundary: 13 rows of TILE_H, over the jaw's corner) */
const COLLAR_Y = 13 * TILE_H

/**
 * Band layout. `jit` is ±half a tile (model units) per region cell. Body, neck, tail and head by their own part's
 * angle round it (the cream underside follows each form, never a flat cut), bands along x.
 */
function regionOf(part: Part, info: PartInfo, jit: number, p: V3): Region {
  const [x] = p
  const name = part.name
  if (name.startsWith('leg')) return (part as Compound).sub(...p) >= FIRST_CLAW ? 'claw' : 'jade'
  if (name === 'scute') return 'pink'
  const a = Math.abs(info.a) + jit * 2
  if (HEAD_PARTS.has(name)) {
    if (name === 'jaw' && a < UNDER.jaw) return 'cream'
    if ((name === 'cheekL' || name === 'cheekR') && a > UNDER.cheek) return 'cream'
    return 'jade'
  }
  // the tail's rings, whole round it
  if (name === 'tail' || name === 'hips')
    for (const r of TAIL_RINGS) if (x < r.x[0] && x >= r.x[1]) return r.color
  if (name === 'torso' || name === 'neck') return a < UNDER.body ? 'cream' : 'jade'
  if (name === 'tail') return a < UNDER.tail ? 'cream' : 'jade'
  if (name === 'belly') return Math.PI - a < UNDER.body + 0.25 ? 'cream' : 'jade'
  if (name === 'hips') return Math.PI - a < UNDER.body ? 'cream' : 'jade'
  return 'jade'
}

/** the surface's facing up (its unit normal's y) measured over a wide step, so the blends where the legs and the neck
 * meet the body don't make it flicker from cell to cell (a ragged, torn cream edge) */
const WIDE = 0.025
const wideNy = (f: Field, [x, y, z]: V3) => {
  const g: V3 = [f(x + WIDE, y, z) - f(x - WIDE, y, z), f(x, y + WIDE, z) - f(x, y - WIDE, z), f(x, y, z + WIDE) - f(x, y, z - WIDE)]
  return g[1] / (Math.hypot(...g) || 1)
}

function paint(parts: Part[], min: V3, dims: V3, ctx: PaintCtx): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        const cell = i + ni * (j + nj * k)
        let best = VOX * 3
        let part: Part | null = null
        let core: number | null = null
        for (const q of parts) {
          if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > best) continue
          if (q.name === 'scute' && (core ??= ctx.core(...p)) < CREST_OFF) continue
          const d = q.dist(...p)
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part) continue
        part.info(...p, info)
        // (none on the throat and chest, which face the front view: there the cream's edge follows the form)
        const jit = p[0] > THROAT_X ? 0 : (hash(i, j, k, 1) - 0.5) * TILE_H
        // the collar behind the head, round the neck (no jitter), under the crest
        const x = p[0]
        let r = regionOf(part, info, jit, p)
        // (no jitter on the head: its edge follows the jaw's form)
        if (r === 'cream' && wideNy(ctx.core, p) > (HEAD_PARTS.has(part.name) ? CREAM_NY.head : x > THROAT_X ? CREAM_NY.throat : CREAM_NY.body + jit * 4)) r = 'jade'
        // the collar over the jade only (the throat under it stays cream, so head-on no band rings the chin)
        // and only over the top half (its lower end on a tile row): head-on, its low sides showed as orange flecks beside
        // the jaw's corners
        if (r !== 'cream' && x < ctx.collar[0] && x >= ctx.collar[2] && p[1] >= COLLAR_Y && COLLAR_PARTS.has(part.name)) r = x >= ctx.collar[1] ? 'orange' : 'turquoise'
        data[cell] = REGIONS.indexOf(r)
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
/** root · chest · hips · head (at the neck's base) · four tail bones · upper legs (shoulders/hips) · lower legs
 * (elbows/knees) · jaw */
export const BONES = [
  'root',
  'chest',
  'hips',
  'head',
  'tail1',
  'tail2',
  'tail3',
  'tail4',
  'upFL',
  'upFR',
  'upBL',
  'upBR',
  'lowFL',
  'lowFR',
  'lowBL',
  'lowBR',
  'jaw',
] as const
export const BONE_PARENT: number[] = [-1, 0, 0, 1, 2, 4, 5, 6, 1, 1, 2, 2, 8, 9, 10, 11, 3]
export const HEAD_BONE = 3
export const JAW_BONE = 16
export const TAIL_BONES = [4, 5, 6, 7]
const LEG_UP = 8
const LEG_LOW = 12
/** the chest and hips both turn about the body's middle; the head about the neck's base */
const MID: V3 = [0.08, 0.29, 0]
const HEAD_PIVOT: V3 = [0.4, 0.31, 0]
const TAIL_PIVOTS: V3[] = [
  [-0.16, 0.298, 0],
  [-0.42, 0.272, 0],
  [-0.66, 0.228, 0],
  [-0.88, 0.176, 0],
]

/** the spine's share split along x between the head (the neck's front), chest, hips and the tail bones: [bone, x]
 * knots, weights eased in between */
const SPINE_KNOTS: [number, number][] = [
  [3, 0.47],
  [1, 0.22],
  [2, -0.06],
  [4, -0.3],
  [5, -0.54],
  [6, -0.76],
  [7, -0.96],
]

/** skinning groups: 0 spine (split along x), 1 head, 2–5 legs */
const groupOf = (name: string) => {
  if (HEAD_PARTS.has(name)) return 1
  if (name.startsWith('leg')) return 2 + LEGS.indexOf(name.slice(3) as LegKey)
  if (name === 'tooth') return -1
  return 0
}
const GROUPS = 6
/** how quickly a vertex's weight falls off with its distance to a group, past the nearest one */
const SKIN_TAU = 0.03

/** Bone weights (all 17) for a rest-pose point on the body; `jawShare` is how much of the head's weight the jaw takes
 * there (see face). Only the nearest leg counts (no webs). */
function skinner(parts: Part[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  const groups = parts.map((q) => groupOf(q.name))
  const elbows = LEGS.map(elbowT)
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    const legOf: (Part | null)[] = [null, null, null, null]
    parts.forEach((q, qi) => {
      const g = groups[qi]!
      if (g < 0) return
      if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > d[g]!) return
      const dd = q.dist(...p)
      if (dd < d[g]!) {
        d[g] = dd
        if (g >= 2) legOf[g - 2] = q
      }
    })
    let leg = 2
    for (let g = 3; g < 6; g++) if (d[g]! < d[leg]!) leg = g
    for (let g = 2; g < 6; g++) if (g !== leg) d[g] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    // the spine, eased from knot to knot along x
    const sw = e[0]! / sum
    const x = p[0]
    const first = SPINE_KNOTS[0]!
    const last = SPINE_KNOTS[SPINE_KNOTS.length - 1]!
    if (x >= first[1]) w[first[0]] = sw
    else if (x <= last[1]) w[last[0]] = sw
    else
      for (let i = 0; i < SPINE_KNOTS.length - 1; i++) {
        const [b0, x0] = SPINE_KNOTS[i]!
        const [b1, x1] = SPINE_KNOTS[i + 1]!
        if (x > x0 || x < x1) continue
        const k = smooth(x0, x1, x)
        w[b0] = w[b0]! + sw * (1 - k)
        w[b1] = w[b1]! + sw * k
        break
      }
    w[HEAD_BONE] = w[HEAD_BONE]! + e[1]! / sum
    // the leg splits between its upper and lower bone at the elbow / knee, along the limb
    const li = leg - 2
    const lw = e[leg]! / sum
    const lp = legOf[li]
    if (lw > 0 && lp) {
      lp.info(...p, info)
      const te = elbows[li]!
      const low = smooth(te - 0.08, te + 0.08, info.t)
      w[LEG_UP + li] = lw * (1 - low)
      w[LEG_LOW + li] = lw * low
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
/** how deep the eye sits in its socket (the rim stays proud of the surface) */
const EYE_SINK = 0.03
/** the crater's sphere centre sits this far out from the surface, and its radius (× eye scale) */
const SOCKET_OUT = 0.035
const SOCKET_R = 0.08
/**
 * The mouth: ONE family of rays (the llama's), so the line has no joint. Each ray leaves the snout's middle at the
 * height of the snout's underside there, and turns `yaw` (0 straight ahead … π/2 straight out to the side) round the
 * tip from the end of the snout; past π/2 it keeps pointing straight out while its origin slides back along the head,
 * `run` per radian, back to the corner at the shape's head-local x `corner`, under the eye. Over the last `kinkFrom` of the way
 * the line rises `kink` (head-local): the smile's upturn at the back. `el`: the rays' tilt (rad, − = down); `r`: the
 * groove's radius at the front, along the side and at the corner.
 */
const MOUTH = { run: 0.12, kink: 0.05, kinkFrom: 0.8, el: -0.05, r: [0.0065, 0.0075, 0.0055] as V3, steps: 60 }
/** samples along the finished line, and its smoothing passes */
const MOUTH_STEPS = 96
const MOUTH_SMOOTH = 30
/** the mouth's ink line: the amount added to the distance from it (see tileMaterial's `line`) */
const MOUTH_LINE = { side: -0.0075, front: -0.0082 }
/** The groove and the upper lip's bead are soft bell-shaped profiles across the line (the llama's `mouthCarve`), not
 * tubes (a tube thinner than the mesher's cells meshes as a zigzag with a dark slot). The groove: `wide` × the line's
 * radius across, `depth` × it deep, fading over the last `ends` of the line at each corner; the ink runs `ink` × the
 * radius below its middle. The bead rides `lip` × the radius above the line, `bead.w` × it across, `bead.h` × it high,
 * all along the line (it only fades at the corners). */
const GROOVE = { wide: 2.4, depth: 0.3, ends: 0.06, ink: 0.25, lip: 2.7, bead: { w: 2.2, h: 0.3 } }
/** The mouth's and nostrils' ink: plum just inside the lips, dark deeper, near black deepest (the open mouth's back
 * wall: anything lighter stretches into a sheet that reads as a lump in the mouth). Then the teeth: white, below all of
 * those (the mouth's and nostrils' ink is held above INK_FLOOR, so only the nubs reach it). Painted per fragment, a
 * tooth has a smooth round edge (as a paper region it came out in whole tiles: white flecks with green tiles over them),
 * outlined by a hairline of the darker bands where its value falls through them. */
export const MOUTH_INK: Ink = [
  { below: 0.0028, color: [0x7a, 0x2a, 0x4c] },
  { below: -0.0045, color: [0x2c, 0x10, 0x1a] },
  { below: -0.022, color: [0x0c, 0x04, 0x07] },
  { below: -0.06, color: [0xff, 0xfb, 0xee] },
]
const INK_FLOOR = -0.05
/**
 * The mouth opens: the burro's slit (SLIT in ../burro/burro.ts), a thin slab cut in along the mouth line, its
 * mid-surface the line's own head-local height, so the lips part exactly along it, growing into a pocket `depth` in
 * from the line across the slab (`depthMid` down the middle, head-local |z| < `core`, so a solid core stays between
 * the sides; a narrow strip, so the open mouth's tip shows no wide sheet across it), rising `rise` per unit as it goes in (it stays inside the flat snout's skin above and below), up to
 * `hMax` above and `hMaxDown` below; it ends at the corners (head-local x `back`), its edges rounded by `k`. (World
 * units, except x, z and `core`, head-local.)
 */
const SLIT = { h: 0.0105, grow: 0.3, hMax: 0.026, hMaxDown: 0.018, rise: 0.32, depth: 0.085, depthMid: 0.035, core: [0.012, 0.03] as [number, number], k: 0.01 }
/** how fast the slit's walls darken with depth under the plain surface (ink per unit depth; see MOUTH_INK) */
const SLIT_INK = 1.1
/** …from this depth on: the groove along the closed mouth is shallower than that (under a mesher's cell, its depth per
 * vertex is noisy, and inking it drew a sawtooth band along the line); the closed mouth's line is the analytic ink
 * line alone */
const SLIT_INK_FROM = 0.003
/** the jaw's share of the head's weight: a step across the slit's mid-surface (head-local half-width `ramp` at the
 * slit, widening to `rampBack` behind the corners, where the cheek stretches instead of splitting), fading out behind
 * the corners over `fade` (head-local x, back from the corner) */
const JAW = { ramp: 0.004, rampBack: 0.05, fade: [0.11, 0.0] as [number, number] }
/** the jaw's hinge (head-local, from the corner): behind the corner, a little above the slit */
const JAW_HINGE_OFF: V3 = [-0.05, 0.02, 0]
/** The jaw's rest: slid up by the slit's whole gap (the vaca's JAW_SHUT), so the lower lip presses against the upper
 * all along the long mouth and it reads closed as a fine line; the eat clip opens it from there. */
const JAW_SHUT = 2 * SLIT.h
/**
 * The nostrils: commas carved into the dome at the snout's tip, splayed outward. Each is a round head toward the middle
 * and a slimmer tail sweeping back and out: [direction from inside the dome (head-local, z per side), radii along /
 * across / deep (head-local)].
 */
const NOSTRIL_AT: V3 = [0.25, 1, 0.42]
const NOSTRIL_HEAD: V3 = [0.018, 0.014, 0.016]
const NOSTRIL_TAIL: V3 = [0.026, 0.0095, 0.013]
const NOSTRIL_SHADE = { dark: 0.45, depth: 0.012 }
/** the tooth nubs: small blunt rounded bumps sitting ON the closed mouth's line, spaced along the whole snout from near
 * the tip back toward the eye (head-local x `at`), smallest at the tip (× `tip`, growing to × 1 at the back).
 * The slit trims everything within SLIT.h of the line and the shut jaw rises into that gap, so the closed line shows
 * at the slit's top edge: each nub's centre sits `up` over that edge, so the slit cuts it flush just under its widest
 * part and a round white nub stands on the line (centred on the line itself, the slit cut all but its top away; much
 * higher, it floated over the line as a blob). [along, up, out] radii (head-local), how far out of the lip. */
const TOOTH = { r: [0.018, 0.017, 0.016] as V3, up: 0.004, out: 0.006, at: [0.34, 0.26, 0.18, 0.1, 0.02], tip: 0.8 }
/** the teeth's ink: white (below the last band) where a nub stands more than `from` off the lip, and far above every
 * band (`clear`) on the lip round it, so between the two the interpolated value crosses the darker bands in a sliver
 * (a ramp through them drew black-edged sticker teeth) */
const TOOTH_INK = { from: 0.002, white: -0.1, clear: 12 }

/** Eyes, nostrils, teeth and mouth, placed on the plain body field `f`; `carve` cuts them in, `inkAt`, `lineAt` and
 * `shadeAt` colour them. */
function face(f: Field, s: Shape, h: Head, eyeScale: number) {
  const S = eyeScale
  const K = h.K
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, h.at([s.turret.c[0], s.turret.c[1], s.turret.c[2] * side]), norm([s.eyeDir[0], s.eyeDir[1], s.eyeDir[2] * side]))
    return { p: add(p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * S), r: SOCKET_R * S }))

  // nostrils: on the dome's top, the tails sweeping back and outward (so from the front the pair splay)
  const tipX = s.snout.end + s.snout.r[1]
  const domeC = h.at([tipX - s.dome[0] * 0.95, s.snout.r[1] * s.snout.flat * 0.7 - 0.01, 0])
  const nostrils: Part[] = []
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, domeC, norm([NOSTRIL_AT[0], NOSTRIL_AT[1], NOSTRIL_AT[2] * side]))
    const along = norm(tangent([-0.6, 0, side], n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.004 * K), mul(NOSTRIL_HEAD, K), 0, [along, across, n]))
    nostrils.push(ellipsoid('nostril', add(add(p, along, 0.02 * K), n, 0.003 * K), mul(NOSTRIL_TAIL, K), 0, [along, across, n]))
  }

  // the mouth: one line round the tip and back along each side to the corner under the eye, kinking up there
  const M = MOUTH
  const run = s.snout.end - s.corner
  const sweep = Math.PI / 2 + run / M.run
  const rough: { p: V3; r: number }[] = []
  for (let i = 0; i <= M.steps; i++) {
    // −1 one corner … 0 the tip's middle … 1 the other corner
    const u = (2 * i) / M.steps - 1
    const side = u < 0 ? -1 : 1
    const psi = Math.abs(u) * sweep
    const yaw = Math.min(psi, Math.PI / 2)
    const back = Math.max(0, psi - Math.PI / 2) * M.run
    // along the side run: 0 where it leaves the tip … 1 at the corner
    const k = back / run
    const x = s.snout.end - back
    const y = snoutBottom(s, x) + 0.006 + M.kink * smooth(M.kinkFrom, 1, k) ** 1.4
    const r = M.r[0] + (M.r[1] - M.r[0]) * smooth(0.5, 1, psi / (Math.PI / 2)) + (M.r[2] - M.r[1]) * smooth(0.7, 1, k)
    const d: V3 = [Math.cos(yaw) * Math.cos(M.el), Math.sin(M.el), Math.sin(yaw) * Math.cos(M.el) * side]
    const { p } = hitSurface(f, h.at([x, y, 0]), d, 0.8)
    rough.push({ p, r: r * K })
  }
  // resampled evenly by length, smoothed and dropped back onto the surface
  const cum = [0]
  for (let i = 1; i < rough.length; i++) cum.push(cum[i - 1]! + Math.hypot(...sub(rough[i]!.p, rough[i - 1]!.p)))
  const total = cum[cum.length - 1]!
  let line: V3[] = []
  const radii: number[] = []
  for (let i = 0, j = 0; i <= MOUTH_STEPS; i++) {
    const sl = (i / MOUTH_STEPS) * total
    while (j < rough.length - 2 && cum[j + 1]! < sl) j++
    const k = (sl - cum[j]!) / (cum[j + 1]! - cum[j]! || 1)
    line.push(add(mul(rough[j]!.p, 1 - k), rough[j + 1]!.p, k))
    radii.push(rough[j]!.r * (1 - k) + rough[j + 1]!.r * k)
  }
  const snap = (p: V3): V3 => {
    let q = p
    for (let it = 0; it < 6; it++) q = add(q, gradient(f, ...q), -f(...q))
    return q
  }
  for (let pass = 0; pass < MOUTH_SMOOTH; pass++) {
    line = line.map((p, i) => (i === 0 || i === line.length - 1 ? p : snap(add(mul(p, 0.5), add(line[i - 1]!, line[i + 1]!), 0.25))))
    for (let i = 1; i < radii.length - 1; i++) radii[i] = (radii[i - 1]! + 2 * radii[i]! + radii[i + 1]!) / 4
  }
  const up: V3 = [0, 1, 0]
  const surf = line.slice()
  const upper: V3[] = []
  const normals = line.map((p) => gradient(f, ...p))
  line.forEach((p, i) => {
    const u = norm(tangent(up, normals[i]!))
    upper.push(snap(add(p, u, radii[i]! * GROOVE.lip)))
    // the ink runs a little below the groove's middle, on its lower wall
    line[i] = add(p, u, -radii[i]! * GROOVE.ink)
  })
  const mouthBox = surf.reduce((a, q) => add(a, q, 1 / surf.length), [0, 0, 0] as V3)
  const mouthBoxR = Math.max(...surf.map((q) => Math.hypot(...sub(q, mouthBox)))) + 0.06
  const nearestOn = (P: V3[], p: V3): [number, number] => {
    let bd = Infinity
    let bt = 0
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i]!
      const ab = sub(P[i + 1]!, a)
      const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
      const dd = Math.hypot(...sub(add(a, ab, k), p))
      if (dd < bd) {
        bd = dd
        bt = i + k
      }
    }
    return [bd, bt]
  }
  const radiusAt = (t: number) => {
    const i = Math.min(radii.length - 2, Math.floor(t))
    return radii[i]! + (radii[i + 1]! - radii[i]!) * (t - i)
  }
  /** the groove's and the bead's profiles at p: how far they push the surface in (+) and out (−) */
  const mouthCarve = (p: V3) => {
    if (Math.hypot(...sub(p, mouthBox)) > mouthBoxR) return 0
    const [dg, tg] = nearestOn(surf, p)
    const rg = radiusAt(tg)
    const t = tg / MOUTH_STEPS
    const env = smooth(0, GROOVE.ends, t) * smooth(1, 1 - GROOVE.ends, t)
    let d = GROOVE.depth * rg * env * Math.exp(-((dg / (GROOVE.wide * rg)) ** 2))
    const [db, tb] = nearestOn(upper, p)
    const rb = radiusAt(tb)
    d -= GROOVE.bead.h * rb * env * Math.exp(-((db / (GROOVE.bead.w * rb)) ** 2))
    return d
  }

  // the slit's mid-surface: the line's head-local height, blended by nearness across (x, z)
  const lineLocal = surf.map(h.local)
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
  /** how far in from the mouth line (head-local x, z), across the slab, in world units */
  const inwardAt = (l: V3) => {
    let inward = Infinity
    for (let i = 0; i < lineLocal.length - 1; i++) {
      const a = lineLocal[i]!
      const b = lineLocal[i + 1]!
      const ex = b[0] - a[0]
      const ez = b[2] - a[2]
      const k = Math.min(1, Math.max(0, ((l[0] - a[0]) * ex + (l[2] - a[2]) * ez) / (ex * ex + ez * ez || 1)))
      inward = Math.min(inward, Math.hypot(l[0] - a[0] - ex * k, l[2] - a[2] - ez * k))
    }
    return inward * K
  }
  const back = s.corner + 0.004
  /** the slit and its pocket: negative inside */
  const slit = (p: V3) => {
    if (Math.hypot(...sub(p, mouthBox)) > mouthBoxR) return 1
    const l = h.local(p)
    const inward = inwardAt(l)
    const upd = (l[1] - slitY(l[0], l[2])) * K - SLIT.rise * inward
    const dy = Math.abs(upd) - Math.min(upd > 0 ? SLIT.hMax : SLIT.hMaxDown, SLIT.h + SLIT.grow * inward)
    const reach = SLIT.depthMid + (SLIT.depth - SLIT.depthMid) * smooth(SLIT.core[0], SLIT.core[1], Math.abs(l[2]))
    // the largest of the three (a smooth max): inside only where all say inside
    return -smin(smin(-dy, reach - inward, SLIT.k), (l[0] - back) * K, SLIT.k)
  }
  /** how much of the head's weight at p the jaw takes: all of it under the slit (and its rising pocket), none over it */
  const jawShare = (p: V3) => {
    const l = h.local(p)
    const ramp = JAW.ramp + (JAW.rampBack - JAW.ramp) * (1 - smooth(back - 0.03, back + 0.03, l[0]))
    const mid = slitY(l[0], l[2]) + (SLIT.rise * Math.min(inwardAt(l), SLIT.depth)) / K
    return smooth(-ramp, ramp, mid - l[1]) * smooth(s.corner - JAW.fade[0], s.corner - JAW.fade[1], l[0])
  }
  /** how much finer the mouth's ink line is at a point along it (0 one corner … 1 the other) */
  const lineTaper = (t: number) => {
    const m = Math.abs(t - 0.5) * 2
    return MOUTH_LINE.side + (MOUTH_LINE.front - MOUTH_LINE.side) * (1 - smooth(0.1, 0.3, m)) + 0.004 * smooth(0.95, 1, m)
  }
  const lineAt = (p: V3): [number, number, number, number] => {
    if (Math.hypot(...sub(p, mouthBox)) > mouthBoxR) return [0.1, 0, 0, 0]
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
      best = [t[0], t[1], t[2], lineTaper((i + k) / (line.length - 1))]
    }
    return best
  }

  // the teeth: blunt nubs on the lip line, evenly along each side from near the tip back toward the eye
  const teeth: Part[] = []
  for (const side of [1, -1]) {
    TOOTH.at.forEach((tx, ti) => {
      const size = TOOTH.tip + ((1 - TOOTH.tip) * ti) / (TOOTH.at.length - 1)
      // the line's sample on this side nearest that x
      let bi = 0
      let bd = Infinity
      lineLocal.forEach((q, qi) => {
        if (q[2] * side <= 0) return
        const dd = Math.abs(q[0] - tx)
        if (dd < bd) {
          bd = dd
          bi = qi
        }
      })
      // on the lip's side just over the slit's top edge: found level, straight out from the snout's middle (along the
      // surface's own normal the front nubs, where the lip faces down over the inset jaw, sank under the cut)
      const q = surf[bi]!
      const n = normals[bi]!
      const out = norm([n[0], 0, n[2]])
      const y = q[1] + SLIT.h + TOOTH.up * K * size
      const { p } = hitSurface(f, add([q[0], y, q[2]], out, -0.08), out, 0.2)
      const along = norm(cross(up, out))
      teeth.push(ellipsoid('tooth', add(p, out, TOOTH.out * K), mul(TOOTH.r, K * size), 0, [along, up, out]))
    })
  }

  const near = (g: Part, p: V3, m: number) => Math.hypot(p[0] - g.bc[0], p[1] - g.bc[1], p[2] - g.bc[2]) - g.br < m
  const nearest = (list: Part[], p: V3, m: number) => {
    let d = 1
    for (const g of list) if (near(g, p, m)) d = Math.min(d, g.dist(...p))
    return d
  }

  /** a tooth cut flat along the slit's top edge (head-local height over the line), so its underside is the closed
   * mouth's line (the slit itself grows outward from the line too, and cut the nubs away) */
  const toothDist = (t: Part, p: V3) => {
    const l = h.local(p)
    return Math.max(t.dist(...p), (slitY(l[0], l[2]) - l[1]) * K + SLIT.h)
  }
  /** the face carved into a field (the teeth added after the slit, their undersides trimmed flush with its top) */
  const carve =
    (base: Field, withTeeth = true): Field =>
    (x, y, z) => {
      const p: V3 = [x, y, z]
      let d = base(x, y, z)
      for (const sk of sockets) d = -smin(-d, Math.hypot(x - sk.c[0], y - sk.c[1], z - sk.c[2]) - sk.r, 0.02)
      d += mouthCarve(p)
      d = -smin(-d, slit(p), 0.008)
      if (withTeeth) for (const t of teeth) if (near(t, p, 0.02)) d = smin(d, toothDist(t, p), 0.004)
      for (const o of nostrils) if (near(o, p, 0.03)) d = -smin(-d, o.dist(x, y, z), 0.006)
      return d
    }
  /** the plain body with the face carved but no teeth: how far a nub stands off the lip */
  const noTeeth = carve(f, false)
  /** on the slit's walls or in its pocket: by the slit's own field, or (where it is steep, across the core's narrow
   * edge, and no distance) by being carved well under the plain skin, low enough to be the mouth's */
  const inPocket = (p: V3, depth: number) => {
    if (slit(p) < 0.012) return true
    if (depth < 0.006 || Math.hypot(...sub(p, mouthBox)) > mouthBoxR) return false
    const l = h.local(p)
    return l[1] < slitY(l[0], l[2]) + (SLIT.hMax + SLIT.rise * SLIT.depth) / K + 0.01 && l[0] > back - 0.02
  }
  /** The nostrils' ink: only past a little depth, so the rim still reads by shading, darkest deepest in. The slit's
   * walls darken the same way, so closed it reads as a dark line and open as a dark pocket behind plum lips. */
  const inkAt = (p: V3) => {
    const depth = Math.max(0, -f(...p))
    const o = nearest(nostrils, p, 0.03)
    const nose = o < 0.05 ? Math.max(INK_FLOOR, o + 0.006 - 1.5 * depth) : 1
    const mouth = inPocket(p, depth) ? Math.min(nose, Math.max(INK_FLOOR, 0.004 - SLIT_INK * Math.max(0, depth - SLIT_INK_FROM))) : nose
    if (nearest(teeth, p, 0.02) > 0.02) return mouth
    // a tooth: by how far it stands off the lip without it
    if (noTeeth(...p) > TOOTH_INK.from) return TOOTH_INK.white
    return mouth < MOUTH_INK[0]!.below ? mouth : TOOTH_INK.clear
  }
  const shadeAt = (p: V3) => {
    if (nearest(nostrils, p, 0.03) > 0.01) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / NOSTRIL_SHADE.depth))
    return 1 - NOSTRIL_SHADE.dark * k * k * (3 - 2 * k)
  }
  /** near the mouth or a nostril: there the tiles keep to the plane the uncarved surface faces most */
  const nearFeature = (p: V3) => {
    if (nearest(nostrils, p, 0.03) < 0.02) return true
    if (Math.hypot(...sub(p, mouthBox)) > mouthBoxR) return false
    return surf.some((q) => Math.hypot(...sub(p, q)) < 0.035)
  }
  const inMouth = (p: V3) => inPocket(p, Math.max(0, -f(...p)))
  const nose = hitSurface(f, domeC, [1, 0.4, 0]).p
  // the bite: between the jaws, a third of the way back from the tip (rest pose)
  const biteX = s.snout.end - 0.35 * (s.snout.end - s.corner)
  const bite = h.at([biteX, slitY(biteX, 0), 0])
  // the corner (head-local), for the hinge
  const cornerL: V3 = [lineLocal[0]![0], lineLocal[0]![1], 0]
  return { eyes, nose, mouth: line, teeth, bite, cornerL, inMouth, nearFeature, carve, inkAt, lineAt, shadeAt, jawShare }
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept, per bone (BONES order): a sparse fringe on the flanks, the tail and its crest;
 * none on the head, the legs or the jaw */
const FLAP_KEEP = [0, 0.12, 0.12, 0, 0.14, 0.18, 0.22, 0.25, 0, 0, 0, 0, 0, 0, 0, 0, 0]
/** a flap only where one bone holds at least this much of the skin (riding one bone rigidly, a flap on shared skin
 * floats off it as the joint bends) */
const FLAP_OWN = 0.9
/** none forward of the shoulders (on the neck's topline one stood up as a loose green tab) */
const FLAP_FRONT = 0.28

/**
 * Silhouette flaps over the body, grouped by the bone they ride on, thinned per bone. None on the face, mouth, eyes,
 * the cream underside, the bands, the legs, the claws or teeth, or the head; the tail's and crest's lie back.
 */
function bodyFlaps(body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[], inMouth: (p: V3) => boolean): Flap[][] {
  const toward = norm([-1, -0.25, 0])
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (p[0] > FLAP_FRONT || inMouth(p) || avoid.some((a) => Math.hypot(p[0] - a.p[0], p[1] - a.p[1], p[2] - a.p[2]) < a.r)) return null
      const r = regionAt(tiles, p)
      if (r !== 'jade' && r !== 'pink') return null
      const w = weights(p)
      for (let i = LEG_UP; i < LEG_LOW + 4; i++) if (w[i]! > 0.02) return null
      const b = dominant(w)
      if (w[b]! < FLAP_OWN) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? PALETTE[r] : null
    },
    () => toward,
    19,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    // the underside: no fringe
    if (f.n[1] < -0.3) continue
    if (f.n[1] > 0.6) {
      // the top of the back: small and nearly flat, so the outline stays smooth
      f.scale *= 0.7
      f.lift *= 0.5
    }
    out[dominant(weights(f.p))]!.push(f)
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Cocodrilo {
  /** the whole body, skinned to BONES; it carries `ink` (nostrils, the mouth's pocket), `inkLine` (the mouth),
   * `shade` (the nostrils' baked shadow) and `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  /** silhouette flaps per bone */
  flaps: Flap[][]
  /** each bone's pivot (rest pose), and the jaw bone's rest position under the head's (slid up to shut the mouth) */
  pivots: V3[]
  jawRest: V3
  /** where a bite lands (between the jaws, rest pose): the eat clip's fish */
  bite: V3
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
  min[1] = Math.max(min[1]!, -0.03)
  min[2] = Math.max(min[2]!, -0.4)
  max[2] = Math.min(max[2]!, 0.4)
  max[1] = Math.min(max[1]!, 0.72)
  return { min, max }
}

/** the flanks of the body and tail keep their tiles on the side plane (z) up toward the crest and down to the belly,
 * so the seams run along the crest's rows and under the belly instead of along the flank */
const FLANK_BIAS = 0.3
/** round the mouth and the nostrils the tiles keep to the plane the uncarved surface faces most */
const FEATURE_BIAS = 0.5
/** the flat top of the head and snout keeps its tiles on the top plane (y), so its rows run straight along the snout */
const TOP_BIAS = 0.3
const SPINE_BONES = [1, 2, 4, 5, 6, 7]

/** `simplify`: null keeps the mesher's full grid (for comparison, ?mesh=full). */
export function buildCocodrilo(eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null = null): Cocodrilo {
  const s = SHAPE
  const h = headFrame(s)
  const legs = LEGS.map((k) => legPart(k, s.leg))
  const coreOnly = [...coreParts(s, h), ...legs]
  const core = assemble(coreOnly)
  const crest = crestParts(fieldOf(coreParts(s, h)), s)
  const parts = [...coreOnly, ...crest]
  const plain = assemble(parts)
  const fc = face(plain, s, h, eyeScale)
  const f = fc.carve(plain)
  const b = bounds(parts, 0.03)
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  const weights = skinner([...parts, ...fc.teeth], fc.jawShare)
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const bias = new Float32Array(pos.count * 3)
  // the ink bands and the baked shade are interpolated between vertices: where they are, the vertices stay put
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    ink[i] = fc.inkAt(p)
    inkLine.set(fc.lineAt(p), i * 4)
    shade[i] = fc.shadeAt(p)
    const w = weights(p)
    let spine = 0
    for (const bn of SPINE_BONES) spine += w[bn]!
    // (not on the underside: there the cream's edge must stay on the bottom plane, or it tears across a plane seam)
    bias[i * 3 + 2] = FLANK_BIAS * spine * smooth(0.55, 0.85, Math.abs(nrm.getZ(i)) + 0.2) * smooth(-0.75, -0.45, nrm.getY(i))
    const head = w[HEAD_BONE]! + w[JAW_BONE]!
    bias[i * 3 + 1] = TOP_BIAS * head * smooth(0.55, 0.8, nrm.getY(i))
    if (fc.nearFeature(p)) {
      const n = gradient(plain, ...p).map(Math.abs)
      const m = Math.max(...n)
      bias[i * 3 + n.indexOf(m)]! += FEATURE_BIAS * smooth(0.6, 0.8, m)
    }
    const line = inkLine.subarray(i * 4, i * 4 + 3)
    lock[i] = ink[i]! < INK_KEEP || ink[i] === TOOTH_INK.clear || Math.hypot(line[0]!, line[1]!, line[2]!) < INK_KEEP || shade[i]! < 0.999 ? 1 : 0
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  addSkin(body, weights)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const headBack = s.headC[0] - s.skull.r[0] * s.headK
  const tiles = paint(parts, b.min, dims, {
    core,
    collar: [headBack - 0.03, headBack - 0.07, headBack - 0.11],
  })
  const avoid = [...fc.eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), { p: fc.nose, r: 0.1 }, ...fc.mouth.map((p) => ({ p, r: 0.04 }))]
  // the flaps are scattered over the full mesh, so they sit the same with or without simplification
  const flaps = bodyFlaps(body, tiles, flapSettings, weights, avoid, fc.inMouth)
  const pivots: V3[] = [
    [0, 0, 0],
    MID,
    MID,
    HEAD_PIVOT,
    ...TAIL_PIVOTS,
    ...LEGS.map((k) => legPts(k)[0]!),
    ...LEGS.map((k) => legPts(k)[1]!),
    h.at(add(fc.cornerL, JAW_HINGE_OFF)),
  ]
  const jawRest = add(sub(pivots[JAW_BONE]!, pivots[HEAD_BONE]!), [0, JAW_SHUT, 0])
  return { body: simplify ? simplifyMesh(body, simplify, lock) : body, tiles, eyes: fc.eyes, flaps, pivots, jawRest, bite: fc.bite }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface CocodriloPose {
  /** whole-body bob (model units) and breath (a tiny swell, about the ground) */
  bob: number
  breath: number
  /** the spine's turns about y (rad): chest, hips, then each tail bone; the tail bones' pitch (+ = the tip up) */
  chest: number
  hips: number
  tail: [number, number, number, number]
  tailPitch: [number, number, number, number]
  /** head turn (+ = toward its left) and nod (+ = snout up) */
  headYaw: number
  nod: number
  /** per leg FL, FR, BL, BR: swing (+ = forward), lift (+ = the elbow up) and fold (+ = the foot tucked in) */
  swing: [number, number, number, number]
  lift: [number, number, number, number]
  fold: [number, number, number, number]
  /** the jaw: open (rad, + = the lower jaw drops) and a sideways grind (rad) */
  jaw: number
  jawSide: number
}

/** A pleasant rest pose for screenshots: a slight S through the body and tail, the legs a little staggered. */
export const FROZEN: CocodriloPose = {
  bob: 0,
  breath: 1,
  chest: 0.03,
  hips: -0.03,
  tail: [-0.04, 0.06, 0.1, 0.12],
  tailPitch: [0, 0, 0.01, 0.02],
  headYaw: 0,
  nod: 0,
  swing: [0.14, -0.12, -0.12, 0.14],
  lift: [0, 0, 0, 0],
  fold: [0, 0, 0, 0],
  jaw: 0,
  jawSide: 0,
}

/** one stride (s) */
const STRIDE = 1.4
/** leg phases: diagonal pairs (FL with BR, FR with BL) move together */
const LEG_PHASE = [0, Math.PI, Math.PI, 0]

/** How much of each motion (1 = as designed, 0 = still) and the rate (× the clip's). The animation panel's sliders. */
export interface CocodriloAmount {
  legs: number
  /** the trunk's side-to-side S-bend */
  body: number
  tail: number
  head: number
  jaw: number
  bob: number
  rate: number
}

export const COCODRILO_AMOUNT: CocodriloAmount = { legs: 1, body: 1, tail: 1, head: 1, jaw: 1, bob: 1, rate: 1 }

type Four = [number, number, number, number]
const four = (f: (i: number) => number) => [0, 1, 2, 3].map(f) as Four

/** The high walk on the spot: diagonal leg pairs, elbows out, the body lifted, an S-wave through it and a lagging
 * wave down the tail, the head held level with a small counter-yaw. */
export function walkPose(t: number, headYaw = 0, a: CocodriloAmount = COCODRILO_AMOUNT): CocodriloPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  // the foot lifts and tucks while the leg swings forward
  const lift = four((i) => a.legs * 0.34 * Math.max(0, Math.cos(ph + LEG_PHASE[i]!)) ** 1.5)
  const bend = a.body * 0.12 * Math.sin(ph)
  return {
    bob: a.bob * (0.012 - 0.006 * (1 - Math.cos(2 * ph))),
    breath: 1 + 0.01 * Math.sin((2 * Math.PI * t) / 3.4),
    chest: bend,
    hips: -0.8 * bend,
    // the wave runs on down the tail, later and wider at each bone
    tail: four((i) => -a.tail * [0.12, 0.17, 0.22, 0.28][i]! * Math.sin(ph - 0.75 * (i + 1))),
    tailPitch: four((i) => a.tail * [0.0, 0.01, 0.02, 0.03][i]! * Math.sin(2 * ph - i)),
    // turned back against the chest, so it stays nearly steady
    headYaw: headYaw - 0.7 * bend,
    nod: a.head * 0.02 * Math.sin(2 * ph + 0.4),
    swing: four((i) => a.legs * 0.5 * Math.sin(ph + LEG_PHASE[i]!)),
    lift,
    fold: lift.map((l) => l * 0.6) as Four,
    jaw: 0,
    jawSide: 0,
  }
}

/** Swimming: lifted off the ground, the legs folded back along the body, the tail sculling in big side-to-side waves,
 * the body undulating with it, the head steady. */
export function swimPose(t: number, headYaw = 0, a: CocodriloAmount = COCODRILO_AMOUNT): CocodriloPose {
  const ph = (2 * Math.PI * t * a.rate) / 1.2
  const bend = a.body * 0.08 * Math.sin(ph)
  return {
    bob: a.bob * (0.09 + 0.01 * Math.sin(ph + 1.2)),
    breath: 1 + 0.008 * Math.sin((2 * Math.PI * t) / 2.8),
    chest: bend,
    hips: -a.body * 0.12 * Math.sin(ph - 0.6),
    tail: four((i) => -a.tail * [0.22, 0.34, 0.46, 0.58][i]! * Math.sin(ph - 0.85 * (i + 1))),
    tailPitch: [0, 0, 0, 0],
    headYaw: headYaw - 0.9 * bend,
    nod: a.head * 0.03,
    swing: four((i) => a.legs * (i < 2 ? -1.05 : -0.95)),
    lift: four((i) => a.legs * (i < 2 ? 0.45 : 0.35)),
    fold: four(() => a.legs * 0.35),
    jaw: 0,
    jawSide: 0,
  }
}

/**
 * Lying about: the rest pose, a slow breath, the tail tip curling lazily, the head lifting a little and settling, and
 * every so often a slow gape (a crocodile's yawn), the mouth held part open.
 */
export function idlePose(t: number, headYaw = 0, a: CocodriloAmount = COCODRILO_AMOUNT): CocodriloPose {
  const breath = Math.sin((2 * Math.PI * t) / 3.6)
  const cu = (t % 4.4) / 4.4
  const curl = Math.exp(-(((cu - 0.5) / 0.2) ** 2))
  const lf = (t % 5.2) / 5.2
  const liftHead = Math.exp(-(((lf - 0.3) / 0.12) ** 2))
  // the gape: every 7 s, open over a second, held, shut slowly
  const g = t % 7
  const gape = smooth(3.6, 4.6, g) * (1 - smooth(5.6, 6.4, g))
  return {
    ...FROZEN,
    bob: -a.bob * 0.003 * (1 - breath),
    breath: 1 + a.bob * 0.014 * breath,
    chest: FROZEN.chest + a.body * 0.02 * breath,
    tail: FROZEN.tail.map((v, j) => v + a.tail * (0.03 * Math.sin(t * 0.6 + j) + [0.04, 0.1, 0.18, 0.28][j]! * curl)) as Four,
    headYaw,
    nod: a.head * (0.07 * liftHead + 0.1 * gape),
    jaw: a.jaw * 0.3 * gape,
  }
}

/** one bite (s): the head lifts and the jaw drops wide, snaps shut on the fish, two gulping tosses, back to rest */
const EAT = 4.6
/** how wide the jaw opens (rad) */
const JAW_OPEN = 0.5

/** a keyed value: [time, value] pairs, eased between them, held before the first and after the last */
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

/** The eat clip's timing, for the stage: the fish shows until the jaw snaps shut on it (gulped whole; held on, it would
 * poke up through the shut snout). */
export const EAT_FISH = { period: EAT, gone: 1.28 }

/**
 * Eating: the head lifts and the lower jaw drops wide (–0.7 s), held open (–1.2 s), SNAPS shut on a fish (0.1 s), then
 * two gulping tosses of the head, the jaw opening a little at the top of each (–3.3 s), and it settles.
 */
export function eatPose(t: number, headYaw = 0, a: CocodriloAmount = COCODRILO_AMOUNT): CocodriloPose {
  const u = (t * a.rate) % EAT
  const open = keyed(
    [
      [0, 0],
      [0.7, 1],
      [1.2, 1],
      [1.3, 0],
      [2.0, 0],
      [2.15, 0.25],
      [2.35, 0],
      [2.75, 0],
      [2.9, 0.25],
      [3.1, 0],
    ],
    u,
  )
  const nod = keyed(
    [
      [0, 0],
      [0.7, 0.16],
      [1.2, 0.18],
      [1.3, 0.1],
      [1.9, 0.08],
      [2.15, 0.42],
      [2.45, 0.08],
      [2.65, 0.08],
      [2.9, 0.42],
      [3.2, 0.06],
      [3.9, 0],
    ],
    u,
  )
  const breath = Math.sin((2 * Math.PI * t) / 3.6)
  return {
    ...FROZEN,
    bob: -a.bob * 0.003 * (1 - breath),
    breath: 1 + a.bob * 0.012 * breath,
    headYaw,
    nod: a.head * nod,
    jaw: a.jaw * JAW_OPEN * open,
  }
}

/** Sets the rig's bones (in BONES order) to a pose; `jawRest` is the model's (see Cocodrilo). */
export function applyPose(bones: THREE.Bone[], pose: CocodriloPose, jawRest: V3) {
  const [root, chest, hips, head] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  root.position.y = pose.bob
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  chest.rotation.set(0, pose.chest, 0)
  hips.rotation.set(0, pose.hips, 0)
  head.rotation.set(0, -pose.headYaw, pose.nod, 'YZX')
  TAIL_BONES.forEach((b, i) => bones[b]!.rotation.set(0, pose.tail[i]!, pose.tailPitch[i]!, 'YZX'))
  for (let i = 0; i < 4; i++) {
    const side = legSide(LEGS[i]!)
    // swing about the vertical (forward for both sides), lift about the leg's own forward axis
    bones[LEG_UP + i]!.rotation.set(-side * pose.lift[i]!, side * pose.swing[i]!, 0, 'YXZ')
    bones[LEG_LOW + i]!.rotation.set(side * pose.fold[i]!, 0, 0)
  }
  // − about z drops the lower jaw
  bones[JAW_BONE]!.position.set(...jawRest)
  bones[JAW_BONE]!.rotation.set(0, pose.jawSide, -pose.jaw, 'YZX')
}
