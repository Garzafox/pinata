// PROTOTYPE — Niños CONARTE y Muscera, variant L: "Mosaico". Horno 3's pick (its variant L, the tamed tile mosaic), the
// house style of every landmark since, on the landmark's blueprint (the user, 2026-10-10: "apply the texture to all of
// them"): every part in PARTS laid out by its kind (./l/kinds) in the kit's tile-mosaic paper (../../kit/mosaic), in the
// photos' colours (./l/paint; images/ninos w01, images/papalote u05 and u10, images/artes w03 and u13) and its
// neighbours' (the Centro de las Artes' and the Papalote's L): Niños' pale grey brick in courses on walls cut round their
// arched doors and windows, its pilasters, the gables' pediment mouldings, the terracotta corrugated sheets over the
// gabled roof, the clerestory monitor on the mirror paper; the yellow glazed entrance (black glass, black mullions, a
// yellow frame of solid members) and the yellow louvres (slat paper in yellow frames); the white annex under its brown
// roof; the Muscera's cream stucco with its recessed windows, brown heads and sills, its grooved cornice and coping, the
// grey membrane roof, the dark portal, the shop's red awning and glass, the grey plant; the hedge; the paving's pale
// squares and terracotta bands on their own depth layers (above the Papalote's plaza, which this paving abuts). NIÑOS
// CONARTE and muscera are crisp prints (./l/prints). Six sheets and the two prints.
import * as THREE from 'three'
import { mosaicMaterial } from '../../kit/mosaic'
import { Sheet } from '../../kit/sheet'
import type { BuildingBuilt, BuildingVariant } from '../../types'
import { PARTS, checkBlueprint } from '../blueprint'
import { type Sheets, stylePart } from './l/kinds'

/** the corrugation's pitch (m) */
const PITCH = 0.34

/** the roof sheets' paper: the kit's mosaic plus the corrugation (the Centro de las Artes L's, after Nave Lewis A's): up
 *  close each sheet's normal ripples across its tile frame's x (the ribs run down the slope and catch the light), flat
 *  by ~40 m. Front faces only: the sheets are closed slabs, and from far above their undersides would z-fight their tops */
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
  m.customProgramCacheKey = () => 'ninos-l-roof'
  return m
}

function build(): BuildingBuilt {
  for (const p of checkBlueprint(PARTS)) console.warn(`[ninos L] blueprint: ${p}`)
  const s: Sheets = { paper: new Sheet(), metal: new Sheet(), roof: new Sheet(), glass: new Sheet(), ground: new Sheet(), inlay: new Sheet(), extra: [] }
  PARTS.forEach((p, i) => stylePart(s, p, i))
  for (const [k, sh] of Object.entries(s)) if (sh instanceof Sheet && sh.untagged) console.warn(`[ninos L] ${sh.untagged} untagged vertices on the ${k} sheet`)
  // the ground's two layers, each pulled toward the camera in depth steps a little more than the one under it (from far
  // off the park's depth steps outgrow the 6 cm between them). Both sit a step over the Papalote's plaza (its layer 1),
  // which this paving abuts, so where their edges meet one always wins
  const layer = (k: number) => Object.assign(mosaicMaterial(), { polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -4 * k })
  const meshes: BuildingBuilt['meshes'] = []
  let triangles = 0
  // the yellow steel, the portal and the plant on the straight grid; the glass (nothing modelled behind it) on the
  // mirror paper
  for (const [sheet, material] of [[s.paper, mosaicMaterial()], [s.metal, mosaicMaterial({ grid: true })], [s.roof, roofPaper()], [s.glass, mosaicMaterial({ mirror: true })], [s.ground, layer(2)], [s.inlay, layer(3)]] as const) {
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
  blurb: "Horno 3's tile-mosaic paper: the pale brick nave under terracotta with its yellow entrance and louvres, the Muscera's cream stucco",
  build,
} satisfies BuildingVariant
