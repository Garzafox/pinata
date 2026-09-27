// PROTOTYPE tooling — where Parque Fundidora sits in the game's world (docs/superpowers/specs/2026-09-26-fundidora-park-design.md).
// Offsets are the research's: metres east (e) and north (n) of Horno 3's footprint centroid
// (docs/reference/places/fundidora/README.md).

/** the park polygon (leisure=park), Horno 3's footprint, and the former Plaza Sésamo (Zona Oriente, kept free) */
export const FENCE_WAY = 30987006
export const HORNO3_WAY = 532336753
export const ORIENTE_WAY = 30988074
/** where to start looking for the plot: the NW meadow's centroid (research §3 #2); build-park picks the nearest clear spot */
export const PLOT_SEED = { e: -160, n: 550 }
/** the main body is the park east of this (m east of Horno 3); west of it is the Santa Lucía tail, seen but not walked */
export const TAIL_CUT_E = -520
/** how far past the fence's bounding box the ground map (and the satellite cover) reach (m) */
export const MAP_MARGIN = 60
/** the cover's cell (m); the ground map's is 1 m */
export const COVER_CELL = 2
/** how far past the ground map the city ring reaches (m) */
export const RING = 400
