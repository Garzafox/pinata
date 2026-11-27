// PROTOTYPE — the chimneys, variant C: "Piñata". Horno 3 L's tile-mosaic paper with bigger tiles, in the garden's
// brighter piñata colours, and simpler: coral brick with white angles and white hoops every 6 m (no arches), deep
// blue-charcoal steel with orange hoops, a bright teal cap, the tripod vermilion and black under white caps, sunny
// rails, no ladder cages. The boldest silhouette from the garden and the leanest.
import type { Paint } from '../../kit/paint'
import type { BuildingVariant } from '../../types'
import { buildChimneys } from '../style/build'
import type { Palette } from '../style/papers'

const BIG = { tile: [1.3, 0.9] as [number, number], spread: 0.07, gap: 0.76 }
const BRICK = { tile: [0.85, 0.42] as [number, number], spread: 0.07, gap: 0.74 }
const SMALL = { tile: [1.0, 0.6] as [number, number], spread: 0.05, gap: 0.8 }

export const PALETTE: Palette = {
  brick: { ...BRICK, color: '#d0663e', alt: '#bf5835', share: 0.38 },
  brickBW: { ...BRICK, color: '#e07a4a', alt: '#cc6a3f', share: 0.38 },
  brickShade: { ...BRICK, color: '#8a3a26', alt: '#7a3322', share: 0.4 },
  brickTrim: { ...BRICK, color: '#f0a070', alt: '#e8925f', share: 0.35 },
  angle40: { ...SMALL, color: '#f1ebdd', alt: '#e6dfcf', share: 0.3 },
  angleBW: { ...SMALL, color: '#f1ebdd', alt: '#e6dfcf', share: 0.3 },
  hoop: { ...SMALL, color: '#f1ebdd', spread: 0.03, gap: 0.92 },
  steel: { ...BIG, color: '#2c3346', alt: '#37405a', share: 0.32 },
  steelLow: { ...BIG, color: '#6a3a2c', alt: '#37405a', share: 0.45 },
  band: { ...SMALL, color: '#e0782f', alt: '#ea8a3c', share: 0.35 },
  cap: { ...SMALL, color: '#2fa39a', alt: '#3ab3a9', share: 0.35 },
  rust: { ...BIG, color: '#d4492b', alt: '#e25c33', share: 0.4 },
  rustBand: { ...SMALL, color: '#9e3522', alt: '#b03d25', share: 0.4 },
  black: { ...BIG, color: '#1f2127', alt: '#2a2c34', share: 0.3 },
  burner: { ...SMALL, color: '#f4f0e6', alt: '#e9e4d8', share: 0.3, spread: 0.03 },
  deck: { ...BIG, color: '#8a3f2a', alt: '#9c4a30', share: 0.4 },
  fascia: { ...BIG, color: '#5f2b1e', alt: '#6e3323', share: 0.4 },
  rail: { ...SMALL, tile: [0.7, 0.5], color: '#f2c230', alt: '#e6b020', share: 0.3 },
  frame: { ...BIG, color: '#2c3346', alt: '#37405a', share: 0.3 },
  stair: { ...BIG, color: '#e0782f', alt: '#cf6a28', share: 0.35 },
  ladder: { tile: [0.7, 0.32], color: '#e6b020', spread: 0.02, gap: 0.5 },
  stove: { ...BIG, color: '#2c3346', alt: '#37405a', share: 0.32 },
  stoveBase: { ...SMALL, color: '#e0782f', alt: '#ea8a3c', share: 0.35 },
  dome: { ...BIG, color: '#3a4460', alt: '#434e6c', share: 0.3 },
  shell: { ...BIG, color: '#c0562e', alt: '#a94b29', share: 0.4 },
  hearth: { ...BIG, color: '#7a3424', alt: '#8a3c28', share: 0.4 },
  pipe: { ...BIG, color: '#2c3346', alt: '#37405a', share: 0.3 },
  flange: { ...SMALL, color: '#e0782f', alt: '#ea8a3c', share: 0.35 },
  stone: { tile: [1.1, 0.6], color: '#e6d6b0', alt: '#d6c49c', share: 0.45, spread: 0.05, gap: 0.72 },
  tank: { ...BIG, color: '#a9b4b8', alt: '#98a4a9', share: 0.3 },
  wall: { ...BRICK, tile: [0.6, 0.3], color: '#c9603a', alt: '#b65434', share: 0.4 },
  pad: { tile: [1.6, 0.8], color: '#c9c1b2', alt: '#bdb5a6', share: 0.3, spread: 0.04, gap: 0.82 },
  green: { tile: [1.3, 1.3], color: '#8cbc5a', alt: '#7aa94c', share: 0.45, spread: 0.05, gap: 0.85 },
} satisfies Record<keyof Palette, Paint>

export default {
  name: 'Piñata',
  blurb: 'L’s tile mosaic with bigger tiles in bright piñata colours: coral brick with white angles, blue-charcoal steel, a vermilion tripod, no cages',
  build: () => buildChimneys('C', PALETTE, { cage: 0, hoopEvery: 2, arches: false, angles: true }),
} satisfies BuildingVariant
