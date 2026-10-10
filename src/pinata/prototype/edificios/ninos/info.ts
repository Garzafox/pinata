// PROTOTYPE — what's known about Niños CONARTE (the old railway-wheel factory) and the Museo de Cera (Muscera), beside the Papalote, for its variants (a stub: its anatomy, frame and cameras come next).
import type { V2 } from '../kit/parts'
import type { StageViews } from '../types'

/** where the park places it (park x, z) */
export const ORIGIN: V2 = [55.0, 480.0]
/** the park's OSM buildings it stands in for */
export const BUILDINGS: readonly number[] = [431291250, 431291255]

/** the gardener's garden (park (0, 0)) from here */
export const GARDEN_VIEW: V2 = [-55.0, -480.0]

export const CAMERAS: StageViews = {
  close: { cam: [0, 1.7, 60], target: [0, 6, 0] },
  mid: { cam: [-70, 2.2, 50], target: [0, 8, 0] },
  far: { cam: [GARDEN_VIEW[0], 4, GARDEN_VIEW[1]], target: [0, 10, 0] },
  drone: { cam: [0, 300, -1], target: [0, 0, 0] },
}
