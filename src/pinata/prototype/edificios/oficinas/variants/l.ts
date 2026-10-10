// PROTOTYPE — Oficinas Generales y Parque Acero, variant L: "Mosaico". Horno 3's pick (its variant L, the tamed tile
// mosaic), the house style of every landmark since, on the landmark's blueprint (the user, 2026-10-10: "apply the texture
// to all of them"): every part in PARTS laid out by its kind (./l/kinds) in the kit's tile-mosaic paper
// (../../kit/mosaic), in the photos' colours (images/oficinas w01–w04, the satellite): the offices' white render over a
// grey plinth, their ribbon windows a storey on the mirror paper, the pale coping under the rounded parapet, the glazed
// entrance on E5; the roofs' pale membrane under rows of dark solar panels; the grandstand's grey seats in twelve rows,
// the green field wall and its dark dugouts, the white posts along the open arms' backs; the roof's pale corrugated top
// over its red underside on red columns, rafters and knee braces; the light towers' slim red masts with their lamp
// frames. No lettering: the photos show none on the field wall. Four sheets (the walls, the steel, the roof sheets, the
// glass): lean, and clean far away, where every tile fades to flat colour.
import * as THREE from 'three'
import { mosaicMaterial } from '../../kit/mosaic'
import { Sheet } from '../../kit/sheet'
import type { BuildingBuilt, BuildingVariant } from '../../types'
import { PARTS, checkBlueprint } from '../blueprint'
import { type Sheets, stylePart } from './l/kinds'

/** the corrugation's pitch (m) */
const PITCH = 0.3

/** the roof sheets' paper (copied from the Centro de las Artes' L): the kit's mosaic plus the corrugation: up close each
 *  sheet's normal ripples across its tile frame's x (the ribs run down the slope and catch the light), flat by ~40 m.
 *  Front faces only: the sheets are closed slabs, and from far above their undersides, 25 cm down, would z-fight their
 *  tops */
function roofPaper() {
  const m = Object.assign(mosaicMaterial(), { side: THREE.FrontSide })
  const base = m.onBeforeCompile
  m.onBeforeCompile = function (s, r) {
    base.call(this, s, r)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCorr;\nvarying float vAlong;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vec3 corrW = vec3(cos(tileFrame.x), 0.0, -sin(tileFrame.x));
vCorr = normalize((modelViewMatrix * vec4(corrW, 0.0)).xyz);
vAlong = dot(position, corrW);`,
      )
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCorr;\nvarying float vAlong;')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  float cm = max(fwidth(vAlong), 1e-4);
  float cn = 1.0 - smoothstep(0.1, 0.3, cm / ${PITCH.toFixed(2)});
  if (cn > 0.0) {
    float ph = fract(vAlong / ${PITCH.toFixed(2)});
    float up = smoothstep(0.06, 0.1, ph) - smoothstep(0.2, 0.24, ph);
    float down = smoothstep(0.56, 0.6, ph) - smoothstep(0.7, 0.74, ph);
    normal = normalize(normal + vCorr * (up - down) * 0.55 * cn);
  }
}`,
      )
  }
  m.customProgramCacheKey = () => 'oficinas-l-roof'
  return m
}

function build(): BuildingBuilt {
  for (const p of checkBlueprint(PARTS)) console.warn(`[oficinas L] blueprint: ${p}`)
  const s: Sheets = { paper: new Sheet(), metal: new Sheet(), roof: new Sheet(), glass: new Sheet(), extra: [] }
  PARTS.forEach((p, i) => stylePart(s, p, i))
  for (const [k, sh] of Object.entries(s)) if (sh instanceof Sheet && sh.untagged) console.warn(`[oficinas L] ${sh.untagged} untagged vertices on the ${k} sheet`)
  const meshes: BuildingBuilt['meshes'] = []
  let triangles = 0
  // the steel on the straight grid (on the staggered rows it reads as stone); the windows and the panels (nothing
  // modelled behind them) on the mirror paper
  for (const [sheet, material] of [[s.paper, mosaicMaterial()], [s.metal, mosaicMaterial({ grid: true })], [s.roof, roofPaper()], [s.glass, mosaicMaterial({ mirror: true })]] as const) {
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
  blurb: "Horno 3's tile-mosaic paper: the white offices with ribbon windows under solar arrays, the grey stands under a red-steel roof, the green field wall, red light masts",
  build,
} satisfies BuildingVariant
