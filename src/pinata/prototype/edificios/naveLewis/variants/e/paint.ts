// PROTOTYPE — Nave Lewis, variant E ("Piñata"): the papers. The chimneys' pick (their variant C, "Piñata": Horno 3 L's
// tile mosaic with bigger tiles in the garden's brighter piñata colours, copied from chimeneas/variants/c.ts, not
// imported) translated to Nave Lewis's materials: a coral and a terracotta roof alternating segment by segment, white
// fascia and ridge caps, pale cream walls over deep blue-charcoal glass, sunny bronze crowns and posts, coral brick on
// the annex, corten in a warm vermilion-rust, white pillars, bright lawns and hedges, and the chimneys' teal cap colour
// as the accent (the Lewis chimney's cornice and bands, the annex doors, the sign's keyline). Big tiles everywhere, a
// clear dark gap between them, only a touch of drift.
import type { Paint } from '../../../kit/paint'

export type { Paint } from '../../../kit/paint'

/** the chimneys' three tile families (theirs: BIG, BRICK, SMALL), a little bigger again on the long hall */
const BIG = { tile: [1.8, 1.3] as [number, number], spread: 0.07, gap: 0.76 }
const BRICK = { tile: [0.85, 0.42] as [number, number], spread: 0.07, gap: 0.74 }
const SMALL = { tile: [1.0, 0.6] as [number, number], spread: 0.05, gap: 0.8 }

