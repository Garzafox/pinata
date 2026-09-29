// PROTOTYPE — builds the chimneys in a palette (./papers): every part of the blueprint laid by ./kinds onto one sheet of
// the kit's tile-mosaic paper, so the seven chimneys and the Horno Alto 1 yard are one mesh, one draw call.
import { mosaicMaterial } from '../../kit/mosaic'
import { Sheet } from '../../kit/sheet'
import type { BuildingBuilt } from '../../types'
import { PARTS, checkBlueprint } from '../blueprint'
import { stylePart } from './kinds'
import type { Options, Palette } from './papers'

export function buildChimneys(label: string, P: Palette, o: Options): BuildingBuilt {
  for (const p of checkBlueprint(PARTS)) console.warn(`[chimeneas ${label}] blueprint: ${p}`)
  const sheet = new Sheet()
  PARTS.forEach((p, i) => stylePart(sheet, P, o, p, i))
  if (sheet.untagged) console.warn(`[chimeneas ${label}] ${sheet.untagged} untagged vertices`)
  return { meshes: [{ geometry: sheet.build(), material: mosaicMaterial() }], triangles: sheet.triangles }
}
