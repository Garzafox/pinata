// PROTOTYPE — the Viejito's wardrobe parts, ported from ../../gente/viejito/viejito.ts (his builder, split by garment
// and fitted to ../contract.ts): the rosy carved mask with its grin, brows and ixtle hair, under the flat straw hat that
// trails a curtain of ribbons, each sector of them on a bone of its own that swings out with his steps; the manta
// trousers with flowers embroidered round the hems, with the contract's waistband (his loose shirt hid the waist); the
// Saltillo sarape over the left shoulder, knotted at the right hip, now grown from what every extra grows from. His
// shirt stays out (it hangs loose to mid-thigh, which a tucked-in top can't), and so do the wooden-sole huaraches and
// the cane (no props in v1). Node-safe.
import { type Part, type V3, ellipsoid, hitSurface, squashed, tube } from '../../paper/sdf'
import { type Kit, HIPS, SIDES, TORSO, add, both, cut, fieldWith, hangingFringe, hex, joints, meshOf, norm, within } from '../../humano/body'
import type { Euler3, HumanoClip } from '../../humano/pose'
import { HEM_Y, RIBBON_BONES, SARAPE, hat, lean, mask, region, ribbons } from '../../gente/viejito/viejito'
import { DEFAULT_FIT, type Fit, type PartDef, waistband } from '../contract'
import { axisAngle, walkPhase } from '../motion'

// ── the mask, the hat and its ribbons ────────────────────────────────────────────────────────────────────────────
/** a hat ribbon sector: swung out a little with every step, each sector a beat behind the last; stirring at rest */
export const ribbonMove = (axis: V3, k: number) => (t: number, clip: HumanoClip): Euler3 => {
  const out = clip === 'walk' ? 0.08 + 0.12 * Math.max(0, Math.sin(2 * walkPhase(t) - 1.1 - k * 0.35)) ** 2 : 0.03 + 0.02 * Math.sin(t * 1.3 + k * 0.9)
  return axisAngle(axis, out)
}

/** the carved mask with its eyes, teeth, brows and hair, the straw hat, and the ribbons, each sector on its own bone */
function viejito(K: Kit) {
  mask(K)
  K.rigid('hat', hat())
  ribbons().forEach((geo, k) => K.rigid('ribbon', geo, RIBBON_BONES[k]!.def.name))
}

// ── the trousers ─────────────────────────────────────────────────────────────────────────────────────────────────
/** manta trousers in one piece to the ankle, legs blended small so they part below the crotch; the contract's
 * waistband over the tucked-in top */
function calzon(K: Kit) {
  const trousers: Part[] = [HIPS(0.016), ...waistband()]
  for (const s of SIDES) {
    const j = joints(s)
    trousers.push(cut(tube('leg', [j.hip, j.knee, [0.002, HEM_Y - 0.02, s * 0.1]], [0.08, 0.066, 0.068], 0.02), [0, HEM_Y, 0], [0, -1, 0]))
  }
  lean(K, 0.007, () => K.cloth('pants', meshOf(trousers, { h: 0.0075 }), ['pelvis', 'spine', ...both('thigh', 'shin')]))
}

// ── the sarape ───────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * where the sarape's band stops at the hip: his shirt's torso rounded under there and closed the loop; the bottoms'
 * outline runs on down to the ankle, and the band's slant would follow it down the outside of the thigh
 */
const SARAPE_LOW = 0.72

/**
 * the sarape terciado: a thick folded band over the left shoulder, across the chest and back to the right hip, grown
 * from what every extra grows from (his was grown from his shirt's own union), so no top, waistband, faja or sash comes
 * through it in front, and its knot and tails clear any bottom. That outline holds bottoms only in front, where an
 * apron hangs; `fit` adds what the bottom worn under it carries outside it (the enredo's faja knot and tails, at this
 * same hip; the papel picado dress's bow and tails, at the back), so the band rises over those where it passes them.
 */
