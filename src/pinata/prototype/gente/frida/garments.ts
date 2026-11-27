// PROTOTYPE — throwaway look test (see ./frida.ts): Frida's variants and the shapes of her clothes as distance fields
// (OBJ units: x across, her right at −x; y up; z forward), apart from the builder: the builder meshes them, and the
// paint (./paint.ts, in the browser) lays the embroidered roses out on them, without loading the builder's weight.
import { type Part, type V3, smin } from '../../paper/sdf'
import { E, J, S, T } from '../leafos/frame'

export type FridaVariant = 'fridaA' | 'fridaB' | 'fridaC'
/** a dress and its flowers: Tehuana roja, Casa Azul, Istmo */
export type FridaDress = 'A' | 'B' | 'C'
export const DRESS: Record<FridaVariant, FridaDress> = { fridaA: 'A', fridaB: 'B', fridaC: 'C' }
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
export type Field = (x: number, y: number, z: number) => number
/** a field in OBJ units (x across, her right at −x; y up; z forward) as a kit-units field */
export const kit = (g: (ox: number, oy: number, oz: number) => number): Field => (x, y, z) => g(-z / S, y / S, x / S) * S
const unionK = (parts: Part[]): Field => (x, y, z) => {
  let d = Infinity
  for (const p of parts) d = smin(d, p.dist(x, y, z), p.k)
  return d
}

// ── the huipil ───────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * A boxy tunic to the hips: a squarish column hanging straight from the chest and flaring a little to the hem (standing
 * clear of the skirt's waist, which it covers), its top grown over the shoulders, short wide sleeves over the upper arm;
 * a square neckline in front, round behind. A shell `t` thick, open at the hem and the sleeves.
 */
export const HUIPIL = { hem: 21.3, cz: 0.4, wx: 3.95, wz: 3.1, flare: 0.6, t: 0.13, sleeveEnd: 8.4, neckW: 1.7, neckY: 30.3 }
export function huipilSolid(): Field {
  const column = kit((ox, oy, oz) => {
    const fl = HUIPIL.flare * smooth(25, HUIPIL.hem, oy)
    const ax = HUIPIL.wx + fl
    const az = HUIPIL.wz + 0.6 * fl
    const p = 3.2
    const se = (Math.abs(ox) / ax) ** p + (Math.abs(oz - HUIPIL.cz) / az) ** p
    // rounded off into the chest above 29.6
    return smax((se ** (1 / p) - 1) * Math.min(ax, az), oy - 29.6, 1.2)
  })
  const upper = unionK([
    E('ribs', [0, 28.6, 0.5], [3.75, 4.05, 2.65], 0),
    ...[1, -1].map((s) => E('bust', [s * 1.45, 29.3, 1.7], [1.72, 1.62, 1.58], 0.8)),
    ...[1, -1].map((s) => T('shoulder', [s * 0.8, 32.2, -0.3], [s * -J.shoulder[0], J.shoulder[1], J.shoulder[2]], [1.6, 1.45], 0.9)),
    ...[1, -1].map((s) => T('sleeve', [s * 3.6, 31.1, -0.2], [s * HUIPIL.sleeveEnd, 31.05, -0.1], [1.62, 1.5], 0.9)),
  ])
  return (x, y, z) => smin(column(x, y, z), upper(x, y, z), 0.9 * S)
}
/** the neckline (OBJ units, < 0 inside it): square in front, round round the neck behind */
export function neckHole(ox: number, oy: number, oz: number) {
  const front = Math.max(Math.abs(ox) - HUIPIL.neckW, HUIPIL.neckY - oy, -(oz + 0.3))
  const round = Math.max(Math.hypot(ox, oz + 0.3) - 1.5, 31.5 - oy)
  return smin(front, round, 0.3)
}
export function huipilField(): Field {
  const solid = huipilSolid()
  const hole = kit(neckHole)
  return (x, y, z) => {
    const oy = y / S
    const ox = -z / S
    let d = Math.abs(solid(x, y, z)) - HUIPIL.t * S
    d = Math.max(d, (HUIPIL.hem - oy) * S, (Math.abs(ox) - HUIPIL.sleeveEnd) * S)
    return smax(d, -hole(x, y, z), 0.25 * S)
  }
}

