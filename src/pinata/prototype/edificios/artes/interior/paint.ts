// PROTOTYPE — the Centro de las Artes's interiors: the papers (the kit's Paint: a colour, a second colour a share of the
// tiles take, the tile's size in metres, a drift, the gap's darkness; a gap over 1 lightens). The naves' own brick and
// roof from the exterior's L (../variants/l/paint), and the rooms' colours inside: the lobby's pale concrete in terracotta
// bands, the Fototeca's white partitions and pale oak floor, the cinemas' charcoal acoustic walls (plum on the corridor's
// side), their burgundy carpet and red velvet seats (Sala 2 teal, Sala 3 mustard), the dulcería's candy pink and orange,
// the taquilla's teal, the Taller's paint-splashed concrete.
import type { Paint } from '../../kit/paint'
import { PAINT as L } from '../variants/l/paint'

const CALM = { spread: 0.04, gap: 0.88 }

export const PAINT = {
  // ── the naves' skins ──
  brick: L.brick,
  plinth: L.plinth,
  window: L.window,
  /** the roof's underside: the corrugated sheets seen from inside, warm and dim */
  roofUnder: { tile: [3.4, 0.92], color: '#9a6a52', alt: '#8c5f49', share: 0.42, spread: 0.05, gap: 0.82 },
  /** the trusses, the columns, the purlins: charcoal steel */
  steel: { tile: [0.5, 0.5], color: '#3d4247', alt: '#454a50', share: 0.35, spread: 0.04, gap: 0.86 },
  /** the clerestories from inside, daylight through them */
  daylight: { tile: [1.05, 0.72], color: '#dfe9ee', alt: '#d2e0e7', share: 0.3, spread: 0.03, gap: 0.55 },
  // ── the floors ──
  /** the lobby's and the galleries' pale concrete squares, in terracotta bands (the plaza's paving brought in) */
  concrete: { tile: [1.8, 1.8], color: '#d6d0c4', alt: '#cdc7ba', share: 0.35, spread: 0.03, gap: 0.9 },
  band: L.band,
  /** the Fototeca's and the planta alta's pale oak */
  oak: { tile: [1.6, 0.2], color: '#c79a64', alt: '#bb8f5a', share: 0.45, spread: 0.05, gap: 0.8 },
  /** the cinemas' carpet: burgundy, a darker pile */
  carpet: { tile: [0.5, 0.5], color: '#6e2232', alt: '#64202e', share: 0.4, spread: 0.04, gap: 0.94 },
  /** the Taller's concrete, paint-splashed (bright tiles among the grey) */
  splash: { tile: [0.35, 0.35], color: '#c9c4ba', alt: '#e2a33a', share: 0.05, spread: 0.05, gap: 0.86 },
  // ── the walls inside ──
  /** the galleries' partitions and the counters' white */
  gallery: { ...CALM, tile: [1.4, 0.9], color: '#f1ede4', alt: '#e9e4d9', share: 0.35 },
  /** the cinemas' acoustic panels inside */
  acoustic: { tile: [1.2, 1.2], color: '#2e2a33', alt: '#35303b', share: 0.4, spread: 0.04, gap: 0.8 },
  /** the Teatro's outside, in Nave II */
  indigo: { tile: [1.2, 0.6], color: '#2f3570', alt: '#2a2f65', share: 0.4, spread: 0.05, gap: 0.84 },
  /** their outside, on the corridors */
  plum: { tile: [1.2, 0.6], color: '#6d3550', alt: '#61304a', share: 0.4, spread: 0.05, gap: 0.84 },
  /** the cinemas' lids, seen from under */
  lid: { tile: [1.5, 1.5], color: '#24212a', alt: '#2a2630', share: 0.4, spread: 0.03, gap: 0.86 },
  // ── the stalls ──
  /** the taquilla's teal booth */
  teal: { ...CALM, tile: [0.6, 0.3], color: '#1f8f8a', alt: '#1a807b', share: 0.4 },
  /** the dulcería: candy pink and orange */
  candy: { ...CALM, tile: [0.4, 0.4], color: '#e2507f', alt: '#f08a3a', share: 0.5, gap: 0.8 },
  /** the counters' and benches' warm wood */
  wood: { tile: [1.2, 0.18], color: '#9b6a3c', alt: '#8c5f35', share: 0.45, spread: 0.05, gap: 0.78 },
  /** the seats: red velvet (Sala 1), teal (Sala 2), mustard (Sala 3) */
  velvet: { tile: [0.3, 0.3], color: '#b5283b', alt: '#a52334', share: 0.4, spread: 0.04, gap: 0.82 },
  velvet2: { tile: [0.3, 0.3], color: '#24707a', alt: '#1f646d', share: 0.4, spread: 0.04, gap: 0.82 },
  velvet3: { tile: [0.3, 0.3], color: '#d19a2a', alt: '#c28d24', share: 0.4, spread: 0.04, gap: 0.82 },
  /** the stage's black and the screen's frame */
  black: { ...CALM, tile: [0.8, 0.4], color: '#1b1b1f', alt: '#222227', share: 0.4 },
  /** the picture frames and the easels */
  frame: { tile: [0.3, 0.3], color: '#2b2522', alt: '#332c28', share: 0.4, spread: 0.03, gap: 0.86 },
  easel: { tile: [0.3, 0.12], color: '#b07b45', alt: '#a06e3c', share: 0.4, spread: 0.05, gap: 0.8 },
  /** the stair's and the railings' steel; the projector's grey */
  rail: { tile: [0.4, 0.3], color: '#2f3338', spread: 0.03, gap: 0.9 },
  projector: { tile: [0.3, 0.2], color: '#6c7178', alt: '#62676e', share: 0.4, spread: 0.04, gap: 0.82 },
  /** the planters' terracotta, their leaves */
  pot: { tile: [0.3, 0.2], color: '#c0643f', alt: '#b25a38', share: 0.4, spread: 0.05, gap: 0.82 },
  leaf: { tile: [0.25, 0.25], color: '#3f8f4a', alt: '#357c40', share: 0.45, spread: 0.06, gap: 0.8 },
  /** the chimney's white render */
  chimney: L.chimney,
  // ── the brights: the piñatas, the sculptures, the paints ──
  pink: { tile: [0.18, 0.1], color: '#ec4f9a', alt: '#d9438b', share: 0.4, spread: 0.05, gap: 0.72 },
  orange: { tile: [0.18, 0.1], color: '#f39a2a', alt: '#e88d22', share: 0.4, spread: 0.05, gap: 0.72 },
  yellow: { tile: [0.18, 0.1], color: '#f6d33c', alt: '#efc72f', share: 0.4, spread: 0.05, gap: 0.72 },
  green: { tile: [0.18, 0.1], color: '#3fb56a', alt: '#36a35e', share: 0.4, spread: 0.05, gap: 0.72 },
  blue: { tile: [0.18, 0.1], color: '#2f8fd8', alt: '#2a80c4', share: 0.4, spread: 0.05, gap: 0.72 },
  violet: { tile: [0.18, 0.1], color: '#8a55cc', alt: '#7b4abb', share: 0.4, spread: 0.05, gap: 0.72 },
  red: { tile: [0.18, 0.1], color: '#e2423b', alt: '#d13a34', share: 0.4, spread: 0.05, gap: 0.72 },
  grey: { tile: [0.18, 0.1], color: '#9da3a8', alt: '#8f959a', share: 0.4, spread: 0.05, gap: 0.72 },
  cream: { tile: [0.18, 0.1], color: '#f4ead2', alt: '#ece0c4', share: 0.4, spread: 0.05, gap: 0.72 },
  popcorn: { tile: [0.06, 0.06], color: '#f7e7a6', alt: '#f2d873', share: 0.5, spread: 0.06, gap: 0.7 },
  rope: { tile: [0.1, 0.1], color: '#c9b48a', spread: 0.03, gap: 0.9 },
  /** the lamps' glow (the glow sheet's emissive paper) */
  lamp: { tile: [0.3, 0.3], color: '#fff2c9', alt: '#ffe9b0', share: 0.4, spread: 0.02, gap: 0.8 },
} satisfies Record<string, Paint>

export type PaintKey = keyof typeof PAINT
/** the piñatas' and the sculptures' brights, in turn */
export const BRIGHTS: Paint[] = [PAINT.pink, PAINT.orange, PAINT.yellow, PAINT.green, PAINT.blue, PAINT.violet, PAINT.red]
