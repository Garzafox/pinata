// PROTOTYPE — where the park's water may be swum, a cell of the walk grid at a time. Pure.
import type { ParkWater } from './data/types.ts'
import { AREA_RANGE, type Grid, bilinear, polygonSdf } from './fields.ts'
import type { Ring } from './geo.ts'

/** water bodies smaller than this (m²: the fountains and pools) stay closed */
export const OPEN_WATER = 1000
/** a walk cell's centre is at least this far from the water (m): more than half the cell's diagonal */
export const LAND_CLEAR = 0.75

const UNREACHED = 1
const REACHED = 2

const area = (r: Ring) => Math.abs(r.reduce((s, [x, z], i) => s + x * r[(i + 1) % r.length]![1] - r[(i + 1) % r.length]![0] * z, 0)) / 2

/**
 * The cells that swimming adds to the walk grid `wg` (1 a cell): in an open water body or in the strip between it and
 * the land, allowed by `may`, and reached from a `land` cell, so there is always a way back out.
 */
export function swimCells(wg: Grid, g: Grid, water: readonly ParkWater[], may: (k: number) => boolean, land: (i: number, j: number) => boolean): Uint8Array {
  const open = water.filter((w) => area(w.ring) - w.holes.reduce((s, h) => s + area(h), 0) >= OPEN_WATER)
  const sdf = polygonSdf(g, open.flatMap((w) => [w.ring, ...w.holes]), AREA_RANGE)
  const n = wg.w * wg.h
  const state = new Uint8Array(n)
  const queue = new Int32Array(n)
  let end = 0
  for (let j = 0; j < wg.h; j++)
    for (let i = 0; i < wg.w; i++) {
      const k = j * wg.w + i
      if (land(i, j)) {
        state[k] = REACHED
        queue[end++] = k
      } else if (may(k) && bilinear(g, sdf, 1, 0, wg.x0 + i + 0.5, wg.z0 + j + 0.5) < LAND_CLEAR) state[k] = UNREACHED
    }
  const out = new Uint8Array(n)
  const reach = (k: number) => {
    if (state[k] !== UNREACHED) return
    state[k] = REACHED
    out[k] = 1
    queue[end++] = k
  }
  for (let at = 0; at < end; at++) {
    const k = queue[at]!
    const i = k % wg.w
    if (i > 0) reach(k - 1)
    if (i < wg.w - 1) reach(k + 1)
    if (k >= wg.w) reach(k - wg.w)
    if (k < n - wg.w) reach(k + wg.w)
  }
  return out
}
