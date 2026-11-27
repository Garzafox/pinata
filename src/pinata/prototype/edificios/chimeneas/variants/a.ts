// PROTOTYPE — the chimneys, variant A: "Fiel". Horno 3 L's tile-mosaic paper (the user: "use the texture we chose for
// other buildings") in the colours of the user's photos: orange-red brick with pale steel angles on the 40"'s arrises
// and dark ones on the B&W, dark iron hoops every 3 m, blind arches in lighter surrounds; sooty charcoal steel with
// rusty plates, the 46" rusty low down, the Aceración west stack's teal cap; the tripod's two rust legs and its black
// one under pale caps; the black stoves, the rust shell, the limestone and grey water tower; L's rust decks and its
// yellow-ish rails, caged ladders. The most detail of the three.
import type { Paint } from '../../kit/paint'
import type { BuildingVariant } from '../../types'
import { buildChimneys } from '../style/build'
import type { Palette } from '../style/papers'

const BRICK = { tile: [0.62, 0.3] as [number, number], spread: 0.08, gap: 0.72 }
const STEEL = { tile: [1.1, 0.75] as [number, number], spread: 0.1, gap: 0.7 }
const SMALL = { tile: [0.8, 0.5] as [number, number], spread: 0.06, gap: 0.75 }

export const PALETTE: Palette = {
  brick: { ...BRICK, color: '#b35a38', alt: '#9c4a30', share: 0.4 },
  brickBW: { ...BRICK, color: '#c0643d', alt: '#a8522f', share: 0.38 },
  brickShade: { ...BRICK, color: '#6e3322', alt: '#5e2c1e', share: 0.4 },
  brickTrim: { ...BRICK, color: '#c77a52', alt: '#b86d47', share: 0.35 },
  angle40: { ...SMALL, color: '#b9bcbc', alt: '#a9acad', share: 0.3 },
  angleBW: { ...SMALL, color: '#3a3533', alt: '#453d39', share: 0.3 },
  hoop: { ...SMALL, color: '#3a3431', spread: 0.04, gap: 0.9 },
  steel: { ...STEEL, color: '#2f3035', alt: '#3b3739', share: 0.3 },
  steelLow: { ...STEEL, color: '#5a3425', alt: '#3b3230', share: 0.5 },
  band: { ...SMALL, color: '#6b3a25', alt: '#7f4629', share: 0.4 },
  cap: { ...SMALL, color: '#3f7f78', alt: '#4a8b83', share: 0.35 },
  rust: { ...STEEL, tile: [0.9, 0.62], color: '#b0562d', alt: '#94472a', share: 0.4 },
  rustBand: { ...SMALL, color: '#7a3d23', alt: '#6b3520', share: 0.4 },
  black: { ...STEEL, color: '#26272b', alt: '#322f30', share: 0.3 },
  burner: { ...SMALL, color: '#c9c8c2', alt: '#b8b7b0', share: 0.35, spread: 0.04 },
  deck: { ...STEEL, tile: [1.2, 0.9], color: '#3c3432', alt: '#553628', share: 0.35 },
  fascia: { ...STEEL, color: '#5b3121', alt: '#6e3a24', share: 0.4 },
  rail: { ...SMALL, tile: [0.7, 0.5], color: '#d9a43b', alt: '#c7862e', share: 0.3 },
  frame: { ...STEEL, tile: [0.9, 0.62], color: '#35302f', alt: '#4a3025', share: 0.35 },
  stair: { ...STEEL, tile: [0.9, 0.62], color: '#b8612e', alt: '#8e4726', share: 0.35 },
  ladder: { tile: [0.7, 0.32], color: '#5b5550', spread: 0.02, gap: 0.45 },
  stove: { ...STEEL, color: '#28292d', alt: '#343236', share: 0.3 },
  stoveBase: { ...SMALL, color: '#3f3a37', alt: '#4b3a31', share: 0.35 },
  dome: { ...STEEL, color: '#393a3f', alt: '#44403f', share: 0.3 },
  shell: { ...STEEL, color: '#7a3f26', alt: '#5d3122', share: 0.4 },
  hearth: { ...STEEL, color: '#4a2e24', alt: '#553426', share: 0.35 },
  pipe: { ...STEEL, color: '#2c2d31', alt: '#38343a', share: 0.3 },
  flange: { ...SMALL, color: '#6b3a25', alt: '#7f4629', share: 0.4 },
  stone: { tile: [0.9, 0.5], color: '#d3c6a6', alt: '#bfae8c', share: 0.45, spread: 0.06, gap: 0.7 },
  tank: { ...STEEL, color: '#8c8a84', alt: '#7d6e5f', share: 0.3 },
  wall: { ...BRICK, tile: [0.5, 0.25], color: '#a9553a', alt: '#8f4630', share: 0.4 },
  pad: { tile: [1.6, 0.8], color: '#aca598', alt: '#a39c8f', share: 0.3, spread: 0.04, gap: 0.8 },
  green: { tile: [1.3, 1.3], color: '#8cbc5a', alt: '#7aa94c', share: 0.45, spread: 0.05, gap: 0.85 },
} satisfies Record<keyof Palette, Paint>

export default {
  name: 'Fiel',
  blurb: "L's tile mosaic in the photos' colours: orange brick with steel angles and arches, sooty steel, the two-tone tripod, caged ladders",
  build: () => buildChimneys('A', PALETTE, { cage: 3, hoopEvery: 1, arches: true, angles: true }),
} satisfies BuildingVariant
