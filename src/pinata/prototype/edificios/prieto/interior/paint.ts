// PROTOTYPE — the interiors' papers, in Horno 3 L's tile mosaic (the house style), in the rooms' real colours
// (docs/reference/places/fundidora/prieto-interior.md): the auditorio's black dado under magenta walls, its timber
// gable on white arched trusses, its black stage (w05); the foyer's Déco cream and terrazzo; the school's beige walls
// with their terracotta base, its red columns and steps, the courtyard's pale translucent gable and its coloured
// banners (w06). The studios each in a tint of their own so they read from the doll's house view.
import type { Paint } from '../../kit/paint'

const CALM = { spread: 0.03, gap: 0.92 }

export const P = {
  // ── the auditorio ──
  /** the foyer's Déco cream render, its gold band, its dark terrazzo base */
  cream: { ...CALM, tile: [2.4, 1.6], color: '#efe4cc', alt: '#e8dcc2', share: 0.3, gap: 0.95 },
  gold: { tile: [0.5, 0.15], color: '#c9a24a', alt: '#b8913d', share: 0.4, spread: 0.04, gap: 0.8 },
  terrazzoDark: { tile: [0.6, 0.3], color: '#3b3a3e', alt: '#46444a', share: 0.4, spread: 0.04, gap: 0.82 },
  /** the foyer's floor: a terrazzo checker */
  terrazzo: { tile: [0.8, 0.8], color: '#e2d6bf', alt: '#b4523f', share: 0.22, spread: 0.03, gap: 0.86 },
  /** the hall: magenta over a black dado (w05) */
  magenta: { tile: [2.2, 1.5], color: '#a63472', alt: '#9b2d69', share: 0.35, spread: 0.03, gap: 0.94 },
  black: { tile: [1.6, 1.0], color: '#27272c', alt: '#303036', share: 0.35, spread: 0.04, gap: 0.9 },
  /** the hall's polished grey floor */
  concreteGrey: { tile: [2.0, 2.0], color: '#8f9296', alt: '#878b8f', share: 0.35, ...CALM },
  /** the stage's black boards, the backstage's dark grey ones */
  boards: { tile: [1.4, 0.22], color: '#1f1f23', alt: '#29292e', share: 0.4, spread: 0.04, gap: 0.8 },
  boardsGrey: { tile: [1.4, 0.22], color: '#4a4a50', alt: '#55555c', share: 0.4, spread: 0.04, gap: 0.82 },
  /** the hall's timber gable (w05), its white arched trusses */
  timber: { tile: [0.24, 2.6], color: '#9b6a42', alt: '#8c5e39', share: 0.45, spread: 0.05, gap: 0.78 },
  trussWhite: { tile: [0.4, 0.4], color: '#efece4', alt: '#e4e0d6', share: 0.3, spread: 0.02, gap: 0.9 },
  /** the aisle's and the back rooms' pale walls, the dressing room's */
  pale: { ...CALM, tile: [2.4, 1.6], color: '#ebe6dc', alt: '#e4ded2', share: 0.3, gap: 0.95 },
  /** the stage's curtain: deep red pleats */
  curtain: { tile: [0.4, 2.8], color: '#8c1f2c', alt: '#7a1925', share: 0.45, spread: 0.05, gap: 0.72 },
  /** the chairs: red seats on black frames; the balcony's benches */
  seatRed: { tile: [0.25, 0.25], color: '#b8323b', alt: '#a82c35', share: 0.4, spread: 0.04, gap: 0.86 },
  frame: { tile: [0.3, 0.3], color: '#2a2a2f', spread: 0.03, gap: 0.9 },
  bench: { tile: [0.9, 0.12], color: '#8a5a36', alt: '#7d5130', share: 0.4, spread: 0.04, gap: 0.8 },
  /** the grand piano's black lacquer, the keys */
  lacquer: { tile: [0.6, 0.6], color: '#141417', alt: '#1c1c20', share: 0.35, spread: 0.02, gap: 0.96 },
  keys: { tile: [0.05, 0.3], color: '#f5f2ea', alt: '#1a1a1d', share: 0.3, spread: 0.02, gap: 0.7 },
  /** warm wood: counters, cellos, tables, easels, the press's bed */
  wood: { tile: [0.7, 0.16], color: '#b07a45', alt: '#a06c3b', share: 0.4, spread: 0.05, gap: 0.82 },
  woodDark: { tile: [0.6, 0.15], color: '#6e4429', alt: '#5f3a23', share: 0.4, spread: 0.05, gap: 0.82 },
  /** steel: the press, the stands, the racks, the fans */
  steel: { tile: [0.4, 0.4], color: '#5c6166', alt: '#53585c', share: 0.35, spread: 0.04, gap: 0.88 },
  brass: { tile: [0.2, 0.2], color: '#c79b3c', alt: '#b48a31', share: 0.4, spread: 0.05, gap: 0.86 },
  /** a ceiling's white plaster */
  plaster: { ...CALM, tile: [1.8, 1.8], color: '#f2efe8', alt: '#ece8df', share: 0.3, gap: 0.94 },
  /** the lamps' glowing globes and panels */
  glow: { tile: [0.3, 0.3], color: '#fff3cf', spread: 0.01, gap: 0.98 },
  /** a crate's pale plywood */
  ply: { tile: [0.5, 0.18], color: '#c9a978', alt: '#bb9b6b', share: 0.4, spread: 0.05, gap: 0.8 },
  // ── the school ──
  /** the beige render (w06), its terracotta base and the red columns, the red steps */
  beige: { ...CALM, tile: [2.4, 1.6], color: '#e5d5bd', alt: '#ddcbb2', share: 0.3, gap: 0.95 },
  terracotta: { tile: [0.5, 0.6], color: '#c0614a', alt: '#b1573f', share: 0.4, spread: 0.04, gap: 0.86 },
  steps: { tile: [0.9, 0.3], color: '#b5503a', alt: '#a54834', share: 0.4, spread: 0.05, gap: 0.8 },
  /** the galleries' and rooms' polished pale concrete, the courtyard's grey paving */
  schoolFloor: { tile: [1.2, 1.2], color: '#cdc2b1', alt: '#c4b8a6', share: 0.35, ...CALM },
  paving: { tile: [1.0, 1.0], color: '#bdb6aa', alt: '#b1aa9e', share: 0.35, spread: 0.03, gap: 0.86 },
  /** the studios' own walls */
  danceWall: { ...CALM, tile: [2.4, 1.6], color: '#f1d9de', alt: '#ebd1d7', share: 0.3, gap: 0.95 },
  musicWall: { ...CALM, tile: [2.4, 1.6], color: '#d8e5ee', alt: '#cfdde7', share: 0.3, gap: 0.95 },
  artWall: { ...CALM, tile: [2.4, 1.6], color: '#f3e6c0', alt: '#ecdeb5', share: 0.3, gap: 0.95 },
  circusWall: { ...CALM, tile: [2.4, 1.6], color: '#dfe8d2', alt: '#d6e0c8', share: 0.3, gap: 0.95 },
  /** the dance floor's honey boards, the music room's rug, the art room's drop cloth, the circus mats */
  danceFloor: { tile: [1.6, 0.2], color: '#c99358', alt: '#bd874d', share: 0.4, spread: 0.04, gap: 0.84 },
  rug: { tile: [0.5, 0.5], color: '#2f6f9e', alt: '#e2a33a', share: 0.18, spread: 0.04, gap: 0.8 },
  dropCloth: { tile: [0.6, 0.6], color: '#e9e0cc', alt: '#d84a3c', share: 0.12, spread: 0.05, gap: 0.9 },
  mat: { tile: [1.0, 1.0], color: '#2f8fce', alt: '#2a80bb', share: 0.4, spread: 0.03, gap: 0.7 },
  carpetRed: { tile: [0.6, 0.6], color: '#a8232f', alt: '#9a1f2a', share: 0.4, spread: 0.03, gap: 0.92 },
  /** windows and the dance studio's mirrors (the mirror paper: panes on a straight grid) */
  window: { tile: [0.5, 0.6], color: '#9fb0b8', alt: '#8c9ea8', share: 0.35, spread: 0.04, gap: 0.45 },
  mirror: { tile: [1.2, 2.1], color: '#cfdbe0', alt: '#c3d0d6', share: 0.35, spread: 0.02, gap: 0.6 },
  /** the courtyard's translucent gable and its space-frame (w06) */
  roof: { tile: [1.2, 3.0], color: '#eef1ec', alt: '#e3e8e3', share: 0.35, spread: 0.02, gap: 0.82 },
  roofSteel: { tile: [0.4, 0.4], color: '#d3d8d8', alt: '#c7cdcd', share: 0.35, spread: 0.02, gap: 0.9 },
  /** plants: soil, leaves, palm trunks */
  soil: { tile: [0.4, 0.4], color: '#5e4633', alt: '#533d2c', share: 0.4, spread: 0.05, gap: 0.82 },
  leaf: { tile: [0.3, 0.3], color: '#3f8a3f', alt: '#57a24a', share: 0.45, spread: 0.06, gap: 0.8 },
  trunk: { tile: [0.2, 0.25], color: '#8a6a48', alt: '#7a5c3d', share: 0.4, spread: 0.05, gap: 0.78 },
  /** bright paper: the banners, the books, the costumes, the piñata (Viva Piñata's palette) */
  red: { tile: [0.3, 0.3], color: '#e2423b', spread: 0.04, gap: 0.92 },
  yellow: { tile: [0.3, 0.3], color: '#f2d23c', spread: 0.04, gap: 0.92 },
  blue: { tile: [0.3, 0.3], color: '#2f8fce', spread: 0.04, gap: 0.92 },
  green: { tile: [0.3, 0.3], color: '#7cc242', spread: 0.04, gap: 0.92 },
  pink: { tile: [0.3, 0.3], color: '#d9479b', spread: 0.04, gap: 0.92 },
  orange: { tile: [0.3, 0.3], color: '#f0a630', spread: 0.04, gap: 0.92 },
  purple: { tile: [0.3, 0.3], color: '#7b4fc4', spread: 0.04, gap: 0.92 },
  teal: { tile: [0.3, 0.3], color: '#1f9e9a', spread: 0.04, gap: 0.92 },
  white: { tile: [0.4, 0.4], color: '#f6f3ec', spread: 0.02, gap: 0.94 },
  clay: { tile: [0.15, 0.1], color: '#b86a43', alt: '#a65d39', share: 0.4, spread: 0.05, gap: 0.86 },
  /** the piñata's crepe fringe: bands in the five colours */
  crepe: { tile: [0.06, 0.12], color: '#e2423b', alt: '#f2d23c', share: 0.5, spread: 0.05, gap: 0.7 },
} satisfies Record<string, Paint>

export type PaperKey = keyof typeof P
/** the bright papers, for the banners, books, costumes and flags */
export const BRIGHT: Paint[] = [P.red, P.yellow, P.blue, P.green, P.pink, P.orange, P.purple, P.teal]
