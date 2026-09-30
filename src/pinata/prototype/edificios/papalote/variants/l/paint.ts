// PROTOTYPE — the Papalote Museo del Niño, variant L ("Mosaico"): the papers, in Horno 3 L's tile mosaic (the house
// style: the user, 2026-09-29, "apply texture to all of them"), in Papalote's own colours (its photos: u06, u07, u09, the
// drone w01, w02, w03): the naves' red-orange brick in small courses with pale mortar, their dark windows and black
// doors, the monitors' dark glazing, the orange-terracotta roof sheets laid in long strips down the slope; the green
// roof's lawn and its concrete kerbs, the pale paths, the grey gravel; the skylights' white stone rims and frames over
// sky-grey mirror glass; the plaza's pale concrete squares, the Juegos round's pink-and-white paving, its blue ring and
// its red drum; the rills' dark water, the red rails. The Paint type is the kit's.
import type { Paint } from '../../../kit/paint'

const CALM = { spread: 0.04, gap: 0.88 }

export const PAINT = {
  // ── the naves ──
  /** the brick: small courses, two reds, pale mortar (a gap over 1 lightens), as Nave Lewis's annex */
  brick: { tile: [0.62, 0.26], color: '#a9533b', alt: '#914331', share: 0.45, spread: 0.08, gap: 1.18 },
  /** the pilasters' and the gables' upper brick, a shade darker, so the bays read */
  pier: { tile: [0.62, 0.26], color: '#96462f', alt: '#833c29', share: 0.45, spread: 0.08, gap: 1.16 },
  /** the round-arched black double doors (u06, u08) */
  door: { ...CALM, tile: [0.9, 1.2], color: '#1f1d1c', alt: '#282524', share: 0.3, gap: 0.8 },
  /** the windows: dark grey glass on a straight grid of panes, their gaps the mullions */
  window: { tile: [0.7, 0.55], color: '#3a4650', alt: '#34404a', share: 0.3, spread: 0.03, gap: 0.55 },
  /** the monitors' glazed sides (u07: a dark band under the monitor's roof) */
  clerestory: { tile: [1.1, 0.6], color: '#2e3a42', alt: '#34414a', share: 0.3, spread: 0.03, gap: 0.62 },
  /** the corrugated roof sheets, laid as long strips down the slope (tile x along the ridge, y down it) */
  roof: { tile: [0.9, 3.4], color: '#cf7a4a', alt: '#c06b3e', share: 0.42, spread: 0.06, gap: 0.8 },
  /** the sheets' undersides and edges */
  roofUnder: { tile: [2.4, 1.2], color: '#7c4a34', spread: 0.03, gap: 0.92 },
  // ── the green roof ──
  lawn: { tile: [0.5, 0.5], color: '#80b150', alt: '#73a447', share: 0.5, spread: 0.05, gap: 0.95 },
  /** the banks a touch yellower (the drone's drier slopes) */
  bank: { tile: [0.5, 0.5], color: '#8ab356', alt: '#7ca84c', share: 0.5, spread: 0.05, gap: 0.95 },
  /** the planted beds: dark green with orange flowers (w02, w03) */
  bed: { tile: [0.3, 0.3], color: '#5f8f3f', alt: '#c98a3a', share: 0.07, spread: 0.06, gap: 0.85 },
  /** the kerbs round the lawn and the beds */
  kerb: { tile: [1.2, 0.3], color: '#cfc9bd', alt: '#c6c0b3', share: 0.35, spread: 0.03, gap: 0.84 },
  /** the roof's paths and the ramp: pale concrete slabs */
  path: { tile: [1.2, 1.2], color: '#dcd6c8', alt: '#d2ccbd', share: 0.35, spread: 0.03, gap: 0.84 },
  /** the service yard's gravel */
  gravel: { tile: [0.3, 0.3], color: '#a19d94', alt: '#8f8b83', share: 0.5, spread: 0.06, gap: 0.9 },
  // ── the white concrete and the skylights ──
  /** the parapets, the fin, the vents, the ramp's walls: smooth white concrete panels (on the straight grid) */
  white: { ...CALM, tile: [2.4, 1.2], color: '#f1eee7', alt: '#e8e4db', share: 0.3, gap: 0.9 },
  /** the skylights' pale stone rims (w02, w03) */
  rimStone: { ...CALM, tile: [1.0, 0.8], color: '#e7e3da', alt: '#dcd7cc', share: 0.35, gap: 0.86 },
  /** the space frame's white members */
  frame: { tile: [1.2, 0.3], color: '#f4f2ec', spread: 0.02, gap: 0.96 },
  /** the skylights' glass: sky-grey mirror, almost no grid of its own (the frames carry the triangles) */
  skyGlass: { tile: [3.2, 3.2], color: '#9dbcc6', alt: '#93b3be', share: 0.4, spread: 0.03, gap: 0.96 },
  /** the steel railings */
  railing: { tile: [0.6, 0.4], color: '#b9bcbf', alt: '#aeb1b4', share: 0.3, spread: 0.03, gap: 0.9 },
  // ── the plazas ──
  /** the concrete squares (u08, u09) */
  paving: { tile: [2.2, 2.2], color: '#d8d2c5', alt: '#cdc6b8', share: 0.35, spread: 0.03, gap: 0.8 },
  /** the round planter's pale concrete */
  concrete: { ...CALM, tile: [0.9, 0.5], color: '#e6e2d9', alt: '#dcd8ce', share: 0.3 },
  /** the rills' dark water and their concrete lips */
  water: { tile: [0.6, 0.6], color: '#3d6b78', alt: '#35606c', share: 0.4, spread: 0.03, gap: 0.92 },
  /** the red rails and hoops */
  red: { tile: [0.5, 0.3], color: '#d8322a', alt: '#c62c25', share: 0.3, spread: 0.03, gap: 0.94 },
  // ── the Juegos round ──
  /** its radial pink-and-white paving (w01) */
  round: { tile: [2.0, 1.4], color: '#e8cfc6', alt: '#f2ece6', share: 0.5, spread: 0.03, gap: 0.86 },
  ring: { tile: [1.2, 0.8], color: '#5b8fc8', alt: '#4f82bb', share: 0.4, spread: 0.04, gap: 0.86 },
  drum: { tile: [0.9, 0.6], color: '#c8392f', alt: '#b8322a', share: 0.4, spread: 0.05, gap: 0.84 },
  drumTop: { tile: [1.4, 1.4], color: '#dab5aa', alt: '#d0aa9f', share: 0.4, spread: 0.03, gap: 0.88 },
} satisfies Record<string, Paint>

export type PaintKey = keyof typeof PAINT

/** the logo's lime (u06) */
export const LIME = '#c3dc2a'
