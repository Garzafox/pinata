// PROTOTYPE — Arena Monterrey, variant I: "Maqueta (massing)". Not a style: the shared blueprint (../blueprint) built as a
// plain white-card architect's maquette (the kit's massing), every part of the arena, its plazas and its lots in flat
// card tints, to check the layout and the part list (the drone view against the user's satellite crop) before a round
// styles it. The massing tags every vertex with its part and role, so the landmark effects can play on it too.
import { buildMassing } from '../../kit/massing'
import type { BuildingVariant } from '../../types'
import { PARTS, checkBlueprint } from '../blueprint'

export default {
  name: 'Maqueta (massing)',
  blurb: 'Every part of the arena, its plazas and its lots, in plain card, to check the layout',
  build: () => {
    const problems = checkBlueprint(PARTS)
    for (const p of problems) console.warn(`[arena blueprint] ${p}`)
    return buildMassing(PARTS)
  },
} satisfies BuildingVariant
