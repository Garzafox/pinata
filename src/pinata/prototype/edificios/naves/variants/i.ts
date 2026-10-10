// PROTOTYPE — Naves Generadores, Mitsubishi y Sopladores, variant I: "Maqueta (massing)". Not a style: the shared blueprint (../blueprint) built as a
// plain white-card maquette (the kit's massing), to check the layout and the part list against the satellite before it's
// styled. The massing tags every vertex with its part and role, so the landmark effects can play on it too.
import { buildMassing } from '../../kit/massing'
import type { BuildingVariant } from '../../types'
import { PARTS, checkBlueprint } from '../blueprint'

export default {
  name: 'Maqueta (massing)',
  blurb: 'Every part of the Generadores, the Mitsubishi, the Sopladores, their Explanada, the yard and the auditorio\'s back-of-house, in plain card, to check the layout',
  build: () => {
    const problems = checkBlueprint(PARTS)
    for (const p of problems) console.warn(`[naves blueprint] ${p}`)
    return buildMassing(PARTS)
  },
} satisfies BuildingVariant
