// PROTOTYPE — the Curandera's wardrobe parts, ported from ../../gente/curandera/curandera.ts and fitted to
// ../contract.ts: the barro negro sun mask with its moon and her two braids; the white blouse with the embroidered
// neckline and elbow sleeves (tucked in); the indigo enredo to the ankles with the red faja knotted at the hip; the rose
// rebozo, crossing on the chest, its fringed ends hanging over whatever bottom is worn. Her herbs and sahumerio are left
// out (no props in v1). Node-safe.
import { type Part, type V3, ellipsoid, squashed, tube } from '../../paper/sdf'
import { type Kit, BELLY, CHEST, NO_INFO, SIDES, TORSO, add, cross, cut, grown, hangingFringe, hex, meshOf, neckHole, norm, shoulders, unionOf, within } from '../../humano/body'
import { SLEEVE_UNTIL, hair, mask } from '../../gente/curandera/curandera'
import { DEFAULT_FIT, EXTRA_G, type Fit, type PartDef, TOP_G_MAX, TOP_HEM_Y, bottomEnvelope, waistband } from '../contract'

function sol(K: Kit) {
  mask(K)
  hair(K)
}

function blusa(K: Kit) {
  const G = TOP_G_MAX
  const body = [CHEST(G), BELLY(G), ...shoulders(G)].map((p) => cut(p, [0, TOP_HEM_Y, 0], [0, -1, 0]))
  K.cloth('blouse', meshOf(body, { h: 0.0085, holes: [neckHole(1.27, 0.068)] }), TORSO)
  K.sleeves('sleeve', SLEEVE_UNTIL, [0.062, 0.056, 0.066])
}

export const ENREDO_LEGS_FROM = 0.34
/** where the faja is knotted: its angle round the waist from the front (at the right hip), the knot's middle there */
const FAJA_A = 1.05
const FAJA_KNOT: V3 = [0.005 + 0.19 * Math.cos(FAJA_A), 0.93, 0.218 * Math.sin(FAJA_A)]
/**
 * the faja's knot and its two tails: they stand out of the shared outline at the hip, so the enredo declares them (its
 * `clear`) for any extra worn over it to go over too; the builder and the declaration share them, so they can't drift
 */
function fajaTies(): Part[] {
  const out = norm([Math.cos(FAJA_A), 0, Math.sin(FAJA_A)])
  const ties: Part[] = [ellipsoid('knot', add(FAJA_KNOT, out, 0.012), [0.026, 0.032, 0.03], 0.012, [out, [0, 1, 0], norm(cross(out, [0, 1, 0]))])]
  for (const w of [1, -1]) {
    const t0 = add(FAJA_KNOT, out, 0.016)
    const along: V3 = norm([-out[2], 0, out[0]])
    const pts: V3[] = [add(t0, along, w * 0.012), add(add(add(t0, out, 0.018), along, w * 0.03), [0, -0.1, 0]), add(add(add(t0, out, 0.026), along, w * 0.036), [0, -0.21 + w * 0.03, 0])]
    ties.push(squashed(tube('tail', pts, [0.024, 0.022, 0.021], 0.012), pts[1]!, out, 0.3))
  }
  return ties
}
function enredo(K: Kit) {
  const sq = (part: Part) => squashed(part, [0, 0.55, 0], [1, 0, 0], 0.9)
  const outer = sq(tube('skirt', [[0, 0.99, 0], [0, 0.8, 0], [0, 0.45, 0], [0, 0.09, 0]], [0.176, 0.2, 0.222, 0.252], 0))
  const skirt = cut(cut(outer, [0, 0.985, 0], [0, 1, 0]), [0, 0.095, 0], [0, -1, 0])
  const inside = sq(tube('inside', [[0, 1.3, 0], [0, 0.99, 0], [0, 0.8, 0], [0, 0.45, 0], [0, 0.09, 0], [0, -0.2, 0]], [0.163, 0.163, 0.187, 0.209, 0.239, 0.26], 0))
  K.cloth('skirt', meshOf([skirt, ...waistband()], { h: 0.008, holes: [inside], holeK: 0.004 }), ['pelvis', 'spine'])
  // the faja: a red woven sash clear of the skirt's waist, knotted at the right hip, two tails hanging
  const sash = cut(cut(squashed(tube('faja', [[0.005, 1.0, 0], [0.005, 0.85, 0]], [0.203, 0.214], 0), [0.005, 0.92, 0], [1, 0, 0], 0.87), [0, 0.99, 0], [0, 1, 0]), [0, 0.875, 0], [0, -1, 0])
  const fajaGeo = K.cloth('faja', meshOf([sash, ...fajaTies()], { h: 0.0055 }), ['pelvis', 'spine'])
  K.fringe('fajaEnds', 'pelvis', { width: 0.007, length: 0.05, curl: 0.05, silhouette: null }, hangingFringe(fajaGeo, 11000, (p) => (p[1] < FAJA_KNOT[1] - 0.17 && p[1] > FAJA_KNOT[1] - 0.26 && p[2] > 0.12 ? hex('#b3262a') : null), 0.05, 9))
}

