// PROTOTYPE — Carlos y Adolfo Prieto, variant L: "Mosaico". Horno 3's pick (its variant L, the tamed tile mosaic), the
// house style of every landmark since, on the landmark's blueprint (the user, 2026-09-29: "apply texture to all of
// them"): every part in PARTS laid out by its kind (./l/kinds) in the kit's tile-mosaic paper (../../kit/mosaic), in the
// photos' colours (images/prieto w01–w06): the school's white render over its cream band and plinth, two rows of steel
// windows set into their reveals, string courses, the fretwork portal and its red steps, the red flat roof and the
// courtyard's pale corrugated gable on its open trusses; the auditorio's white Art Déco blocks, its relief pylons, the
// porch's grooved lintel, the hall's high windows under its pale sheet roof; the Explanada's pale concrete squares
// framed by terracotta bands, the garden's sett walks, the basins' blue paper water, the Obreros del Acero in bronze.
// "ESCUELAS" and "“ADOLFO PRIETO”" are crisp prints (../../kit/sign). Seven sheets (the walls, the sheet roofs, the
// ground's three layers, the windows, the water) plus the prints: lean, and clean far away, where every tile fades to
// flat colour.
import { mosaicMaterial } from '../../kit/mosaic'
import { Sheet } from '../../kit/sheet'
import { Water, waterMaterial } from '../../kit/water'
import type { BuildingBuilt, BuildingVariant } from '../../types'
import { PARTS, checkBlueprint } from '../blueprint'
import { WATER_SPOTS } from '../night'
import { type Sheets, stylePart } from './l/kinds'
import { WATER_COLORS } from './l/paint'

function build(): BuildingBuilt {
  for (const p of checkBlueprint(PARTS)) console.warn(`[prieto L] blueprint: ${p}`)
  const s: Sheets = { paper: new Sheet(), panels: new Sheet(), ground: new Sheet(), inlay: new Sheet(), walk: new Sheet(), glass: new Sheet(), water: new Water(), extra: [] }
  PARTS.forEach((p, i) => stylePart(s, p, i))
  for (const [k, sh] of Object.entries(s)) if ((sh instanceof Sheet || sh instanceof Water) && sh.untagged) console.warn(`[prieto L] ${sh.untagged} untagged vertices on the ${k} sheet`)
  // the ground's three layers, each pulled toward the camera in depth steps a little more than the one under it (from
  // far off the park's depth steps outgrow the 4–6 cm between them): the paving, its bands, the garden's walks
  const layer = <M extends { polygonOffset: boolean }>(m: M, k: number) => Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -4 * k })
  const meshes: BuildingBuilt['meshes'] = []
  let triangles = 0
  const sheets: [Sheet | Water, () => BuildingBuilt['meshes'][number]['material']][] = [
    [s.paper, () => mosaicMaterial()],
    // the corrugated sheet roofs on the straight grid (on the staggered rows they read as stone)
    [s.panels, () => mosaicMaterial({ grid: true })],
    [s.ground, () => layer(mosaicMaterial(), 1)],
    [s.inlay, () => layer(mosaicMaterial(), 2)],
    [s.walk, () => layer(mosaicMaterial(), 3)],
    // the windows and doors: nothing modelled behind them, so the mirror paper (opaque, panes on a straight grid)
    [s.glass, () => mosaicMaterial({ mirror: true })],
    [s.water, () => layer(waterMaterial({ ...WATER_COLORS, spots: WATER_SPOTS }), 1)],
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
  blurb: "Horno 3's tile-mosaic paper: the white school with its steel windows and red roof, the Déco auditorio, the Explanada's terracotta-banded squares",
  build,
} satisfies BuildingVariant
