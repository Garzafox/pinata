// PROTOTYPE — Arena Monterrey's interior papers, in Horno 3 L's tile mosaic (the Arena's L palette, ../variants/l/paint.ts,
// for the shell's own colours: the pale vault, its white ribs, the blue boards) and the real interior's: the zones'
// seat colours off the seating chart (Preferente blue, Luneta red, Balcón green, Platino yellow), the bare concrete of
// the bowl, the dark event floor, the suites' warm rooms, the stands' bright awnings. Seat papers are tiled one tile a
// seat (0.5 m), their dark gaps the seats' edges.
import type { Paint } from '../../kit/paint'

const SEAT = { tile: [0.5, 0.42] as [number, number], spread: 0.07, gap: 0.5 }
const CALM = { tile: [2.8, 1.4] as [number, number], spread: 0.04, gap: 0.88 }

export const PAINT = {
  // the bowl
  seatBlue: { ...SEAT, color: '#2b54b0', alt: '#1f4089', share: 0.5 },
  seatRed: { ...SEAT, color: '#d23a30', alt: '#a92a23', share: 0.5 },
  seatGreen: { ...SEAT, color: '#2f8f55', alt: '#236f41', share: 0.5 },
  seatYellow: { ...SEAT, color: '#f2c230', alt: '#d49f1c', share: 0.5 },
  tread: { tile: [1.6, 0.8], color: '#b9b2a6', alt: '#b1aa9e', share: 0.35, spread: 0.03, gap: 0.86 },
  riser: { tile: [1.6, 0.35], color: '#958f85', alt: '#8d877d', share: 0.3, spread: 0.03, gap: 0.86 },
  aisle: { tile: [1.1, 0.4], color: '#ddd5c4', alt: '#d3cab8', share: 0.3, spread: 0.03, gap: 0.8 },
  ring: { tile: [1.2, 1.2], color: '#2c4378', alt: '#283d6d', share: 0.4, spread: 0.04, gap: 0.86 },
  parapet: { tile: [1.6, 1.1], color: '#f3f1ea', alt: '#ebe8df', share: 0.3, spread: 0.03, gap: 0.9 },
  wallCream: { ...CALM, tile: [2.4, 1.2], color: '#ece6d8', alt: '#e4ddcd', share: 0.3 },
  wallBand: { tile: [1.2, 0.6], color: '#2f5fb3', alt: '#2a56a3', share: 0.3, spread: 0.04, gap: 0.85 },
  cheek: { tile: [1.2, 0.8], color: '#e9e4d8', alt: '#dfd9cb', share: 0.3, spread: 0.03, gap: 0.88 },
  dasher: { tile: [1, 0.42], color: '#1c1d22', spread: 0.03, gap: 0.9 },
  // the suites behind their glass
  suiteBack: { tile: [0.6, 1.2], color: '#a8693f', alt: '#9c6038', share: 0.4, spread: 0.05, gap: 0.8 },
  suiteCeil: { tile: [1.2, 1.2], color: '#f3ead8', spread: 0.03, gap: 0.92 },
  suiteFloor: { tile: [0.8, 0.8], color: '#8d2a33', alt: '#7e252d', share: 0.4, spread: 0.04, gap: 0.85 },
  suiteGlass: { tile: [1.3, 2.6], color: '#9fc3d6', alt: '#8fb6cb', share: 0.3, spread: 0.04, gap: 0.7 },
  mullion: { tile: [0.4, 0.6], color: '#2f3035', spread: 0.04, gap: 0.9 },
  // the floors
  piso: { tile: [1.2, 1.2], color: '#d6cfc1', alt: '#cbc4b6', share: 0.35, spread: 0.03, gap: 0.86 },
  cancha: { tile: [2, 2], color: '#2b313c', alt: '#262b35', share: 0.4, spread: 0.04, gap: 0.82 },
  // the floor's things
  dais: { tile: [1, 0.35], color: '#7b4fc4', alt: '#6c43b0', share: 0.35, spread: 0.04, gap: 0.82 },
  daisTop: { tile: [1.2, 1.2], color: '#3a2a5e', alt: '#33254f', share: 0.35, spread: 0.04, gap: 0.8 },
  table: { tile: [0.8, 0.4], color: '#6b3f22', alt: '#5e371d', share: 0.4, spread: 0.05, gap: 0.82 },
  black: { tile: [1.3, 0.9], color: '#232428', alt: '#2c2e33', share: 0.35, spread: 0.05, gap: 0.8 },
  steel: { tile: [0.6, 0.6], color: '#3a3c42', spread: 0.04, gap: 0.85 },
  white: { tile: [1.6, 1.2], color: '#eeeae0', alt: '#e4dfd4', share: 0.3, spread: 0.03, gap: 0.9 },
  orange: { tile: [0.3, 0.3], color: '#e8722a', spread: 0.03, gap: 0.92 },
  // the vault's soffit, its arch trusses and the catwalks
  soffit: { ...CALM, tile: [3.2, 1.6], color: '#d9dcda', alt: '#cfd3d3', share: 0.35 },
  rib: { tile: [0.8, 2.2], color: '#eceeea', spread: 0.03, gap: 0.9 },
  catwalk: { tile: [0.8, 0.5], color: '#2f3035', alt: '#383a40', share: 0.3, spread: 0.04, gap: 0.85 },
  // the concourse
  glassDoor: { tile: [1.6, 2.2], color: '#a9c9da', alt: '#9dbfd2', share: 0.3, spread: 0.04, gap: 0.62 },
  muro: { tile: [2, 1], color: '#2b2c31', alt: '#33343a', share: 0.3, spread: 0.04, gap: 0.85 },
  muroRed: { tile: [2, 1], color: '#c8352e', alt: '#b52f29', share: 0.3, spread: 0.04, gap: 0.85 },
  shelf: { tile: [0.3, 0.3], color: '#f4f1ea', alt: '#f0a630', share: 0.5, spread: 0.08, gap: 0.7 },
  wood: { tile: [0.9, 0.3], color: '#b07a4a', alt: '#a06d40', share: 0.4, spread: 0.05, gap: 0.82 },
} satisfies Record<string, Paint>

/** a stand's awning: its colour in wide stripes with white */
export const awning = (color: string): Paint => ({ tile: [0.55, 2.4], color, alt: '#f7f3ea', share: 0.5, spread: 0.03, gap: 0.92 })
/** plain bright paper in one colour (papel picado, the piñata, jerseys) */
export const flat = (color: string, tile: [number, number] = [0.6, 0.6]): Paint => ({ tile, color, spread: 0.04, gap: 0.92 })
