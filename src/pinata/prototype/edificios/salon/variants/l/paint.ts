// PROTOTYPE — the Salón de la Fama del Béisbol Mexicano, variant L ("Mosaico"): the papers. Horno 3 L's tile-mosaic
// paper (the kit's Paint: a colour, a second colour a share of the tiles take, the tile's size in metres, a small
// mostly-darker drift, the gap's darkness; a gap over 1 lightens: pale mortar, pale mullions) in the museum's own
// colours, the photos' (images/salon w01–w06) and the satellite's: the "million bricks", an orange-red brick in small
// courses with pale mortar on every wall (w01 sunlit, w02 overcast: between the two); the quarter vaults and the hall's
// barrel laid in the same brick a shade redder and browner (the satellite's red-brown roofs; w04, w05: the vaults read as
// the walls' brick, not as sheet); the flat roofs' pale salmon render; the hall's ribs a lighter terracotta; the portal's
// and the windows' dark glass in black steel mullions; the batting cages' grey steel roofs and the pergola's dark slats,
// so the steel reads apart from the brick; the pitcher's dark stone and his bed of grey river stones; the forecourt's
// pale concrete slabs and their brick diamonds; the round plaza's pale squares with grey ones among them (w04); the
// roof garden; the seating terrace's white chairs.
import type { Paint } from '../../../kit/paint'

export type { Paint } from '../../../kit/paint'

const CALM = { spread: 0.04, gap: 0.88 }

export const PAINT = {
  // ── the brick ──
  /** the walls: small courses, two orange-reds, pale mortar (w01, w02) */
  brick: { tile: [0.6, 0.26], color: '#c96b45', alt: '#b9603e', share: 0.42, spread: 0.07, gap: 1.16 },
  /** the plinth course along the foot of every wall, a shade deeper */
  plinth: { tile: [0.9, 0.3], color: '#9c4b32', alt: '#8f452e', share: 0.4, spread: 0.05, gap: 1.1 },
  /** the coping along the walls' and the parapets' tops: soldier courses */
  coping: { tile: [0.26, 0.4], color: '#b55b40', alt: '#a85439', share: 0.4, spread: 0.05, gap: 1.12 },
  /** the vaults: the same brick a shade redder and browner (the satellite's roofs), courses along the run */
  vault: { tile: [0.6, 0.26], color: '#c06045', alt: '#b0573e', share: 0.45, spread: 0.07, gap: 1.12 },
  /** the hall's barrel: long brick strips running down the curve, between its ribs (w04) */
  barrel: { tile: [0.42, 2.2], color: '#c36447', alt: '#b45a40', share: 0.45, spread: 0.06, gap: 0.86 },
  /** the hall's ribs, a lighter terracotta (w04: they catch the light across the barrel) */
  rib: { tile: [0.3, 0.8], color: '#cd7a58', alt: '#c2704f', share: 0.4, spread: 0.05, gap: 0.92 },
  /** the portal's arch soffit: the brick hood's underside, a shade darker in its shade (w01) */
  soffit: { tile: [0.6, 0.26], color: '#b5593d', alt: '#a65237', share: 0.42, spread: 0.06, gap: 1.12 },
  /** the flat roofs: pale salmon render (w04, the satellite) */
  roofFlat: { ...CALM, tile: [2.4, 2.4], color: '#cfa48c', alt: '#c69a83', share: 0.35 },
  /** the mirador's top: terracotta pavers */
  terrace: { tile: [0.6, 0.6], color: '#c98a6a', alt: '#bd7f60', share: 0.4, spread: 0.05, gap: 0.86 },
  // ── the glass (the kit's mirror paper: opaque, its panes on a straight grid) ──
  /** the portal's glass front: tall dark panes in black steel mullions (w01) */
  portalGlass: { tile: [1.5, 1.9], color: '#2d3a42', alt: '#34434b', share: 0.3, spread: 0.03, gap: 0.55 },
  /** the strip windows of the north wings and the garden wing (w02, w05) */
  window: { tile: [1.2, 1.4], color: '#2f3c44', alt: '#36444c', share: 0.3, spread: 0.03, gap: 0.6 },
  /** the portal's doors: a darker band of glass doors in black frames at the glass front's foot (w01) */
  doors: { tile: [1.1, 3.2], color: '#232c32', alt: '#2a343a', share: 0.3, spread: 0.03, gap: 0.5 },
  /** the arched windows: tall panes */
  arched: { tile: [0.9, 1.6], color: '#34434c', alt: '#3b4a53', share: 0.3, spread: 0.03, gap: 0.58 },
  // ── the steel ──
  /** the batting cages' grey corrugated roofs, long strips across them (the satellite) */
  cage: { tile: [0.5, 4.5], color: '#7a8084', alt: '#71777b', share: 0.4, spread: 0.04, gap: 0.82 },
  /** their posts and the pergola's posts and beams: dark grey steel */
  post: { tile: [0.4, 0.4], color: '#45494d', alt: '#3e4246', share: 0.35, spread: 0.04, gap: 0.86 },
  /** the pergola's slats (w04) */
  slat: { tile: [0.3, 1.2], color: '#575c60', alt: '#4f5458', share: 0.4, spread: 0.04, gap: 0.86 },
  /** the black steel canopy over the portal's doors (w01), the chimney's cap */
  dark: { ...CALM, tile: [1.2, 0.5], color: '#2c2e31', alt: '#26282b', share: 0.35 },
  // ── the statue ──
  /** the pitcher: dark speckled stone (w01, w06) */
  stone: { tile: [0.18, 0.16], color: '#5c5f5c', alt: '#4d504e', share: 0.45, spread: 0.08, gap: 0.8 },
  /** his bed of grey river stones (w01, w06) */
  gravel: { tile: [0.45, 0.36], color: '#a3a6a7', alt: '#5d6164', share: 0.5, spread: 0.14, gap: 0.5 },
  // ── the roofs' extras ──
  /** the roof garden (the satellite) */
  green: { tile: [0.9, 0.7], color: '#6f8d47', alt: '#62803f', share: 0.4, spread: 0.06, gap: 0.86 },
  /** the berms' lawn (w01) */
  lawn: { tile: [0.8, 0.6], color: '#6d9a43', alt: '#62903c', share: 0.4, spread: 0.06, gap: 0.9 },
  /** the seating terrace's white chairs in rows (w04) */
  seats: { tile: [0.5, 0.9], color: '#ebe8e1', alt: '#dedbd3', share: 0.4, spread: 0.03, gap: 0.7 },
  // ── the ground ──
  /** the forecourt's pale concrete slabs (w01) */
  concrete: { tile: [3.0, 3.0], color: '#d4cfc4', alt: '#cbc5b9', share: 0.35, spread: 0.03, gap: 0.86 },
  /** the forecourt's brick diamonds: herringbone-ish small pavers (w01) */
  diamond: { tile: [0.5, 0.25], color: '#b8735a', alt: '#a9684f', share: 0.45, spread: 0.06, gap: 0.84 },
  /** the round plaza: pale squares with grey ones among them, on the straight grid (w04) */
  plaza: { tile: [2.9, 2.9], color: '#dcd7cc', alt: '#9ea2a3', share: 0.3, spread: 0.03, gap: 0.82 },
} satisfies Record<string, Paint>

export type PaintKey = keyof typeof PAINT

/** the prints' inks: the black letters (w01), the perforations' dark voids, the nets */
export const INK = { letters: '#1d1d1d', voids: '#2a1712', net: '#1f2224' } as const
