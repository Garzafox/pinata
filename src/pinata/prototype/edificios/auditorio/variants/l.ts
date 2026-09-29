// PROTOTYPE — the Auditorio Banamex, variant L: "Mosaico". Horno 3's pick (its variant L, the tamed tile mosaic), the
// house style of every landmark since, on the auditorio's blueprint (the user, 2026-09-29: "apply the texture"): every
// part in PARTS laid out by its kind (./l/kinds) in the kit's tile-mosaic paper (../../kit/mosaic), in the auditorio's
// own colours: the fan's light grey sheet metal, ribbed on its outer wall; the cream corrugated wings; the pale concrete
// fins and side walls with louvred leaning edges; the entrance's panels, louvred sides and white soffit over its dark
// green glass; the beige stage house under its white slatted frieze; the plaza's paving, terracotta bands, grass and
// white sails. The logos and L1 / L2 are crisp prints (../../kit/sign). Five sheets (the building's mosaic and its
// cladding's straight grid, the ground's two layers, the glass) plus the prints: lean, and clean far away, where every tile fades to flat colour.
import { mosaicMaterial } from '../../kit/mosaic'
import { Sheet } from '../../kit/sheet'
import type { BuildingBuilt, BuildingVariant } from '../../types'
import { PARTS, checkBlueprint } from '../blueprint'
import { type Sheets, stylePart } from './l/kinds'

function build(): BuildingBuilt {
  for (const p of checkBlueprint(PARTS)) console.warn(`[auditorio L] blueprint: ${p}`)
  const s: Sheets = { paper: new Sheet(), panels: new Sheet(), ground: new Sheet(), inlay: new Sheet(), glass: new Sheet(), extra: [] }
  PARTS.forEach((p, i) => stylePart(s, p, i))
  for (const [k, sh] of Object.entries(s)) if (sh instanceof Sheet && sh.untagged) console.warn(`[auditorio L] ${sh.untagged} untagged vertices on the ${k} sheet`)
  // the ground's two layers, each pulled toward the camera in depth steps a little more than the one under it (from far
  // off the park's depth steps outgrow the 6 cm between them)
  const layer = (k: number) => Object.assign(mosaicMaterial(), { polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -4 * k })
  const meshes: BuildingBuilt['meshes'] = []
  let triangles = 0
  // the entrance glass has no room modelled behind it: the kit's mirror paper, opaque, its panes on a straight grid
  // the cladding's panels on the straight grid (on the mosaic's staggered rows it read as stone)
  for (const [sheet, material] of [[s.paper, mosaicMaterial()], [s.panels, mosaicMaterial({ grid: true })], [s.ground, layer(1)], [s.inlay, layer(2)], [s.glass, mosaicMaterial({ mirror: true })]] as const) {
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
  name: 'Mosaico',
  blurb: "Horno 3's tile-mosaic paper: a light grey ribbed fan, cream corrugated wings, louvred concrete fins, printed logos",
  build,
} satisfies BuildingVariant
