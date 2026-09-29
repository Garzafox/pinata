// PROTOTYPE — Nave Lewis, variant B: "Mosaico de materiales". Horno 3 L's tile-mosaic paper, one paper per material
// (./b/paper): the terracotta roof as long corrugated sheets with ribs down the slope, the annex in a brick bond with
// pale mortar, the entrance crowns as perforated bronze plate with real holes behind a W zig-zag of flat bars, the
// pillars in speckled white stone, the paving in slabs with joints, grass with blade flecks, leafy hedges and topiary,
// slatted corten bins, glazed tiles. The kit's shared pieces on top: the Domo, its tubes (with their window bands) and
// the globe's continents in mirror-steel foil (../../kit/foil: each flat facet mirrors a painted sky), the pools, the
// long fountain and its weir in paper water (../../kit/water: deep teal, darker at the rims, drifting bands, the weir
// spilling into a foam lip), and the corten globe's rings, hubs and continents turning every 50 s (../../kit/spin).
// Every part in PARTS at its blueprint place (./b/kinds); the nave, the grounds, the glass, the water, the foil and the
// printed sign, plus the globe's turning pieces; every fine print fading to flat far off.
import { Foil, foilMaterial } from '../../kit/foil'
import { splitSpin } from '../../kit/spin'
import { Water, waterMaterial } from '../../kit/water'
import type { BuildingBuilt, BuildingVariant } from '../../types'
import { PARTS, WATER_LIGHTS, checkBlueprint } from '../blueprint'
import { type Sheets, stylePart } from './b/kinds'
import { paperMaterial } from './b/paper'
import { Sheet } from './b/sheet'

/** the globe's parts that turn (its rings, with the hubs they carry, and its continents: not the drum), a turn's seconds */
const GLOBE_SPINS = (id: string) => id.startsWith('globe-ring') || id.startsWith('globe-continent')
const GLOBE_TURN = 50

function build(): BuildingBuilt {
  for (const p of checkBlueprint(PARTS)) console.warn(`[naveLewis B] blueprint: ${p}`)
  const s: Sheets = { paper: new Sheet(), ground: new Sheet(), glass: new Sheet(), foil: new Foil(), water: new Water(), extra: [] }
  PARTS.forEach((p, i) => stylePart(s, p, i))
  for (const [k, sh] of Object.entries(s)) if ((sh instanceof Sheet || sh instanceof Foil || sh instanceof Water) && sh.untagged) console.warn(`[naveLewis B] ${sh.untagged} untagged vertices on the ${k} sheet`)
  const paper = paperMaterial()
  const glass = paperMaterial({ glass: true })
  const meshes: BuildingBuilt['meshes'] = []
  let triangles = 0
  const layers: [Sheet | Foil | Water, () => BuildingBuilt['meshes'][number]['material']][] = [
    [s.paper, () => paper], [s.ground, () => paper], [s.glass, () => glass], [s.water, () => waterMaterial({ spots: WATER_LIGHTS })], [s.foil, foilMaterial],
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
  name: 'Mosaico de materiales',
  blurb: "L's mosaic paper, one per material: corrugated roof sheets, brick bond, perforated bronze crowns, speckled stone pillars, jointed paving, grass; the kit's mirror-foil Domo, teal paper water and a turning globe",
  build,
} satisfies BuildingVariant