// ── the skirt and its holán ──────────────────────────────────────────────────────────────────────────────────────
/** the skirt: from the waist (under the huipil) over the hips and out in a bell to its hem, where the holán takes over */
export const SKIRT = { cz: 0.4, top: 25.0, hem: 7.0, t: 0.16, folds: 14 }
/** the skirt's radii (across, forward) at height y, angle th round it (0 forward): waist, hips, the bell, soft folds */
export function skirtR(oy: number, th: number): [number, number] {
  const hip = smooth(25.0, 19.5, oy)
  const bell = Math.max(0, (19.5 - oy) / 18) ** 0.9
  const fold = 1 + 0.03 * Math.sin(th * SKIRT.folds) * smooth(17, 8, oy)
  return [(2.65 + 1.3 * hip + 2.4 * bell) * fold, (2.3 + 1.0 * hip + 2.2 * bell) * fold]
}
export const ringDist = (ox: number, oz: number, ra: number, rz: number) => (Math.hypot(ox / ra, (oz - SKIRT.cz) / rz) - 1) * Math.min(ra, rz)
export function skirtField(): Field {
  return kit((ox, oy, oz) => {
    const th = Math.atan2(ox, oz - SKIRT.cz)
    const [ra, rz] = skirtR(oy, th)
    return Math.max(Math.abs(ringDist(ox, oz, ra, rz)) - SKIRT.t, oy - SKIRT.top, SKIRT.hem - oy)
  })
}
/** the holán: tucked up inside the skirt's hem, flaring out below it to the ankles in pleats */
export const HOLAN = { top: 8.4, hem: 2.2, t: 0.12, pleats: 26, out: 1.15 }
export function holanField(): Field {
  return kit((ox, oy, oz) => {
    const th = Math.atan2(ox, oz - SKIRT.cz)
    const [ra, rz] = skirtR(oy, th)
    // inside the skirt above its hem (clear of its shell), out past it below
    const out = -0.45 + HOLAN.out * smooth(SKIRT.hem, HOLAN.hem, oy) ** 0.8 + 0.3 * Math.sin(th * HOLAN.pleats) * smooth(6.5, 3.0, oy)
    const hem = HOLAN.hem + 0.12 * Math.sin(th * HOLAN.pleats + 1)
    return Math.max(Math.abs(ringDist(ox, oz, ra + out, rz + out)) - HOLAN.t, oy - HOLAN.top, hem - oy)
  })
}


// ── the embroidered roses (the Istmo dress) ─────────────────────────────────────────────────────────────────────
/** a rose on the cloth: its centre on the outer surface and the surface's normal there (T-pose, OBJ units), its radius,
 * its colour (0…3) */
export interface Rose {
  c: V3
  n: V3
  r: number
  color: number
}
type ObjField = (ox: number, oy: number, oz: number) => number
/** a point moved onto a field's surface (Newton steps along the gradient), with the normal there */
function snap(f: ObjField, q: V3): { p: V3; n: V3 } {
  let p = q
  let n: V3 = [0, 1, 0]
  const e = 0.02
  for (let i = 0; i < 16; i++) {
    const d = f(...p)
    const g: V3 = [f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)]
    const l = Math.hypot(...g) || 1
    n = [g[0] / l, g[1] / l, g[2] / l]
    p = [p[0] - n[0] * d, p[1] - n[1] * d, p[2] - n[2] * d]
  }
  return { p, n }
}
/**
 * The Istmo dress's roses, laid out once on the cloth (projected from one side in the shader, they stretched over the
 * shoulders and the sides; placed in space round each pixel, they folded over the sleeves' caps): random points snapped
 * onto the outer surface, kept a set distance apart (Poisson disc), clear of the neckline, the hems and the cuffs (the
 * gold lines) — all over the huipil, and on the skirt thick at the hem thinning out up to the knee.
 */
export function roseLayout(): { huipil: Rose[]; skirt: Rose[] } {
  let seed = 1234567
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const solid = huipilSolid()
  const outer: ObjField = (ox, oy, oz) => solid(oz * S, oy * S, -ox * S) / S - HUIPIL.t
  const place = (f: ObjField, box: [V3, V3], ok: (p: V3) => boolean, gap: number, tries: number) => {
    const out: Rose[] = []
    for (let i = 0; i < tries; i++) {
      const q: V3 = [0, 1, 2].map((k) => box[0][k]! + (box[1][k]! - box[0][k]!) * rand()) as V3
      const { p, n } = snap(f, q)
      if (Math.abs(f(...p)) > 0.02 || !ok(p)) continue
      if (out.some((r) => Math.hypot(r.c[0] - p[0], r.c[1] - p[1], r.c[2] - p[2]) < gap)) continue
      out.push({ c: p, n, r: 0.58 + 0.14 * rand(), color: Math.floor(rand() * 4) })
    }
    return out
  }
  const huipil = place(
    outer,
    [
      [-8.4, 21.3, -3.6],
      [8.4, 34.2, 4.4],
    ],
    // (clear of the neckline, the hem and the cuffs by more than a rose)
    ([ox, oy, oz]) => neckHole(ox, oy, oz) > 0.95 && oy > HUIPIL.hem + 1.2 && Math.abs(ox) < HUIPIL.sleeveEnd - 1.0,
    1.75,
    6000,
  )
  const skirtOuter: ObjField = (ox, oy, oz) => ringDist(ox, oz, ...skirtR(oy, Math.atan2(ox, oz - SKIRT.cz))) - SKIRT.t
  const skirt = place(
    skirtOuter,
    [
      [-7, SKIRT.hem + 0.95, -6.5],
      [7, 15, 7],
    ],
    ([, oy]) => rand() < 1.15 - (oy - SKIRT.hem - 0.95) / 6.5,
    1.9,
    6000,
  )
  return { huipil, skirt }
}
