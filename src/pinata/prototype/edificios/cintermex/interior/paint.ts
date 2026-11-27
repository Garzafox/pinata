// PROTOTYPE — Cintermex's interior: its papers, in Horno 3 L's tile mosaic (the kit's Paint), in the exterior L's palette
// (../variants/l/paint.ts: the white-grey panels, the red steel, the yellow, the dark glass) and the real interior's
// colours (docs/reference/places/fundidora/cintermex-interior.md): the lobby's cream stone floor and its dark diamonds,
// the Arcada's red lattice and its painted mural vault, its grey and teal diamond floor, the halls' grey screed and
// dark space frame, the expo's blue aisle carpet and its booths' bright carpets, walls and counters.
import type { Paint } from '../../kit/paint'

const CALM = { spread: 0.04, gap: 0.86 }
const PANEL = { tile: [1.5, 1.5] as [number, number], spread: 0.03, gap: 0.84 }
const PANE = { tile: [1.5, 1.8] as [number, number], spread: 0.05, gap: 0.6 }
const CARPET = { tile: [0.5, 0.5] as [number, number], spread: 0.05, gap: 0.94 }

export const PAINT = {
  // walls: the white-grey panels of the convention centre, the Arcada's pale grey, the halls' grey
  panel: { ...PANEL, color: '#efeee8', alt: '#e7e6df', share: 0.25, spread: 0.015 },
  panelGrey: { ...PANEL, color: '#d4d7d6', alt: '#cbcfce', share: 0.25, spread: 0.015 },
  hallWall: { ...PANEL, tile: [3, 1.5], color: '#c3c6c8', alt: '#b9bdbf', share: 0.3, spread: 0.015 },
  skirting: { ...CALM, tile: [1.6, 0.5], color: '#5c5f66' },
  dockDoor: { ...PANEL, tile: [0.8, 0.5], color: '#7c8088', alt: '#727680', share: 0.3 },
  white: { ...CALM, tile: [1.2, 0.8], color: '#f3f1ea', alt: '#ebe8df', share: 0.3 },
  // floors: polished cream stone, its dark diamonds, the Arcada's grey and teal-grey diamonds, the halls' screed
  stone: { tile: [1.2, 1.2], color: '#e6dfd0', alt: '#ddd5c4', share: 0.35, spread: 0.025, gap: 0.9 },
  stoneDark: { tile: [0.6, 0.6], color: '#55606a', alt: '#4b555f', share: 0.35, spread: 0.03, gap: 0.9 },
  arcadaGrey: { tile: [1.2, 1.2], color: '#b9bdbd', alt: '#b0b5b5', share: 0.35, spread: 0.025, gap: 0.9 },
  arcadaTeal: { tile: [1.2, 1.2], color: '#7e9a9a', alt: '#738f8f', share: 0.35, spread: 0.03, gap: 0.9 },
  arcadaCream: { tile: [0.6, 0.6], color: '#ece4cf', spread: 0.02, gap: 0.92 },
  screed: { tile: [3, 3], color: '#9a9c9b', alt: '#929493', share: 0.35, spread: 0.03, gap: 0.9 },
  aisle: { ...CARPET, color: '#2f5fa8', alt: '#2a5698', share: 0.35 },
  aisleRed: { ...CARPET, color: '#b8302c', alt: '#a72a27', share: 0.35 },
  // steel: the red lattice, rails, bridge; the dark space frame overhead, the stage's black
  red: { tile: [0.6, 0.4], color: '#c9302a', alt: '#b52822', share: 0.35, spread: 0.05, gap: 0.86 },
  frame: { tile: [0.6, 0.4], color: '#3c4047', alt: '#353940', share: 0.3, spread: 0.04, gap: 0.9 },
  ceiling: { tile: [2.4, 2.4], color: '#6d7179', alt: '#646870', share: 0.3, spread: 0.03, gap: 0.8 },
  lightPanel: { tile: [1.2, 1.2], color: '#fff6d8', spread: 0.01, gap: 0.97 },
  black: { tile: [1, 0.6], color: '#2a2b30', alt: '#303137', share: 0.3, spread: 0.03, gap: 0.9 },
  stageBoards: { tile: [1.6, 0.3], color: '#6a4a33', alt: '#5e412c', share: 0.4, spread: 0.05, gap: 0.82 },
  // the vault: a painted mural in bands (blues, ochres, reds, teals), the ribs red
  muralBlue: { tile: [1.4, 1], color: '#3d6fae', alt: '#5a8bc4', share: 0.45, spread: 0.05, gap: 0.84 },
  muralOchre: { tile: [1.4, 1], color: '#e0a83a', alt: '#c98f2a', share: 0.45, spread: 0.05, gap: 0.84 },
  muralRed: { tile: [1.4, 1], color: '#c8463a', alt: '#a83a33', share: 0.45, spread: 0.05, gap: 0.84 },
  muralTeal: { tile: [1.4, 1], color: '#2f9a8e', alt: '#4ab0a2', share: 0.45, spread: 0.05, gap: 0.84 },
  muralSky: { tile: [1.4, 1], color: '#9cc3e0', alt: '#b8d6ea', share: 0.45, spread: 0.05, gap: 0.84 },
  clerestory: { ...PANE, tile: [1.2, 1.5], color: '#cfe4ee', alt: '#e2eff4', share: 0.4 },
  // glass: the facet's and the west end's, blue in red frames; the cases'
  glass: { ...PANE, color: '#7fa6c4', alt: '#93b6d0', share: 0.4 },
  caseGlass: { ...PANE, tile: [0.5, 0.5], color: '#cfe3ea', alt: '#bcd6df', share: 0.4 },
  // the furniture: counters (white tops), benches and seats (red, blue), café wood, the green card tables
  counter: { ...CALM, tile: [0.6, 0.4], color: '#f6f4ee', alt: '#ecebe4', share: 0.3 },
  seatRed: { tile: [0.5, 0.4], color: '#d23a33', alt: '#bf322c', share: 0.35, spread: 0.05, gap: 0.86 },
  seatBlue: { tile: [0.5, 0.4], color: '#2f6fbf', alt: '#295fa6', share: 0.35, spread: 0.05, gap: 0.86 },
  wood: { tile: [0.8, 0.25], color: '#a8703f', alt: '#93602f', share: 0.4, spread: 0.05, gap: 0.8 },
  felt: { tile: [0.4, 0.4], color: '#2f8a52', alt: '#287a48', share: 0.3, spread: 0.04, gap: 0.92 },
  yellow: { tile: [0.5, 0.5], color: '#f2c535', alt: '#e2b42a', share: 0.35, spread: 0.04, gap: 0.84 },
  pot: { tile: [0.4, 0.3], color: '#b5603c', alt: '#a35434', share: 0.4, spread: 0.06, gap: 0.8 },
  leaf: { tile: [0.35, 0.35], color: '#4f9a3c', alt: '#3e8530', share: 0.45, spread: 0.06, gap: 0.8 },
  leafLight: { tile: [0.35, 0.35], color: '#79b84a', alt: '#68a83e', share: 0.45, spread: 0.06, gap: 0.8 },
  steelGrey: { tile: [0.4, 0.4], color: '#8c9096', spread: 0.03, gap: 0.9 },
  // the set-up's crates (plywood), the second level's carpet (a deep red with a gold fleck), a dance floor, a court
  crate: { tile: [0.6, 0.3], color: '#c49a62', alt: '#b4884f', share: 0.4, spread: 0.06, gap: 0.78 },
  carpet2n: { tile: [0.6, 0.6], color: '#7a2d34', alt: '#8c3a3c', share: 0.3, spread: 0.04, gap: 0.94 },
  danceA: { tile: [1, 1], color: '#f3f1ea', spread: 0.02, gap: 0.9 },
  danceB: { tile: [1, 1], color: '#2a2b30', spread: 0.02, gap: 0.9 },
  court: { tile: [1.5, 1.5], color: '#d9824a', alt: '#cf7a43', share: 0.3, spread: 0.03, gap: 0.92 },
  courtLine: { tile: [0.5, 0.5], color: '#f6f4ee', spread: 0.01, gap: 0.98 },
  awningA: { tile: [0.5, 0.5], color: '#e2423b', spread: 0.03, gap: 0.9 },
  awningB: { tile: [0.5, 0.5], color: '#f6f4ee', spread: 0.03, gap: 0.9 },
  gold: { tile: [0.3, 0.3], color: '#e6b84a', alt: '#d4a63a', share: 0.4, spread: 0.05, gap: 0.86 },
} satisfies Record<string, Paint>

/** the booths' bright papers: back walls, carpets (a paper per booth, by its index) */
export const BOOTH_WALLS: Paint[] = ['#e2423b', '#f0a630', '#2f8fce', '#3fae72', '#d9479b', '#7b4fc4', '#1f9e9a', '#f2d23c', '#e86f2d', '#5c6fd6'].map((color) => ({ tile: [1, 0.8], color, spread: 0.04, gap: 0.86 }))
export const BOOTH_CARPETS: Paint[] = ['#7a2f6b', '#2d6b4a', '#8a3a2c', '#3b4f8a', '#6b6b2d', '#2d5f6b', '#8a5a2c', '#5a2d6b'].map((color) => ({ ...CARPET, color, alt: color, share: 0 }))
/** the piñatas' and the papel picado's tissue colours */
export const TISSUE = ['#e2423b', '#f0a630', '#2f8fce', '#3fae72', '#d9479b', '#7b4fc4', '#f2d23c', '#e86f2d', '#1f9e9a'].map((color): Paint => ({ tile: [0.25, 0.2], color, spread: 0.05, gap: 0.82 }))
