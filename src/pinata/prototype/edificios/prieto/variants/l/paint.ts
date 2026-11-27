// PROTOTYPE — Carlos y Adolfo Prieto, variant L ("Mosaico"): the papers, in Horno 3 L's tile mosaic (the house style: the
// user, 2026-09-29, "apply texture to all of them"), in the two buildings' own colours (images/prieto w01–w06, the
// satellite): the school's white render over its cream lower band and plinth, its steel windows (pale panes in dark
// muntins), the fretwork portal, the red steps, the red flat roofs and the courtyard's pale corrugated sheet on its open
// trusses; the auditorio's white Art Déco render, its horizontal Déco grooves, the pylons' relief panels, its pale
// sheet roof; the Explanada's pale concrete squares framed by terracotta bands (the park's convention), the garden's
// sett walks, the basins' pale rims, the bronze of the Obreros del Acero on its stone pedestal. The Paint type is the
// kit's.
import type { Paint } from '../../../kit/paint'

const CALM = { spread: 0.04, gap: 0.88 }

export const PAINT = {
  // ── the school (w01, w02, w03) ──
  /** the white render: big calm tiles, faint joints */
  render: { tile: [3.0, 2.0], color: '#f1ece0', alt: '#ebe5d8', share: 0.3, spread: 0.03, gap: 0.96 },
  /** the cream lower band up to the ground floor's sills */
  cream: { tile: [3.0, 1.0], color: '#e6d6a6', alt: '#ded0a0', share: 0.35, spread: 0.03, gap: 0.92 },
  /** the plinth, a shade deeper */
  plinth: { ...CALM, tile: [1.6, 0.55], color: '#d6c28e', alt: '#cbb683', share: 0.35, gap: 0.82 },
  /** the window reveals and the sills, a little shaded */
  reveal: { ...CALM, tile: [1.0, 1.0], color: '#dcd6c8', spread: 0.02, gap: 0.94 },
  /** the steel windows: pale panes in dark muntins (the gaps), on the mirror's straight grid */
  window: { tile: [0.4, 0.46], color: '#9fb0b8', alt: '#8c9ea8', share: 0.35, spread: 0.04, gap: 0.42 },
  /** the doors: dark wood and small panes */
  doors: { tile: [0.46, 0.62], color: '#3a3631', alt: '#433e37', share: 0.35, spread: 0.04, gap: 0.6 },
  /** the portal's Greek-key frame: small tiles, strong gaps */
  fret: { tile: [0.24, 0.24], color: '#f8f5ee', alt: '#ebe5d6', share: 0.4, spread: 0.02, gap: 0.78 },
  /** the red steps and landing (w01) */
  steps: { tile: [0.9, 0.35], color: '#a8523b', alt: '#974a35', share: 0.4, spread: 0.05, gap: 0.8 },
  /** the ramp's grey concrete */
  ramp: { ...CALM, tile: [1.2, 1.2], color: '#bdb8ae', alt: '#b3aea4', share: 0.35, gap: 0.86 },
  /** the red flat roofs: the membrane in big calm squares (the satellite) */
  roofRed: { tile: [2.6, 2.6], color: '#b3553c', alt: '#a64d36', share: 0.4, spread: 0.05, gap: 0.86 },
  /** the courtyard's pale corrugated sheet: long sheets down the slope, narrow along the ridge */
  sheet: { tile: [0.9, 3.2], color: '#d7dbd9', alt: '#ccd1cf', share: 0.35, spread: 0.03, gap: 0.8 },
  /** its open gable ends: the dark courtyard behind, and the pale steel truss in front of it */
  shadow: { tile: [1.2, 1.2], color: '#3c4143', spread: 0.02, gap: 0.95 },
  truss: { tile: [0.5, 0.4], color: '#cfd3d2', alt: '#c3c8c8', share: 0.35, spread: 0.03, gap: 0.85 },
  /** the rooftop plant */
  plant: { tile: [0.7, 0.5], color: '#9da2a4', alt: '#90959a', share: 0.35, spread: 0.04, gap: 0.8 },
  // ── the auditorio (w04, w05) ──
  /** its white Art Déco render, a touch cooler than the school's */
  deco: { tile: [2.8, 1.8], color: '#f3f1ea', alt: '#ece9e0', share: 0.3, spread: 0.03, gap: 0.96 },
  /** the Déco grooves: long narrow courses (the lintel's face, the pylons' crowns) */
  grooves: { tile: [3.0, 0.32], color: '#eeebe2', alt: '#e3dfd4', share: 0.3, spread: 0.02, gap: 0.72 },
  /** the pylons' relief panels: fine carved grain in two creams */
  relief: { tile: [0.2, 0.2], color: '#e9e3d3', alt: '#d6ceba', share: 0.5, spread: 0.05, gap: 0.8 },
  /** the grey base course */
  base: { ...CALM, tile: [1.6, 0.6], color: '#c9c6bd', alt: '#bfbcb3', share: 0.35, gap: 0.84 },
  /** the porch's shaded back wall and ceiling */
  porch: { ...CALM, tile: [1.6, 1.2], color: '#dcd8cc', spread: 0.02, gap: 0.92 },
  /** the hall's pale sheet roof (the satellite's white box) */
  hallRoof: { tile: [0.9, 3.0], color: '#e4e6e1', alt: '#d9dcd7', share: 0.35, spread: 0.03, gap: 0.8 },
  /** the auditorio's windows: taller steel panes */
  audWindow: { tile: [0.45, 0.6], color: '#94a6ae', alt: '#83969f', share: 0.35, spread: 0.04, gap: 0.42 },
  // ── the grounds ──
  /** the Explanada's pale concrete squares (their joints faint; the bands frame them) */
  paving: { tile: [2.0, 2.0], color: '#dcd6ca', alt: '#d3cdc0', share: 0.35, spread: 0.03, gap: 0.9 },
  /** the terracotta bands framing them (the park's convention) */
  band: { tile: [0.5, 0.25], color: '#b5603f', alt: '#a55538', share: 0.4, spread: 0.05, gap: 0.8 },
  /** the garden's sett walks */
  sett: { tile: [0.5, 0.3], color: '#d4c9b1', alt: '#c9bda4', share: 0.4, spread: 0.05, gap: 0.8 },
  /** the basins' pale rims */
  rim: { tile: [0.9, 0.45], color: '#d9d3c6', alt: '#cec8ba', share: 0.35, spread: 0.03, gap: 0.82 },
  /** the pedestal's stone and the sculpture's bronze */
  stone: { tile: [0.5, 0.35], color: '#d2cabb', alt: '#c6bead', share: 0.4, spread: 0.04, gap: 0.82 },
  bronze: { tile: [0.3, 0.25], color: '#6f5138', alt: '#5e432e', share: 0.45, spread: 0.08, gap: 0.8 },
} satisfies Record<string, Paint>

export type PaintKey = keyof typeof PAINT

/** the printed letters: the school's dark relief lettering (w01) */
export const INK = { school: '#4b4944' } as const

/** the basins' paper water: Monterrey's blue-tiled fountains */
export const WATER_COLORS = { edge: '#93c6cf', body: '#3f7f92', deep: '#2b6073', crest: '#d6eef0', foam: '#eef2ea' } as const
