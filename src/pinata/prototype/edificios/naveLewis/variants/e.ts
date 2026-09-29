// PROTOTYPE — Nave Lewis, variant E: "Piñata". The chimneys' pick (their C: Horno 3 L's tile mosaic with bigger tiles,
// brighter piñata colours and less fussy detail) on Nave Lewis's blueprint, built on A's structure (./e/kinds, copied
// from ./a/kinds): every part in PARTS laid by its kind in the kit's mosaic paper (../../kit/mosaic) in the chimneys'
// palette translated to the nave (./e/paint): the roof's 16 segments alternating coral and terracotta under white
// fascia and ridge caps, pale cream walls over deep blue-charcoal glass, sunny bronze crowns (solid panels, orange W
// braces) and posts, coral brick on the NW annex with teal doors, the Lewis chimney cream with teal bands and cornice,
// vermilion corten, white pillars in big tiles, bright lawns and hedges. Leaner than A: no corrugation shader, no
// perforated mesh, no lettering on the banners. The kit's shared pieces: the Domo, its tubes and the globe's continents
// in mirror-steel foil (../../kit/foil), the pools and the weir in paper water (../../kit/water), and the globe turning
// once every 50 s (../../kit/spin). The NAVE LEWIS board is a crisp print (../../kit/sign).
import { Foil, foilMaterial } from '../../kit/foil'
import { mosaicMaterial } from '../../kit/mosaic'
import { Sheet } from '../../kit/sheet'
import { splitSpin } from '../../kit/spin'
import { Water, waterMaterial } from '../../kit/water'
import type { BuildingBuilt, BuildingVariant } from '../../types'
import { PARTS, WATER_LIGHTS, checkBlueprint } from '../blueprint'
import { type Sheets, stylePart } from './e/kinds'
import { gridGlass } from './e/paper'

/** the globe's parts that turn (its rings, their hubs, its continents: not the drum it stands on), and a turn's seconds */
const GLOBE_SPINS = (id: string) => id.startsWith('globe-ring') || id.startsWith('globe-continent')
const GLOBE_TURN = 50

function build(): BuildingBuilt {
  for (const p of checkBlueprint(PARTS)) console.warn(`[naveLewis E] blueprint: ${p}`)
  const s: Sheets = { hall: new Sheet(), ground: new Sheet(), glass: new Sheet(), water: new Water(), foil: new Foil(), extra: [] }
  const ctx = { parts: PARTS }
  PARTS.forEach((p, i) => stylePart(s, ctx, p, i))
  for (const [k, sh] of Object.entries(s)) if ((sh instanceof Sheet || sh instanceof Foil || sh instanceof Water) && sh.untagged) console.warn(`[naveLewis E] ${sh.untagged} untagged vertices on the ${k} sheet`)
  const paper = mosaicMaterial()
  const meshes: BuildingBuilt['meshes'] = []
  let triangles = 0
  const layers: [Sheet | Foil | Water, () => BuildingBuilt['meshes'][number]['material']][] = [
    [s.hall, () => paper], [s.ground, () => paper], [s.glass, gridGlass], [s.water, () => waterMaterial({ spots: WATER_LIGHTS })], [s.foil, foilMaterial],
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
  name: 'Piñata',
  blurb: "The chimneys' piñata mosaic: big tiles, a coral and terracotta roof in alternating segments, cream walls over blue-charcoal glass, sunny crowns, coral brick, vermilion corten, teal accents, a mirror-foil Domo, teal paper water, a turning globe",
  build,
} satisfies BuildingVariant
