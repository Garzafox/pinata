// PROTOTYPE — Horno 3, variant L ("Mosaico oxidado"): the papers. A Paint is one mosaic paper: its colour, a second
// colour a share of the tiles take (two rusts, two charcoals, two greens), the tile's size in metres, how much each
// tile's value drifts (only a touch, and mostly darker, so nothing reads as a light blotch) and how dark the gaps
// between tiles are. The tower is small busy tiles in rust and charcoal; the museum is big calm tiles in a few greys.
// Reusable for any landmark: a building is a handful of named papers.

export interface Paint {
  color: string
  /** a second colour, taken by `share` of the tiles (chosen per tile) */
  alt?: string
  share?: number
  /** tile width and height (rows run horizontally on walls), metres */
  tile: [number, number]
  /** per-tile value drift (0.08 = about −10%…+6%) */
  spread?: number
  /** the gap between tiles: 1 = none, 0.6 = a dark line */
  gap?: number
}

const TOWER = { tile: [0.9, 0.62] as [number, number], spread: 0.1, gap: 0.7 }
const HALL = { tile: [2.6, 0.95] as [number, number], spread: 0.05, gap: 0.86 }

export const PAINT = {
  // the steelwork: rust-orange members patched with rust-brown, rust-brown decks, yellow-ish rails
  rust: { ...TOWER, color: '#a9552b', alt: '#7a3d23', share: 0.42 },
  stair: { ...TOWER, color: '#b8612e', alt: '#8e4726', share: 0.35 },
  deck: { ...TOWER, tile: [1.2, 0.9], color: '#7a4229', alt: '#8f4d2b', share: 0.4 },
  fascia: { ...TOWER, color: '#5b3121', alt: '#6e3a24', share: 0.4 },
  rail: { ...TOWER, tile: [0.7, 0.5], color: '#d9a43b', alt: '#c7862e', share: 0.3, spread: 0.06 },
  hut: { ...TOWER, color: '#8a4526', alt: '#6f3820', share: 0.4 },
  hutRoof: { ...TOWER, color: '#5e3322', alt: '#6c3a25', share: 0.4 },
  // the vessels and pipes: charcoal, with rusty-brown plates here and there, rust bands and flanges
  steel: { ...TOWER, tile: [1.1, 0.75], color: '#2f3035', alt: '#3b3739', share: 0.3 },
  shell: { ...TOWER, tile: [1.1, 0.75], color: '#34302f', alt: '#4a3229', share: 0.32 },
  hearth: { ...TOWER, tile: [1.1, 0.75], color: '#3f2d26', alt: '#553426', share: 0.35 },
  dome: { ...TOWER, tile: [1.1, 0.75], color: '#393a3f', alt: '#44403f', share: 0.3 },
  band: { ...TOWER, tile: [0.8, 0.5], color: '#6b3a25', alt: '#7f4629', share: 0.4 },
  steelFrame: { ...TOWER, color: '#35302f', alt: '#4a3025', share: 0.35 },
  deckSteel: { ...TOWER, tile: [1.2, 0.9], color: '#3c3432', alt: '#553628', share: 0.35 },
  // the museum: big louvre-board tiles in a few greys, a lighter roof, pale ribs
  plinth: { ...HALL, color: '#4a4d54' },
  hallLow: { ...HALL, color: '#686c74' },
  hallHigh: { ...HALL, color: '#7a7e86' },
  gable: { ...HALL, color: '#858991' },
  clere: { ...HALL, tile: [0.6, 4], color: '#a3a7ad', gap: 0.8 },
  roof: { ...HALL, tile: [3.2, 1.6], color: '#9a9ea5', alt: '#a4a8ae', share: 0.3 },
  soffit: { ...HALL, color: '#4a4d54' },
  rib: { ...HALL, tile: [1, 2], color: '#b7b9b6' },
  entrance: { ...HALL, color: '#4f535b' },
  vitrine: { ...HALL, tile: [1.8, 3], color: '#33414c', gap: 0.45 },
  office: { ...HALL, tile: [2, 1.2], color: '#7d93a6', alt: '#8599ab', share: 0.3 },
  officeWin: { ...HALL, tile: [1.6, 2.4], color: '#2e3c49', gap: 0.5 },
  solar: { tile: [1.05, 1.7], color: '#26375a', alt: '#2c3f66', share: 0.4, spread: 0.04, gap: 0.55 },
  signBack: { ...HALL, tile: [1.2, 0.8], color: '#25262b' },
  // the ground
  paving: { tile: [2.5, 2.5], color: '#cbc4b7', alt: '#bfb8ab', share: 0.35, spread: 0.03, gap: 0.86 },
  concrete: { tile: [1.6, 0.8], color: '#aca598', alt: '#a39c8f', share: 0.3, spread: 0.04, gap: 0.8 },
  door: { ...TOWER, tile: [0.8, 0.8], color: '#a3322a', alt: '#8e2b25', share: 0.3 },
  muro: { tile: [0.36, 3.3], color: '#8f4a27', alt: '#6f3a22', share: 0.4, spread: 0.08, gap: 0.62 },
  green: { tile: [1.3, 1.3], color: '#8cbc5a', alt: '#7aa94c', share: 0.45, spread: 0.05, gap: 0.85 },
  white: { tile: [1.6, 1.2], color: '#eeeae0', alt: '#e4dfd4', share: 0.3, spread: 0.03, gap: 0.9 },
  rock: { tile: [0.7, 0.5], color: '#8e857a', alt: '#7c7369', share: 0.4, spread: 0.06, gap: 0.75 },
  // glass (its own glossy mesh, see-through up close, solid far off): the gaps are the mullions
  glass: { tile: [1.6, 2.4], color: '#a9c7d1', spread: 0.04, gap: 0.3 },
  skylight: { tile: [1.4, 1.4], color: '#c3d3c9', spread: 0.04, gap: 0.45 },
} satisfies Record<string, Paint>

export type PaintKey = keyof typeof PAINT

/** H's fiesta banners */
export const BANNERS = ['#e2457e', '#f2c230', '#6cbf4a', '#ef7d32', '#3b7fd0', '#9a5ccf', '#27b0b3']
