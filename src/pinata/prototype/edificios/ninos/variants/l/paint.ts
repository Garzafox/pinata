// PROTOTYPE — Niños CONARTE y Muscera, variant L ("Mosaico"): the papers, in Horno 3 L's tile mosaic (the house style:
// the user, 2026-10-10, "apply the texture to all of them"), in the two buildings' own colours (images/ninos w01; the
// shared images/papalote u05, u10 and images/artes w03, u13), and their neighbours' (the Centro de las Artes' and the
// Papalote's L papers, copied here, not imported: the same courses, the same terracotta, the same paving squares and
// bands, so the three read as one row of naves): Niños' pale grey brick in small courses with pale mortar, its
// pilasters a shade deeper, its plinth, the thin pale mouldings of its gables, its arched brown timber doors and dark
// arched windows; the terracotta corrugated sheets laid as long strips down the slope (the photos' orange, a touch
// lighter than the Centro's; the satellite's cream is the sun's glare, which bleaches the Centro's terracotta roofs as
// much); the clerestory's dark glass; the entrance's black glass and its yellow frame, the yellow louvres' slats; the
// annex's white render; the Muscera's cream stucco, its deeper base, its grooved cornice and coping, its windows' brown
// heads and sills, the dark portal, the shop's red awning, the grey membrane roof, the grey plant; the hedge; the
// paving's pale squares and their terracotta bands. The Paint type is the kit's.
import type { Paint } from '../../../kit/paint'

export type { Paint } from '../../../kit/paint'

const CALM = { spread: 0.04, gap: 0.88 }

