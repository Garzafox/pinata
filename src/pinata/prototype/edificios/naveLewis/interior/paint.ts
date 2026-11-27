// PROTOTYPE — Nave Lewis inside: its papers (the kit's Paint, laid by the tile mosaic), Nave Lewis A's palette for the
// shell (its pale grey wall panels, the bronze of its 2007 frames, the red-brown entrance paving) and the inside's own:
// polished concrete slabs, a pale ceiling under steel-blue trusses, the mill's machinery in its old green, corten and
// iron, the fair's bright boards and carpets, red folding chairs, a dark stage.
import type { Paint } from '../../kit/paint'
import { PAINT as A } from '../variants/a/paint'

const SMALL = { spread: 0.08, gap: 0.76 }

export const PAPER: Record<string, Paint> = {
  // ── the shell ──
  floor: { tile: [2.4, 2.4], color: '#cfcac0', alt: '#c6c1b6', share: 0.35, spread: 0.03, gap: 0.86 },
  wall: A.wall,
  partition: { tile: [1.2, 2.5], color: '#efe9dc', alt: '#e6dfd0', share: 0.3, spread: 0.03, gap: 0.9 },
  bronze: A.bronze,
  steelBlue: { ...SMALL, tile: [0.5, 0.4], color: '#4f6579', alt: '#475b6e', share: 0.4 },
  ceiling: { tile: [3.4, 0.92], color: '#f3efe6', alt: '#ebe6db', share: 0.4, spread: 0.03, gap: 0.86 },
  ceilingLow: { tile: [3.4, 0.92], color: '#f0ebe1', alt: '#e7e1d5', share: 0.4, spread: 0.03, gap: 0.86 },
  redPave: A.redPave,
  // ── furniture ──
  panel: { tile: [1.0, 1.25], color: '#f4f1ea', alt: '#ebe6db', share: 0.3, spread: 0.02, gap: 0.92 },
  desk: { ...SMALL, tile: [0.5, 0.35], color: '#c98a3e', alt: '#bd7f37', share: 0.4 },
  wood: { ...SMALL, tile: [0.6, 0.18], color: '#b07a45', alt: '#9f6c3c', share: 0.45 },
  granite: A.granite,
  pot: A.pot,
  topiary: A.topiary,
  tableTop: { tile: [0.4, 0.4], color: '#f4f1ea', alt: '#e9e4d9', share: 0.3, spread: 0.02, gap: 0.9 },
  feltGreen: { ...SMALL, tile: [0.4, 0.3], color: '#2f7a4a', alt: '#2a6e43', share: 0.4 },
  tableRed: { ...SMALL, tile: [0.4, 0.3], color: '#c2302f', alt: '#b02a2a', share: 0.4 },
  carpetRed: { tile: [1.2, 1.2], color: '#b5172f', alt: '#a8152b', share: 0.4, spread: 0.03, gap: 0.9 },
  carpetBlue: { tile: [1.2, 1.2], color: '#24476b', alt: '#204062', share: 0.4, spread: 0.03, gap: 0.9 },
  mat: { tile: [1.0, 1.0], color: '#6cbf4a', alt: '#f2d23c', share: 0.5, spread: 0.03, gap: 0.86 },
  // ── the mill ──
  steel: A.steel,
  machineGreen: { ...SMALL, tile: [0.6, 0.45], color: '#45705a', alt: '#3d6450', share: 0.4 },
  iron: { ...SMALL, tile: [0.4, 0.3], color: '#33373b', alt: '#2b2e32', share: 0.4 },
  roll: { ...SMALL, tile: [0.3, 0.25], color: '#8d939a', alt: '#80868d', share: 0.4, gap: 0.86 },
  coil: { tile: [0.25, 0.12], color: '#7f858c', alt: '#6f757c', share: 0.5, spread: 0.05, gap: 0.8 },
  ladle: A.corten,
  cart: { ...SMALL, tile: [0.34, 0.26], color: '#7a3f25', alt: '#6a3520', share: 0.42 },
  brass: { ...SMALL, tile: [0.2, 0.2], color: '#d0a040', alt: '#c29235', share: 0.4 },
  red: { ...SMALL, tile: [0.3, 0.3], color: '#d23a2e', alt: '#c13328', share: 0.4 },
  yellow: { ...SMALL, tile: [0.4, 0.3], color: '#f2c230', alt: '#e8b628', share: 0.4 },
  rope: { tile: [0.3, 0.2], color: '#c9b48a', spread: 0.02, gap: 0.95 },
  // ── the stage ──
  stageWood: { ...SMALL, tile: [1.2, 0.2], color: '#5a3d2b', alt: '#4f3526', share: 0.45 },
  truss: { ...SMALL, tile: [0.3, 0.3], color: '#2b2b2f', alt: '#333338', share: 0.4 },
  chair: { ...SMALL, tile: [0.25, 0.25], color: '#c2302f', alt: '#b52b2b', share: 0.4 },
  speaker: { ...SMALL, tile: [0.4, 0.4], color: '#222326', alt: '#2a2b2f', share: 0.4 },
  // ── Egypt: blacked-out walls, a dark floor, a night-blue ceiling with gold stars, sandstone, granite, gold, lapis ──
  egyptWall: { tile: [1.2, 1.6], color: '#262a44', alt: '#2c304c', share: 0.35, spread: 0.03, gap: 0.9 },
  egyptFloor: { tile: [1.8, 1.8], color: '#4a3d33', alt: '#433730', share: 0.4, spread: 0.03, gap: 0.86 },
  egyptPlinth: { tile: [0.6, 0.4], color: '#2f2a36', alt: '#29252f', share: 0.4, spread: 0.03, gap: 0.86 },
  starCeiling: { tile: [0.55, 0.55], color: '#1e2a5c', alt: '#f0c54a', share: 0.035, spread: 0.03, gap: 0.92 },
  sandstone: { ...SMALL, tile: [0.6, 0.35], color: '#d3ad6e', alt: '#c69f62', share: 0.45 },
  sand: { tile: [0.5, 0.5], color: '#e2c48a', alt: '#d8b97c', share: 0.45, spread: 0.04, gap: 0.92 },
  redGranite: { ...SMALL, tile: [0.3, 0.25], color: '#9a4a3c', alt: '#86403a', share: 0.45 },
  gold: { ...SMALL, tile: [0.18, 0.14], color: '#e3b23c', alt: '#d29f2b', share: 0.4, gap: 0.82 },
  lapis: { ...SMALL, tile: [0.18, 0.14], color: '#2350a8', alt: '#1d4592', share: 0.4, gap: 0.82 },
  black: { ...SMALL, tile: [0.3, 0.25], color: '#1e1c22', alt: '#26232b', share: 0.4 },
  // ── Mesoamerica: warm walls, grey stone and basalt, temple red, jade ──
  mesoWall: { tile: [1.2, 1.6], color: '#e9d9bb', alt: '#e1cfae', share: 0.35, spread: 0.03, gap: 0.9 },
  mesoPlinth: { tile: [0.6, 0.4], color: '#8c3f2a', alt: '#7f3826', share: 0.4, spread: 0.03, gap: 0.86 },
  stone: { ...SMALL, tile: [0.45, 0.3], color: '#a59d8f', alt: '#978f82', share: 0.45 },
  basalt: { ...SMALL, tile: [0.35, 0.28], color: '#5d5d5a', alt: '#525350', share: 0.45 },
  templeRed: { ...SMALL, tile: [0.35, 0.25], color: '#b23a2a', alt: '#a03325', share: 0.4 },
  jade: { ...SMALL, tile: [0.15, 0.12], color: '#3f9a6b', alt: '#358a5e', share: 0.4 },
  codexBack: { tile: [0.6, 0.6], color: '#efe4cc', spread: 0.02, gap: 0.94 },
  // ── the wedding ──
  drape: { tile: [0.5, 3.6], color: '#f8f4ec', alt: '#efe9dd', share: 0.5, spread: 0.02, gap: 0.93 },
  tablecloth: { tile: [0.4, 0.4], color: '#fbf8f2', alt: '#f2eee5', share: 0.3, spread: 0.02, gap: 0.94 },
  danceFloor: { tile: [1.0, 1.0], color: '#7a5233', alt: '#c99b62', share: 0.5, spread: 0.03, gap: 0.88 },
  // ── glass ──
  glass: { tile: [1.52, 1.25], color: '#6f8792', spread: 0.03, gap: 0.55 },
}

/** a bright board's paper (a counter's front, a fascia, a banner's rod) */
export const board = (color: string): Paint => ({ tile: [0.5, 0.4], color, spread: 0.04, gap: 0.86 })
