// PROTOTYPE — Nave Lewis, variant A: "Mosaico oxidado". Horno 3's pick (its L, the tamed tile mosaic) straight on Nave
// Lewis's blueprint, so the two landmarks match in the park: every part in PARTS laid by its kind (./a/kinds) in the
// piñatas' tile-mosaic paper (../../kit/mosaic) in the photos' colours (./a/paint). Big calm tiles on the hall: the pale
// grey wall panels over the dark glass, the terracotta roof laid as long sheets down its 16 alternating segments (their
// corrugation catching the light up close), the white fascia and ridge caps; small busy tiles on the corten (the globe's
// flat bands and its cut-out continents, the bollards, bins and totem) and on the stone (the pillars' grain, the
// granite benches), brick courses with pale mortar on the NW annex, slab joints on the plazas, grass and clipped
// hedges. Three materials of its own (./a/paper): the entrance crowns' perforated bronze (see-through holes up close,
// the W's braces proud of it), the Domo's mirror-silver facets (each panel coloured by what it sees, its seams, a
// daylight lift) and the curtain glass on a straight grid (see-through near, dark tint far). The NAVE LEWIS board is a
// crisp print. Eight meshes.
import { mosaicMaterial } from '../../kit/mosaic'
import { Sheet } from '../../kit/sheet'
import type { BuildingBuilt, BuildingVariant } from '../../types'
import { PARTS, checkBlueprint } from '../blueprint'
import { type Sheets, stylePart } from './a/kinds'
import { Tris, gridGlass, meshMaterial, mirrorMaterial, roofPaper } from './a/paper'

function build(): BuildingBuilt {
  for (const p of checkBlueprint(PARTS)) console.warn(`[naveLewis A] blueprint: ${p}`)
  const s: Sheets = {
    hall: new Sheet(), roof: new Sheet(), ground: new Sheet(), glass: new Sheet(), water: new Sheet(),
    mirror: new Tris({ bary: 3 }), mesh: new Tris({ perf: 2 }), extra: [],
  }
  const ctx = { parts: PARTS }
  PARTS.forEach((p, i) => stylePart(s, ctx, p, i))
  for (const [k, sh] of Object.entries(s)) if ((sh instanceof Sheet || sh instanceof Tris) && sh.untagged) console.warn(`[naveLewis A] ${sh.untagged} untagged vertices on the ${k} sheet`)
  const paper = mosaicMaterial()
  const meshes: BuildingBuilt['meshes'] = []
  let triangles = 0
  const layers: [Sheet | Tris, () => BuildingBuilt['meshes'][number]['material']][] = [
    [s.hall, () => paper], [s.ground, () => paper], [s.roof, roofPaper], [s.glass, gridGlass],
    [s.water, () => mosaicMaterial({ mirror: true })], [s.mirror, mirrorMaterial], [s.mesh, meshMaterial],
  ]
  for (const [sheet, material] of layers) {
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
  name: 'Mosaico oxidado',
  blurb: "Horno 3's tamed tile mosaic: big calm tiles on the pale hall and its corrugated terracotta roof, small ones on the corten and stone, a mirror Domo, perforated bronze crowns",
  build,
} satisfies BuildingVariant
