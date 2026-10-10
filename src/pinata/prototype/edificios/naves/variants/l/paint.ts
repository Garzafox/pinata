// PROTOTYPE — the Naves Generadores, Mitsubishi y Sopladores, variant L ("Mosaico"): the papers. Horno 3 L's tile-mosaic
// paper (the kit's Paint: a colour, a second colour a share of the tiles take, the tile's size in metres, a small
// mostly-darker drift, the gap's darkness; a gap over 1 lightens: pale mortar, pale glazing bars) in the buildings' own
// colours, the photos' (images/naves s01, s02, m01–m03; auditorio u09; chimeneas user-14; the satellite):
// - the Sopladores' red-orange brick in small courses with pale mortar, its charcoal steel pilasters, its grey louvre
//   band under the eaves, its dark multi-pane windows with pale bars, its charcoal arched doors, its red corrugated roof;
// - the Generadores' brick a shade deeper (no photo of its own faces: the blueprint's default, brick like the others),
//   its red roof, its aisles' grey-brown flat roofs and pale rooftop plant, the grey stair core;
// - the Mitsubishi's deep red-brown brick (m01) with cream string courses, sills and copings on its stepped parapets,
//   its pale glass-block windows, the arched timber door, the dark sliding steel door, its tan sheet roof (the satellite);
// - the machinery in Horno 3 L's rust and charcoal (its `steel`, `shell`, `deck`, `rust`, `fascia`), apart from the brick
//   in colour (charcoal ducts with rusty plates, the cyclone, the rust platform and brackets);
// - the Auditorio's back-of-house as plain L paper: beige stucco (the Auditorio L's stage-house beige, copied), a pale
//   coping, grey shutters, the pale membrane roofs, the solar array, the striped canopy;
// - the ground: the Explanada's pale paving, its slate squares (m01), the lawns with their kerbs, the green steel fence
//   (u09), the yard's asphalt.
import type { Paint } from '../../../kit/paint'

export type { Paint } from '../../../kit/paint'

const CALM = { spread: 0.04, gap: 0.88 }
/** Horno 3 L's steelwork tiles (its TOWER) */
const TOWER = { tile: [0.9, 0.62] as [number, number], spread: 0.1, gap: 0.7 }

