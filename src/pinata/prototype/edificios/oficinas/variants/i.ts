// PROTOTYPE — Oficinas Generales y Parque Acero, variant I: "Maqueta (massing)". Not a style: the shared blueprint (../blueprint) built as a
// plain white-card maquette (the kit's massing), to check the layout and the part list against the satellite before it's
// styled. The massing tags every vertex with its part and role, so the landmark effects can play on it too.
import { buildMassing } from '../../kit/massing'
import type { BuildingVariant } from '../../types'
import { PARTS, checkBlueprint } from '../blueprint'

export default {
  name: 'Maqueta (massing)',
  blurb: 'Every part of the offices and the ball park\'s grandstand, in plain card, to check the layout',
  build: () => {
    const problems = checkBlueprint(PARTS)
    for (const p of problems) console.warn(`[oficinas blueprint] ${p}`)
    return buildMassing(PARTS)
  },
} satisfies BuildingVariant
