// PROTOTYPE — Nave Lewis, variant I: "Maqueta (massing)". Not a style: the shared blueprint (../blueprint) built as a
// plain white-card architect's maquette (the kit's massing), every part of the nave, the Domo and their plazas in flat
// card tints, to check the layout and the part list (the drone view against site-plan.png) before a round styles it.
// The massing tags every vertex with its part and role, so the landmark effects can play on it too.
import { buildMassing } from '../../kit/massing'
import type { BuildingVariant } from '../../types'
import { PARTS, checkBlueprint } from '../blueprint'

export default {
  name: 'Maqueta (massing)',
  blurb: 'Every part of the nave, the Domo and their plazas, in plain card, to check the layout',
  build: () => {
    const problems = checkBlueprint(PARTS)
    for (const p of problems) console.warn(`[naveLewis blueprint] ${p}`)
    return buildMassing(PARTS)
  },
} satisfies BuildingVariant
