// PROTOTYPE — the Centro de las Artes, variant L ("Mosaico"): the papers. Horno 3 L's tile-mosaic paper (the kit's Paint:
// a colour, a second colour a share of the tiles take, the tile's size in metres, a small mostly-darker drift, the gap's
// darkness; a gap over 1 lightens: pale mortar, pale window frames) in the Centro's own colours, the photos' (u03, u04,
// u12, u14, w01–w04): the naves' red-orange brick in small courses with pale mortar and its darker arch recesses; the
// multi-pane windows, grey-green panes in pale frames; the arched timber doors; the terracotta-orange corrugated sheets
// laid as long strips down the slope; the clerestories' panes; the Cineteca's dark canopy and porch box; the white
// chimney and the white block; the steel of the pylon and the water tower, grey, so the machinery reads apart from the
// brick; the pale concrete squares of the paving and their terracotta bands; the sculptures.
import type { Paint } from '../../../kit/paint'

export type { Paint } from '../../../kit/paint'

const CALM = { spread: 0.04, gap: 0.88 }

export const PAINT = {
  // ── the naves' brick ──
  /** the walls: small courses, two red-oranges, pale mortar (u03, u12) */
  brick: { tile: [0.6, 0.26], color: '#bd5d3e', alt: '#a95135', share: 0.42, spread: 0.07, gap: 1.18 },
  /** the tall arch recesses in the gables, a shade deeper (u04) */
  recess: { tile: [0.6, 0.26], color: '#a24c34', alt: '#93442f', share: 0.42, spread: 0.07, gap: 1.14 },
  /** the plinth course along the foot of every wall */
  plinth: { tile: [0.9, 0.3], color: '#7d3d2a', alt: '#713727', share: 0.4, spread: 0.05, gap: 1.1 },
  /** the multi-pane windows: grey-green panes in pale frames (a light gap: the glazing bars) */
  window: { tile: [0.42, 0.5], color: '#44545b', alt: '#3c4a51', share: 0.35, spread: 0.03, gap: 1.35 },
  /** the arched timber double doors (u03, u04, w02): vertical planks */
  door: { tile: [0.22, 1.1], color: '#8c6a43', alt: '#7d5d3a', share: 0.45, spread: 0.05, gap: 0.78 },
  // ── the roofs ──
  /** the corrugated sheets, laid as long strips down the slope (x down it, y along the ridge), two terracottas */
  roof: { tile: [3.4, 0.92], color: '#cc6c3b', alt: '#bb6035', share: 0.42, spread: 0.06, gap: 0.8 },
  /** the aisles' lower sheets, a little browner (u13, u14) */
  roofLow: { tile: [3.4, 0.92], color: '#bf6337', alt: '#ad5731', share: 0.42, spread: 0.06, gap: 0.8 },
  /** the sheets' undersides and edges under the eaves */
  roofUnder: { tile: [2.4, 1.2], color: '#6f4131', spread: 0.03, gap: 0.92 },
  // ── the glass (the kit's mirror paper: opaque, its panes on a straight grid) ──
  /** the clerestory bands: tall panes, pale frames */
  clerestory: { tile: [1.05, 0.72], color: '#4a5a63', alt: '#43525a', share: 0.3, spread: 0.03, gap: 1.3 },
  /** the entrances' glass doors and the Cineteca's porch */
  entrance: { tile: [1.2, 1.15], color: '#33424b', alt: '#2d3b43', share: 0.3, spread: 0.03, gap: 0.62 },
  // ── the entrances' dark steel, the white block, the chimney ──
  dark: { ...CALM, tile: [1.4, 0.6], color: '#35383c', alt: '#2f3236', share: 0.35 },
  white: { ...CALM, tile: [2.2, 1.4], color: '#e9e5dc', alt: '#e1ddd3', share: 0.3, gap: 0.9 },
  chimney: { ...CALM, tile: [1.1, 0.5], color: '#efebe3', alt: '#e4e0d7', share: 0.35, gap: 0.86 },
  // ── the machinery: steel, not brick ──
  /** the pylon's galvanised lattice */
  pylon: { tile: [0.5, 0.5], color: '#7b8185', alt: '#6e7478', share: 0.4, spread: 0.05, gap: 0.8 },
  /** the water tower's riveted plates, charcoal steel (w02) */
  tank: { tile: [1.0, 0.7], color: '#4d5257', alt: '#565b60', share: 0.4, spread: 0.05, gap: 0.74 },
  /** its legs and braces */
  tankLeg: { tile: [0.5, 0.5], color: '#44484d', alt: '#4d5156', share: 0.4, spread: 0.05, gap: 0.82 },
  /** the plant yard's grey units */
  unit: { ...CALM, tile: [0.8, 0.5], color: '#a2a6a7', alt: '#989c9e', share: 0.35, gap: 0.8 },
  // ── the ground ──
  /** the pale concrete squares (u02, u03) */
  paving: { tile: [2.4, 2.4], color: '#d9d3c7', alt: '#d0cabd', share: 0.35, spread: 0.03, gap: 0.9 },
  /** their terracotta bands */
  band: { tile: [0.6, 0.3], color: '#c56b49', alt: '#b65f40', share: 0.4, spread: 0.05, gap: 0.85 },
  /** the plant yard's floor */
  yard: { tile: [1.8, 1.8], color: '#bdbab2', alt: '#b4b1a9', share: 0.35, spread: 0.03, gap: 0.86 },
  // ── the sculptures ──
  pink: { tile: [0.5, 0.4], color: '#cb5a72', alt: '#bb4e66', share: 0.35, spread: 0.05, gap: 0.86 },
  gold: { tile: [0.5, 0.4], color: '#dcb33c', alt: '#cfa533', share: 0.35, spread: 0.05, gap: 0.86 },
  statue: { tile: [0.5, 0.4], color: '#8f959a', alt: '#81878c', share: 0.35, spread: 0.05, gap: 0.86 },
  /** the banners' rods */
  rod: { tile: [0.4, 0.3], color: '#2e3034', spread: 0.03, gap: 0.9 },
} satisfies Record<string, Paint>

export type PaintKey = keyof typeof PAINT

/** the printed signs' inks and boards; the banners' colours and words (u04: CINETECA / FOTOTECA in red; w04: TEATRO,
 *  EXPOSICIONES in orange) */
export const INK = { light: '#f4f0e6', board: '#2e3034' } as const
export const BANNERS: Record<string, { color: string; words: string[] }> = {
  'cda1-banners': { color: '#b3304f', words: ['CINETECA', 'FOTOTECA'] },
  'cda2-banners': { color: '#e0622b', words: ['TEATRO', 'EXPOSICIONES'] },
}
