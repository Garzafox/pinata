// PROTOTYPE — the Grúa Portal, variant L: "Mosaico". Horno 3's pick (its variant L, the tamed tile mosaic), the house
// style of every landmark since, on the crane's blueprint (the user, 2026-10-10: "apply the texture to all of them"):
// every part in PARTS laid out by its kind (./l/kinds) in the kit's tile-mosaic paper (../../kit/mosaic), in Horno 3
// L's rust and charcoal (./l/paint): the crane is the furnace's machinery, 150 m off. Its lattices are real members
// (chords, ties, braces, all bars with depth), the walkway and the platforms a see-through grating (the grating paper
// below) in frames of edge bars, every railing ending in posts, the stair's treads and rails, the trolley and the cab,
// the trucks on their pads; the plaza's big pale slabs on their own depth layer, the wall and its coping, the bench.
// Five sheets (the steel and the paper one mesh), no prints.
import { mosaicMaterial } from '../../kit/mosaic'
import { Sheet, buildTogether } from '../../kit/sheet'
import type { BuildingBuilt, BuildingVariant } from '../../types'
import { PARTS, checkBlueprint } from '../blueprint'
import { U } from '../info'
import { type Sheets, stylePart } from './l/kinds'

/** the grating's slots: their pitch along the crane (m) and the share of it open */
const PITCH = 0.45
const OPEN = 0.5

/**
 * The grating paper: the kit's mosaic on its straight grid, with slots across the crane cut out of it (each fragment's
 * rest position, so they ride with the pieces through the intros). The slots narrow as they shrink on screen and
 * stop once they'd be under ~1.2 px wide (a pitch under ~5 px, by ~100 m): from afar the grating is solid paper, with
 * no moiré or shimmer, and up close the sky and the plaza show through it as through the real one (w01, w02).
 */
function gratingPaper() {
  const m = mosaicMaterial({ grid: true })
  const base = m.onBeforeCompile
  m.onBeforeCompile = function (s, r) {
    base.call(this, s, r)
    s.fragmentShader = s.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
{
  float ga = dot(vMPos.xz, vec2(${U[0].toFixed(6)}, ${U[1].toFixed(6)})) / ${PITCH.toFixed(3)};
  float px = 1.0 / max(fwidth(ga), 1e-5);
  float open = ${OPEN.toFixed(2)} * smoothstep(5.0, 10.0, px);
  if (open * px > 1.2 && fract(ga) < open) discard;
}`,
    )
  }
  m.customProgramCacheKey = () => 'grua-l-grating'
  return m
}

function build(): BuildingBuilt {
  for (const p of checkBlueprint(PARTS)) console.warn(`[grua L] blueprint: ${p}`)
  const s: Sheets = { steel: new Sheet(), grating: new Sheet(), paper: new Sheet(), glass: new Sheet(), ground: new Sheet() }
  PARTS.forEach((p, i) => stylePart(s, p, i))
  for (const [k, sh] of Object.entries(s)) if (sh.untagged) console.warn(`[grua L] ${sh.untagged} untagged vertices on the ${k} sheet`)
  // the plaza pulled toward the camera in depth steps (from far off the park's depth steps outgrow the pads' and the
  // bench's 10 cm over it)
  const ground = Object.assign(mosaicMaterial(), { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 })
  const meshes: BuildingBuilt['meshes'] = []
  let triangles = 0
  // (the lattice's steelwork and the paper share the house paper: one mesh)
  for (const [sheets, material] of [[[s.steel, s.paper], mosaicMaterial()], [[s.grating], gratingPaper()], [[s.glass], mosaicMaterial({ mirror: true })], [[s.ground], ground]] as const) {
    const geometry = buildTogether(...sheets)
    if (!geometry) continue
    meshes.push({ geometry, material })
    triangles += sheets.reduce((n, sh) => n + sh.triangles, 0)
  }
  return { meshes, triangles }
}

export default {
  name: 'Mosaico',
  blurb: "Horno 3's tile-mosaic paper: the rust lattice crane in real members, its see-through grating, railings, stair and cab; the plaza's pale slabs",
  build,
} satisfies BuildingVariant