export const PAINT = {
  // ── the hall ──
  /** the roof sheets, long tiles down the slope, alternating segment by segment: coral, terracotta */
  roofA: { tile: [3.6, 1.6], color: '#e07a4a', alt: '#cc6a3f', share: 0.38, spread: 0.07, gap: 0.76 },
  roofB: { tile: [3.6, 1.6], color: '#c0562e', alt: '#a94b29', share: 0.4, spread: 0.07, gap: 0.76 },
  /** the low aisle's and the porch's roofs: the terracotta */
  roofLow: { tile: [3.6, 1.6], color: '#b9502b', alt: '#a94b29', share: 0.4, spread: 0.07, gap: 0.76 },
  /** the sheets' undersides and the halls' own roofs under them */
  roofUnder: { ...BIG, color: '#8a3a26', alt: '#7a3322', share: 0.4 },
  /** the white fascia and ridge caps */
  white: { ...SMALL, tile: [2.4, 0.8], color: '#f4f0e6', alt: '#e9e4d8', share: 0.3, spread: 0.03, gap: 0.86 },
  /** the pale cream wall panels */
  wall: { ...BIG, tile: [2.0, 2.2], color: '#efe6d4', alt: '#e4dac6', share: 0.35, spread: 0.05, gap: 0.8 },
  plinth: { ...BIG, tile: [1.8, 0.9], color: '#3a4460', alt: '#434e6c', share: 0.3 },
  /** what the glass shows behind it: the dark hall */
  interior: { tile: [3, 3], color: '#1f2433', spread: 0.02, gap: 0.92 },
  /** sunny bronze: the crowns' frames and panels, the curtain walls' posts, the porch's columns */
  bronze: { ...SMALL, color: '#e0a83a', alt: '#d49a30', share: 0.35 },
  /** the crowns' solid panels: a lighter sunny */
  panel: { ...SMALL, tile: [1.2, 0.8], color: '#f0bc48', alt: '#e6b03e', share: 0.35 },
  /** the crowns' W braces: the chimneys' orange bands */
  brace: { ...SMALL, tile: [0.8, 0.5], color: '#e0782f', alt: '#ea8a3c', share: 0.35 },
  /** the NW annex's coral brick (the chimneys' own) */
  brick: { ...BRICK, color: '#d0663e', alt: '#bf5835', share: 0.38 },
  /** its tall doors: the chimneys' teal cap */
  door: { ...SMALL, color: '#2fa39a', alt: '#3ab3a9', share: 0.35 },
  /** the Lewis chimney: pale cream with teal bands and cornice */
  chimney: { ...BIG, tile: [1.3, 0.9], color: '#e6dccb', alt: '#dbd0bd', share: 0.4 },
  teal: { ...SMALL, color: '#2fa39a', alt: '#3ab3a9', share: 0.35 },
  /** blue-charcoal steel: the ladder, the chains */
  steel: { ...SMALL, tile: [0.7, 0.5], color: '#2c3346', alt: '#37405a', share: 0.32 },
  /** the tubes' little windows, the banners' ground, the sign's board */
  window: { tile: [1.2, 0.8], color: '#1f2433', spread: 0.02, gap: 0.9 },
  banner: { ...SMALL, color: '#2c3346', alt: '#37405a', share: 0.3 },
  signBack: { ...SMALL, color: '#2c3346', alt: '#37405a', share: 0.32 },
  // ── the glass (its own glossy mesh, see-through near, dark tint far; the gaps are the mullions) ──
  glass: { tile: [1.9, 1.75], color: '#2f3a52', spread: 0.03, gap: 0.55 },
  glassHigh: { tile: [1.9, 1.5], color: '#34405a', spread: 0.03, gap: 0.55 },
  // ── the ground ──
  /** the plazas: the chimneys' pale pads, bigger slabs */
  paving: { tile: [2.6, 2.6], color: '#d8d0c0', alt: '#cdc5b4', share: 0.35, spread: 0.04, gap: 0.8 },
  /** the entrance's pavers: coral */
  redPave: { tile: [1.2, 0.6], color: '#d0663e', alt: '#bf5835', share: 0.4, spread: 0.05, gap: 0.76 },
  /** the fountain's pale platform, the rims, the dark ramp */
  platform: { tile: [1.6, 1.6], color: '#efe8da', alt: '#e6dfcf', share: 0.35, spread: 0.03, gap: 0.82 },
  rim: { tile: [1.2, 0.6], color: '#e6d6b0', alt: '#d6c49c', share: 0.4, spread: 0.05, gap: 0.76 },
  ramp: { tile: [1.6, 1.6], color: '#3a4460', alt: '#434e6c', share: 0.35, spread: 0.04, gap: 0.8 },
  /** the tiled panel: white azulejos, a deep blue frame and X */
  azulejo: { tile: [0.5, 0.5], color: '#f4f0e6', alt: '#e3ecf4', share: 0.4, spread: 0.03, gap: 0.8 },
  navy: { tile: [0.5, 0.5], color: '#2a3a8a', alt: '#243276', share: 0.4, spread: 0.04, gap: 0.8 },
  /** the white pillars and their caps: big white tiles */
  stone: { tile: [0.6, 0.45], color: '#f4f0e6', alt: '#e9e4d8', share: 0.35, spread: 0.03, gap: 0.84 },
  /** the benches */
  granite: { tile: [0.8, 0.5], color: '#c9c1b2', alt: '#bdb5a6', share: 0.35, spread: 0.04, gap: 0.8 },
  /** corten: the globe, bollards, totem, bins, in the chimneys' vermilion tripod colours; the stone disc */
  corten: { ...SMALL, tile: [0.7, 0.5], color: '#d4492b', alt: '#e25c33', share: 0.4 },
  disc: { ...SMALL, tile: [0.8, 0.5], color: '#9e3522', alt: '#b03d25', share: 0.4 },
  /** lawns, hedges and topiary */
  grass: { tile: [1.3, 1.3], color: '#8cbc5a', alt: '#7aa94c', share: 0.45, spread: 0.05, gap: 0.85 },
  hedge: { tile: [0.9, 0.6], color: '#4f9a45', alt: '#44893d', share: 0.45, spread: 0.05, gap: 0.8 },
  topiary: { tile: [0.6, 0.45], color: '#62ab4a', alt: '#579a42', share: 0.45, spread: 0.05, gap: 0.8 },
  /** the white pots and flagpoles */
  pot: { tile: [0.6, 0.45], color: '#f4f0e6', alt: '#e9e4d8', share: 0.3, spread: 0.03, gap: 0.86 },
} satisfies Record<string, Paint>

export type PaintKey = keyof typeof PAINT

/** the exhibition banners' heads, in piñata brights (magenta, sunny, green, teal) */
export const BANNER_ACCENTS = ['#e0407e', '#f2c230', '#6cbf4a', '#2fa39a']
