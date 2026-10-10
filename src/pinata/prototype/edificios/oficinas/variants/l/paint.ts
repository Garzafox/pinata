// PROTOTYPE — Oficinas Generales y Parque Acero, variant L ("Mosaico"): the papers, in Horno 3 L's tile mosaic (the house
// style: the user, 2026-10-10, "apply the texture to all of them"), in the two buildings' own colours (images/oficinas
// w01–w04, the satellite): the offices' white render over a grey plinth, their ribbon windows (dark panes in pale
// mullions), the pale coping under the rounded parapet, the pale roof membrane and the solar arrays' dark blue panels in
// their aluminium frames; the grandstand's grey concrete seats and aisle, the green field wall, the dark dugouts, the
// white posts along the open arms' backs; the roof's pale corrugated top over its red underside, the red steel columns
// and rafters; the light towers' red masts on concrete feet, their grey lamp frames full of pale lamps. The Paint type
// is the kit's.
import type { Paint } from '../../../kit/paint'

const CALM = { spread: 0.04, gap: 0.88 }

export const PAINT = {
  // ── the offices (w01, the satellite) ──
  /** the white render: big calm tiles, faint joints */
  render: { tile: [3.0, 2.0], color: '#f1efe9', alt: '#ebe8e1', share: 0.3, spread: 0.03, gap: 0.96 },
  /** the grey plinth course along the foot */
  plinth: { ...CALM, tile: [1.6, 0.45], color: '#c4c1b8', alt: '#bab7ae', share: 0.35, gap: 0.84 },
  /** the coping under the rounded parapet: long pale courses (w01's bright rim) */
  coping: { tile: [2.6, 0.35], color: '#f7f6f2', alt: '#f0eee9', share: 0.3, spread: 0.02, gap: 0.9 },
  /** the shadow line under the parapet's round */
  groove: { tile: [2.0, 0.12], color: '#b9b6ae', spread: 0.02, gap: 0.95 },
  /** the window reveals */
  reveal: { ...CALM, tile: [1.0, 1.0], color: '#dedbd3', spread: 0.02, gap: 0.94 },
  /** the ribbon windows: dark blue-grey panes, pale mullions (a light gap), on the mirror's straight grid */
  window: { tile: [1.2, 1.7], color: '#3e4c56', alt: '#37444d', share: 0.3, spread: 0.03, gap: 1.32 },
  /** the entrance's glass doors */
  door: { tile: [1.1, 2.6], color: '#2f3b43', alt: '#2a353c', share: 0.3, spread: 0.03, gap: 1.28 },
  /** the flat roofs' pale membrane (the satellite, between the arrays) */
  membrane: { tile: [2.6, 2.6], color: '#d6d3cb', alt: '#cdcac2', share: 0.35, spread: 0.03, gap: 0.86 },
  /** the solar panels: dark blue cells, the frames' pale aluminium in the gaps, on the mirror paper */
  solar: { tile: [1.0, 1.65], color: '#24324a', alt: '#2b3a56', share: 0.4, spread: 0.04, gap: 1.22 },
  /** the arrays' frame edges */
  frame: { tile: [0.6, 0.2], color: '#7d848b', alt: '#737a81', share: 0.35, spread: 0.03, gap: 0.9 },
  // ── the grandstand (w01, w02, w03) ──
  /** the seats' treads, pale grey concrete (w02) */
  tread: { tile: [1.8, 0.8], color: '#c6c7c2', alt: '#bfc0bb', share: 0.35, spread: 0.03, gap: 0.86 },
  /** the risers, a touch darker (the rows' shade) */
  riser: { tile: [1.8, 0.5], color: '#b4b5b0', alt: '#adaea9', share: 0.35, spread: 0.03, gap: 0.86 },
  /** the stands' plain concrete: the aisle, the back wall, the ends */
  concrete: { ...CALM, tile: [2.2, 1.2], color: '#c0c1bc', alt: '#b8b9b4', share: 0.35, gap: 0.86 },
  /** the field wall's green paint (w03) */
  green: { tile: [2.4, 0.75], color: '#22694c', alt: '#1f6247', share: 0.35, spread: 0.04, gap: 0.88 },
  /** the dugouts' dark openings */
  dugout: { tile: [1.2, 0.5], color: '#1f2624', alt: '#242c29', share: 0.35, spread: 0.03, gap: 0.9 },
  /** the white posts along the open arms' backs (w03) */
  post: { tile: [0.5, 0.6], color: '#eeeee9', alt: '#e6e6e0', share: 0.3, spread: 0.02, gap: 0.92 },
  // ── the stands' roof (w01's pale top; w02, w03's red underside and steel) ──
  /** the corrugated sheet's pale top: long strips down the slope */
  roofTop: { tile: [3.2, 0.9], color: '#e5dfcf', alt: '#ddd6c5', share: 0.4, spread: 0.04, gap: 0.86 },
  /** the first-base arm's extension: grey galvanised sheet (w01, the satellite) */
  roofGrey: { tile: [3.2, 0.9], color: '#b7b9b6', alt: '#aeb0ad', share: 0.4, spread: 0.04, gap: 0.86 },
  /** its red-painted underside */
  roofUnder: { tile: [2.4, 0.9], color: '#9a3229', alt: '#8f2e26', share: 0.35, spread: 0.03, gap: 0.9 },
  /** the red steel: columns, rafters, braces, the fascia */
  red: { tile: [0.5, 0.5], color: '#c1392b', alt: '#b33328', share: 0.4, spread: 0.05, gap: 0.84 },
  // ── the light towers (w01, w02, w04) ──
  /** the masts' red */
  mast: { tile: [0.6, 0.9], color: '#c43b2e', alt: '#b5352a', share: 0.4, spread: 0.05, gap: 0.84 },
  /** the masts' concrete feet */
  foot: { ...CALM, tile: [0.8, 0.4], color: '#b8b7b0', alt: '#afaea7', share: 0.35, gap: 0.84 },
  /** the lamp frames' dark grey steel */
  lampFrame: { tile: [0.5, 0.4], color: '#53585d', alt: '#4b5055', share: 0.35, spread: 0.04, gap: 0.84 },
  /** the lamps' pale lenses (fine tiles, faint joints: no seam across a lens) */
  lamps: { tile: [0.26, 0.2], color: '#f1f2f1', alt: '#e8ebec', share: 0.35, spread: 0.02, gap: 0.96 },
} satisfies Record<string, Paint>

export type PaintKey = keyof typeof PAINT
