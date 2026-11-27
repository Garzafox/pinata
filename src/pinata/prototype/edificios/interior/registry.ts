// PROTOTYPE — the interiors (./types.ts) by building, loaded when a page asks: the park's landmarks and zones
// (../Landmark.tsx, ../zone.ts). The stage keeps its own glob (../Edificios.tsx).
import type { BuildingKey } from '../types'
import type { BuildingInterior } from './types'

const MODULES = import.meta.glob<{ default: BuildingInterior }>('../*/interior/index.ts')
const cache = new Map<BuildingKey, Promise<BuildingInterior | null>>()

/** whether the building has an interior */
export const hasInterior = (key: BuildingKey) => !!MODULES[`../${key}/interior/index.ts`]

/** the building's interior (once; null if it has none) */
export function loadInterior(key: BuildingKey): Promise<BuildingInterior | null> {
  let p = cache.get(key)
  if (!p) {
    const load = MODULES[`../${key}/interior/index.ts`]
    p = load ? load().then((m) => m.default) : Promise.resolve(null)
    cache.set(key, p)
  }
  return p
}
