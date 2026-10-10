// PROTOTYPE — the Casa Rosa and the Archivo Histórico at night (../fx/buildings.ts reads `light`). The only night photos
// are the Casa Rosa's projection-mapping shows (images/casaRosa w03, w04: its west front lit by the projector, the
// north-west wing washed violet from a ground uplight), so the plan takes those and the park's other brick buildings
// (the Centro de las Artes' and Papalote's): the Casa Rosa's pink walls washed from below in a soft pink, its windows
// and its porch door warm, the porch's white posts and ceiling softly lit white, lamplight on the porch floor, the steps
// and the walk; the Archivo's brick washed warm gold from below, its windows a dim warm (the state archive, evenings
// quiet), the entrance bay and its piers brighter, the clock gable uplit (the clock's print reads in it), the iron
// door warm from the hall behind, the skylight faintly warm; lamplight on the plaza, the apron, the landing and the
// steps; the well softly uplit. The tile hips, the flat roofs, the plant, the basement and the patio stay dark.
import { type FxPartInfo, GLASS, LIGHT, type LightSpec, TINT, tinted } from '../fx/plan'

export function light(p: FxPartInfo): LightSpec {
  const id = p.id
  // the Casa Rosa
  if (id === 'casa' || id === 'casa-wing') return { ...tinted({ light: LIGHT.UPLIGHT, strength: 0.4 }, TINT.PINK), glass: GLASS.WARM, glassStrength: 0.55 }
  if (id === 'casa-annex') return { ...tinted({ light: LIGHT.UPLIGHT, strength: 0.25 }, TINT.PINK), glass: GLASS.WARM, glassStrength: 0.4 }
  if (id.startsWith('casa-porch-post') || id === 'casa-porch-roof') return tinted({ light: LIGHT.UPLIGHT, strength: 0.45 }, TINT.WHITE)
  if (id === 'casa-porch' || id === 'casa-steps' || id === 'casa-walk') return { light: LIGHT.GROUND }
  // the Archivo
  if (id === 'archivo' || id === 'archivo-wing-w' || id === 'archivo-wing-e') return { ...tinted({ light: LIGHT.UPLIGHT, strength: 0.38 }, TINT.GOLD), glass: GLASS.WARM, glassStrength: 0.35 }
  if (id === 'archivo-bay') return { ...tinted({ light: LIGHT.UPLIGHT, strength: 0.6 }, TINT.GOLD), glass: GLASS.WARM, glassStrength: 0.7 }
  if (id === 'archivo-pier-w' || id === 'archivo-pier-e' || id.startsWith('archivo-cheek')) return tinted({ light: LIGHT.UPLIGHT, strength: 0.6 }, TINT.GOLD)
  if (id === 'archivo-clock') return tinted({ light: LIGHT.UPLIGHT, strength: 0.75 }, TINT.WHITE)
  if (id === 'archivo-doors') return { light: LIGHT.NONE, glass: GLASS.WARM, glassStrength: 0.9 }
  if (id === 'archivo-skylight') return { light: LIGHT.NONE, glass: GLASS.WARM, glassStrength: 0.15 }
  if (id === 'archivo-plaza' || id === 'archivo-apron' || id === 'archivo-landing' || id === 'archivo-steps') return { light: LIGHT.GROUND }
  if (id === 'archivo-well') return tinted({ light: LIGHT.UPLIGHT, strength: 0.5 }, TINT.GOLD)
  return { light: LIGHT.NONE, glass: GLASS.OFF }
}
