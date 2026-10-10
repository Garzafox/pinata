// PROTOTYPE — the Salón de la Fama del Béisbol Mexicano, variant L: "Mosaico". Horno 3's pick (its variant L, the tamed
// tile mosaic), the house style of every landmark since, on the museum's blueprint (the user, 2026-10-10: "apply the
// texture to all of them"): every part in PARTS laid out by its kind (./l/kinds) in the kit's tile-mosaic paper
// (../../kit/mosaic), in the museum's own colours (./l/paint, from images/salon w01–w06 and the satellite): López
// Salgado's "million bricks", an orange-red brick in small courses on every wall, the quarter vaults and the hall's
// ribbed barrel laid in the same brick a shade redder, the flat roofs' pale render inside brick copings; the portal's
// deep segmental arch over its glass front in black mullions; the perforated west tower and the tall block's canal
// wall; the strip windows of the canal front and the east wing's arched windows; the chimney with its dark cap; the
// batting cages' grey steel roofs and their nets, the pergola's dark slats (the steel apart from the brick); the
// pitcher in dark stone on his bed of grey stones; the forecourt's pale slabs with their brick diamonds and the round
// plaza's squares on their own depth layers; "SALÓN DE LA FAMA / DEL BEISBOL MEXICANO" a crisp black print (../../kit/sign's
// way). Six sheets and the prints: lean, and clean far away, where every tile fades to flat colour.
import { mosaicMaterial } from '../../kit/mosaic'
import { Sheet } from '../../kit/sheet'
import type { BuildingBuilt, BuildingVariant } from '../../types'
import { PARTS, checkBlueprint } from '../blueprint'
import { type Sheets, stylePart } from './l/kinds'

function build(): BuildingBuilt {
  for (const p of checkBlueprint(PARTS)) console.warn(`[salon L] blueprint: ${p}`)
  const s: Sheets = { paper: new Sheet(), metal: new Sheet(), glass: new Sheet(), ground: new Sheet(), plaza: new Sheet(), inlay: new Sheet(), extra: [] }
  PARTS.forEach((p, i) => stylePart(s, p, i))
  for (const [k, sh] of Object.entries(s)) if (sh instanceof Sheet && sh.untagged) console.warn(`[salon L] ${sh.untagged} untagged vertices on the ${k} sheet`)
  // the ground's two layers, each pulled toward the camera in depth steps a little more than the one under it (from far
  // off the park's depth steps outgrow the 4 cm between them): the slabs and the plaza, then the diamonds
  const layer = <M extends { polygonOffset: boolean }>(m: M, k: number) => Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -4 * k })
  const sheets: [Sheet, () => BuildingBuilt['meshes'][number]['material']][] = [
    [s.paper, () => mosaicMaterial()],
    // the steel on the straight grid (on the staggered rows sheet metal reads as stone)
    [s.metal, () => mosaicMaterial({ grid: true })],
    // the glass: nothing modelled behind it, so the mirror paper (opaque, its panes on a straight grid)
    [s.glass, () => mosaicMaterial({ mirror: true })],
    [s.ground, () => layer(mosaicMaterial(), 1)],
    [s.plaza, () => layer(mosaicMaterial({ grid: true }), 1)],
    [s.inlay, () => layer(mosaicMaterial(), 2)],
  ]
  const meshes: BuildingBuilt['meshes'] = []
  let triangles = 0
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
  blurb: "Horno 3's tile-mosaic paper: the red-brick range under its brick vaults, the arched glass portal, the grey steel cages",
  build,
} satisfies BuildingVariant
