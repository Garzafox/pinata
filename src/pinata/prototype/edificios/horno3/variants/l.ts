// PROTOTYPE — Horno 3, variant L: "Mosaico oxidado". Round 1's A (the piñata mosaic) tamed and put on the shared
// blueprint: every part in PARTS laid out by its kind (./l/kinds STYLE) and wrapped in the piñatas' tile-mosaic paper
// (./l/mosaic), small busy tiles on the tower (rust-orange members patched with rust-brown, rust-brown decks with deep
// fascias, yellow-ish rails; charcoal vessels and pipes with rusty plates, proud rust hoops and flanges) and big calm
// tiles on the museum (louvre boards in three greys, pale ribs, a lighter roof, a blue-grey office with its window
// band and solar panels). The "horno³" board is a crisp print; H's fiesta banners hang by the door. Four sheets (steelwork,
// museum, ground and glass; the first three one mesh, as they share the paper) plus the board: lean, and legible far away, where
// every tile fades to flat colour.
import type { BuildingBuilt, BuildingVariant } from '../../types'
import { checkBlueprint } from '../../kit/check'
import { PARTS, SPEC } from '../blueprint'
import { type Sheets, stylePart } from './l/kinds'
import { mosaicMaterial } from './l/mosaic'
import { Sheet, buildTogether } from './l/sheet'

function build(): BuildingBuilt {
  for (const p of checkBlueprint(PARTS, SPEC)) console.warn(`[horno3 L] blueprint: ${p}`)
  const s: Sheets = { steel: new Sheet(), hall: new Sheet(), ground: new Sheet(), glass: new Sheet(), extra: [] }
  PARTS.forEach((p, i) => stylePart(s, p, i))
  for (const [k, sh] of Object.entries(s)) if (sh instanceof Sheet && sh.untagged) console.warn(`[horno3 L] ${sh.untagged} untagged vertices on the ${k} sheet`)
  const paper = mosaicMaterial()
  const glass = mosaicMaterial({ glass: true })
  const meshes: BuildingBuilt['meshes'] = []
  let triangles = 0
  // (the steelwork, the museum and the ground share the paper, so they are one mesh: one draw call, not three)
  for (const [sheets, material] of [[[s.steel, s.hall, s.ground], paper], [[s.glass], glass]] as const) {
    const geometry = buildTogether(...sheets)
    if (!geometry) continue
    meshes.push({ geometry, material })
    triangles += sheets.reduce((n, sh) => n + sh.triangles, 0)
  }
  for (const m of s.extra) {
    meshes.push(m)
    const g = m.geometry
    triangles += (g.index ? g.index.count : g.attributes.position!.count) / 3
  }
  return { meshes, triangles }
}

export default {
  name: 'Mosaico oxidado',
  blurb: "A's tile-mosaic paper, tamed: small rust and charcoal tiles on the tower, big calm grey louvre tiles on the museum, a crisp printed sign",
  build,
} satisfies BuildingVariant
