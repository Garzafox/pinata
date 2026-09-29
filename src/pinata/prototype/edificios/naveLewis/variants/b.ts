// PROTOTYPE — Nave Lewis, variant B: "Mosaico de materiales". Horno 3 L's tile-mosaic paper, one paper per material
// (./b/paper): the terracotta roof as long corrugated sheets with ribs down the slope, the annex in a brick bond with
// pale mortar, the entrance crowns as perforated bronze plate with real holes behind a W zig-zag of flat bars, the Domo
// as mirror-foil facets that each reflect a painted sky, the tubes in polished steel with their window bands, the
// pillars in speckled white stone, the paving in slabs with joints, grass with blade flecks, leafy hedges and topiary,
// slatted corten bins, glazed tiles and water that mirror the sky. Every part in PARTS at its blueprint place
// (./b/kinds), four meshes (the nave, the grounds, the glass, the printed sign), every fine print fading to flat far off.
import type { BuildingBuilt, BuildingVariant } from '../../types'
import { PARTS, checkBlueprint } from '../blueprint'
import { type Sheets, stylePart } from './b/kinds'
import { paperMaterial } from './b/paper'
import { Sheet } from './b/sheet'

function build(): BuildingBuilt {
  for (const p of checkBlueprint(PARTS)) console.warn(`[naveLewis B] blueprint: ${p}`)
  const s: Sheets = { paper: new Sheet(), ground: new Sheet(), glass: new Sheet(), extra: [] }
  PARTS.forEach((p, i) => stylePart(s, p, i))
  for (const [k, sh] of Object.entries(s)) if (sh instanceof Sheet && sh.untagged) console.warn(`[naveLewis B] ${sh.untagged} untagged vertices on the ${k} sheet`)
  const paper = paperMaterial()
  const glass = paperMaterial({ glass: true })
  const meshes: BuildingBuilt['meshes'] = []
  let triangles = 0
  for (const [sheet, material] of [[s.paper, paper], [s.ground, paper], [s.glass, glass]] as const) {
    if (!sheet.triangles) continue
    meshes.push({ geometry: sheet.build(), material })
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
  name: 'Mosaico de materiales',
  blurb: "L's mosaic paper, one per material: corrugated roof sheets, brick bond, perforated bronze crowns, mirror-foil Domo facets, speckled stone pillars, jointed paving, grass",
  build,
} satisfies BuildingVariant
