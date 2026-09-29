// PROTOTYPE — Arena Monterrey, variant L ("Mosaico"): the papers, in Horno 3 L's tile mosaic (the user, 2026-09-29: "go
// with the one we selected for horno 3… texture"). Big calm tiles on the vault (a pale warm grey metal, its arches and
// ribs white), the mirror glass as glossy paper in three bands of blue (dark low, where it reflects the plaza and the
// trees; sky blue high; its gaps the mullions), the drums' white caps, the black pylon, and the ground: pale paving,
// the compass rose's terracotta star, red-brown bands, asphalt lots, green strips. The Paint type is the kit's.
import type { Paint } from '../../../kit/paint'

const CALM = { tile: [2.8, 1.4] as [number, number], spread: 0.04, gap: 0.88 }
/** the mirror glass's panels: square, the gaps the dark mullions */
const PANE = { tile: [1.6, 1.6] as [number, number], spread: 0.06, gap: 0.62 }

export const PAINT = {
  // the vault
  shell: { ...CALM, tile: [3.2, 1.6], color: '#d8dbd9', alt: '#cdd2d2', share: 0.35 },
  rib: { ...CALM, tile: [0.8, 2.2], color: '#eceeea', gap: 0.9 },
  fascia: { ...CALM, tile: [1.6, 1.1], color: '#f3f1ea', alt: '#ebe8df', share: 0.3, gap: 0.9 },
  // the mirror glass, low to high
  mirrorLow: { ...PANE, color: '#3f5968', alt: '#35505f', share: 0.4 },
  mirrorMid: { ...PANE, color: '#7fa4ba', alt: '#6c93aa', share: 0.35 },
  mirrorHigh: { ...PANE, color: '#b8d5e5', alt: '#d2e5ef', share: 0.4 },
  // the white pieces: the drums' caps, the Taquilla and its canopy
  white: { tile: [1.6, 1.2], color: '#eeeae0', alt: '#e4dfd4', share: 0.3, spread: 0.03, gap: 0.9 },
  post: { tile: [0.4, 0.6], color: '#2f3035', spread: 0.04, gap: 0.9 },
  // the pylon and the boards
  black: { tile: [1.3, 0.9], color: '#232428', alt: '#2c2e33', share: 0.35, spread: 0.05, gap: 0.8 },
  blue: { tile: [0.8, 0.6], color: '#2f5fb3', alt: '#2a56a3', share: 0.3, spread: 0.04, gap: 0.85 },
  // the ground
  paving: { tile: [2.5, 2.5], color: '#cfc8bb', alt: '#c4bdb0', share: 0.35, spread: 0.03, gap: 0.86 },
  kerb: { tile: [1.6, 0.8], color: '#aca598', alt: '#a39c8f', share: 0.3, spread: 0.04, gap: 0.8 },
  redPave: { tile: [1.2, 0.6], color: '#9c5443', alt: '#8a4a3b', share: 0.4, spread: 0.05, gap: 0.8 },
  asphalt: { tile: [2.5, 5], color: '#5b5e64', alt: '#53565c', share: 0.35, spread: 0.04, gap: 0.82 },
  green: { tile: [1.3, 1.3], color: '#8cbc5a', alt: '#7aa94c', share: 0.45, spread: 0.05, gap: 0.85 },
  // the compass rose: a cream disc, the star's rays in terracotta and charcoal, a chequered rim
  roseBase: { tile: [1.4, 1.4], color: '#e4ddcd', alt: '#dcd4c3', share: 0.3, spread: 0.03, gap: 0.9 },
  roseRay: { tile: [0.9, 0.9], color: '#b8683f', alt: '#a85c37', share: 0.35, spread: 0.04, gap: 0.88 },
  roseDark: { tile: [0.9, 0.9], color: '#3c3a3a', alt: '#46423f', share: 0.3, spread: 0.04, gap: 0.9 },
  roseGrey: { tile: [0.9, 0.9], color: '#8d8a85', alt: '#98948e', share: 0.3, spread: 0.04, gap: 0.9 },
  rimDark: { tile: [0.6, 0.6], color: '#2e2d2d', spread: 0.03, gap: 0.92 },
  rimLight: { tile: [0.6, 0.6], color: '#efe9dc', spread: 0.03, gap: 0.92 },
} satisfies Record<string, Paint>

export type PaintKey = keyof typeof PAINT

/** the mirror glass's bands: up to y (m), the paper */
export const MIRROR: [number, Paint][] = [
  [4.2, PAINT.mirrorLow],
  [11, PAINT.mirrorMid],
  [Infinity, PAINT.mirrorHigh],
]
