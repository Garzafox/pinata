// PROTOTYPE — the Auditorio Banamex, variant L ("Mosaico"): the papers, in Horno 3 L's tile mosaic (the house style: the
// user, 2026-09-29, "apply the texture"), in the auditorio's own colours (the user's photos u02, u03, u08, u09): the
// rim's light grey sheet metal ribbed in horizontal courses, the skirt's and the drum's calmer panels, the pale roof
// membrane; the wings' cream corrugated shells, their white fascia and soffit and the ribbed grey walls under their
// arches; the fins' and the entrance's pale concrete panels and the louvres on their leaning edges; the dark green
// fritted glass; the stage house's beige with its white slatted frieze; and the plaza's paving, terracotta bands, grass,
// white sails on dark posts. The Paint type is the kit's.
import type { Paint } from '../../../kit/paint'

const CALM = { spread: 0.04, gap: 0.88 }

export const PAINT = {
  // the fan
  rimWall: { ...CALM, tile: [2.6, 0.7], color: '#d3d6d4', alt: '#c9cdcb', share: 0.3, gap: 0.8 },
  skirt: { ...CALM, tile: [2.2, 1.3], color: '#c8cccb', alt: '#bec3c2', share: 0.35 },
  drum: { ...CALM, tile: [3.2, 1.8], color: '#c4c9c8', alt: '#bbc0c0', share: 0.3 },
  roof: { ...CALM, tile: [3.6, 3.6], color: '#b1b6b7', alt: '#a9aeaf', share: 0.35, gap: 0.9 },
  // the wings: corrugations across the shell (narrow along the wing, long down the curve), their trim, the end walls
  shell: { ...CALM, tile: [0.75, 2.6], color: '#e9e3cc', alt: '#e0d9c0', share: 0.3, gap: 0.8 },
  fascia: { ...CALM, tile: [1.6, 1.1], color: '#f2efe6', alt: '#e9e5da', share: 0.3, gap: 0.9 },
  endWall: { ...CALM, tile: [2.4, 0.8], color: '#9fa3a4', alt: '#959a9b', share: 0.3, gap: 0.78 },
  // the fins, the side walls and the entrance: pale concrete panels, louvres on the leaning edges
  concrete: { ...CALM, tile: [3.2, 2.2], color: '#cfcdc6', alt: '#c9c7c0', share: 0.3, gap: 0.9 },
  entrance: { ...CALM, tile: [2.4, 1.6], color: '#dcd8cd', alt: '#d3cfc4', share: 0.3, gap: 0.84 },
  louvre: { tile: [1.8, 0.4], color: '#b9bbb8', alt: '#adb0ad', share: 0.3, spread: 0.03, gap: 0.62 },
  soffit: { ...CALM, tile: [1.6, 1.6], color: '#f1efe9', gap: 0.92 },
  // the entrance glass: dark green, fritted; its gaps the mullions
  glass: { tile: [2.4, 2.1], color: '#2f5552', alt: '#355d59', share: 0.35, spread: 0.05, gap: 0.6 },
  // the stage house
  stage: { ...CALM, tile: [3, 2], color: '#e0d3b8', alt: '#d8cab0', share: 0.35 },
  frieze: { tile: [0.55, 2.9], color: '#f3f0e8', alt: '#e9e5dc', share: 0.3, spread: 0.03, gap: 0.78 },
  // the plaza
  paving: { tile: [2.5, 2.5], color: '#cdc8bd', alt: '#c3beb2', share: 0.35, spread: 0.03, gap: 0.86 },
  band: { tile: [1.2, 0.6], color: '#b86a4a', alt: '#a85f42', share: 0.4, spread: 0.05, gap: 0.8 },
  green: { tile: [1.3, 1.3], color: '#8cbc5a', alt: '#7aa94c', share: 0.45, spread: 0.05, gap: 0.85 },
  sail: { tile: [1.6, 1.2], color: '#f3f1ea', alt: '#ebe8df', share: 0.3, spread: 0.03, gap: 0.92 },
  post: { tile: [0.4, 0.6], color: '#3a3d42', spread: 0.04, gap: 0.9 },
} satisfies Record<string, Paint>

export type PaintKey = keyof typeof PAINT

/** the printed letters: the logo's metallic grey on the fins, the bays' dark grey */
export const INK = { logo: '#5d6268', bay: '#3f4247' } as const
