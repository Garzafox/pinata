// PROTOTYPE — what's known about the Papalote Museo del Niño: its underground halls under a green roof, their skylights and sunken courts, and the two brick naves it took over, for its variants (a stub: its anatomy, frame and cameras come next).
import type { V2 } from '../kit/parts'
import type { StageViews } from '../types'

/** where the park places it (park x, z) */
export const ORIGIN: V2 = [-20.0, 470.0]
/** the park's OSM buildings it stands in for */
export const BUILDINGS: readonly number[] = [431291252, 431291254]

/** the gardener's garden (park (0, 0)) from here */
export const GARDEN_VIEW: V2 = [20.0, -470.0]

export const CAMERAS: StageViews = {
  close: { cam: [0, 1.7, 60], target: [0, 6, 0] },
  mid: { cam: [-70, 2.2, 50], target: [0, 8, 0] },
  far: { cam: [GARDEN_VIEW[0], 4, GARDEN_VIEW[1]], target: [0, 10, 0] },
  drone: { cam: [0, 300, -1], target: [0, 0, 0] },
}
