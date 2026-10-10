// PROTOTYPE — the Grúa Portal at night (../fx/buildings.ts reads it). From its two night photos (images/grua w02, from
// under the girder: the crane a black lattice against the sky, the plaza lit by the park's lamps; w03, from the
// north-east: the crane unlit in front of Horno 3's floodlit stoves and skip bridge): the crane stays dark, so it reads
// as a silhouette in front of the lit furnace, as in both photos; its cab's windows unlit (a museum piece); lamplight
// pools on the plaza. The pads, the wall and the bench stay dark.
import { type FxPartInfo, GLASS, LIGHT, type LightSpec } from '../fx/plan'

export function light(p: FxPartInfo): LightSpec {
  if (p.id === 'plaza') return { light: LIGHT.GROUND }
  return { light: LIGHT.NONE, glass: GLASS.OFF }
}
