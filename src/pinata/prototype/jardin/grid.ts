// PROTOTYPE — the garden's plot as a grid, with nothing to draw: its size, its 1 m tiles, and a placed piece. Pure (no
// three.js), so the garden's model (../mundo/garden.ts) and its tests can use it; terrain.ts and pieces.tsx re-export it.
import type { PropKey } from './props.ts'

/** the plot you may shape and build on: PLOT × PLOT metres of 1 m tiles, centred on the world's origin */
export const PLOT = 20

/** a piece placed on the plot */
export interface Placed {
  id: number
  key: PropKey
  tx: number
  tz: number
  rot: number
  /** when it went in, on the page's garden clock (the cempasúchil grows from then) */
  at: number
}

/** a tile's centre in world metres (the same for x and z) */
export const tileCentre = (t: number) => t - PLOT / 2 + 0.5
/** the tile a world coordinate falls in (may be off the plot) */
export const tileOf = (w: number) => Math.floor(w + PLOT / 2)
/** whether a tile is on the plot */
export const onPlot = (tx: number, tz: number) => tx >= 0 && tz >= 0 && tx < PLOT && tz < PLOT