/** a rebozo band's line across the front, per side (the shoulder it starts on), in (y, z) */
const BAND = (s: number) => ({ a: [1.31, s * 0.165] as [number, number], b: [0.935, -s * 0.1] as [number, number] })
const segDist = (y: number, z: number, a: [number, number], b: [number, number]) => {
  const [dy, dz] = [b[0] - a[0], b[1] - a[1]]
  const t = Math.max(0, Math.min(1, ((y - a[0]) * dy + (z - a[1]) * dz) / (dy * dy + dz * dz)))
  return Math.hypot(y - a[0] - dy * t, z - a[1] - dz * t)
}
function rebozo(K: Kit, fit: Fit = DEFAULT_FIT) {
  const region: Part = {
    name: 'rebozo',
    k: 0,
    bc: [0, 1.1, 0],
    br: 0.5,
    dist(x, y, z) {
      const mantle = Math.max(1.01 + 1.6 * z * z - y, x - 0.02, Math.abs(z) - 0.215)
      let bands = Infinity
      for (const s of SIDES) {
        const { a, b } = BAND(s)
        bands = Math.min(bands, Math.max(segDist(y, z, a, b) - 0.05, -0.03 - x))
        const ze = b[1] * (1 + 0.4 * (b[0] - y))
        bands = Math.min(bands, Math.max(Math.abs(z - ze) - 0.05 - 0.02 * (b[0] - y), y - b[0], 0.665 - y, 0.05 - x))
      }
      return Math.min(mantle, bands)
    },
    info: NO_INFO,
  }
  // over the top at the chest, over the widest bottom's outline below the waist (uncut, so it stands up to 24 mm further
  // out just above the waist than what the other extras grow from: the rebozo keeps its own); and over what the fit adds
  // for the lower it's worn over (a faja's knot, a bow), taken 3 mm in, so that without one it lies wholly inside the
  // rebozo's own surface and leaves it exactly as it was
  const under = unionOf('reb', [CHEST(EXTRA_G), BELLY(EXTRA_G), ...shoulders(EXTRA_G), grown(bottomEnvelope(0), 0.03), fit.under(-0.003)])
  const reb: Part = { ...within(under, region), bc: [0.0, 1.0, 0], br: 0.43 }
  const rebGeo = K.cloth('rebozo', meshOf([reb], { h: 0.007, holes: [neckHole(1.275, 0.084)], holeK: 0.01 }), TORSO)
  K.fringe('rebozoEnds', 'pelvis', { width: 0.006, length: 0.075, curl: 0.06, silhouette: null }, hangingFringe(rebGeo, 18000, (p, n) => (p[1] < 0.69 && p[0] > 0.12 && n[0] > 0.45 ? hex('#c42a74') : null), 0.06, 13))
}

// the mask's default colours, each the original's exact value (../../gente/curandera/paint.ts's MASK and MOON), so it
// looks unchanged until recoloured: the clay (vec3(0.3, 0.3, 0.32)), its paint in the incisions (vec3(0.055…)), the
// turquoise inlay (vec3(0.2, 0.78, 0.74)), the braid ribbon (was a fixed '#c0282e')
export const CURANDERA: PartDef[] = [
  { key: 'curandera.sol', slot: 'mask', name: 'Sol de barro', from: 'Curandera', colors: ['#4d4d52', '#0e0d0d', '#33c7bd', '#c0282e'], tints: 4, labels: ['barro', 'pintura', 'turquesa', 'listón'], build: sol },
  { key: 'curandera.blusa', slot: 'top', name: 'Blusa bordada', from: 'Curandera', colors: ['#f7f5ed', '#b81a24', '#b81a24'], sleeve: SLEEVE_UNTIL, tints: 2, build: blusa },
  {
    key: 'curandera.enredo',
    slot: 'bottom',
    name: 'Enredo y faja',
    from: 'Curandera',
    colors: ['#212b61', '#b81f24', '#f7c740'],
    legsFrom: ENREDO_LEGS_FROM,
    stride: 0.66,
    tints: 3,
    clear: (g) => fajaTies().map((p) => grown(p, g)),
    build: enredo,
  },
  { key: 'curandera.rebozo', slot: 'extra', name: 'Rebozo', from: 'Curandera', colors: ['#c72970', '#f7a8cc', '#6b0f38'], tints: 3, build: rebozo },
]
