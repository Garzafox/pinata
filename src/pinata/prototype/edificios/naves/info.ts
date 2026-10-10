// PROTOTYPE — what's known about the Horno Alto 1 naves east of Horno 3: the Nave Generadores, the Nave Mitsubishi, the Pabellón Sopladores and the small buildings beside them, for its variants (a stub: its anatomy, frame and cameras come next).
import type { V2 } from '../kit/parts'
import type { StageViews } from '../types'

/** where the park places it (park x, z) */
export const ORIGIN: V2 = [380.0, 495.0]
/** the park's OSM buildings it stands in for */
export const BUILDINGS: readonly number[] = [345534555, 345534554, 532336757, 532336758, 532336759, 532336760, 532336761, 532336762, 532336763, 532336764]

/** the gardener's garden (park (0, 0)) from here */
export const GARDEN_VIEW: V2 = [-380.0, -495.0]

export const CAMERAS: StageViews = {
  close: { cam: [0, 1.7, 60], target: [0, 6, 0] },
  mid: { cam: [-70, 2.2, 50], target: [0, 8, 0] },
  far: { cam: [GARDEN_VIEW[0], 4, GARDEN_VIEW[1]], target: [0, 10, 0] },
  drone: { cam: [0, 300, -1], target: [0, 0, 0] },
}
