// PROTOTYPE — Horno 3's interior: the papers, in Horno 3 L's house style (the kit's tile mosaic, ../../kit/paint) and the
// museum's real colours (docs/reference/places/fundidora/horno3-interior.md): the lobby's black-enamel steel and warm
// concrete, the Galería del Acero's pale walls and bright hands-on exhibits, the louvred hall's greys inside, the cast
// floor's dark steel plate and refractory runners, the yellow stair, and L's rust and charcoal for the old machines.
// Tiles are smaller than the exterior's (seen from a step away) and calm (little drift, light gaps).
import type { Paint } from '../../kit/paint'
import { PAINT as L } from '../variants/l/paint'

const IN = { tile: [0.7, 0.5] as [number, number], spread: 0.05, gap: 0.82 }
const WALL = { tile: [1.4, 0.7] as [number, number], spread: 0.04, gap: 0.86 }
const FLOOR = { tile: [1.2, 1.2] as [number, number], spread: 0.04, gap: 0.84 }

export const PAINT = {
  // floors
  lobbyFloor: { ...FLOOR, color: '#b9b1a4', alt: '#aea697', share: 0.35 },
  galleryFloor: { ...FLOOR, tile: [0.9, 0.9], color: '#d9cdb6', alt: '#cfc1a8', share: 0.35 },
  passageFloor: { ...FLOOR, tile: [0.8, 0.8], color: '#3d3a3a', alt: '#474343', share: 0.3 },
  hallFloor: { ...FLOOR, tile: [1.6, 1.6], color: '#a9a397', alt: '#9d978b', share: 0.4 },
  castFloor: { ...FLOOR, tile: [1.0, 1.0], color: '#4a3f3a', alt: '#5a4638', share: 0.4, gap: 0.7 },
  // walls
  black: { ...WALL, color: '#2b2a2e', alt: '#333137', share: 0.3 },
  lobbyWall: { ...WALL, color: '#3a383d', alt: '#423f44', share: 0.3 },
  gallery: { ...WALL, color: '#efe8da', alt: '#e7dfcf', share: 0.3 },
  galleryBand: { ...WALL, tile: [1.0, 0.6], color: '#f07f2a', alt: '#e8702a', share: 0.3 },
  hall: { ...WALL, tile: [2.2, 0.8], color: '#8a8e95', alt: '#80848b', share: 0.35 },
  hallLow: { ...WALL, tile: [2.2, 0.8], color: '#5d6168', alt: '#565a61', share: 0.3 },
  octagon: { ...WALL, tile: [1.6, 0.8], color: '#6f6a66', alt: '#7a6f66', share: 0.35 },
  photos: { ...WALL, tile: [0.9, 0.6], color: '#2f2c2b', alt: '#38332f', share: 0.3 },
  // ceilings
  ceilDark: { ...WALL, tile: [1.6, 1.6], color: '#26252a', alt: '#2e2c31', share: 0.3 },
  ceilLight: { ...WALL, tile: [1.6, 1.6], color: '#d8d6d0', alt: '#cdcac2', share: 0.35 },
  ceilPlate: { ...WALL, tile: [1.1, 1.1], color: '#b9bcbe', alt: '#a9adb0', share: 0.4 },
  ceilHall: { ...WALL, tile: [2.4, 2.4], color: '#6e7279', alt: '#666a71', share: 0.3 },
  lightStrip: { ...IN, tile: [0.6, 0.3], color: '#fff6dc', spread: 0.01, gap: 0.95 },
  // furniture and exhibits
  counter: { ...IN, color: '#f08a24', alt: '#e67d1f', share: 0.3 },
  counterTop: { ...IN, color: '#2b2a2e', alt: '#353338', share: 0.3 },
  wood: { ...IN, tile: [0.6, 0.25], color: '#b07a45', alt: '#9d6b3c', share: 0.4 },
  shelf: { ...IN, color: '#2f2e33', alt: '#3a383d', share: 0.3 },
  lockers: { ...IN, tile: [0.5, 1.0], color: '#3f7d8c', alt: '#376f7d', share: 0.3, gap: 0.6 },
  plinth: { ...IN, color: '#d8d2c6', alt: '#cec7ba', share: 0.3 },
  cage: { ...IN, tile: [0.4, 0.6], color: '#3c3d42', alt: '#2f3035', share: 0.3, gap: 0.5 },
  ore: { ...IN, tile: [0.5, 0.4], color: '#9b5a3a', alt: '#7f4a33', share: 0.45 },
  oreTerrace: { ...IN, tile: [0.4, 0.3], color: '#b8714a', alt: '#a8633f', share: 0.4 },
  panel: { ...IN, tile: [0.8, 0.6], color: '#1f9e9a', alt: '#1b8d89', share: 0.3 },
  kiosk: { ...IN, color: '#d9479b', alt: '#c93e8c', share: 0.3 },
  bench: { ...IN, color: '#f4f1ea', alt: '#e9e5dc', share: 0.3 },
  lego: { ...IN, color: '#f2d23c', alt: '#e8c52e', share: 0.3 },
  coil: { ...IN, tile: [0.4, 0.3], color: '#9aa1a8', alt: '#868d95', share: 0.4 },
  yellow: { ...IN, tile: [0.6, 0.4], color: '#f2c230', alt: '#e8b422', share: 0.3 },
  rail: { ...L.rail },
  column: { ...IN, tile: [0.5, 0.8], color: '#2c2d31', alt: '#35363b', share: 0.3 },
  bleacher: { ...IN, tile: [0.9, 0.4], color: '#3a3b40', alt: '#2f3035', share: 0.3 },
  bleacherSeat: { ...IN, tile: [0.6, 0.45], color: '#c8452f', alt: '#b83d2a', share: 0.3 },
  clock: { ...IN, color: '#c9b48a', alt: '#bba57b', share: 0.3 },
  // the old machines and the furnace (L's rust and charcoal)
  hearth: { ...L.hearth, tile: [0.9, 0.6] },
  hearthBand: { ...L.band },
  torpedo: { ...L.rust, tile: [0.8, 0.55] },
  torpedoMouth: { ...L.fascia },
  bogie: { ...L.steel, tile: [0.6, 0.45] },
  ladle: { ...L.hut, tile: [0.7, 0.5] },
  machine: { ...L.rust, tile: [0.6, 0.45] },
  refractory: { ...IN, tile: [0.5, 0.25], color: '#b3a58f', alt: '#9f907a', share: 0.4, gap: 0.7 },
  crane: { ...IN, tile: [1.0, 0.5], color: '#f2b52c', alt: '#e3a523', share: 0.3 },
  craneCab: { ...IN, tile: [0.6, 0.5], color: '#e0a12a', alt: '#cf9024', share: 0.3 },
  loco: { ...IN, tile: [0.8, 0.5], color: '#2f7a4a', alt: '#2a6c42', share: 0.3 },
  locoCab: { ...IN, tile: [0.6, 0.5], color: '#f2c230', alt: '#e3b223', share: 0.3 },
  steel: { ...L.steel, tile: [0.7, 0.5] },
  // small things
  red: { ...IN, tile: [0.4, 0.3], color: '#d8433a', alt: '#c53b33', share: 0.3 },
  teal: { ...IN, tile: [0.4, 0.3], color: '#27b0b3', alt: '#1f9e9a', share: 0.3 },
  orange: { ...IN, tile: [0.4, 0.3], color: '#ef7d32', alt: '#e2702a', share: 0.3 },
  white: { ...IN, tile: [0.4, 0.3], color: '#f6f2ea', spread: 0.02 },
  safety: { tile: [0.5, 0.12], color: '#f2c230', alt: '#2b2a2e', share: 0.5, spread: 0.02, gap: 0.95 },
  ocean: { tile: [0.3, 0.3], color: '#2f6fc0', alt: '#2a63ad', share: 0.4, spread: 0.04, gap: 0.85 },
  land: { tile: [0.3, 0.3], color: '#6cae4f', alt: '#b99a5b', share: 0.4, spread: 0.04, gap: 0.85 },
  glass: { ...L.glass, tile: [1.2, 1.6] },
} satisfies Record<string, Paint>

export type PaintKey = keyof typeof PAINT

/** gears and bright exhibit colours */
export const BRIGHT = ['#e2457e', '#f2c230', '#6cbf4a', '#ef7d32', '#3b7fd0', '#9a5ccf', '#27b0b3']
