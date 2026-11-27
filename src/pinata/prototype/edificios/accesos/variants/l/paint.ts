// PROTOTYPE — Accesos del parque, variant L ("Mosaico"): the papers, in Horno 3 L's tile mosaic (the house style: the
// user, 2026-10-10, "apply the texture to all of them"), in the gates' own colours (images/accesos w01–w05 and the
// satellite crops): the canopy's translucent green panels between black ribs (one panel a tile row, its gaps the ribs),
// the white fascia band on the street edge, the black steel (spine, columns, the lattice under the panels, the bar gate
// leaves, the totem), the booth's corten panels in two rusts, its dark mirror window, the totem's silver posts; A9's
// pale flat roofs, its dark slatted roof over the water, its pale concrete deck. The Paint type is the kit's.
import type { Paint } from '../../../kit/paint'

/** the canopy's rib pitch along the gate line (m): the panels' rows on the roof and the modelled ribs under it share it */
export const RIB_PITCH = 1.5
/** the panels' paper is laid from the landmark frame shifted by this much (x, z; ../l.ts): one panel tile spans the
 *  whole roof across (1000 m), and its edges fall at multiples of that, through the frame's origin, which is A3's
 *  centre and lies under A4's roof too. Shifted, no gate's roof holds a tile edge (each roof's across-coordinate stays
 *  ≥ 18 m from one) */
export const PANEL_SHIFT: [number, number] = [250, 250]

export const PAINT = {
  // ── the standard canopy (w01, w02, w04) ──
  /** the translucent green panels: one long tile a panel (across the whole roof: no joints along it), a row each rib
   *  pitch, the gaps the black ribs seen through the sheet. On the straight grid, drawn see-through up close (./l.ts) */
  panels: { tile: [1000, RIB_PITCH], color: '#96cdaa', alt: '#a6d6b8', share: 0.4, spread: 0.03, gap: 0.42 },
  /** the panels seen from under the canopy: lighter, as the sun comes through them (w02: pale glowing green between
   *  the ribs); a face lit only by the sky would read dark */
  underside: { tile: [1000, RIB_PITCH], color: '#a3dbb6', alt: '#b0e2c0', share: 0.4, spread: 0.03, gap: 0.42 },
  /** the white fascia band on the street edge (the satellite's pale strip): big calm render tiles */
  band: { tile: [2.4, 0.6], color: '#f0ede5', alt: '#e8e4da', share: 0.3, spread: 0.03, gap: 0.94 },
  /** the black steel: the arched spine, the columns, the ribs and braces, the gate leaves, the roof's edge frame */
  steel: { tile: [1.2, 0.45], color: '#2c2e30', alt: '#34363a', share: 0.4, spread: 0.04, gap: 0.8 },
  /** the booth's corten panels (w01: big rust squares, each its own shade of brown-orange, fine dark joints) */
  corten: { tile: [1.25, 1.05], color: '#93532f', alt: '#a8663b', share: 0.45, spread: 0.08, gap: 0.8 },
  /** the booth's flat top: a darker weathered cap */
  cap: { tile: [1.6, 1.6], color: '#5f4130', alt: '#684836', share: 0.4, spread: 0.04, gap: 0.88 },
  /** the booth's window onto the passage (w04: dark green-grey glass in black mullions): the mirror paper */
  window: { tile: [1.6, 1.4], color: '#3f5a57', alt: '#4a6662', share: 0.4, spread: 0.04, gap: 0.45 },
  /** the totem's black board and its silver posts (w01) */
  board: { tile: [0.6, 0.6], color: '#1f2022', alt: '#242527', share: 0.4, spread: 0.02, gap: 0.92 },
  posts: { tile: [0.4, 0.8], color: '#aeb2b5', alt: '#a2a6a9', share: 0.4, spread: 0.03, gap: 0.9 },
  // ── A9, the covered footbridge (the satellite) ──
  /** the pale flat roofs over the banks: membrane panels on the straight grid, their undersides a shade deeper */
  pale: { tile: [2.2, 2.2], color: '#e7e3d9', alt: '#dedacf', share: 0.35, spread: 0.03, gap: 0.9 },
  soffit: { tile: [2.2, 2.2], color: '#d3cec3', alt: '#cbc6ba', share: 0.35, spread: 0.03, gap: 0.92 },
  /** the slatted roof over the water: dark grey steel slats on their beams */
  slats: { tile: [0.9, 0.3], color: '#3c3f42', alt: '#45484b', share: 0.4, spread: 0.04, gap: 0.85 },
  /** the bridge deck: pale concrete in long slabs */
  deck: { tile: [2.4, 1.2], color: '#d2cabb', alt: '#c8bfae', share: 0.35, spread: 0.04, gap: 0.84 },
} satisfies Record<string, Paint>

export type PaintKey = keyof typeof PAINT

/** the printed letters: the band's dark letters, the totem's white letters and its pink number (w01), its pale panel */
export const INK = { band: '#2a2b2d', totem: '#f4f1ea', number: '#e0457b', board: '#1f2022', panel: '#eceae4' } as const
