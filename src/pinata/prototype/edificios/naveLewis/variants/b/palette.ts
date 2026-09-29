// PROTOTYPE — Nave Lewis, variant B: the papers, one per material (./paper), their colours read off the user's photos.
// L's calm rule still holds: big quiet tiles on the big surfaces, small busy ones on the corten and the stone, value
// drift mostly darker. What's new is each material's own weave: the roof's corrugated sheets, the annex's brick bond,
// the crowns' perforated bronze, the Domo's mirror foil, the pillars' speckled stone, the paving's joints, the grass.
import type { BPaint } from './sheet'

const GRID = { weave: 'grid' } as const

export const PAINT = {
  // ── the nave ──
  /** the pale grey wall panels (vertical joints, a few horizontal ones) */
  panel: { ...GRID, tile: [2.4, 3.7], color: '#d6d9dc', alt: '#cdd1d5', share: 0.3, spread: 0.025, gap: 0.86 },
  /** the room behind the curtain glass: dark */
  inside: { ...GRID, tile: [3, 3], color: '#1d2328', spread: 0.02, gap: 0.9 },
  plinth: { ...GRID, tile: [2.4, 0.9], color: '#8d9194', spread: 0.03, gap: 0.8 },
  /** the terracotta corrugated sheets: long lapped sheets, ribs down the slope */
  roof: { weave: 'corrugated', w: [0.3, 0.34, 0], tile: [1.2, 3.4], color: '#c46a3c', alt: '#b65f35', share: 0.35, spread: 0.05, gap: 0.8, rough: 0.8 },
  /** the lean-to aisle and porch sheets, weathered darker (the aerials' long dark slope) */
  aisle: { weave: 'corrugated', w: [0.3, 0.34, 0], tile: [1.2, 3.8], color: '#9d5433', alt: '#8f4c2f', share: 0.35, spread: 0.05, gap: 0.8, rough: 0.8 },
  /** the white ridge caps and fascia boards */
  white: { ...GRID, tile: [3.2, 1.2], color: '#f1eee6', alt: '#ebe7de', share: 0.3, spread: 0.02, gap: 0.92 },
  /** dark glass that isn't see-through: the risers, the landing block's walls */
  darkGlass: { ...GRID, tile: [1.5, 1.2], color: '#26313a', spread: 0.02, gap: 0.6, rough: 0.3, env: 0.05 },
  /** the curtain glass (its own see-through mesh): panes on a grid, their joints the fixings */
  glass: { ...GRID, tile: [1.35, 1.15], color: '#3a5060', spread: 0.02, gap: 0.6, rough: 0.2, env: 0.04 },
  /** the bronze mullion posts, crown frames and bars */
  bronze: { tile: [0.6, 0.5], color: '#4f3b2b', alt: '#5b4533', share: 0.35, spread: 0.06, gap: 0.8, rough: 0.6 },
  /** the crowns' perforated bronze plate: panels between the posts, staggered round holes */
  mesh: { weave: 'mesh', w: [0.17, 0.3, 0], tile: [2.4, 4.4], color: '#735539', alt: '#6a4e35', share: 0.35, spread: 0.03, gap: 0.8, rough: 0.55 },
  /** the entrance roofs' and the glass box's dark fascia */
  fascia: { ...GRID, tile: [2, 0.5], color: '#3f3029', spread: 0.03, gap: 0.8 },
  // ── the annexes ──
  /** the NW annex's brick, a running bond with pale mortar */
  brick: { weave: 'brick', mortar: '#cbb9a2', tile: [0.56, 0.2], color: '#98503a', alt: '#83432f', share: 0.35, spread: 0.08, gap: 0.8 },
  /** its ochre doors: vertical boards */
  door: { ...GRID, tile: [0.28, 4.8], color: '#c9912f', alt: '#bb842a', share: 0.4, spread: 0.05, gap: 0.72 },
  /** the Lewis chimney's concrete, in pour courses; its bands */
  chimney: { ...GRID, tile: [40, 1.5], color: '#d8d0c2', alt: '#d0c7b8', share: 0.4, spread: 0.03, gap: 0.86 },
  chimneyBand: { ...GRID, tile: [40, 0.6], color: '#a9a092', spread: 0.02, gap: 0.9 },
  soot: { ...GRID, tile: [40, 0.6], color: '#4a4541', spread: 0.02, gap: 0.9 },
  steel: { tile: [0.6, 0.5], color: '#35373b', alt: '#3e3d3e', share: 0.3, spread: 0.05, gap: 0.85, rough: 0.6 },
  rungs: { weave: 'rungs', w: [0.36, 0.14, 0], tile: [1, 1], color: '#3a3b3e', spread: 0, gap: 1 },
  // ── the Domo ──
  /** mirror-steel foil facets, their seams drawn */
  foil: { weave: 'foil', w: [0.018, 0.22, 0], tile: [2, 2], color: '#f2f5f8', spread: 0, gap: 1, rough: 0.25, env: 0.5 },
  /** the tubes' polished steel (no seams) and the globe's silver continents */
  tube: { weave: 'foil', w: [0, 0.07, 0], tile: [2, 2], color: '#e6eaef', spread: 0, gap: 1, rough: 0.28, env: 0.42 },
  windows: { ...GRID, tile: [1.1, 0.5], color: '#1b232a', spread: 0, gap: 1, rough: 0.2, env: 0.08 },
  // ── corten ──
  corten: { tile: [0.34, 0.3], color: '#7b4429', alt: '#8f5431', share: 0.42, spread: 0.1, gap: 0.76, rough: 0.85 },
  cortenStone: { weave: 'stone', w: [0.06, 0.25, 0.28], tile: [1.6, 1.6], color: '#7a4630', alt: '#71412c', share: 0.4, spread: 0.06, gap: 0.9 },
  slats: { weave: 'slats', w: [0.085, 0.32, 0], tile: [1, 1], color: '#7b4429', alt: '#8a4f2f', share: 0.3, spread: 0.05, gap: 1 },
  // ── the fountain ──
  /** the white stone pillars: big calm blocks, fine grey speckle */
  stone: { weave: 'stone', w: [0.045, 0.14, 0.2], tile: [0.6, 2.2], color: '#faf8f3', alt: '#f4f1ea', share: 0.3, spread: 0.02, gap: 0.93 },
  granite: { weave: 'stone', w: [0.04, 0.3, 0.3], tile: [0.8, 0.5], color: '#b9b2a7', alt: '#b0a99e', share: 0.3, spread: 0.03, gap: 0.9 },
  platform: { weave: 'stone', w: [0.05, 0.1, 0.18], tile: [1.25, 1.25], color: '#e2ddd2', alt: '#dad4c8', share: 0.3, spread: 0.02, gap: 0.86 },
  rim: { weave: 'stone', w: [0.05, 0.1, 0.15], tile: [1.2, 0.45], color: '#d8d3c8', alt: '#d0cabf', share: 0.3, spread: 0.02, gap: 0.86 },
  ramp: { ...GRID, tile: [1.2, 0.45], color: '#6c6f72', alt: '#65686b', share: 0.3, spread: 0.03, gap: 0.82 },
  water: { ...GRID, weave: 'water', tile: [1.8, 1.8], color: '#5e93ae', alt: '#6a9db6', share: 0.35, spread: 0.02, gap: 0.95, rough: 0.12, env: 0.2 },
  /** the tiled panel: white glazed tiles, navy lines */
  tiles: { ...GRID, tile: [0.42, 0.42], color: '#e9eff6', alt: '#dfe8f2', share: 0.3, spread: 0.02, gap: 0.78, rough: 0.3, env: 0.06 },
  navy: { ...GRID, tile: [0.42, 0.42], color: '#262f5c', alt: '#2c3666', share: 0.3, spread: 0.03, gap: 0.8, rough: 0.3, env: 0.04 },
  // ── the ground ──
  paving: { ...GRID, tile: [2.5, 2.5], color: '#d2cdc3', alt: '#cac5ba', share: 0.35, spread: 0.025, gap: 0.87 },
  apron: { ...GRID, tile: [3.2, 3.2], color: '#cdc8be', alt: '#c6c1b6', share: 0.3, spread: 0.025, gap: 0.87 },
  forum: { weave: 'stone', w: [0.06, 0.12, 0.15], tile: [1.4, 0.7], color: '#d9d2c4', alt: '#d0c9bb', share: 0.3, spread: 0.02, gap: 0.84 },
  redPave: { weave: 'brick', mortar: '#b8988a', tile: [0.44, 0.22], color: '#a85c4b', alt: '#97503f', share: 0.35, spread: 0.06, gap: 0.8 },
  grass: { weave: 'grass', w: [0.07, 0.3, 0.2], tile: [0.55, 0.55], color: '#7aa653', alt: '#6d9a4a', share: 0.45, spread: 0.08, gap: 0.9 },
  soil: { tile: [0.4, 0.3], color: '#5a4a38', alt: '#4f4131', share: 0.4, spread: 0.06, gap: 0.8 },
  leaf: { weave: 'leaf', tile: [0.3, 0.3], color: '#4c7b3b', alt: '#5a8a45', share: 0.4, spread: 0.08, gap: 0.55 },
  // ── the furniture ──
  pot: { ...GRID, tile: [2, 0.3], color: '#f3f1ec', spread: 0.02, gap: 0.94, rough: 0.35, env: 0.06 },
  pole: { ...GRID, tile: [1, 3], color: '#eeeeea', spread: 0.02, gap: 0.95, rough: 0.5 },
  banner: { ...GRID, tile: [2, 2], color: '#1e1f22', spread: 0.02, gap: 1 },
  signBack: { tile: [1.2, 0.8], color: '#4a3626', alt: '#54402e', share: 0.3, spread: 0.04, gap: 0.85 },
} satisfies Record<string, BPaint>

export type PaintKey = keyof typeof PAINT

/** the sign's print (./kinds, the kit's signFace): cream capitals on a bronze board, a thin gold keyline */
export const SIGN = { board: '#4a3626', ink: '#f4eee2', line: '#c9a46a', logo: false, scale: 0.6 }

/** the exhibition banners' accents (Teotihuacan's magenta, Einstein's green) */
export const BANNER_ACCENTS = ['#d23f8f', '#5fb84a']
