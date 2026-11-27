// PROTOTYPE — the Pista de Hielo, variant L ("Mosaico"): the papers. Horno 3 L's tile-mosaic paper (the kit's Paint: a
// colour, a second colour a share of the tiles take, the tile's size in metres, a small mostly-darker drift, the gap's
// darkness; a gap over 1 lightens: pale joints) in the old Edificio Motores' own colours (images/pista w01, w03, w04):
// the hall's cream concrete-block panels, big and calm (one tile a panel, half a bay wide and a third of a girt's
// height, on the straight grid squared to the frame, their joints a touch paler), the darker plinth, the rust-red frame,
// girts and parapets, the frieze's salmon-red infill behind its darker V-bracing; the pale roof and the coping; the
// entrance range's small cream blocks with their red trim, its dark mirror windows and doors in dark frames, the
// blue-and-white striped awnings; the grey duct and roof plant; the white boards; and the old motor in corroded brown
// iron, darker and browner than the building's red, so the machinery reads apart from the frame; the pale paving.
import type { Paint } from '../../../kit/paint'

export type { Paint } from '../../../kit/paint'

/** the hall's frame: 14 bays of 4.029 m along the long sides, 7 of 4.171 m across the ends (../../blueprint); the panels'
 *  tiles are half a bay wide and half of 3.8 m (the girts every 3.8 m) tall, so on the straight grid (laid from the
 *  frame's origin, the hall's centroid) every panel joint falls on a column or a bay's middle, and on the girts; two
 *  rows of panels between girts keep the wall calm from afar */
const BAY_U = 56.4 / 14
const BAY_V = 29.2 / 7
const PANEL_H = 3.8 / 2

const CALM = { spread: 0.03, gap: 0.9 }

