// PROTOTYPE — Nave Lewis, variant A: "Mosaico oxidado". Horno 3's pick (its L, the tamed tile mosaic) straight on Nave
// Lewis's blueprint, so the two landmarks match in the park: every part in PARTS laid by its kind (./a/kinds) in the
// piñatas' tile-mosaic paper (../../kit/mosaic) in the photos' colours (./a/paint). Big calm tiles on the hall: the pale
// grey wall panels over the dark glass, the terracotta roof laid as long sheets down its 16 alternating segments (their
// corrugation catching the light up close), the white fascia and ridge caps; small busy tiles on the corten (the globe's
// flat bands and its cut-out continents, the bollards, bins and totem) and on the stone (the pillars' grain, the
// granite benches), brick courses with pale mortar on the NW annex, slab joints on the plazas, grass and clipped
// hedges. Two materials of its own (./a/paper): the entrance crowns' perforated bronze (see-through holes up close,
// the W's braces proud of it) and the curtain glass on a straight grid (see-through near, dark tint far); and the kit's
// shared pieces: the Domo, its tubes and the globe's continents in mirror-steel foil (../../kit/foil: each flat facet
// mirrors a painted sky), the pools in paper water (../../kit/water: a light shallow band, a green body, cut-paper
// ripples and sun sparkles, the weir spilling into a foam lip, and the fountains' underwater lamps at night: the
// blueprint's WATER_LIGHTS), and the corten globe turning once a minute or so (../../kit/spin). The
// NAVE LEWIS board is a crisp print. Nine meshes.
import { Foil, foilMaterial } from '../../kit/foil'
import { mosaicMaterial } from '../../kit/mosaic'
import { Sheet } from '../../kit/sheet'
import { splitSpin } from '../../kit/spin'
import { Water, waterMaterial } from '../../kit/water'
import type { BuildingBuilt, BuildingVariant } from '../../types'
import { PARTS, WATER_LIGHTS, checkBlueprint } from '../blueprint'
import { type Sheets, stylePart } from './a/kinds'
import { Tris, gridGlass, groundLayer, layered, meshMaterial, roofPaper } from './a/paper'

/** the globe's parts that turn (its rings, their hubs, its continents: not the drum it stands on), and a turn's seconds */
const GLOBE_SPINS = (id: string) => id.startsWith('globe-ring') || id.startsWith('globe-continent')
const GLOBE_TURN = 50

function build(): BuildingBuilt {
  for (const p of checkBlueprint(PARTS)) console.warn(`[naveLewis A] blueprint: ${p}`)
  const s: Sheets = {
    hall: new Sheet(), roof: new Sheet(), ground: new Sheet(), inlay: new Sheet(), decal: new Sheet(), glass: new Sheet(), water: new Water(),
    foil: new Foil(), mesh: new Tris({ perf: 2 }), extra: [],
  }
  const ctx = { parts: PARTS }
  PARTS.forEach((p, i) => stylePart(s, ctx, p, i))
  for (const [k, sh] of Object.entries(s)) if ((sh instanceof Sheet || sh instanceof Tris || sh instanceof Foil || sh instanceof Water) && sh.untagged) console.warn(`[naveLewis A] ${sh.untagged} untagged vertices on the ${k} sheet`)
  const paper = mosaicMaterial()
  const meshes: BuildingBuilt['meshes'] = []
  let triangles = 0
  const layers: [Sheet | Tris | Foil | Water, () => BuildingBuilt['meshes'][number]['material']][] = [
    [s.hall, () => paper], [s.ground, () => groundLayer(1)], [s.inlay, () => groundLayer(2)], [s.decal, () => groundLayer(3)], [s.roof, roofPaper], [s.glass, gridGlass],
    [s.water, () => layered(waterMaterial({ spots: WATER_LIGHTS }), 1)], [s.foil, foilMaterial], [s.mesh, meshMaterial],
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
  // the corten globe turns about its own vertical axis
  const ring = PARTS.find((p) => p.id === 'globe-ring-1')
  const c = ring?.kind === 'pipe' ? ring.points.reduce((a, q) => [a[0] + q[0] / ring.points.length, 0, a[2] + q[2] / ring.points.length], [0, 0, 0]) : undefined
  return { meshes: splitSpin(meshes, PARTS, (p) => GLOBE_SPINS(p.id), { period: GLOBE_TURN, pivot: c as [number, number, number] | undefined }), triangles }
}

export default {
  name: 'Mosaico oxidado',
  blurb: "Horno 3's tamed tile mosaic: big calm tiles on the pale hall and its corrugated terracotta roof, small ones on the corten and stone, a mirror-foil Domo, perforated bronze crowns, teal paper water, a turning globe",
  build,
} satisfies BuildingVariant
