// PROTOTYPE — Cintermex, variant L ("Mosaico"): the papers, in Horno 3 L's tile mosaic (the user's house style for every
// landmark), coloured from the photos. The cladding (the convention centre's and G/H's white-grey panels, the halls' dark
// patterned north face, the silver slats of the Sala A1 front) is laid on the kit's straight grid, as panels are; stone,
// concrete, the vault, the roofs and the ground in L's staggered rows. Big calm tiles on the large walls, small ones on
// the red space frame, the rusty ladles and the rubble stone; the glass is glossy mirror paper, its gaps the mullions.
// The Paint type is the kit's.
import type { Paint } from '../../../kit/paint'

const CALM = { spread: 0.04, gap: 0.86 }
/** square cladding panels (grid) */
const PANEL = { tile: [1.5, 1.5] as [number, number], spread: 0.03, gap: 0.84 }
/** a curtain wall's panes (mirror) */
const PANE = { tile: [1.5, 1.8] as [number, number], spread: 0.05, gap: 0.6 }

export const PAINT = {
  // the convention centre, G/H, the aisle, the gables: white-grey square panels, a darker cap
  panel: { ...PANEL, color: '#ebebe6', alt: '#e6e6e0', share: 0.2, spread: 0.015 },
  panelGrey: { ...PANEL, color: '#c9cbc8', alt: '#c3c5c2', share: 0.2, spread: 0.015 },
  cap: { ...CALM, tile: [1.6, 0.6], color: '#a9adae' },
  // the halls: the north face's dark patterned panels over a plain grey base, the silver east wall, the roof bays
  hallsNorth: { tile: [1.8, 4.5], color: '#5d6269', alt: '#70757c', share: 0.45, spread: 0.04, gap: 0.82 },
  hallsBase: { ...PANEL, tile: [3, 1.5], color: '#878c93', alt: '#7f848b', share: 0.3 },
  /** the halls' north face east of the Sala A block: plain grey metal */
  hallsMetal: { ...PANEL, tile: [3, 1.2], color: '#a4a8ad', alt: '#9ea2a7', share: 0.2, spread: 0.015 },
  hallsEast: { ...PANEL, tile: [2.4, 1.2], color: '#dcdedd', alt: '#d6d9d8', share: 0.2, spread: 0.015 },
  roofA: { ...CALM, tile: [3.2, 1.6], color: '#b4b8ba', alt: '#bdc0c1', share: 0.3 },
  roofB: { ...CALM, tile: [3.2, 1.6], color: '#c6c8c7', alt: '#cdcfcd', share: 0.3 },
  roofC: { ...CALM, tile: [3.2, 1.6], color: '#cdbfa8', alt: '#c4b69f', share: 0.3 },
  roofWhite: { ...CALM, tile: [3.2, 1.6], color: '#e7e6e0', alt: '#dedcd5', share: 0.3 },
  // the Sala A1 front: silver slats, a beige base
  silver: { tile: [0.6, 3], color: '#c3c7ca', alt: '#b4b8bc', share: 0.4, spread: 0.03, gap: 0.8 },
  beige: { ...CALM, tile: [1.6, 1], color: '#d7c7a8', alt: '#cdbd9e', share: 0.3 },
  // the Arcada: white and pale grey-blue stripes across the barrel, its apse white
  stripeWhite: { ...CALM, tile: [2.2, 1.2], color: '#f1f1ec', alt: '#e8e9e4', share: 0.3 },
  stripeBlue: { ...CALM, tile: [2.2, 1.2], color: '#c4cdd4', alt: '#bac4cc', share: 0.3 },
  white: { ...CALM, tile: [1.6, 1.2], color: '#f0efe9', alt: '#e7e5de', share: 0.3 },
  // the red space frame, frames, rails and fire stairs; the yellow slatted canopies and grille
  red: { tile: [0.6, 0.4], color: '#c9302a', alt: '#b52822', share: 0.35, spread: 0.05, gap: 0.86 },
  yellow: { tile: [0.35, 1.6], color: '#e8c236', alt: '#d6ae29', share: 0.35, spread: 0.04, gap: 0.72 },
  // the glass: black mirror (the A1 front), dark (the stair drum, the lobbies), blue in red grids, the park lobby's
  // pale green, the hotel's ribbon windows
  blackGlass: { ...PANE, color: '#1f262d', alt: '#2a333b', share: 0.4 },
  darkGlass: { ...PANE, color: '#27323c', alt: '#33414c', share: 0.35 },
  blueGlass: { ...PANE, color: '#35577f', alt: '#4a6d95', share: 0.4 },
  greenGlass: { ...PANE, tile: [1.8, 2.2], color: '#93b6aa', alt: '#a7c6bb', share: 0.35 },
  darkBand: { ...PANE, tile: [1.8, 1.2], color: '#2f3a3c', alt: '#3a4648', share: 0.35 },
  ribbon: { ...PANE, tile: [1.4, 1.4], color: '#b7d0cc', alt: '#9fbdb9', share: 0.35 },
  // the park side: dark granite, the soffits' grey space frame
  granite: { tile: [1.2, 0.9], color: '#34363b', alt: '#3f4146', share: 0.4, spread: 0.05, gap: 0.85 },
  soffit: { tile: [1.2, 1.2], color: '#8d9197', alt: '#7f8389', share: 0.3, spread: 0.04, gap: 0.5 },
  perforated: { tile: [0.4, 0.4], color: '#e9e8e2', spread: 0.02, gap: 0.55 },
  // concrete: the parking tower (its open levels dark), the hotel's pylon, the skybridge
  concrete: { ...CALM, tile: [2, 1], color: '#aaaba6', alt: '#a0a19c', share: 0.35 },
  openLevel: { tile: [2.4, 1.2], color: '#2b2d31', alt: '#34373b', share: 0.3, spread: 0.04, gap: 0.9 },
  plant: { ...CALM, tile: [1.2, 0.8], color: '#8a8e92', alt: '#7f8388', share: 0.3 },
  steel: { tile: [0.4, 0.6], color: '#3a3c41', spread: 0.04, gap: 0.9 },
  // the avenue's steel picket fence, its red gates: panels of pickets (the gaps are the see-through)
  picket: { tile: [0.2, 2.4], color: '#2c2e33', spread: 0.02, gap: 0.45 },
  picketRed: { tile: [0.2, 2.2], color: '#c0302a', spread: 0.02, gap: 0.45 },
  // the Holiday Inn: maroon spandrels, the yellow podium band, the teal wings and their terracotta roofs, rubble stone
  maroon: { tile: [1.6, 0.6], color: '#7c2b2c', alt: '#6c2627', share: 0.4, spread: 0.05, gap: 0.85 },
  hotelYellow: { tile: [1.6, 1], color: '#e3b93b', alt: '#d4aa30', share: 0.3, spread: 0.04, gap: 0.86 },
  teal: { ...PANEL, tile: [1.4, 1.1], color: '#3f9a98', alt: '#378b89', share: 0.35 },
  terracotta: { tile: [0.9, 0.5], color: '#b85a3c', alt: '#a44e34', share: 0.4, spread: 0.06, gap: 0.78 },
  stone: { tile: [0.7, 0.5], color: '#a88f78', alt: '#8e7663', share: 0.45, spread: 0.07, gap: 0.7 },
  // the ladles: riveted rust, the rims ochre, corten
  rust: { tile: [1.0, 0.7], color: '#8a5230', alt: '#6d3d22', share: 0.45, spread: 0.07, gap: 0.86 },
  ochre: { tile: [0.8, 0.5], color: '#c9a04a', alt: '#b78f3f', share: 0.35, spread: 0.05, gap: 0.8 },
  corten: { tile: [0.6, 0.4], color: '#8a4a2a', alt: '#763f24', share: 0.4, spread: 0.06, gap: 0.8 },
  // the flag
  flagGreen: { tile: [0.4, 0.4], color: '#1f7a43', spread: 0.02, gap: 0.95 },
  flagWhite: { tile: [0.4, 0.4], color: '#f3f1ea', spread: 0.02, gap: 0.95 },
  flagRed: { tile: [0.4, 0.4], color: '#c8302b', spread: 0.02, gap: 0.95 },
  // the ground: the plazas' pale slabs and their dark grid, the terraces, asphalt, soil in the planters, grass
  paving: { tile: [2.5, 2.5], color: '#d3cec3', alt: '#c8c2b6', share: 0.35, spread: 0.03, gap: 0.86 },
  band: { tile: [1, 1], color: '#6d7178', alt: '#62666d', share: 0.35, spread: 0.03, gap: 0.88 },
  kerb: { tile: [1.6, 0.8], color: '#aca598', alt: '#a39c8f', share: 0.3, spread: 0.04, gap: 0.8 },
  asphalt: { tile: [2.5, 5], color: '#5b5e64', alt: '#53565c', share: 0.35, spread: 0.04, gap: 0.82 },
  green: { tile: [1.3, 1.3], color: '#8cbc5a', alt: '#7aa94c', share: 0.45, spread: 0.05, gap: 0.85 },
} satisfies Record<string, Paint>

export type PaintKey = keyof typeof PAINT
