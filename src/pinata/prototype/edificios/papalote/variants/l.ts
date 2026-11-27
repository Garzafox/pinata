// PROTOTYPE — the Papalote Museo del Niño, variant L: "Mosaico". Horno 3's pick (its variant L, the tamed tile mosaic),
// the house style of every landmark since, on Papalote's blueprint (the user, 2026-09-29: "apply texture to all of
// them"): every part in PARTS laid out by its kind (./l/kinds) in the kit's tile-mosaic paper (../../kit/mosaic), in
// Papalote's own colours (./l/paint): the naves' red-orange brick with its pilasters, dark windows, black doors and
// glazed monitors under orange-terracotta sheets; the green roof's lawn and banks with their kerbs, its pale paths and
// the grey yard; the white parapets, fin and vents; the skylights' mirror glass under white space-frame members on a
// triangle grid, on pale stone rims with steel railings; the plazas' concrete squares, the Juegos round's pink paving,
// blue ring and red drum; the rills and their red rails. The logos are crisp prints (./l/logo). Ten sheets (the house
// mosaic and the lawn as one mesh, the straight grid, the roof sheets, four ground layers, the mirror glass) plus the prints: lean, and
// clean far away, where every tile fades to flat colour.
import * as THREE from 'three'
import { mosaicMaterial } from '../../kit/mosaic'
import { Sheet, buildTogether } from '../../kit/sheet'
import type { BuildingBuilt, BuildingVariant } from '../../types'
import { PARTS, checkBlueprint } from '../blueprint'
import { type Sheets, stylePart } from './l/kinds'

function build(): BuildingBuilt {
  for (const p of checkBlueprint(PARTS)) console.warn(`[papalote L] blueprint: ${p}`)
  const s: Sheets = {
    paper: new Sheet(), panels: new Sheet(), roof: new Sheet(), lawn: new Sheet(),
    ground1: new Sheet(), ground2: new Sheet(), ground3: new Sheet(), rill: new Sheet(), glass: new Sheet(), extra: [],
  }
  PARTS.forEach((p, i) => stylePart(s, PARTS, p, i))
  for (const [k, sh] of Object.entries(s)) if (sh instanceof Sheet && sh.untagged) console.warn(`[papalote L] ${sh.untagged} untagged vertices on the ${k} sheet`)
  // the ground's layers, each pulled toward the camera in depth steps a little more than the one under it (from far off
  // the park's depth steps outgrow the 6 cm between them): the plaza, then the round's plaza, the ramp, the roof path
  // and the yard, then the round's ring, then the rills
  const layer = (k: number) => Object.assign(mosaicMaterial(), { polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -4 * k })
  const meshes: BuildingBuilt['meshes'] = []
  let triangles = 0
  const sheets: [Sheet[], THREE.Material][] = [
    // the naves' and the lawn's sheets share the house paper: one mesh
    [[s.paper, s.lawn], mosaicMaterial()],
    // white concrete and the space frame on the straight grid (the staggered rows made smooth concrete read as stone)
    [[s.panels], mosaicMaterial({ grid: true })],
    // the roof sheets are closed slabs: front faces only
    [[s.roof], Object.assign(mosaicMaterial(), { side: THREE.FrontSide })],
    [[s.ground1], layer(1)],
    [[s.ground2], layer(2)],
    [[s.ground3], layer(3)],
    [[s.rill], layer(4)],
    // glass with nothing modelled behind it (the windows, the monitors, the skylights): the kit's mirror paper
    [[s.glass], mosaicMaterial({ mirror: true })],
  ]
  for (const [group, material] of sheets) {
    const geometry = buildTogether(...group)
    if (!geometry) continue
    meshes.push({ geometry, material })
    triangles += group.reduce((n, sh) => n + sh.triangles, 0)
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
  blurb: "Horno 3's tile-mosaic paper: red brick naves under terracotta, a lawn roof, mirror skylights under white frames",
  build,
} satisfies BuildingVariant
