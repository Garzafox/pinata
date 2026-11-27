// PROTOTYPE — the Papalote Museo del Niño at night (../fx/buildings.ts reads it). No night photos of it were found, so
// the plan follows its daytime photos and the park's other brick halls (Nave Lewis's plan): the naves' brick washed a
// soft warm gold from below, their windows and monitors glowing warm; the logos glowing; the skylights lit from the
// atrium under them, a soft white; the white rims, the fin and the ramp's walls faintly washed white, so the roof's
// shapes read; the red drum of the Juegos round uplit warm; lamplight on the plaza, the round, the ramp and the roof
// path. The roof sheets, the lawn and its banks, the parapets, the vents, the yard, the rills (the water is dark, not a
// window) and the rails stay dark.
import { type FxPartInfo, GLASS, LIGHT, type LightSpec, TINT, tinted } from '../fx/plan'

export function light(p: FxPartInfo): LightSpec {
  const id = p.id
  if (p.kind === 'sign') return { light: LIGHT.SIGN }
  // the naves: the brick softly uplit, the windows and the monitors warm
  if (id === 'imax' || id === 'museo') return { ...tinted({ light: LIGHT.UPLIGHT, strength: 0.35 }, TINT.GOLD), glass: GLASS.WARM, glassStrength: 0.6 }
  // the skylights, lit from the atrium below
  if (id === 'skylight') return { light: LIGHT.NONE, glass: GLASS.WARM, glassStrength: 0.12 }
  if (id === 'skylight-leaf') return { light: LIGHT.NONE, glass: GLASS.WARM, glassStrength: 0.1 }
  // the white shapes on the roof, faintly
  if (id.endsWith('-rim')) return { ...tinted({ light: LIGHT.UPLIGHT, strength: 0.3 }, TINT.WHITE), glass: GLASS.OFF }
  if (id === 'fin') return tinted({ light: LIGHT.UPLIGHT, strength: 0.6 }, TINT.WHITE)
  if (id.startsWith('ramp-wall')) return tinted({ light: LIGHT.UPLIGHT, strength: 0.25 }, TINT.WHITE)
  // the Juegos drum, warm
  if (id === 'juegos') return tinted({ light: LIGHT.UPLIGHT, strength: 0.55 }, TINT.GOLD)
  // lamplight on the ground people walk
  if (id === 'plaza' || id === 'juegos-plaza' || id === 'ramp' || id === 'path-roof') return { light: LIGHT.GROUND }
  // the rills' water and everything else: dark
  return { light: LIGHT.NONE, glass: GLASS.OFF }
}
