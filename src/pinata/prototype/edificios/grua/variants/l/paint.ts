// PROTOTYPE — the Grúa Portal, variant L ("Mosaico"): the papers. Horno 3 L's tile-mosaic paper (the kit's Paint: a
// colour, a second colour a share of the tiles take, the tile's size in metres, a small mostly-darker drift, the gap's
// darkness) in Horno 3 L's own rust and charcoal (copied from horno3/variants/l/paint.ts, not imported): the crane is
// machinery 150 m from Horno 3 and the photos (images/grua w01–w04) show it the same weathered rust-brown as the
// furnace's steelwork. The chords in Horno 3's rust-orange patched with rust-brown, the lattice's ties and braces a
// shade deeper so the bays read; the grating in the deck's rust-brown; the railings in the deep fascia brown (the
// crane's rails are rust like the rest, not Horno 3's yellow); the wheel trucks and the trolley in Horno 3's charcoal
// with rust bands; the operator's cab in the hut's rust with a dark window band; the pads, the wall and the bench in
// pale concrete, the plaza in big pale concrete slabs.
import type { Paint } from '../../../kit/paint'

export type { Paint } from '../../../kit/paint'

/** Horno 3 L's tower paper: small busy tiles */
const TOWER = { tile: [0.9, 0.62] as [number, number], spread: 0.1, gap: 0.7 }

export const PAINT = {
  // ── the steelwork ──
  /** the chords, the legs' and girders' main members, the knee braces, the ties under the girder (Horno 3's rust) */
  rust: { ...TOWER, color: '#a9552b', alt: '#7a3d23', share: 0.42 },
  /** the lattice's ties and braces, a shade deeper (Horno 3's deck colours), so the bays read against the chords */
  brace: { ...TOWER, tile: [0.8, 0.55], color: '#8f4d2b', alt: '#7a4229', share: 0.45 },
  /** the walkway's and the platforms' grating (on the straight grid, its slots cut by the grating paper, ../l.ts) */
  grating: { tile: [0.9, 0.45], color: '#7a4229', alt: '#8f4d2b', share: 0.4, spread: 0.06, gap: 0.72 },
  /** the grating's frames and bearers: Horno 3's fascia */
  frame: { ...TOWER, color: '#5b3121', alt: '#6e3a24', share: 0.4 },
  /** the railings and the ladder: the deep rust-brown, thin dark lines against the sky */
  rail: { ...TOWER, tile: [0.7, 0.5], color: '#62341f', alt: '#73402a', share: 0.35, spread: 0.06 },
  /** the stair's flights (Horno 3's stair) */
  stair: { ...TOWER, color: '#b8612e', alt: '#8e4726', share: 0.35 },
  // ── the machinery ──
  /** the wheel trucks, the trolley: Horno 3's charcoal with rusty plates */
  steel: { ...TOWER, tile: [1.1, 0.75], color: '#2f3035', alt: '#3b3739', share: 0.3 },
  /** the wheels, the trucks' bolsters, the trolley's carriages and hoist drum: Horno 3's rust bands */
  band: { ...TOWER, tile: [0.8, 0.5], color: '#6b3a25', alt: '#7f4629', share: 0.4 },
  /** the operator's cab: Horno 3's hut and its roof */
  hut: { ...TOWER, color: '#8a4526', alt: '#6f3820', share: 0.4 },
  hutRoof: { ...TOWER, color: '#5e3322', alt: '#6c3a25', share: 0.4 },
  /** the cab's window band (the kit's mirror paper: nothing modelled behind it), dark panes in rust frames */
  cabGlass: { tile: [0.6, 0.5], color: '#36424b', alt: '#3d4a53', share: 0.3, spread: 0.03, gap: 0.55 },
  // ── the grounds ──
  /** the crane's pads, the retaining wall (Horno 3's concrete) */
  concrete: { tile: [1.6, 0.8], color: '#aca598', alt: '#a39c8f', share: 0.3, spread: 0.04, gap: 0.8 },
  /** the wall's coping and the bench's seat, paler (w01) */
  coping: { tile: [1.2, 0.6], color: '#c6bfb1', alt: '#bdb6a8', share: 0.3, spread: 0.03, gap: 0.84 },
  /** the plaza: big pale concrete slabs (w01, the satellite) */
  paving: { tile: [3, 3], color: '#cfc9bd', alt: '#c5bfb2', share: 0.35, spread: 0.03, gap: 0.86 },
} satisfies Record<string, Paint>

export type PaintKey = keyof typeof PAINT
