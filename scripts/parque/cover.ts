// PROTOTYPE tooling — reading the satellite: which Esri tile pixel a point falls on, what a pixel's colour says the
// ground is (lawn, dry grass, tree canopy, or paved: roofs, paths, plazas, bare ground), and a majority filter that
// tidies the result. Water isn't read from the colours: it comes from OpenStreetMap.

export const COVER = { lawn: 0, dry: 1, canopy: 2, paved: 3 } as const
/** a class's grey value in the cover PNGs */
export const COVER_STEP = 60
/** the imagery's zoom: ~0.54 m a pixel at Monterrey's latitude */
export const Z = 18

/** lat/lon → global pixel coordinates at zoom z (Web Mercator, 256 px tiles) */
export function lonLatToPixel(lat: number, lon: number, z = Z): [number, number] {
  const n = 256 * 2 ** z
  const r = (lat * Math.PI) / 180
  return [((lon + 180) / 360) * n, ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n]
}

/** a pixel's class from its colour (thresholds read off the meadow's tile: tan grass, green patches, dark trees, white paths) */
export function classify(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const v = max / 255
  const s = max ? (max - min) / max : 0
  if (s < 0.22 || v > 0.82) return COVER.paved
  if (g >= r && g > b) return v < 0.25 ? COVER.canopy : COVER.lawn
  if (r > b + 30) return v < 0.3 ? COVER.canopy : COVER.dry
  return COVER.paved
}

/** each cell takes the commonest class of the 3 × 3 round it (ties keep their own) */
export function majority(grid: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(grid.length)
  const count = new Int32Array(4)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      count.fill(0)
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          const a = Math.min(w - 1, Math.max(0, i + di))
          const b = Math.min(h - 1, Math.max(0, j + dj))
          count[grid[b * w + a]!]!++
        }
      const own = grid[j * w + i]!
      let best = own
      for (let c = 0; c < 4; c++) if (count[c]! > count[best]!) best = c
      out[j * w + i] = best
    }
  return out
}
