// PROTOTYPE — what's known about Horno 3 (Horno Alto No. 3, "El Gigante Durmiente"), for its variants: the research
// (docs/reference/places/fundidora/README.md §2.1) and the reference photos (docs/reference/places/fundidora/images/horno3).

/** the building's OSM footprint (museum and furnace yard together), metres, centred on its centroid; x east, z south */
export const FOOTPRINT: [number, number][] = [
  [-49.3, -52.8], [-38.5, -56.8], [-31.4, -39.3], [-18.4, -44.5], [-1.4, -5.7], [26.5, -15.9], [43.9, 0.7], [45.6, 29.8],
  [-4.9, 33.4], [-4.1, 42.3], [-9.1, 42.9],
]

/** the furnace structure's height to its top platform, metres */
export const HEIGHT = 70

/** the gardener's garden is ~570 m from here, to the NNW: the far view's viewpoint (x, z) */
export const GARDEN_VIEW: [number, number] = [-160, -550]
