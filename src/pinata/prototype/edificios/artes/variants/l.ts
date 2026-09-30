// PROTOTYPE — the Centro de las Artes, variant L: "Mosaico". Horno 3's pick (its variant L, the tamed tile mosaic), the
// house style of every landmark since, on the Centro's blueprint (the user, 2026-09-29: "apply texture to all of them"):
// every part in PARTS laid out by its kind (./l/kinds) in the kit's tile-mosaic paper (../../kit/mosaic), in the
// Centro's own colours (./l/paint): the two naves in red-orange brick with pale mortar, their walls cut into bays of
// multi-pane windows, their gables into three tall arch recesses over arched timber doors; the terracotta corrugated
// sheets; the clerestory bands and the entrances' glass on the kit's mirror paper; the Cineteca's dark canopy and porch;
// the white chimney; the pylon and the water tower in grey steel, apart from the brick; the pale paving squares in their
// terracotta bands. The signs and the banners' words are crisp prints (../../kit/sign). Six sheets and the prints.
import * as THREE from 'three'
import { mosaicMaterial } from '../../kit/mosaic'
import { Sheet } from '../../kit/sheet'
import type { BuildingBuilt, BuildingVariant } from '../../types'
import { PARTS, checkBlueprint } from '../blueprint'
import { type Sheets, stylePart } from './l/kinds'

/** the corrugation's pitch (m) */
const PITCH = 0.34

/** the roof sheets' paper: the kit's mosaic plus the corrugation (after Nave Lewis A's): up close each sheet's normal
 *  ripples across its tile frame's x (the ribs run down the slope and catch the light), flat by ~40 m, where the long
 *  strips carry the rhythm. Front faces only: the sheets are closed slabs, and from far above their undersides, 8 cm
 *  down, would z-fight their tops */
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
  m.customProgramCacheKey = () => 'artes-l-roof'
  return m
}

function build(): BuildingBuilt {
  for (const p of checkBlueprint(PARTS)) console.warn(`[artes L] blueprint: ${p}`)
  const s: Sheets = { paper: new Sheet(), metal: new Sheet(), roof: new Sheet(), glass: new Sheet(), ground: new Sheet(), inlay: new Sheet(), extra: [] }
  PARTS.forEach((p, i) => stylePart(s, p, i))
  for (const [k, sh] of Object.entries(s)) if (sh instanceof Sheet && sh.untagged) console.warn(`[artes L] ${sh.untagged} untagged vertices on the ${k} sheet`)
  // the ground's two layers, each pulled toward the camera in depth steps a little more than the one under it (from far
  // off the park's depth steps outgrow the 6 cm between them)
  const layer = (k: number) => Object.assign(mosaicMaterial(), { polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -4 * k })
  const meshes: BuildingBuilt['meshes'] = []
  let triangles = 0
  // the machinery and the dark steel on the straight grid; the glass (nothing modelled behind it) on the mirror paper
  for (const [sheet, material] of [[s.paper, mosaicMaterial()], [s.metal, mosaicMaterial({ grid: true })], [s.roof, roofPaper()], [s.glass, mosaicMaterial({ mirror: true })], [s.ground, layer(1)], [s.inlay, layer(2)]] as const) {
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
  blurb: "Horno 3's tile-mosaic paper: red brick naves in bays of windows under terracotta sheets, grey steel pylon and tank",
  build,
} satisfies BuildingVariant
