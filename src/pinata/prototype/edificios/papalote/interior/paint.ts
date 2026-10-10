// PROTOTYPE — Papalote's interior: its papers, in Horno 3 L's tile mosaic (the house style), in the building's L palette
// (../variants/l/paint.ts: the naves' brick, the white concrete, the steel) and the real museum's colours: each zone
// coded in its own bright colour on its floor and its boards (Papalote's zones: SOY red, COMUNICO purple, PERTENEZCO
// green, COMPRENDO orange, EXPRESO magenta, PEQUEÑOS sky blue; the logo's lime on the white rails and fascias), the
// restored brick inside the naves, pale wood in the vestíbulo and the lobby, the Megapantalla's navy carpet, panels and
// blue seats. The Paint type is the kit's.
import type { Paint } from '../../kit/paint'
import { PAINT as L } from '../variants/l/paint'

const CALM = { spread: 0.04, gap: 0.88 }
/** a bright plastic or painted-board paper: big calm tiles */
const plastic = (color: string, alt?: string): Paint => ({ tile: [0.6, 0.45], color, alt: alt ?? color, share: 0.3, spread: 0.04, gap: 0.9 })
/** a zone's rubber floor: squares in two tones */
const rubber = (color: string, alt: string): Paint => ({ tile: [0.6, 0.6], color, alt, share: 0.35, spread: 0.03, gap: 0.86 })

export const ZONE = {
  soy: '#e8473a',
  comunico: '#7b4fc4',
  pertenezco: '#4fb04a',
  comprendo: '#f08a24',
  expreso: '#d9479b',
  pequenos: '#2fa9dd',
  lime: '#b9d531',
  yellow: '#f6c42a',
} as const

export const PAINT = {
  // ── the naves ──
  /** the restored brick inside, as the exterior's */
  brick: L.brick,
  pier: L.pier,
  /** the windows' glass, bright with the day outside */
  window: { tile: [0.7, 0.55], color: '#cfe6ef', alt: '#bcdbe8', share: 0.3, spread: 0.03, gap: 0.6 },
  /** the white paint: the mezzanine's underside, the columns, the ceiling */
  white: L.white,
  ceiling: { ...CALM, tile: [1.2, 1.2], color: '#f3f0e9', alt: '#ebe7de', share: 0.3, gap: 0.92 },
  /** the monitor's skylight strip over the museum, white light */
  skylight: { tile: [1.1, 0.6], color: '#e9f6fb', alt: '#dcf0f7', share: 0.4, spread: 0.02, gap: 0.7 },
  steel: L.railing,
  /** the rails: white with the logo's lime */
  rail: { ...CALM, tile: [0.6, 0.3], color: '#f6f4ee', alt: '#eef0e2', share: 0.2 },
  lime: plastic(ZONE.lime, '#c6df45'),
  // ── the floors ──
  /** the vestíbulo's and the lobby's pale wood planks */
  wood: { tile: [1.4, 0.22], color: '#d4a56d', alt: '#c8975e', share: 0.45, spread: 0.06, gap: 0.86 },
  soyFloor: rubber('#ef6a5a', '#f2806f'),
  comunicoFloor: rubber('#8c69cf', '#9b7ad6'),
  pertenezcoFloor: rubber('#74c262', '#86cc72'),
  comprendoFloor: rubber('#f3a14a', '#f5b264'),
  expresoFloor: rubber('#e46aa9', '#ea82b8'),
  pequenosFloor: rubber('#5cbde6', '#78caec'),
  labFloor: rubber('#f6d14a', '#f8dc6b'),
  /** the museum's white terrazzo floors (u15), its white concrete walls */
  terrazzo: { tile: [1.2, 1.2], color: '#f1efea', alt: '#e8e5de', share: 0.35, spread: 0.03, gap: 0.9 },
  wallWhite: { ...CALM, tile: [2.4, 1.2], color: '#f4f2ec', alt: '#ebe8e0', share: 0.3, gap: 0.92 },
  /** the cut's earth, the green roof's lawn, the balconies' glass */
  soil: { tile: [0.6, 0.4], color: '#6b4a32', alt: '#5d4029', share: 0.4, spread: 0.06, gap: 0.9 },
  lawn: L.lawn,
  /** the dinosaur court's wood deck (u15), the fossil pits' sand */
  deck: { tile: [1.6, 0.18], color: '#b9773f', alt: '#a8692f', share: 0.45, spread: 0.06, gap: 0.82 },
  sand: { tile: [0.4, 0.4], color: '#efe3c4', alt: '#e6d6b1', share: 0.5, spread: 0.04, gap: 0.95 },
  balustrade: { tile: [1.2, 1.0], color: '#cfe6ee', alt: '#c3dde7', share: 0.3, spread: 0.02, gap: 0.8 },
  /** the plaza walk's concrete squares, as the exterior's */
  paving: L.paving,
  // ── the zones' boards ──
  soy: plastic(ZONE.soy, '#ee5f52'),
  comunico: plastic(ZONE.comunico, '#8a60cf'),
  pertenezco: plastic(ZONE.pertenezco, '#5fbd59'),
  comprendo: plastic(ZONE.comprendo, '#f39a3e'),
  expreso: plastic(ZONE.expreso, '#e05ea8'),
  pequenos: plastic(ZONE.pequenos, '#45b5e3'),
  yellow: plastic(ZONE.yellow, '#f8cf48'),
  red: plastic('#e2423b', '#e85750'),
  blue: plastic('#2f6fce', '#3c7fd8'),
  cream: plastic('#f7eedc', '#f2e6cf'),
  black: plastic('#26232a', '#2e2a33'),
  /** natural wood: the tables, the shelves, the gears' board */
  plywood: { tile: [0.9, 0.3], color: '#d8b07a', alt: '#cfa46c', share: 0.4, spread: 0.05, gap: 0.9 },
  /** the water in the table and the tubs */
  water: { tile: [0.5, 0.5], color: '#43b3e0', alt: '#5cc2e8', share: 0.4, spread: 0.03, gap: 0.94 },
  /** soap: the bubble tub's suds */
  suds: { tile: [0.3, 0.3], color: '#e6f4fa', alt: '#d2ecf6', share: 0.5, spread: 0.03, gap: 0.92 },
  /** the slide's chute */
  chute: plastic('#f6c42a', '#f4b81c'),
  // ── the Megapantalla ──
  carpet: { tile: [0.5, 0.5], color: '#2b3163', alt: '#323a72', share: 0.4, spread: 0.04, gap: 0.9 },
  panel: { ...CALM, tile: [1.2, 1.2], color: '#262a4d', alt: '#2c3058', share: 0.35, gap: 0.86 },
  seat: { tile: [0.5, 0.4], color: '#2f62c8', alt: '#2a58b6', share: 0.3, spread: 0.04, gap: 0.9 },
  seatBack: { tile: [0.5, 0.4], color: '#244f9f', alt: '#22498f', share: 0.3, spread: 0.04, gap: 0.9 },
  /** the step lights along the risers */
  stepLight: plastic('#f6d14a'),
  frame: plastic('#121216'),
  /** the pliosaur's hide and its belly */
  hide: { tile: [0.5, 0.35], color: '#5d7f8c', alt: '#53747f', share: 0.45, spread: 0.06, gap: 0.86 },
  belly: { tile: [0.5, 0.35], color: '#d9d2bd', alt: '#cfc7b0', share: 0.4, spread: 0.04, gap: 0.9 },
} satisfies Record<string, Paint>

export type PaintKey = keyof typeof PAINT