export const PAINT = {
  // ── the hall (w01, w03, w04) ──
  /** the cream block panels on the long sides: calm, faint pale joints */
  panels: { tile: [BAY_U / 2, PANEL_H], color: '#e9d8b5', alt: '#e6d4b0', share: 0.2, spread: 0.02, gap: 1.07 },
  /** the same on the ends (their bays a little wider) */
  panelsEnd: { tile: [BAY_V / 2, PANEL_H], color: '#e9d8b5', alt: '#e6d4b0', share: 0.2, spread: 0.02, gap: 1.07 },
  /** the plinth course along the walls' foot, a shade deeper */
  plinth: { ...CALM, tile: [BAY_U / 2, 0.5], color: '#d3c09a', alt: '#cbb791', share: 0.35 },
  /** the rust-red steel: the columns, the girts, the frieze's members, the parapets */
  frame: { tile: [0.8, 2.4], color: '#a6452f', alt: '#9a3f2b', share: 0.4, spread: 0.05, gap: 0.94 },
  /** the red bands (the girts, the penthouses' and the range's tops): long tiles with no joints, so no dashes far off */
  band: { tile: [2.0, 1.0], color: '#a6452f', alt: '#9d402c', share: 0.4, spread: 0.04, gap: 1 },
  /** the frieze's infill behind its V-bracing: a salmon red, one tile a bay (no joints, just a little drift) */
  frieze: { tile: [BAY_U, 2.25], color: '#c0603f', alt: '#b9593a', share: 0.4, spread: 0.03, gap: 1 },
  friezeEnd: { tile: [BAY_V, 2.25], color: '#c0603f', alt: '#b9593a', share: 0.4, spread: 0.03, gap: 1 },
  /** the parapets' pale coping and the flat roof's pale membrane in big calm squares (the satellite) */
  coping: { ...CALM, tile: [1.2, 1.2], color: '#d2cfc6', alt: '#cbc8bf', share: 0.35 },
  roof: { tile: [4.0, 4.0], color: '#d5d6d1', alt: '#d1d2cc', share: 0.3, spread: 0.02, gap: 0.93 },
  /** the penthouses' and the range's roofs, whiter (the satellite) */
  pentRoof: { tile: [2.0, 2.0], color: '#e6e4dd', alt: '#e1dfd8', share: 0.3, spread: 0.02, gap: 0.92 },
  /** the penthouses' cream panels (w03, w04) */
  pent: { tile: [2.2, 1.55], color: '#ead9b7', alt: '#e6d4b0', share: 0.2, spread: 0.02, gap: 1.07 },
  /** the east penthouse's opening: dark louvres */
  louvre: { tile: [0.7, 0.16], color: '#5c605f', alt: '#535756', share: 0.3, spread: 0.03, gap: 0.62 },
  /** the roof's grey duct and its plant (w03) */
  steel: { tile: [0.6, 0.5], color: '#a5aaac', alt: '#999ea1', share: 0.35, spread: 0.04, gap: 0.86 },
  // ── the entrance range (w01) ──
  /** its small cream concrete blocks in courses */
  block: { tile: [0.8, 0.4], color: '#ebdab7', alt: '#e2cfaa', share: 0.35, spread: 0.04, gap: 1.06 },
  /** the red trim round its top and the windows' reveals */
  trim: { tile: [1.6, 1.0], color: '#a6452f', alt: '#9a3f2b', share: 0.4, spread: 0.04, gap: 0.95 },
  /** the windows and the glass doors: dark mirror panes (nothing modelled behind them), one tile a leaf */
  window: { tile: [3.0, 3.0], color: '#56666f', alt: '#4e5d66', share: 0.3, spread: 0.02, gap: 1 },
  /** their dark aluminium frames and mullions */
  mullion: { ...CALM, tile: [0.5, 0.5], color: '#33393c', alt: '#2c3235', share: 0.3 },
  /** the plain doors (the range's, the sheds') */
  door: { ...CALM, tile: [1.0, 2.2], color: '#d8d4c9', alt: '#cfcbc0', share: 0.3 },
  shedDoor: { ...CALM, tile: [1.0, 0.3], color: '#8d918f', alt: '#848886', share: 0.3, gap: 0.8 },
  /** the awnings' stripes: a strong blue and a warm white (fabric: no joints) */
  awningBlue: { tile: [0.4, 1.2], color: '#2f62a9', spread: 0.02, gap: 1 },
  awningWhite: { tile: [0.4, 1.2], color: '#f3f1ea', spread: 0.02, gap: 1 },
  /** the boards' faces round the prints: white, and the east face's blue (w04) */
  board: { ...CALM, tile: [1.0, 0.5], color: '#f4f2eb', alt: '#ece9e1', share: 0.3 },
  boardBlue: { ...CALM, tile: [1.0, 0.5], color: '#4a84c4', alt: '#447dbb', share: 0.3 },
  // ── the grounds ──
  /** the paving's pale concrete squares */
  paving: { tile: [1.5, 1.5], color: '#d7d0c2', alt: '#cec7b9', share: 0.35, spread: 0.03, gap: 0.9 },
  /** the motor's concrete plinth */
  concrete: { ...CALM, tile: [0.8, 0.45], color: '#bab3a5', alt: '#b0a99b', share: 0.35, gap: 0.84 },
  /** the old motor (w01): corroded iron, brown, small rough plates */
  motor: { tile: [0.32, 0.28], color: '#7e4b2a', alt: '#683c21', share: 0.45, spread: 0.1, gap: 0.8 },
  /** its flywheel, cylinders and pipe: darker iron */
  iron: { tile: [0.3, 0.3], color: '#5d3c27', alt: '#4f3220', share: 0.4, spread: 0.08, gap: 0.82 },
} satisfies Record<string, Paint>

export type PaintKey = keyof typeof PAINT

/** the prints' colours: the rink's navy lettering on the white boards; white on the east face's blue board; the
 *  TAQUILLA plate's white letters on dark */
export const INK = { navy: '#1c3a6e', white: '#f6f4ee', plate: '#2a2f36' } as const
