// PROTOTYPE — Casa Rosa y Archivo Histórico, variant L ("Mosaico"): the papers, in Horno 3 L's tile mosaic (the house
// style: the user, 2026-10-10, "apply the texture to all of them"), in the two buildings' own colours. The Archivo's are
// the photos' (images/casaRosa w01, w02): the red brick in courses with pale mortar over a darker raised basement, the
// corbelled brick bands, the pale stone sills, the dark-framed sash windows, the iron-grille door, the reddish steps, the
// brick apron and the bare gravel plaza, the round brick well; the satellite's white flat roofs and red end strips. No
// daytime photo of the Casa Rosa exists, so its papers are a 1920s director's house in Monterrey: dusty-pink stucco over
// a darker pink plinth, white trim (the frieze under the eaves, the window surrounds and sills, the porch), white-framed
// windows with dark panes, a dark timber door, terracotta barrel tiles (`roof`, laid with ./../l.ts roofPaper's ribs),
// a terracotta tiled porch floor (w05's floors inside). The Paint type is the kit's.
import type { Paint } from '../../../kit/paint'

export type { Paint } from '../../../kit/paint'

const CALM = { spread: 0.04, gap: 0.88 }

export const PAINT = {
  // ── the Casa Rosa ──
  /** the pink stucco: big calm tiles, faint joints */
  rosa: { tile: [2.6, 1.6], color: '#e4a39c', alt: '#dd9b94', share: 0.32, spread: 0.03, gap: 0.95 },
  /** the plinth, a deeper pink, in courses */
  rosaPlinth: { ...CALM, tile: [1.4, 0.35], color: '#bf7d74', alt: '#b5746b', share: 0.35, gap: 0.84 },
  /** the white trim: the frieze under the eaves, the window surrounds, the sills, the brackets, the porch's posts */
  trim: { ...CALM, tile: [1.6, 0.6], color: '#f2ece2', alt: '#ebe4d8', share: 0.3, gap: 0.9 },
  /** the house's windows: dark panes in white frames (a light gap: the glazing bars) */
  window: { tile: [0.42, 0.5], color: '#3f4b51', alt: '#38444a', share: 0.35, spread: 0.03, gap: 1.38 },
  /** its doors: dark timber, upright planks */
  door: { tile: [0.24, 1.0], color: '#5e3f2b', alt: '#523726', share: 0.45, spread: 0.05, gap: 0.78 },
  /** the terracotta barrel tiles: courses along the eaves (x), rows down the slope (y); the ribs are the shader's */
  roof: { tile: [0.52, 0.42], color: '#b85c33', alt: '#a8522d', share: 0.42, spread: 0.06, gap: 0.82 },
  /** the ridge and hip caps, a darker terracotta */
  ridge: { tile: [0.42, 0.3], color: '#9c4829', alt: '#8f4226', share: 0.4, spread: 0.05, gap: 0.8 },
  /** the eaves' white soffits and fascias */
  soffit: { ...CALM, tile: [1.2, 0.5], color: '#ece5d9', alt: '#e4ddd0', share: 0.3, gap: 0.86 },
  /** the porch's flat roof and the annex's: pale render */
  porchRoof: { ...CALM, tile: [2.0, 1.4], color: '#e7e1d6', alt: '#ded8cc', share: 0.3, gap: 0.9 },
  /** the porch floor and the house's steps: terracotta floor tiles */
  terracotta: { tile: [0.4, 0.4], color: '#b8673f', alt: '#a95d39', share: 0.4, spread: 0.05, gap: 0.82 },
  // ── the Archivo ──
  /** the walls: small courses, two brick reds, pale mortar (w01) */
  brick: { tile: [0.55, 0.24], color: '#ad4c3a', alt: '#9c4434', share: 0.42, spread: 0.07, gap: 1.16 },
  /** the corbelled bands (the first floor's line, the cornice), the lintels' soldier courses: a deeper red */
  band: { tile: [0.3, 0.24], color: '#8c392e', alt: '#80342a', share: 0.4, spread: 0.06, gap: 1.1 },
  /** the porch's insides in shadow (w01: the piers and the ceiling frame a dark void round the doors) */
  shade: { tile: [0.55, 0.24], color: '#5c2a22', alt: '#52251e', share: 0.42, spread: 0.05, gap: 1.08 },
  /** the raised basement, darker */
  basement: { tile: [0.55, 0.24], color: '#8d3b30', alt: '#7f352b', share: 0.42, spread: 0.06, gap: 1.12 },
  /** the porch lintel's soldier course (w01): upright bricks */
  soldier: { tile: [0.12, 0.34], color: '#a24838', alt: '#923f31', share: 0.42, spread: 0.06, gap: 1.12 },
  /** the cheek walls' sloping tops (w01): brick pavers laid in herringbone, here small pavers turned 45° */
  cheekTop: { tile: [0.24, 0.12], color: '#a85040', alt: '#984636', share: 0.45, spread: 0.06, gap: 1.1 },
  /** the downpipes, their hoppers, shoes and brackets: dark painted cast iron (w01) */
  iron: { tile: [0.3, 0.6], color: '#2f2c2b', alt: '#383433', share: 0.4, spread: 0.03, gap: 0.9 },
  /** the litter bin by the steps (w01): dark green slatted steel, upright slats, its domed lid a shade darker */
  bin: { tile: [0.07, 0.8], color: '#35523a', alt: '#2c4631', share: 0.45, spread: 0.03, gap: 1.25 },
  binLid: { tile: [0.3, 0.3], color: '#2b4330', alt: '#253b2a', share: 0.4, spread: 0.03, gap: 0.9 },
  /** the pale stone: the sills, the parapet's coping, the plinth's ledge */
  stone: { ...CALM, tile: [0.9, 0.3], color: '#d8cfbf', alt: '#cec4b3', share: 0.35, gap: 0.85 },
  /** the sash windows: pale panes reflecting the sky in dark timber frames (dark gaps) */
  sash: { tile: [0.42, 0.52], color: '#7d8b90', alt: '#6c7a80', share: 0.35, spread: 0.04, gap: 0.5 },
  /** the basement's barred windows: dark, upright bars */
  bars: { tile: [0.14, 0.8], color: '#2d2927', alt: '#35302d', share: 0.4, spread: 0.03, gap: 1.3 },
  /** the entrance's iron-grille door (w01) */
  grille: { tile: [0.24, 0.36], color: '#2f2a27', alt: '#3a332e', share: 0.4, spread: 0.04, gap: 1.25 },
  /** the steps and the porch floor: reddish concrete treads (w01) */
  steps: { tile: [0.9, 0.32], color: '#9b5444', alt: '#8e4c3e', share: 0.4, spread: 0.05, gap: 0.8 },
  /** the white flat roofs: the membrane in big calm squares (the satellite) */
  flat: { tile: [2.4, 2.4], color: '#e6e3dc', alt: '#dedbd3', share: 0.35, spread: 0.03, gap: 0.9 },
  /** the red end roofs (the satellite's strips) */
  redRoof: { tile: [2.0, 2.0], color: '#9f4b37', alt: '#924431', share: 0.4, spread: 0.05, gap: 0.86 },
  /** the stair hall's skylight: pale panes on the straight grid, dark frames */
  skylight: { tile: [0.8, 1.2], color: '#a7b6bb', alt: '#98a8ae', share: 0.35, spread: 0.03, gap: 0.55 },
  /** the rooftop plant: grey steel */
  plant: { tile: [0.7, 0.5], color: '#9da2a4', alt: '#90959a', share: 0.35, spread: 0.04, gap: 0.8 },
  // ── the grounds ──
  /** the bare gravel plaza (decomposed granite, w02): fine, warm, faint joints */
  gravel: { tile: [0.42, 0.3], color: '#d7c49d', alt: '#cdb98f', share: 0.45, spread: 0.07, gap: 0.98 },
  /** the brick apron at the steps (w01): small pavers */
  apron: { tile: [0.4, 0.2], color: '#a95c47', alt: '#9b5341', share: 0.42, spread: 0.05, gap: 0.86 },
  /** the Casa Rosa's walk and patio: pale concrete squares */
  walk: { tile: [1.5, 1.5], color: '#d3cbbb', alt: '#cbc2b1', share: 0.35, spread: 0.03, gap: 0.88 },
  /** the well: its brick curb (the wall's brick), its dark floor */
  wellFloor: { tile: [0.5, 0.5], color: '#4c3d33', alt: '#433630', share: 0.4, spread: 0.04, gap: 0.86 },
} satisfies Record<string, Paint>

export type PaintKey = keyof typeof PAINT

/** the clock's print (w01): a dark bronze square frame round a pale stone surround, the white dial, black ring, ticks,
 *  numerals and hands */
export const CLOCK_INK = { frame: '#4a3f33', surround: '#d6ccb9', dial: '#f6f3ea', ink: '#1f1c1a' } as const
