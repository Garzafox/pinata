// PROTOTYPE — Horno 3, variant I: "Maqueta (massing)". Not a style: the shared blueprint (../blueprint) built as a
// plain white-card architect's maquette (../massing), every part of the real complex in flat card tints, to check the
// layout and the part list before round 2 styles it.
import type { BuildingVariant } from '../../types'
import { PARTS, checkBlueprint } from '../blueprint'
import { buildMassing } from '../massing'

export default {
  name: 'Maqueta (massing)',
  blurb: 'Every part of the real complex, in plain card, to check the layout',
  build: () => {
    const problems = checkBlueprint(PARTS)
    for (const p of problems) console.warn(`[horno3 blueprint] ${p}`)
    return buildMassing(PARTS)
  },
} satisfies BuildingVariant