export const PAINT = {
  // ── Niños CONARTE: the nave's brick (w01, u05, u10) ──
  /** the walls: small courses, two pale greys, pale mortar (a gap over 1 lightens) */
  brick: { tile: [0.6, 0.26], color: '#cdc6b8', alt: '#b8b0a2', share: 0.42, spread: 0.08, gap: 1.12 },
  /** the pilasters between the bays, a shade deeper, so the bays read */
  pier: { tile: [0.6, 0.26], color: '#bfb7a8', alt: '#aca393', share: 0.42, spread: 0.08, gap: 1.1 },
  /** the plinth course along the foot of every wall */
  plinth: { tile: [0.9, 0.3], color: '#a39b8d', alt: '#968e81', share: 0.4, spread: 0.05, gap: 1.08 },
  /** the gables' pediment mouldings (w01: paler than the brick, catching the light) */
  moulding: { ...CALM, tile: [1.2, 0.2], color: '#f1ede4', alt: '#e8e3d8', share: 0.3 },
  /** the fillet under each moulding, in its own shadow (w01's second, darker line) */
  mouldingShade: { ...CALM, tile: [1.2, 0.2], color: '#8f877a', alt: '#857d71', share: 0.3 },
  /** the arched windows: dark panes, their gaps the glazing bars */
  window: { tile: [0.5, 0.6], color: '#3c454b', alt: '#353d43', share: 0.35, spread: 0.03, gap: 0.62 },
  /** the arched timber doors (u05, u10): brown vertical planks */
  door: { tile: [0.22, 1.1], color: '#6f4a2f', alt: '#62412a', share: 0.45, spread: 0.05, gap: 0.78 },
  // ── the roofs ──
  /** the corrugated sheets, long strips down the slope, two terracottas (u05, u10, u13) */
  roof: { tile: [3.4, 0.92], color: '#d27e4c', alt: '#c47041', share: 0.42, spread: 0.06, gap: 0.8 },
  /** the annex's little roof, browner (the satellite's) */
  roofLow: { tile: [3.4, 0.92], color: '#b4643b', alt: '#a55a35', share: 0.42, spread: 0.06, gap: 0.8 },
  /** the sheets' undersides and edges under the eaves */
  roofUnder: { tile: [2.4, 1.2], color: '#6f4131', spread: 0.03, gap: 0.92 },
  // ── the glass (the kit's mirror paper: opaque, its panes on a straight grid) ──
  /** the clerestory monitor's glass (u10, u05: a dark band under its roof, over the main slopes) */
  clerestory: { tile: [1.05, 0.72], color: '#39444b', alt: '#323c43', share: 0.3, spread: 0.03, gap: 0.68 },
  /** the entrance box's black glass: one big tile, its mullions are geometry */
  entrance: { tile: [9, 9], color: '#1f262b', alt: '#252d33', share: 0.3, spread: 0.02, gap: 1 },
  /** the shop's display window under the awning */
  shop: { tile: [1.2, 1.3], color: '#4a5963', alt: '#43525b', share: 0.3, spread: 0.03, gap: 0.6 },
  // ── the yellow dress (w01, u05, u10) ──
  /** the entrance's frame and the louvres' frames: yellow steel */
  yellow: { tile: [1.2, 0.4], color: '#f1c21b', alt: '#e8b813', share: 0.3, spread: 0.03, gap: 0.9 },
  /** the louvres' slats: tiles 15 cm tall and 20 m long (no louvre spans a joint), their dark gaps the slats' shadows
   *  (on the straight grid; far off they fade to flat yellow, so no moiré) */
  slats: { tile: [20.0, 0.15], color: '#f3c51f', alt: '#eab915', share: 0.3, spread: 0.02, gap: 0.45 },
  /** the entrance's black mullions and door rails */
  mullion: { tile: [0.4, 0.3], color: '#1b1c1e', spread: 0.02, gap: 0.92 },
  /** the doors' steel pulls */
  pull: { tile: [0.3, 0.3], color: '#b9bcbf', spread: 0.02, gap: 0.94 },
  // ── the annex ──
  /** its white render (w03) */
  render: { tile: [2.2, 1.4], color: '#ece7dc', alt: '#e4dfd3', share: 0.3, spread: 0.03, gap: 0.92 },
  renderBase: { ...CALM, tile: [1.6, 0.6], color: '#d7d1c4', alt: '#cdc7ba', share: 0.35 },
  // ── the Muscera (u05) ──
  /** the cream stucco: big calm tiles, faint joints */
  stucco: { tile: [2.8, 1.8], color: '#efe5cc', alt: '#e9dec3', share: 0.3, spread: 0.03, gap: 0.95 },
  /** its base course, a deeper cream */
  stuccoBase: { ...CALM, tile: [1.6, 0.6], color: '#ddd0b2', alt: '#d4c7a8', share: 0.35, gap: 0.86 },
  /** the window reveals */
  reveal: { ...CALM, tile: [1.0, 1.0], color: '#ddd3bd', spread: 0.02, gap: 0.94 },
  /** the cornice band: long grooved courses */
  cornice: { tile: [2.4, 0.2], color: '#e7dcbe', alt: '#ddd1b1', share: 0.3, spread: 0.02, gap: 0.78 },
  /** the parapet's coping round the roof */
  coping: { ...CALM, tile: [1.2, 0.4], color: '#d9d0bb', alt: '#cfc6b1', share: 0.35 },
  /** the upper windows' brown heads and sills */
  surround: { tile: [0.5, 0.3], color: '#7b5235', alt: '#6e4a30', share: 0.35, spread: 0.04, gap: 0.85 },
  /** the windows: dark panes in dark muntins */
  mWindow: { tile: [0.55, 0.7], color: '#3e4950', alt: '#374148', share: 0.35, spread: 0.03, gap: 0.55 },
  /** the grey membrane of the flat roof (the satellite) */
  membrane: { tile: [2.4, 2.4], color: '#9d9d98', alt: '#94948f', share: 0.4, spread: 0.04, gap: 0.86 },
  /** the entrance portal's dark box */
  portal: { ...CALM, tile: [1.4, 0.6], color: '#2e2c30', alt: '#353337', share: 0.35 },
  /** the shop's red band and awning */
  awning: { tile: [0.6, 0.5], color: '#b9332c', alt: '#aa2e27', share: 0.35, spread: 0.04, gap: 0.86 },
  /** the air-handling units: pale grey panels, their tops a darker grille */
  unit: { ...CALM, tile: [0.8, 0.5], color: '#d3d5d6', alt: '#c7c9cb', share: 0.35, gap: 0.8 },
  grille: { tile: [0.3, 0.3], color: '#8d9193', alt: '#83878a', share: 0.4, spread: 0.03, gap: 0.6 },
  // ── the grounds ──
  /** the hedge: small leafy tiles */
  hedge: { tile: [0.3, 0.3], color: '#5d8a43', alt: '#4d7838', share: 0.5, spread: 0.08, gap: 0.85 },
  /** the pale concrete squares (the Centro's paper) */
  paving: { tile: [2.4, 2.4], color: '#d9d3c7', alt: '#d0cabd', share: 0.35, spread: 0.03, gap: 0.9 },
  /** their terracotta bands (the Centro's) */
  band: { tile: [0.6, 0.3], color: '#c56b49', alt: '#b65f40', share: 0.4, spread: 0.05, gap: 0.85 },
} satisfies Record<string, Paint>

export type PaintKey = keyof typeof PAINT

/** the prints' inks: NIÑOS CONARTE's dark letters and its five coloured shapes (w01: a red ring, two orange dots, an
 *  orange arc, a pink bowl, a green wave); the Muscera's pink letters with their yellow edge (u05, u10) */
export const INK = {
  ninos: '#38383a',
  ring: '#d93a30',
  dots: '#f0902c',
  arc: '#ef7a22',
  bowl: '#cf63a6',
  wave: '#2f8a57',
  muscera: '#d8277f',
  musceraEdge: '#f4c21d',
} as const
