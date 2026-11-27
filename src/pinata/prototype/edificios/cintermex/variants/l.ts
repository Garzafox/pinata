// PROTOTYPE — Cintermex, variant L: "Mosaico". Horno 3's pick, the tamed tile mosaic, on Cintermex's blueprint, as the
// user has ended on for every landmark: every part in PARTS laid by ./l/kinds in the kit's tile-mosaic paper
// (../../kit/mosaic): the white-grey panelled convention centre and G/H on the kit's straight grid, the halls' dark
// patterned north face and silver east wall, the Arcada's white and grey-blue stripes and its white apse, the red space
// frame at the south-west corner, the yellow slatted canopies, the dark granite park entrance, the Holiday Inn's maroon
// bands, teal wings and terracotta roofs; mirror glass in black, dark, blue in red grids, pale green; the plazas' pale
// slabs and dark grid, the lots' asphalt; the fountains in the kit's paper water; the signs crisp prints. Eight sheets,
// one mesh each, plus the prints: lean, and clean far away, where every tile fades to flat colour.
import { mosaicMaterial } from '../../kit/mosaic'
import type { V2 } from '../../kit/parts'
import { Sheet } from '../../kit/sheet'
import { Water, waterMaterial } from '../../kit/water'
import type { BuildingBuilt, BuildingVariant } from '../../types'
import { PARTS, checkBlueprint } from '../blueprint'
import { type Sheets, stylePart } from './l/kinds'

/** a lamp under each fountain's water, lit at dusk (the pools' middles) */
const SPOTS = PARTS.flatMap((p) => {
  if (p.kind !== 'deck' || !p.id.startsWith('water-olla') && !p.id.startsWith('water-pool')) return []
  const n = p.outline.length
  const at: V2 = [p.outline.reduce((s, q) => s + q[0], 0) / n, p.outline.reduce((s, q) => s + q[1], 0) / n]
  return [{ at, color: '#ffd9a0' }]
})

function build(): BuildingBuilt {
  for (const p of checkBlueprint(PARTS)) console.warn(`[cintermex L] blueprint: ${p}`)
  const s: Sheets = { paper: new Sheet(), panel: new Sheet(), mirror: new Sheet(), trim: new Sheet(), ground: new Sheet(), inlay: new Sheet(), decal: new Sheet(), water: new Water(), extra: [] }
  PARTS.forEach((p, i) => stylePart(s, p, i))
  for (const [k, sh] of Object.entries(s)) if ((sh instanceof Sheet || sh instanceof Water) && sh.untagged) console.warn(`[cintermex L] ${sh.untagged} untagged vertices on the ${k} sheet`)
  // the ground's layers and the trim each pulled toward the camera in depth steps a little more than what's under them
  // (from far off the park's depth steps outgrow the few centimetres between them)
  const layer = (k: number, grid = false) => Object.assign(mosaicMaterial({ grid }), { polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -4 * k })
  const meshes: BuildingBuilt['meshes'] = []
  let triangles = 0
  const sheets: [Sheet | Water, () => BuildingBuilt['meshes'][number]['material']][] = [
    [s.paper, () => mosaicMaterial()],
    [s.panel, () => mosaicMaterial({ grid: true })],
    [s.mirror, () => mosaicMaterial({ mirror: true })],
    [s.trim, () => layer(2, true)],
    [s.ground, () => layer(1)],
    [s.inlay, () => layer(2)],
    [s.decal, () => layer(3)],
    [s.water, () => Object.assign(waterMaterial({ spots: SPOTS }), { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 })],
  ]
  for (const [sheet, material] of sheets) {
    if (!sheet.triangles) continue
    meshes.push({ geometry: sheet.build(), material: material() })
    triangles += sheet.triangles
  }
  for (const m of s.extra) {
    meshes.push(m)
    const g = m.geometry
    triangles += (g.index ? g.index.count : g.attributes.position!.count) / 3
  }
  return { meshes, triangles }
}

export default {
  name: 'Mosaico',
  blurb: "Horno 3's tile mosaic: white-grey panels, the striped Arcada, the red space frame on its corner, mirror glass, the Holiday Inn's maroon bands",
  build,
} satisfies BuildingVariant
