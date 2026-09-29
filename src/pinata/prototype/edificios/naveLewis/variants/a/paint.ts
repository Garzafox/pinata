// PROTOTYPE — Nave Lewis, variant A ("Mosaico oxidado"): the papers. Horno 3 L's tile-mosaic paper (the kit's Paint:
// a colour, a second colour a share of the tiles take, the tile's size in metres, a small mostly-darker drift, the gap's
// darkness) in Nave Lewis's colours, the photos': big calm tiles on the hall (pale grey wall panels, the terracotta roof
// laid as long sheets down its slope, the corrugation's rhythm), small busy ones on the corten and the stone (bollards,
// bins, the globe, the pillars' grain), brick courses with pale mortar on the NW annex, slab joints on the paving.
import type { Paint } from '../../../kit/paint'

export type { Paint } from '../../../kit/paint'

/** the hall's big calm tiles; the corten's and the stone's small ones */
const BIG = { spread: 0.05, gap: 0.88 }
const SMALL = { spread: 0.08, gap: 0.74 }

export const PAINT = {
  // ── the hall ──
  /** the corrugated roof, laid as long sheets down the slope (tile x down it, y along the ridge: the corrugation's
   *  rows), two terracottas; the low aisle's a little browner (the aerials' long plain north slope) */
  roof: { tile: [3.4, 0.92], color: '#d0703f', alt: '#bb6036', share: 0.42, spread: 0.06, gap: 0.8 },
  roofLow: { tile: [3.4, 0.92], color: '#b95f35', alt: '#a85531', share: 0.42, spread: 0.06, gap: 0.8 },
  /** the sheets' undersides and the halls' own roofs under them */
  roofUnder: { tile: [2.4, 1.2], color: '#7c4a34', spread: 0.03, gap: 0.92 },
  /** the white fascia and ridge caps */
  white: { tile: [2.4, 0.7], color: '#f4f1ea', alt: '#ece8df', share: 0.3, spread: 0.02, gap: 0.94 },
  /** the pale grey wall panels (tall panels, faint joints) */
  wall: { tile: [1.5, 3.0], color: '#dde0e2', alt: '#d3d7da', share: 0.35, spread: 0.04, gap: 0.9 },
  plinth: { ...BIG, tile: [2.4, 0.9], color: '#b7babd' },
  /** what the glass shows behind it: the dark hall */
  interior: { tile: [3, 3], color: '#252b30', spread: 0.02, gap: 0.95 },
  /** bronze: the curtain walls' mullions and posts, the crowns' frames and braces, the porch's columns */
  bronze: { ...SMALL, tile: [0.6, 0.45], color: '#5f4533', alt: '#523b2c', share: 0.4, spread: 0.05, gap: 0.85 },
  brace: { ...SMALL, tile: [0.5, 0.4], color: '#9a6d45', alt: '#8c623f', share: 0.4, spread: 0.05, gap: 0.88 },
  /** the NW annex's brick: small courses, two reds, pale mortar (a gap over 1 lightens) */
  brick: { tile: [0.62, 0.27], color: '#9c4d35', alt: '#87412d', share: 0.45, spread: 0.08, gap: 1.2 },
  /** its tall ochre doors */
  door: { ...SMALL, tile: [0.7, 0.6], color: '#d29b3c', alt: '#c58c34', share: 0.35, spread: 0.05, gap: 0.82 },
  /** the Lewis chimney's pale concrete, its bands */
  chimney: { ...BIG, tile: [1.1, 0.8], color: '#bdb8af', alt: '#b0aba2', share: 0.4 },
  chimneyBand: { ...SMALL, tile: [0.8, 0.5], color: '#8f8a82', alt: '#827d76', share: 0.4 },
  /** dark steel: the ladder, the chains */
  steel: { ...SMALL, tile: [0.6, 0.4], color: '#38383c', alt: '#434042', share: 0.35 },
  /** the tubes' little windows, the banners' ground */
  window: { tile: [1.2, 0.8], color: '#1e252b', spread: 0.02, gap: 0.9 },
  banner: { tile: [0.6, 0.5], color: '#24262c', alt: '#2b2d33', share: 0.3, spread: 0.04, gap: 0.9 },
  signBack: { ...SMALL, tile: [1.2, 0.8], color: '#3a2a1f', alt: '#34261c', share: 0.4, spread: 0.04, gap: 0.86 },
  // ── the glass (its own glossy mesh, see-through near, dark tint far; the gaps are the mullions) ──
  glass: { tile: [1.52, 1.25], color: '#51616b', spread: 0.03, gap: 0.5 },
  glassHigh: { tile: [1.52, 1.5], color: '#4a5a64', spread: 0.03, gap: 0.5 },
  // ── the ground ──
  /** the concrete plazas: big slabs with clear joints */
  paving: { tile: [2.4, 2.4], color: '#d6d0c4', alt: '#ccc6b9', share: 0.35, spread: 0.03, gap: 0.84 },
  /** the entrance's red-brown pavers */
  redPave: { tile: [0.9, 0.45], color: '#a95d4a', alt: '#984f3f', share: 0.45, spread: 0.05, gap: 0.8 },
  /** the fountain's pale platform, the rims, the dark ramp */
  platform: { tile: [1.2, 1.2], color: '#e7e2d7', alt: '#ddd8cc', share: 0.35, spread: 0.03, gap: 0.86 },
  rim: { tile: [1.2, 0.5], color: '#d0cabe', alt: '#c6c0b4', share: 0.35, spread: 0.03, gap: 0.84 },
  ramp: { tile: [1.2, 1.2], color: '#6d7073', alt: '#646769', share: 0.4, spread: 0.03, gap: 0.86 },
  /** the tiled panel: white azulejos, the navy frame and X */
  azulejo: { tile: [0.3, 0.3], color: '#eef3f8', alt: '#dde7f1', share: 0.4, spread: 0.03, gap: 0.8 },
  navy: { tile: [0.3, 0.3], color: '#29336a', alt: '#222b59', share: 0.4, spread: 0.04, gap: 0.8 },
  /** the white stone pillars and their caps: fine grain in two creams */
  stone: { tile: [0.11, 0.08], color: '#f6f3ec', alt: '#e9e5dc', share: 0.45, spread: 0.03, gap: 0.97 },
  /** the granite benches */
  granite: { tile: [0.3, 0.22], color: '#bbb4a9', alt: '#a7a197', share: 0.5, spread: 0.06, gap: 0.85 },
  /** corten: the globe, bollards, totem, bins; the rust stone disc */
  corten: { ...SMALL, tile: [0.34, 0.26], color: '#8c4b2a', alt: '#713c23', share: 0.42 },
  disc: { ...SMALL, tile: [0.4, 0.3], color: '#7d4a33', alt: '#6a3e2c', share: 0.5, spread: 0.1, gap: 0.7 },
  /** lawns, hedges and topiary */
  grass: { tile: [0.45, 0.45], color: '#80af56', alt: '#76a650', share: 0.5, spread: 0.05, gap: 0.95 },
  hedge: { tile: [0.42, 0.32], color: '#4f803d', alt: '#447239', share: 0.5, spread: 0.06, gap: 0.78 },
  topiary: { tile: [0.3, 0.24], color: '#5b8d40', alt: '#4d7c38', share: 0.5, spread: 0.06, gap: 0.78 },
  /** the white pots and flagpoles */
  pot: { tile: [0.3, 0.25], color: '#f4f1ea', alt: '#ebe7de', share: 0.3, spread: 0.02, gap: 0.92 },
  /** the pools' water (glossy paper, a straight grid) */
  water: { tile: [2.0, 2.0], color: '#6d9fb6', alt: '#6598af', share: 0.4, spread: 0.03, gap: 0.93 },
} satisfies Record<string, Paint>

export type PaintKey = keyof typeof PAINT

/** the exhibition banners' accents (Teotihuacan's magenta, Einstein's green) */
export const BANNER_ACCENTS = ['#c2407e', '#e0a53a', '#6cbf4a', '#c2407e']

/** the Domo's mirror, by what its facets see (./mirror): the sky, the horizon's haze, the trees, the plaza, the nave's
 *  roof on the side facing it */
export const MIRROR = {
  sky: '#f3f7fb',
  skyLow: '#d7e2ec',
  horizon: '#aeb9c1',
  trees: '#4c5a4a',
  ground: '#6c6b66',
  roof: '#b36d4f',
}

/** the crowns' perforated bronze mesh */
export const MESH = '#6a4c34'
