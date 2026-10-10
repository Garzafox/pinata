// PROTOTYPE — Accesos del parque, variant L: "Mosaico". Horno 3's pick (its variant L, the tamed tile mosaic), the house
// style of every landmark since, on the gates' blueprint (the user, 2026-10-10: "apply the texture to all of them"):
// every part in PARTS laid out by its kind (./l/kinds) in the kit's tile-mosaic paper (../../kit/mosaic), in the gates'
// own colours (./l/paint, from images/accesos w01–w05 and the satellite): the canopy's translucent green panels over
// the steel lattice the satellite shows through them (ribs at the panels' joints, a zig-zag of braces either side of the
// spine), the white band on the street edge with "PARQUE FUNDIDORA", the black arched spine, the columns and the bar gate
// leaves swung open, the booth in corten panels with its dark window, the black totem between silver posts printed
// "ACCESO n / BIENVENIDOS" with each gate's own number; A9's pale roofs, its slatted roof over the water and its railed
// deck. Each gate's parts stay in its own group and frame. Four sheets plus the prints (one mesh a kind).
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mosaicMaterial } from '../../kit/mosaic'
import { Sheet } from '../../kit/sheet'
import type { BuildingBuilt, BuildingVariant } from '../../types'
import { PARTS, checkBlueprint } from '../blueprint'
import { type Sheets, stylePart } from './l/kinds'
import { PANEL_SHIFT } from './l/paint'
import { bandTexture, printMaterial, totemAtlas } from './l/prints'

/** the canopy's panels: the grid paper (a panel a tile row, straight: no slide, no turn), glossy, see-through up close
 *  (the lattice and the paving show through, as in the satellite) and opaque from ~110 m on, a shade darker as the
 *  see-through sheet looked over the paving: far away there's nothing behind it to shimmer, and its joints fade to flat
 *  colour with the tiles; its underside lit by the sun through it; laid from a shifted frame (./l/paint PANEL_SHIFT). Front faces only, writing depth (the kit glass's habit): its top seen from above, its
 *  underside from below, never one through the other */
function panelPaper() {
  const m = Object.assign(mosaicMaterial({ grid: true }), { side: THREE.FrontSide, transparent: true, roughness: 0.4 })
  const base = m.onBeforeCompile
  m.onBeforeCompile = function (s, r) {
    base.call(this, s, r)
    s.vertexShader = s.vertexShader.replace('vMPos = position;', `vMPos = position + vec3(${PANEL_SHIFT[0].toFixed(1)}, 0.0, ${PANEL_SHIFT[1].toFixed(1)});`)
    // translucent: the underside takes the sun that comes through the sheet (its normal mirrored to face up), so from
    // under the canopy the panels glow pale green between the ribs (w02) instead of reading as a dim ceiling
    s.fragmentShader = s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `{
  vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float du = dot(normal, upV);
  if (du < 0.0) normal = normalize(normal - 2.0 * du * upV);
}
#include <emissivemap_fragment>`,
    )
    s.fragmentShader = s.fragmentShader.replace(
      '#include <alphamap_fragment>',
      `#include <alphamap_fragment>
{
  float gFar = smoothstep(45.0, 110.0, length(vViewPosition));
  diffuseColor.a = mix(0.55, 1.0, gFar);
  diffuseColor.rgb *= mix(1.0, 0.85, gFar);
}`,
    )
  }
  m.customProgramCacheKey = () => 'accesos-l-panels'
  return m
}

function build(): BuildingBuilt {
  for (const p of checkBlueprint(PARTS)) console.warn(`[accesos L] blueprint: ${p}`)
  const s: Sheets = { paper: new Sheet(), metal: new Sheet(), roof: new Sheet(), glass: new Sheet(), extra: [] }
  PARTS.forEach((p, i) => stylePart(s, p, i, PARTS))
  for (const [k, sh] of Object.entries(s)) if (sh instanceof Sheet && sh.untagged) console.warn(`[accesos L] ${sh.untagged} untagged vertices on the ${k} sheet`)
  const meshes: BuildingBuilt['meshes'] = []
  let triangles = 0
  // the steel and the corten cladding on the straight grid; the windows (nothing modelled behind them) on the mirror
  // paper; the panels see-through
  for (const [sheet, material] of [[s.paper, mosaicMaterial()], [s.metal, mosaicMaterial({ grid: true })], [s.glass, mosaicMaterial({ mirror: true })], [s.roof, panelPaper()]] as const) {
    if (!sheet.triangles) continue
    meshes.push({ geometry: sheet.build(), material })
    triangles += sheet.triangles
  }
  // the prints, one mesh per kind (they were 19 draw calls, one a print, over the park): the totems on one atlas, each
  // band text on one texture
  const prints: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = []
  const totems = s.extra.filter((m) => m.totem !== undefined)
  if (totems.length) {
    const atlas = totemAtlas(totems.map((m) => m.totem!), totems[0]!.size)
    totems.forEach((m, k) => {
      const uv = m.geometry.attributes.uv!
      for (let i = 0; i < uv.count; i++) uv.setX(i, atlas.u(k, uv.getX(i)))
    })
    prints.push({ geometry: mergeGeometries(totems.map((m) => m.geometry))!, material: printMaterial(atlas.texture, false) })
  }
  const bands = new Map<string, typeof s.extra>()
  for (const m of s.extra) if (m.band !== undefined) bands.set(`${m.band}|${m.size}`, [...(bands.get(`${m.band}|${m.size}`) ?? []), m])
  for (const list of bands.values()) prints.push({ geometry: mergeGeometries(list.map((m) => m.geometry))!, material: printMaterial(bandTexture(list[0]!.band!, list[0]!.size), true) })
  for (const m of prints) {
    meshes.push(m)
    const g = m.geometry
    triangles += (g.index ? g.index.count : g.attributes.position!.count) / 3
  }
  return { meshes, triangles }
}

export default {
  name: 'Mosaico',
  blurb: "Horno 3's tile-mosaic paper: translucent green canopies over their steel lattice, white bands, black steel and bar gates, corten booths, printed totems",
  build,
} satisfies BuildingVariant
