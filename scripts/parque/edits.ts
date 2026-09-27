// PROTOTYPE tooling — the hand-edited layer over the satellite cover, applied in order by build-park.mjs before the trees
// are scattered. Coordinates are metres from the plot's centre (x east, z south).
//   clear      trees out (canopy → lawn), everything else kept
//   lawn       everything → lawn (no dry grass, no trees, no paving)
//   grove      → canopy (trees will grow there)
//   sightline  a corridor cleared of trees, from a point to another (or to Horno 3)
import type { Ring, XZ } from '../../src/pinata/prototype/parque/geo'

export type Shape = { circle: { at: XZ; r: number } } | { polygon: Ring }
export type Edit = ({ op: 'clear' | 'lawn' | 'grove' } & Shape) | { op: 'sightline'; from: XZ; to: XZ | 'horno3'; width: number }

export const EDITS: Edit[] = [
  // the garden and the lawn round it: green, no trees
  { op: 'lawn', circle: { at: [0, 0], r: 22 } },
  // from the garden, Horno 3 across the park
  { op: 'sightline', from: [0, 0], to: 'horno3', width: 16 },
]
