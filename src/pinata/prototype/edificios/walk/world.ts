// PROTOTYPE — walk mode's buildings: each one's blueprint parts, loaded when the stage walks it. What the walker stands on
// and bumps into is made from them in ./colliders.ts, and run by Rapier in ./walker.ts.
import type { Part } from '../kit/parts'
import type { BuildingKey } from '../types'

/** each building's blueprint parts, loaded when the stage walks it */
export const BLUEPRINTS: Record<BuildingKey, () => Promise<readonly Part[]>> = {
  horno3: () => import('../horno3/blueprint').then((m) => m.PARTS),
  naveLewis: () => import('../naveLewis/blueprint').then((m) => m.PARTS),
  arena: () => import('../arena/blueprint').then((m) => m.PARTS),
  chimeneas: () => import('../chimeneas/blueprint').then((m) => m.PARTS),
  cintermex: () => import('../cintermex/blueprint').then((m) => m.PARTS),
  auditorio: () => import('../auditorio/blueprint').then((m) => m.PARTS),
  artes: () => import('../artes/blueprint').then((m) => m.PARTS),
  papalote: () => import('../papalote/blueprint').then((m) => m.PARTS),
  prieto: () => import('../prieto/blueprint').then((m) => m.PARTS),
}
