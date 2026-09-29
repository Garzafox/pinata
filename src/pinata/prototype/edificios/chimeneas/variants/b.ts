// PROTOTYPE — the chimneys, variant B: "Oxidado". Horno 3 L's own palette on the chimneys, so they read as one family
// with the blast furnace across the park: the brick in L's darker rust-brown (its wall's colours), every angle and hoop
// dark, L's charcoal steel with rusty plates and rust hoops, the tripod in L's rust-orange with the black leg in L's
// charcoal, the stoves as L's stoves, L's rust decks with deep fascias and its yellow-ish rails. Hoops every 6 m and
// cages every 4 m: a little calmer than A.
import type { Paint } from '../../kit/paint'
import type { BuildingVariant } from '../../types'
import { buildChimneys } from '../style/build'
import type { Palette } from '../style/papers'

const TOWER = { tile: [0.9, 0.62] as [number, number], spread: 0.1, gap: 0.7 }
const BRICK = { tile: [0.62, 0.3] as [number, number], spread: 0.08, gap: 0.7 }

export const PALETTE: Palette = {
  brick: { ...BRICK, color: '#8f4a27', alt: '#6f3a22', share: 0.4 },
  brickBW: { ...BRICK, color: '#9a4f2a', alt: '#7a3f24', share: 0.4 },
  brickShade: { ...BRICK, color: '#4f2718', alt: '#5b2d1c', share: 0.4 },
  brickTrim: { ...BRICK, color: '#a55a31', alt: '#944f2b', share: 0.35 },
  angle40: { ...TOWER, tile: [0.8, 0.5], color: '#35302f', alt: '#4a3025', share: 0.35 },
  angleBW: { ...TOWER, tile: [0.8, 0.5], color: '#35302f', alt: '#4a3025', share: 0.35 },
  hoop: { ...TOWER, tile: [0.8, 0.5], color: '#2f2a28', spread: 0.04, gap: 0.9 },
  steel: { ...TOWER, tile: [1.1, 0.75], color: '#2f3035', alt: '#3b3739', share: 0.3 },
  steelLow: { ...TOWER, tile: [1.1, 0.75], color: '#3f2d26', alt: '#553426', share: 0.4 },
  band: { ...TOWER, tile: [0.8, 0.5], color: '#6b3a25', alt: '#7f4629', share: 0.4 },
  cap: { ...TOWER, tile: [0.8, 0.5], color: '#3d6f69', alt: '#467a73', share: 0.35 },
  rust: { ...TOWER, color: '#a9552b', alt: '#7a3d23', share: 0.42 },
  rustBand: { ...TOWER, tile: [0.8, 0.5], color: '#6b3a25', alt: '#7f4629', share: 0.4 },
  black: { ...TOWER, tile: [1.1, 0.75], color: '#34302f', alt: '#4a3229', share: 0.32 },
  burner: { ...TOWER, tile: [0.8, 0.5], color: '#9a9ea5', alt: '#a4a8ae', share: 0.3, spread: 0.05 },
  deck: { ...TOWER, tile: [1.2, 0.9], color: '#7a4229', alt: '#8f4d2b', share: 0.4 },
  fascia: { ...TOWER, color: '#5b3121', alt: '#6e3a24', share: 0.4 },
  rail: { ...TOWER, tile: [0.7, 0.5], color: '#d9a43b', alt: '#c7862e', share: 0.3, spread: 0.06 },
  frame: { ...TOWER, color: '#35302f', alt: '#4a3025', share: 0.35 },
  stair: { ...TOWER, color: '#b8612e', alt: '#8e4726', share: 0.35 },
  ladder: { tile: [0.7, 0.32], color: '#4a3a31', spread: 0.02, gap: 0.45 },
  stove: { ...TOWER, tile: [1.1, 0.75], color: '#2f3035', alt: '#3b3739', share: 0.3 },
  stoveBase: { ...TOWER, tile: [0.8, 0.5], color: '#6b3a25', alt: '#7f4629', share: 0.4 },
  dome: { ...TOWER, tile: [1.1, 0.75], color: '#393a3f', alt: '#44403f', share: 0.3 },
  shell: { ...TOWER, tile: [1.1, 0.75], color: '#34302f', alt: '#4a3229', share: 0.32 },
  hearth: { ...TOWER, tile: [1.1, 0.75], color: '#3f2d26', alt: '#553426', share: 0.35 },
  pipe: { ...TOWER, tile: [1.1, 0.75], color: '#2f3035', alt: '#3b3739', share: 0.3 },
  flange: { ...TOWER, tile: [0.8, 0.5], color: '#6b3a25', alt: '#7f4629', share: 0.4 },
  stone: { tile: [0.9, 0.5], color: '#b9ad95', alt: '#a89b82', share: 0.45, spread: 0.06, gap: 0.7 },
  tank: { ...TOWER, tile: [1.1, 0.75], color: '#5f5a55', alt: '#6e4a36', share: 0.35 },
  wall: { tile: [0.36, 3.3], color: '#8f4a27', alt: '#6f3a22', share: 0.4, spread: 0.08, gap: 0.62 },
  pad: { tile: [1.6, 0.8], color: '#aca598', alt: '#a39c8f', share: 0.3, spread: 0.04, gap: 0.8 },
  green: { tile: [1.3, 1.3], color: '#8cbc5a', alt: '#7aa94c', share: 0.45, spread: 0.05, gap: 0.85 },
} satisfies Record<keyof Palette, Paint>

export default {
  name: 'Oxidado',
  blurb: "Horno 3 L's own palette: rust-brown brick with dark angles, L's charcoal and rust, so the park's chimneys match the furnace",
  build: () => buildChimneys('B', PALETTE, { cage: 4, hoopEvery: 2, arches: true, angles: true }),
} satisfies BuildingVariant
