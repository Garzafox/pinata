// PROTOTYPE — Casa Rosa y Archivo Histórico, variant L: "Mosaico". Horno 3's pick (its variant L, the tamed tile mosaic),
// the house style of every landmark since, on the landmark's blueprint (the user, 2026-10-10: "apply the texture to all
// of them"): every part in PARTS laid out by its kind (./l/kinds) in the kit's tile-mosaic paper (../../kit/mosaic), in
// the buildings' own colours (./l/paint): the Casa Rosa's dusty-pink stucco over its plinth, its white frieze, eave
// brackets and white-framed windows, the porch on its white posts over a terracotta floor, under hipped roofs of
// terracotta barrel tiles (each hip's four sheets meeting edge to edge, capped along the ridge and the hips); the
// Archivo's red brick in courses over its dark raised basement with barred windows, the corbelled bands, the sash windows
// on stone sills under soldier-course lintels, the entrance bay on its brick piers, the stepped clock gable with its
// clock a crisp print, the iron-grille door, the steps between their cheek walls; the white flat roofs and red end
// roofs, the skylight's mirror glass; the gravel plaza, the brick apron and the round brick well. Six sheets and the
// clock: lean, and clean far away, where every tile fades to flat colour.
import * as THREE from 'three'
import { mosaicMaterial } from '../../kit/mosaic'
import { Sheet } from '../../kit/sheet'
import type { BuildingBuilt, BuildingVariant } from '../../types'
import { PARTS, checkBlueprint } from '../blueprint'
import { type Sheets, stylePart } from './l/kinds'

/** the barrel tiles' width (m) */
const PITCH = 0.26

/** the tile roofs' paper (after the Centro de las Artes' corrugated sheets): the kit's mosaic, its normal rippled across
 *  each sheet's tile frame x (along the eave) so the barrel tiles' ribs run down the slope and catch the light up close,
 *  flat by ~30 m, where the courses carry the rhythm. Front faces only: the soffits are laid on their own */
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
    float rib = sin(ph * 6.2831853);
    normal = normalize(normal + vCorr * rib * 0.45 * cn);
  }
}`,
      )
  }
  m.customProgramCacheKey = () => 'casaRosa-l-roof'
  return m
}

function build(): BuildingBuilt {
  for (const p of checkBlueprint(PARTS)) console.warn(`[casaRosa L] blueprint: ${p}`)
  const s: Sheets = { paper: new Sheet(), metal: new Sheet(), roof: new Sheet(), glass: new Sheet(), ground: new Sheet(), inlay: new Sheet(), extra: [] }
  PARTS.forEach((p, i) => stylePart(s, PARTS, p, i))
  for (const [k, sh] of Object.entries(s)) if (sh instanceof Sheet && sh.untagged) console.warn(`[casaRosa L] ${sh.untagged} untagged vertices on the ${k} sheet`)
  // the ground's two layers, each pulled toward the camera in depth steps a little more than the one under it (from far
  // off the park's depth steps outgrow the 6 cm between them): the gravel, the walk and the patio; the brick apron
  const layer = (k: number) => Object.assign(mosaicMaterial(), { polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -4 * k })
  const meshes: BuildingBuilt['meshes'] = []
  let triangles = 0
  const sheets: [Sheet, THREE.Material][] = [
    [s.paper, mosaicMaterial()],
    // the rooftop plant on the straight grid
    [s.metal, mosaicMaterial({ grid: true })],
    [s.roof, roofPaper()],
    // the windows, the door and the skylight: nothing modelled behind them, so the mirror paper
    [s.glass, mosaicMaterial({ mirror: true })],
    [s.ground, layer(1)],
    [s.inlay, layer(2)],
  ]
  for (const [sheet, material] of sheets) {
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
  blurb: "Horno 3's tile-mosaic paper: the pink house under terracotta hips, the red-brick archive with its clock gable, the gravel plaza",
  build,
} satisfies BuildingVariant
