// PROTOTYPE — Nave Lewis, variant D: "Cartón pintado". Horno 3's K brought to the nave: the whole complex as a hand-made
// model of card and pasted paper, painted with a soft brush in flat matte colours that only ever darken (no light
// spots), the paper's strips in low relief. Every part of the shared blueprint (../blueprint PARTS) is cut by its kind
// (./d/kinds.ts STYLE) and painted by what the photos show it made of (./d/paint.ts): the terracotta roof's
// corrugation over white fascia, pale grey wall panels over the dark hall seen through its glass, glass pane by pane
// in thin frames, the annex's brick bond, the entrances' bronze mesh crowns cut with holes and braced in W zig-zags on
// corten columns, the Domo's facets in silver foil that mirror a painted sky (and its tubes, with their windows), the
// corten globe with its cut continents, white stone pillars, the tiled panel, paving, lawns and leafy hedges, the
// "NAVE LEWIS" board a crisp print. Four cards (one mesh each: the nave, the Domo, the ground, the glass) and the sign;
// every vertex tagged with its part and role for the landmark effects; the glazing's glow is cut into its panes at
// night.
import { PARTS, checkBlueprint } from '../blueprint'
import type { BuildingBuilt, BuildingVariant } from '../../types'
import { Card } from './d/card'
import { type Cards, stylePart } from './d/kinds'
import { cartonMaterial } from './d/paint'

function build(): BuildingBuilt {
  for (const p of checkBlueprint(PARTS)) console.warn(`[naveLewis D] blueprint: ${p}`)
  const c: Cards = { bldg: new Card(), domo: new Card(), ground: new Card(), glass: new Card(), extra: [] }
  PARTS.forEach((p, i) => stylePart(c, p, i))
  const card = cartonMaterial()
  const glass = cartonMaterial({ glass: true })
  const meshes: BuildingBuilt['meshes'] = []
  let triangles = 0
  for (const [name, sheet, material] of [['nave', c.bldg, card], ['domo', c.domo, card], ['ground', c.ground, card], ['glass', c.glass, glass]] as const) {
    if (sheet.untagged) console.warn(`[naveLewis D] ${sheet.untagged} untagged vertices on the ${name} card`)
    if (!sheet.triangles) continue
    meshes.push({ geometry: sheet.geometry(), material })
    triangles += sheet.triangles
  }
  for (const m of c.extra) {
    meshes.push(m)
    const g = m.geometry
    triangles += (g.index ? g.index.count : g.attributes.position!.count) / 3
  }
  return { meshes, triangles }
}

export default {
  name: 'Cartón pintado',
  blurb: 'a hand-made card model painted with a soft brush: corrugated terracotta roofs, pale panels over dark glass pane by pane, brick annex, bronze mesh crowns, a silver-foil Domo',
  build,
} satisfies BuildingVariant
