// PROTOTYPE — how the building is lit at night (../fx/buildings.ts reads it): a stub on the default lighting until its
// own plan is written from its night photos.
import { type FxPartInfo, type LightSpec, defaultLight } from '../fx/plan'

export function light(p: FxPartInfo): LightSpec {
  return defaultLight(p)
}