export const PAINT = {
  // ── the brick ──
  /** the Sopladores: small courses, two red-oranges, pale mortar (s01, s02) */
  brick: { tile: [0.6, 0.26], color: '#ad553b', alt: '#9a4932', share: 0.42, spread: 0.07, gap: 1.18 },
  /** the Generadores and its aisles, a shade deeper */
  genBrick: { tile: [0.6, 0.26], color: '#a34f38', alt: '#91452f', share: 0.42, spread: 0.07, gap: 1.16 },
  /** the Mitsubishi's deep red-brown (m01) */
  mitBrick: { tile: [0.6, 0.26], color: '#93472f', alt: '#823e2a', share: 0.42, spread: 0.07, gap: 1.14 },
  /** the plinth course along the foot of every brick wall */
  plinth: { tile: [0.9, 0.3], color: '#6e3626', alt: '#633023', share: 0.4, spread: 0.05, gap: 1.1 },
  /** the aisles' top course (a darker header course under the flat roofs) */
  cap: { tile: [0.6, 0.26], color: '#7f3c2b', alt: '#733627', share: 0.4, spread: 0.05, gap: 1.1 },
  /** the Mitsubishi's cream string courses, sills, copings and the oculi's rings (m01, m02) */
  cream: { ...CALM, tile: [0.9, 0.3], color: '#e2d5bb', alt: '#d6c8ad', share: 0.35, gap: 0.86 },
  // ── the openings ──
  /** the multi-pane windows: dark panes in pale bars (s02) */
  window: { tile: [0.42, 0.5], color: '#3c4950', alt: '#354148', share: 0.35, spread: 0.03, gap: 1.35 },
  /** the Mitsubishi's glass-block windows: small pale grey-green blocks (the INAH text, m02) */
  glassBlock: { tile: [0.3, 0.3], color: '#8fa5a3', alt: '#829896', share: 0.35, spread: 0.03, gap: 1.28 },
  /** the arched timber door (m02): vertical planks */
  door: { tile: [0.22, 1.1], color: '#6d4b2f', alt: '#5f4129', share: 0.45, spread: 0.05, gap: 0.78 },
  /** the steel doors: the Sopladores' arched leaves (s01), the Mitsubishi's sliding door (m03), the core's */
  steelDoor: { tile: [0.7, 0.7], color: '#383634', alt: '#312f2d', share: 0.35, spread: 0.04, gap: 0.8 },
  /** the Sopladores' louvre band under the eaves: grey slats (s01, s02) */
  louvre: { tile: [2.2, 0.24], color: '#7c7e7e', alt: '#717373', share: 0.3, spread: 0.03, gap: 0.6 },
  /** the Sopladores' steel pilasters between the bays (s02) */
  pier: { tile: [0.5, 0.9], color: '#3b3a3c', alt: '#444245', share: 0.35, spread: 0.04, gap: 0.82 },
  // ── the roofs ──
  /** the Generadores' and the Sopladores' red corrugated sheets (s02, the satellite) */
  roofRed: { tile: [3.4, 0.92], color: '#b4523c', alt: '#a54a36', share: 0.42, spread: 0.06, gap: 0.8 },
  /** the Mitsubishi's tan sheets (the satellite) */
  roofTan: { tile: [3.4, 0.92], color: '#bf9068', alt: '#b08460', share: 0.42, spread: 0.06, gap: 0.8 },
  /** the sheets' undersides and edges */
  roofUnder: { tile: [2.4, 1.2], color: '#5e3a2e', spread: 0.03, gap: 0.92 },
  /** the aisles' flat roofs: grey-brown membrane (the satellite) */
  roofFlat: { ...CALM, tile: [1.8, 1.8], color: '#7b766f', alt: '#716c66', share: 0.35, gap: 0.84 },
  /** the stair core's grey render; the rooftop plant's pale units */
  render: { ...CALM, tile: [1.6, 1.0], color: '#a6a6a1', alt: '#9c9c97', share: 0.35 },
  plant: { ...CALM, tile: [0.8, 0.5], color: '#c3c6c4', alt: '#b8bbb9', share: 0.35, gap: 0.8 },
  // ── the machinery (Horno 3 L's rust and charcoal) ──
  /** the ducts: charcoal with rusty plates (s01, s02; user-14's rust pipe) */
  duct: { ...TOWER, tile: [1.1, 0.75], color: '#3a3838', alt: '#5a3a2a', share: 0.34 },
  /** the cyclone's cone and drum */
  shell: { ...TOWER, tile: [1.1, 0.75], color: '#43403e', alt: '#5b3d2c', share: 0.32 },
  /** the platform's rust-brown deck, its rust-orange rails, the brackets' dark rust */
  deck: { ...TOWER, tile: [1.2, 0.9], color: '#7a4229', alt: '#8f4d2b', share: 0.4 },
  rail: { ...TOWER, tile: [0.7, 0.5], color: '#a9552b', alt: '#7a3d23', share: 0.42 },
  bracket: { ...TOWER, color: '#5b3121', alt: '#6e3a24', share: 0.4 },
  // ── the back-of-house ──
  /** beige stucco (u09; the Auditorio L's stage house), its pale coping and grey plinth */
  stucco: { ...CALM, tile: [3, 2], color: '#ddd0b5', alt: '#d4c7ab', share: 0.35 },
  coping: { ...CALM, tile: [1.6, 0.4], color: '#efebe2', alt: '#e7e2d8', share: 0.3, gap: 0.9 },
  plinthB: { ...CALM, tile: [1.6, 0.5], color: '#a9a08e', alt: '#a09784', share: 0.35, gap: 0.84 },
  /** the roll-up shutters: grey ribs */
  shutter: { tile: [3.6, 0.14], color: '#a7abac', alt: '#9da1a2', share: 0.3, spread: 0.03, gap: 0.7 },
  /** the service windows: dark panes, pale frames */
  serviceWin: { tile: [0.6, 0.6], color: '#3e4a50', alt: '#37434a', share: 0.3, spread: 0.03, gap: 1.3 },
  /** the flat membrane roofs, pale grey (the satellite) */
  roofB: { ...CALM, tile: [2.4, 2.4], color: '#c8c9c5', alt: '#bebfbb', share: 0.35, gap: 0.86 },
  /** the solar array on 532336762 (Horno 3 L's solar) */
  solar: { tile: [1.05, 1.7], color: '#26375a', alt: '#2c3f66', share: 0.4, spread: 0.04, gap: 0.55 },
  /** the loading canopy's stripes: white and pale green translucent sheets (the satellite) */
  stripeA: { ...CALM, tile: [1.4, 2.4], color: '#eef0ec', alt: '#e6e9e4', share: 0.3, gap: 0.9 },
  stripeB: { ...CALM, tile: [1.4, 2.4], color: '#a8c1b3', alt: '#9db6a8', share: 0.3, gap: 0.9 },
  /** dark steel posts */
  post: { tile: [0.4, 0.6], color: '#3a3d42', spread: 0.04, gap: 0.9 },
  // ── the ground ──
  /** the Explanada's pale paving (u09) */
  paving: { tile: [2.5, 2.5], color: '#cdc7bb', alt: '#c3bdb1', share: 0.35, spread: 0.03, gap: 0.86 },
  /** its slate squares (m01) */
  slate: { tile: [1.25, 1.25], color: '#6d6e6c', alt: '#636462', share: 0.35, spread: 0.03, gap: 0.82 },
  /** the lawns (u09) and their kerbs */
  lawn: { tile: [1.3, 1.3], color: '#7fae4f', alt: '#6f9c45', share: 0.45, spread: 0.05, gap: 0.85 },
  kerb: { tile: [1.2, 0.3], color: '#bdb6a8', alt: '#b3ac9e', share: 0.35, spread: 0.03, gap: 0.82 },
  /** the steps, the landing, the duct's pedestal: pale concrete */
  concrete: { tile: [1.6, 0.8], color: '#bfb8aa', alt: '#b5ae9f', share: 0.3, spread: 0.04, gap: 0.8 },
  /** the green steel fence's bars (u09: vertical rails), its black posts */
  fence: { tile: [0.14, 2.6], color: '#2f5d44', alt: '#2a553e', share: 0.3, spread: 0.03, gap: 0.5 },
  fencePost: { tile: [0.4, 0.6], color: '#24282a', spread: 0.03, gap: 0.9 },
  /** the service yard's asphalt */
  asphalt: { tile: [3, 3], color: '#5d5f61', alt: '#56585a', share: 0.35, spread: 0.03, gap: 0.92 },
} satisfies Record<string, Paint>

export type PaintKey = keyof typeof PAINT
