// PROTOTYPE — the building kit's paper (docs/pinata-buildings.md §3.1): a Paint is one tile-mosaic paper, as the
// mosaic material (./mosaic) lays it through a Sheet (./sheet): its colour, a second colour a share of the tiles take,
// the tile's size in metres, how much each tile's value drifts (only a touch, and mostly darker, so nothing reads as a
// light blotch) and how dark the gaps between tiles are. A building's style is a handful of named papers (Horno 3 L's
// are in horno3/variants/l/paint.ts). Moved out of Horno 3's variant L for the Arena.

export interface Paint {
  color: string
  /** a second colour, taken by `share` of the tiles (chosen per tile) */
  alt?: string
  share?: number
  /** tile width and height (rows run horizontally on walls), metres */
  tile: [number, number]
  /** per-tile value drift (0.08 = about −10%…+6%) */
  spread?: number
  /** the gap between tiles: 1 = none, 0.6 = a dark line */
  gap?: number
}
