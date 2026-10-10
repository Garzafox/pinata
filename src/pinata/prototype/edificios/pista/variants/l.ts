// PROTOTYPE — the Pista de Hielo, variant L: "Mosaico". Horno 3's pick (its variant L, the tamed tile mosaic), the house
// style of every landmark since, on the rink's blueprint (the user, 2026-10-10: "apply the texture to all of them"):
// every part in PARTS laid out by its kind (./l/kinds) in the kit's tile-mosaic paper (../../kit/mosaic), in the old
// Edificio Motores' own colours (./l/paint, images/pista w01, w03, w04): the hall's cream concrete-block panels, calm on
// the straight grid with a joint on every column and bay's middle, in its rust-red steel frame of 14 × 7 bays, two red
// girts and a deeper plinth; the red frieze round the top, its V-bracing a few real members over a salmon infill (4 m
// bays, nothing dense from 250 m); the red parapets with their pale coping over the pale flat roof; the two cream
// penthouses with red top bands and the grey duct between them; the entrance range in small cream blocks with red trim,
// its dark mirror windows, the TAQUILLA window, the four-leaf glass doors and the blue-and-white striped awnings; the
// old motor in corroded brown iron on its plinth; the pale paving on its own depth layer. "PISTA DE HIELO / FUNDIDORA"
// (no sponsors) and the TAQUILLA plate are crisp prints (./l/print). Four sheets and the prints.
import { mosaicMaterial } from '../../kit/mosaic'
import type { Box } from '../../kit/parts'
import { Sheet } from '../../kit/sheet'
import type { BuildingBuilt, BuildingVariant } from '../../types'
import { PARTS, checkBlueprint } from '../blueprint'
import { type HallInfo, type Sheets, stylePart } from './l/kinds'

/** the hall's half-length and half-width, its bays (the frame's columns along and across, less one), the frieze's foot */
function hallInfo(): HallInfo {
  const hall = PARTS.find((p): p is Box => p.id === 'hall' && p.kind === 'box')!
  const frieze = PARTS.find((p): p is Box => p.id === 'hall-frieze' && p.kind === 'box')!
  const count = (side: string) => PARTS.filter((p) => p.id.startsWith(`col-${side}-`)).length - 1
  return { half: [hall.size[0] / 2, hall.size[2] / 2], bays: [count('n'), count('w')], friezeY0: frieze.at[1] }
}

function build(): BuildingBuilt {
  for (const p of checkBlueprint(PARTS)) console.warn(`[pista L] blueprint: ${p}`)
  const s: Sheets = { paper: new Sheet(), grid: new Sheet(), glass: new Sheet(), ground: new Sheet(), extra: [] }
  const info = hallInfo()
  PARTS.forEach((p, i) => stylePart(s, p, i, info))
  for (const [k, sh] of Object.entries(s)) if (sh instanceof Sheet && sh.untagged) console.warn(`[pista L] ${sh.untagged} untagged vertices on the ${k} sheet`)
  // the paving pulled toward the camera in depth (from far off the park's depth steps outgrow its 10 cm over the lawn)
  const ground = Object.assign(mosaicMaterial(), { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 })
  const meshes: BuildingBuilt['meshes'] = []
  let triangles = 0
  // the panels, the frame and the machinery on the straight grid; the windows and doors (nothing behind them) mirror
  for (const [sheet, material] of [[s.paper, mosaicMaterial()], [s.grid, mosaicMaterial({ grid: true })], [s.glass, mosaicMaterial({ mirror: true })], [s.ground, ground]] as const) {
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
  blurb: "Horno 3's tile-mosaic paper: cream block panels in a rust-red frame, the V-braced frieze, striped awnings, the old motor",
  build,
} satisfies BuildingVariant
