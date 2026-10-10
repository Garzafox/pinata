// PROTOTYPE — the Auditorio Banamex's interior papers, in Horno 3 L's tile mosaic (the house style), in the hall's own
// colours (docs/reference/places/fundidora/auditorio-interior.md): warm wood slats on the hall's side walls, the drum's
// plum fabric, the black box of the stage house, the red carpet of the stalls and the aisles, Citibanamex-blue seats
// (red in the front stalls), the lobby's pale terrazzo, white walls and blue bands, the exterior's green glass.
import type { Paint } from '../../kit/paint'

const CALM = { spread: 0.04, gap: 0.88 }

export const PAPER = {
  // the hall
  slats: { tile: [0.55, 2.6], color: '#9a6644', alt: '#87573a', share: 0.4, spread: 0.05, gap: 0.62 },
  fabric: { ...CALM, tile: [2.4, 1.8], color: '#4a3550', alt: '#423049', share: 0.35 },
  hallCeil: { ...CALM, tile: [3, 3], color: '#2e2b38', alt: '#34303f', share: 0.4 },
  stalls: { tile: [0.9, 0.9], color: '#7a2533', alt: '#6c1f2d', share: 0.4, spread: 0.04, gap: 0.92 },
  tread: { tile: [1.4, 0.9], color: '#5a5560', alt: '#524d58', share: 0.35, spread: 0.04, gap: 0.86 },
  aisle: { tile: [0.6, 0.6], color: '#8e2c3c', alt: '#7e2534', share: 0.3, spread: 0.04, gap: 0.9 },
  riser: { ...CALM, tile: [1.2, 0.4], color: '#3c3843', alt: '#36323c', share: 0.3 },
  seatBlue: { tile: [0.55, 0.5], color: '#2a64b8', alt: '#2459a6', share: 0.35, spread: 0.04, gap: 0.6 },
  seatRed: { tile: [0.55, 0.5], color: '#c22a3c', alt: '#ad2334', share: 0.35, spread: 0.04, gap: 0.6 },
  seatGold: { tile: [0.7, 0.5], color: '#1d1c22', alt: '#2a2830', share: 0.3, spread: 0.03, gap: 0.7 },
  crowdA: { tile: [0.5, 0.6], color: '#e2423b', alt: '#f4f1ea', share: 0.45, spread: 0.08, gap: 0.55 },
  crowdB: { tile: [0.5, 0.6], color: '#2f8fce', alt: '#f0a630', share: 0.45, spread: 0.08, gap: 0.55 },
  crowdC: { tile: [0.5, 0.6], color: '#3fae72', alt: '#d9479b', share: 0.45, spread: 0.08, gap: 0.55 },
  crowdD: { tile: [0.5, 0.6], color: '#f2d23c', alt: '#7b4fc4', share: 0.45, spread: 0.08, gap: 0.55 },
  heads: { tile: [0.5, 0.3], color: '#c9936a', alt: '#2a1d17', share: 0.4, spread: 0.08, gap: 0.45 },
  // the stage
  stageBox: { ...CALM, tile: [3, 2.4], color: '#26252b', alt: '#2c2b32', share: 0.4 },
  boards: { tile: [2.4, 0.2], color: '#2d2b2e', alt: '#353236', share: 0.4, spread: 0.04, gap: 0.8 },
  prosc: { ...CALM, tile: [1.2, 1.2], color: '#ead9a6', alt: '#dcc890', share: 0.3 },
  curtain: { tile: [0.35, 3], color: '#b01c30', alt: '#951627', share: 0.45, spread: 0.06, gap: 0.7 },
  black: { tile: [0.6, 2], color: '#1c1b20', alt: '#232229', share: 0.4, spread: 0.03, gap: 0.8 },
  skirt: { tile: [0.4, 0.45], color: '#c22a3c', alt: '#a82334', share: 0.35, spread: 0.04, gap: 0.8 },
  truss: { tile: [0.3, 0.3], color: '#7d8188', alt: '#6c7077', share: 0.4, spread: 0.03, gap: 0.6 },
  speaker: { tile: [0.5, 0.4], color: '#1f1f24', alt: '#2a2a30', share: 0.4, spread: 0.03, gap: 0.55 },
  cases: { tile: [0.6, 0.4], color: '#2f3036', alt: '#9fa3aa', share: 0.12, spread: 0.03, gap: 0.6 },
  // the mariachi's instruments and hats
  wood: { tile: [0.12, 0.12], color: '#a4622e', alt: '#8a4f22', share: 0.4, spread: 0.04, gap: 0.85 },
  brass: { tile: [0.1, 0.1], color: '#e6b84a', alt: '#d4a23a', share: 0.4, spread: 0.04, gap: 0.85 },
  felt: { tile: [0.2, 0.2], color: '#2a2622', alt: '#e8d9b0', share: 0.12, spread: 0.04, gap: 0.8 },
  harp: { tile: [0.2, 0.2], color: '#c08a4a', alt: '#a8743a', share: 0.4, spread: 0.04, gap: 0.85 },
  // the lobby and the foyers
  terrazzo: { tile: [1.2, 1.2], color: '#ddd6ca', alt: '#cfc7b9', share: 0.4, spread: 0.04, gap: 0.9 },
  inlay: { tile: [0.6, 0.6], color: '#2a5fb0', alt: '#244f96', share: 0.3, spread: 0.04, gap: 0.86 },
  whiteWall: { ...CALM, tile: [2.4, 1.6], color: '#efece5', alt: '#e6e2d9', share: 0.35 },
  blueWall: { ...CALM, tile: [1.6, 1.2], color: '#1f5fae', alt: '#1b549c', share: 0.35 },
  cream: { ...CALM, tile: [2, 1.4], color: '#e9e1cf', alt: '#ddd4c0', share: 0.35 },
  ceilWhite: { ...CALM, tile: [1.8, 1.8], color: '#f1eee8', alt: '#e7e3da', share: 0.3 },
  counter: { ...CALM, tile: [0.9, 0.6], color: '#1f5fae', alt: '#2a6cbf', share: 0.35 },
  top: { ...CALM, tile: [0.8, 0.8], color: '#f4f1ea', alt: '#e9e5dc', share: 0.3 },
  steel: { tile: [0.4, 0.4], color: '#5f636a', alt: '#555960', share: 0.35, spread: 0.03, gap: 0.8 },
  shelf: { tile: [0.25, 0.35], color: '#f0a630', alt: '#3fae72', share: 0.5, spread: 0.1, gap: 0.55 },
  shirts: { tile: [0.6, 0.7], color: '#e2423b', alt: '#2f8fce', share: 0.5, spread: 0.08, gap: 0.6 },
  popcorn: { tile: [0.15, 0.15], color: '#f6e7a8', alt: '#f2d23c', share: 0.4, spread: 0.06, gap: 0.8 },
  plant: { tile: [0.3, 0.3], color: '#3fae72', alt: '#2e8a58', share: 0.45, spread: 0.06, gap: 0.75 },
  pot: { tile: [0.4, 0.3], color: '#c86a3a', alt: '#b45e32', share: 0.3, spread: 0.04, gap: 0.85 },
  glass: { tile: [2.4, 2.1], color: '#3f6a66', alt: '#456f6b', share: 0.35, spread: 0.05, gap: 0.6 },
  mirror: { tile: [0.18, 0.18], color: '#d9dde4', alt: '#9aa3b0', share: 0.45, spread: 0.12, gap: 0.6 },
  // the piñata backstage
  pinataPink: { tile: [0.12, 0.08], color: '#e8478f', alt: '#f39ac0', share: 0.35, spread: 0.06, gap: 0.8 },
  pinataGold: { tile: [0.12, 0.08], color: '#f2c12e', alt: '#f6dc6e', share: 0.35, spread: 0.06, gap: 0.8 },
  pinataTeal: { tile: [0.12, 0.08], color: '#1fb3a8', alt: '#5fd3c8', share: 0.35, spread: 0.06, gap: 0.8 },
} satisfies Record<string, Paint>

export type PaperKey = keyof typeof PAPER