function sarape(K: Kit, fit: Fit = DEFAULT_FIT) {
  const { c, n, w } = SARAPE
  const band = within(cut(fit.under(0.012), [0, SARAPE_LOW, 0], [0, -1, 0]), region('band', c, 0.6, (x, y, z) => Math.abs((x - c[0]) * n[0] + (y - c[1]) * n[1] + (z - c[2]) * n[2]) - w))
  // knotted at the front of the right hip, with two tails hanging
  const bandField = fieldWith([band])
  // (at the hip's side, clear of the thigh when the knee comes up)
  const kd = norm([0.45, 0, 0.9])
  const k0 = hitSurface(bandField, [kd[0] * 0.6, 0.8, kd[2] * 0.6], [-kd[0], 0, -kd[2]])
  const knotC = add(k0.p, k0.n, 0.012)
  const across = norm([kd[2], 0, -kd[0]])
  // the knot sits against the band's edge, beside it, where a bottom's own knot can be too (the enredo's faja is tied
  // at this same hip): the knot and every point of the tails are lifted out along kd by as much as the fit rises, over
  // what it is over a bottom with nothing to clear, anywhere across the knot's or the tail's face (r round the point),
  // so they hang over that knot and its tails; elsewhere, and over any other bottom, they stay where they were
  const plain = DEFAULT_FIT.under(0.012)
  const fitted = fit.under(0.012)
  const lift = (r: number) => (p: V3): V3 => {
    let rise = 0
    for (const a of [-r, 0, r])
      for (const b of [-r, 0, r]) {
        const q: V3 = add(add(p, across, a), [0, 1, 0], b)
        rise = Math.max(rise, plain.dist(...q) - fitted.dist(...q))
      }
    return add(p, kd, rise)
  }
  const parts: Part[] = [band, ellipsoid('knot', lift(0.036)(knotC), [0.036, 0.036, 0.03], 0.015, [across, [0, 1, 0], kd])]
  const tails = (
    [
      [add(knotC, across, 0.014), add(add(knotC, across, 0.026), kd, 0.02).map((v, i) => v + [0, -0.11, 0][i]!) as V3, add(add(knotC, across, 0.034), kd, 0.03).map((v, i) => v + [0, -0.22, 0][i]!) as V3],
      [add(knotC, across, -0.014), add(add(knotC, across, -0.026), kd, 0.018).map((v, i) => v + [0, -0.1, 0][i]!) as V3, add(add(knotC, across, -0.036), kd, 0.026).map((v, i) => v + [0, -0.18, 0][i]!) as V3],
    ] as [V3, V3, V3][]
  ).map((t) => t.map(lift(0.034)) as [V3, V3, V3])
  for (const [i, t] of tails.entries()) parts.push(squashed(tube(`tail${i}`, t, [0.03, 0.034, 0.036], 0.014), t[1], kd, 0.32))
  lean(K, 0.0065, () => {
    const sarapeGeo = K.cloth('sarape', meshOf(parts, { h: 0.0095 }), [...TORSO])
    // woollen fringe at the tails' ends, in the stripes' colours
    const FR = ['#d6245a', '#f2a81d', '#1f8a5b', '#2b5fb8', '#f3ede0'].map(hex)
    let fi = 0
    K.fringe(
      'sarapeEnds',
      'pelvis',
      { width: 0.008, length: 0.06, curl: 0.05, silhouette: null },
      hangingFringe(sarapeGeo, 8500, (p) => (tails.some((t) => Math.hypot(p[0] - t[2][0], p[2] - t[2][2]) < 0.06 && p[1] < t[2][1] + 0.03 && p[1] > t[2][1] - 0.02) ? FR[fi++ % FR.length]! : null), 0.05, 13),
    )
  })
}

// the defaults, each the original's exact value (../../gente/viejito/paint.ts): the mask's pink wood (PINK, as the
// paint has it: `vec3(PINK)` is its linear value), the hat's straw, band and zigzag; the trousers' manta, two of the
// embroidered flowers and the edging; the sarape's first four stripes
export const VIEJITO: PartDef[] = [
  {
    key: 'viejito.viejito',
    slot: 'mask',
    name: 'Viejito',
    from: 'Viejito',
    colors: ['#ed9f86', '#edcc80', '#db2973', '#26994d'],
    tints: 4,
    labels: ['cara', 'sombrero', 'cinta', 'grecas'],
    bones: RIBBON_BONES.map((r, k) => ({ def: r.def, move: ribbonMove(r.axis, k) })),
    build: viejito,
  },
  { key: 'viejito.calzon', slot: 'bottom', name: 'Calzón de manta', from: 'Viejito', colors: ['#f2edde', '#ed5499', '#3373d9', '#cc2433'], legsFrom: HEM_Y, stride: 1, tints: 4, labels: ['manta', 'flor', 'flor 2', 'orilla'], build: calzon },
  { key: 'viejito.sarape', slot: 'extra', name: 'Sarape', from: 'Viejito', colors: ['#d62154', '#f2991a', '#fad433', '#248c5c'], tints: 4, labels: ['franja 1', 'franja 2', 'franja 3', 'franja 4'], build: sarape },
]
