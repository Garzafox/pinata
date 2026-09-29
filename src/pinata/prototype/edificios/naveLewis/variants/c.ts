// PROTOTYPE — Nave Lewis, variant C: "Papel recortado". Horno 3 M's layered cut paper, done well, on the shared blueprint
// (../blueprint PARTS, every part where it stands), with M's care for the ground round it:
//   the nave    the terracotta roof as sixteen cut sheets in two tones (the raised segments catch more sun), each
//               printed with its corrugation and cut with a pale edge down its rakes, white fascia boards and ridge caps,
//               the glazed risers between; the browner aisle and porch on slender columns with knee braces; the pale
//               grey wall panels a proud band of card over the dark glass, proud pale gables on the outside ends
//   the boxes   bluer glass over a dark room, the perforated bronze crown band with its W of braces in front and its
//               posts, every other one down to the ground as the box's mullion; a cream "NAVE LEWIS" board, fiesta
//               banners with cut diamonds
//   the rest    the brick annex with its ochre doors, Pabellón 2, the chimney in concrete courses with proud bands and
//               its ladder bracketed back to it; the Domo a mirror of silver foil facets, each lit by what it faces, its
//               two faceted tubes with their window bands
//   the ground  the corten globe as flat cut rings with silver continents; the fountain's white chamfered pillars with
//               their caps, the granite benches on their blocks, water with soft ripples spilling over the weir, the
//               blue-and-white tiled panel; lawns in drifts of green with pale cut edges, clipped hedges, topiary balls in
//               white pots, slatted corten bins, bollards on slung chains, the "1" totem, shrubs in clumps of leafy paper
// Four sheets (one mesh each: card, thin sheets, glass, foil) and the sign's printed face: lean, and calm from the garden,
// where every print fades to flat colour. The per-kind builders are in ./c/kinds.ts, the papers in ./c/looks.ts and
// ./c/paper.ts, the paper sink in ./c/sheet.ts.
import * as THREE from 'three'
import type { BuildingBuilt, BuildingVariant } from '../../types'
import { PARTS, checkBlueprint } from '../blueprint'
import { type Ctx, buildPart } from './c/kinds'
import { foilMaterial, glassMaterial, paperMaterial } from './c/paper'
import { Sheet } from './c/sheet'

function build(): BuildingBuilt {
  for (const p of checkBlueprint(PARTS)) console.warn(`[naveLewis C] blueprint: ${p}`)
  const ctx: Ctx = { card: new Sheet(), sheet: new Sheet(), glass: new Sheet(), foil: new Sheet(), extra: [], parts: PARTS, posts: new Set() }
  PARTS.forEach((p, i) => buildPart(p, i, ctx))
  const meshes: BuildingBuilt['meshes'] = []
  let triangles = 0
  for (const [sheet, material] of [
    [ctx.card, paperMaterial(THREE.FrontSide)],
    [ctx.sheet, paperMaterial(THREE.DoubleSide)],
    [ctx.glass, glassMaterial()],
    [ctx.foil, foilMaterial()],
  ] as const) {
    if (sheet.untagged) console.warn(`[naveLewis C] ${sheet.untagged} untagged vertices`)
    if (!sheet.triangles) continue
    meshes.push({ geometry: sheet.geometry(), material })
    triangles += sheet.triangles
  }
  for (const m of ctx.extra) {
    meshes.push(m)
    const g = m.geometry
    triangles += (g.index ? g.index.count : g.attributes.position!.count) / 3
  }
  return { meshes, triangles }
}

export default {
  name: 'Papel recortado',
  blurb: "M's layered cut paper: sixteen corrugated terracotta sheets with pale cut edges, glass under perforated bronze crowns, a foil-faceted Domo, and the fountain's white pillars, lawns, hedges and topiary cared for",
  build,
} satisfies BuildingVariant
