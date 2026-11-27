// PROTOTYPE — the Naves Generadores, Mitsubishi y Sopladores, variant L: "Mosaico". Horno 3's pick (its variant L, the
// tamed tile mosaic), the house style of every landmark since, on the naves' blueprint (the user, 2026-10-10: "apply the
// texture to all of them"): every part in PARTS laid out by its kind (./l/kinds) in the kit's tile-mosaic paper
// (../../kit/mosaic), in the buildings' own colours (./l/paint): the Generadores' brick naves in bays of windows under
// its red roof, its aisles' flat roofs and plant; the Mitsubishi's red-brown brick with cream string courses, its
// stepped parapets and oculi, glass-block windows and doors under its tan roof; the Sopladores' tall brick hall between
// charcoal steel pilasters, its arched windows and grey louvre band under the red roof; its ducts, cyclone and
// platform in Horno 3's charcoal and rust, apart from the brick; the Explanada's pale paving, slate squares and lawns,
// the green fence, the yard's asphalt; the Auditorio's back-of-house in plain beige stucco. Eight sheets (the house
// mosaic, the straight grid, the roof sheets, the mirror glass, four ground layers): lean, and clean far away, where
// every tile fades to flat colour.
import * as THREE from 'three'
import { mosaicMaterial } from '../../kit/mosaic'
import { Sheet } from '../../kit/sheet'
import type { BuildingBuilt, BuildingVariant } from '../../types'
import { PARTS, checkBlueprint } from '../blueprint'
import { type Sheets, prepare, stylePart } from './l/kinds'

/** the corrugation's pitch (m) */
const PITCH = 0.34

/** the roof sheets' paper (the Centro de las Artes L's, copied): the kit's mosaic plus the corrugation: up close each
 *  sheet's normal ripples across its tile frame's x (the ribs run down the slope and catch the light), flat by ~40 m.
 *  Front faces only: the sheets are closed slabs, and from far above their undersides, 10 cm down, would z-fight their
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
  m.customProgramCacheKey = () => 'naves-l-roof'
  return m
}

function build(): BuildingBuilt {
  for (const p of checkBlueprint(PARTS)) console.warn(`[naves L] blueprint: ${p}`)
  const s: Sheets = { paper: new Sheet(), metal: new Sheet(), roof: new Sheet(), glass: new Sheet(), yard: new Sheet(), plaza: new Sheet(), inlay: new Sheet(), lawn: new Sheet() }
  prepare(PARTS)
  PARTS.forEach((p, i) => stylePart(s, p, i))
  for (const [k, sh] of Object.entries(s)) if (sh.untagged) console.warn(`[naves L] ${sh.untagged} untagged vertices on the ${k} sheet`)
  // the ground's four layers, each pulled toward the camera in depth steps a little more than the one under it (from
  // far off the park's depth steps outgrow the 4–8 cm between them): the yard, the Explanada, its slate squares, its
  // lawns
  const layer = (k: number) => Object.assign(mosaicMaterial(), { polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -4 * k })
  const sheets: [Sheet, THREE.Material][] = [
    [s.paper, mosaicMaterial()],
    // louvres, steel doors and pilasters, shutters, plant, the fence's bars, the canopy on the straight grid
    [s.metal, mosaicMaterial({ grid: true })],
    [s.roof, roofPaper()],
    // the windows: nothing modelled behind them, so the mirror paper (opaque, panes on a straight grid)
    [s.glass, mosaicMaterial({ mirror: true })],
    [s.yard, layer(1)],
    [s.plaza, layer(2)],
    [s.inlay, layer(3)],
    [s.lawn, layer(4)],
  ]
  const meshes: BuildingBuilt['meshes'] = []
  let triangles = 0
  for (const [sheet, material] of sheets) {
    if (!sheet.triangles) continue
    meshes.push({ geometry: sheet.build(), material })
    triangles += sheet.triangles
  }
  return { meshes, triangles }
}

export default {
  name: 'Mosaico',
  blurb: "Horno 3's tile-mosaic paper: brick naves under red and tan sheets, the Mitsubishi's stepped gables, the Sopladores' charcoal ducts, the lawn-grid Explanada",
  build,
} satisfies BuildingVariant
