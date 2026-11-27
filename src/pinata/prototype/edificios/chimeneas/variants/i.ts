// PROTOTYPE — the chimneys and the Horno Alto 1 yard, variant I: "Maqueta (massing)". Not a style: the shared blueprint
// (../blueprint) built as a plain card architect's maquette (the kit's massing), every chimney and every part of the
// yard in flat card tints, to check the layout and the part list (the drone view against the satellite, the garden
// view) before a round styles them. The massing tags every vertex with its part and role, so the landmark effects can
// play on it too.
import { buildMassing } from '../../kit/massing'
import type { BuildingVariant } from '../../types'
import { PARTS, checkBlueprint } from '../blueprint'

export default {
  name: 'Maqueta (massing)',
  blurb: 'The seven chimneys and the Horno Alto 1 yard in plain card, to check the layout',
  build: () => {
    const problems = checkBlueprint(PARTS)
    for (const p of problems) console.warn(`[chimeneas blueprint] ${p}`)
    return buildMassing(PARTS)
  },
} satisfies BuildingVariant
