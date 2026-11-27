// PROTOTYPE — Arena Monterrey, variant L: "Mosaico". Horno 3's pick (its variant L, the tamed tile mosaic) on the
// Arena's blueprint, as the user asked (2026-09-29: "go with the one we selected for horno 3… texture"): every part in
// PARTS laid out by its kind (./l/kinds) in the kit's tile-mosaic paper (../../kit/mosaic): big calm tiles on the pale
// vault, its white arches and ribs; the ends' and the drums' mirror glass as glossy paper in three bands of blue under
// white caps; the black pylon; the plazas' paving, the compass rose's star, the red bands, the asphalt lots. The
// letters on the glass and the boards are crisp prints (../../kit/sign). Five sheets (one mesh each: the building, the
// ground's three layers, the mirror glass) plus the prints: lean, and clean far away, where every tile fades to flat colour.
import { mosaicMaterial } from '../../kit/mosaic'
import { Sheet } from '../../kit/sheet'
import type { BuildingBuilt, BuildingVariant } from '../../types'
import { PARTS, checkBlueprint } from '../blueprint'
import { type Sheets, stylePart } from './l/kinds'

function build(): BuildingBuilt {
  for (const p of checkBlueprint(PARTS)) console.warn(`[arena L] blueprint: ${p}`)
  const s: Sheets = { paper: new Sheet(), ground: new Sheet(), inlay: new Sheet(), decal: new Sheet(), mirror: new Sheet(), extra: [] }
  PARTS.forEach((p, i) => stylePart(s, p, i))
  for (const [k, sh] of Object.entries(s)) if (sh instanceof Sheet && sh.untagged) console.warn(`[arena L] ${sh.untagged} untagged vertices on the ${k} sheet`)
  const paper = mosaicMaterial()
  const mirror = mosaicMaterial({ mirror: true })
  // the ground's three layers, each pulled toward the camera in depth steps (so at any distance) a little more than the
  // one under it: from far off the park's depth steps outgrow the 5–10 cm between them and the ground (they z-fought
  // from 400 m up)
  const layer = (k: number) => Object.assign(mosaicMaterial(), { polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -4 * k })
  const meshes: BuildingBuilt['meshes'] = []
  let triangles = 0
  for (const [sheet, material] of [[s.paper, paper], [s.ground, layer(1)], [s.inlay, layer(2)], [s.decal, layer(3)], [s.mirror, mirror]] as const) {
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
  blurb: "Horno 3's tile-mosaic paper: a pale vault with white arches and ribs, banded mirror glass, crisp printed letters",
  build,
} satisfies BuildingVariant
