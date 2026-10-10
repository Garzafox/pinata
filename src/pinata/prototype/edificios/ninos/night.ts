// PROTOTYPE — Niños CONARTE and the Muscera at night (../fx/buildings.ts reads it). No night photo of either was found,
// so the plan takes the park's own habits (the Centro de las Artes' and the Papalote's brick naves washed warm gold,
// their windows warm; the Prieto's white render washed white; lamplight on the plazas) and the buildings' character:
// Niños' pale brick softly uplit gold, its arched windows and the clerestory band warm (a library with evening
// workshops), its glazed entrance brightest, the yellow frame and louvres glowing faintly in their own yellow, its
// sign glowing; the white annex faintly washed; the Muscera's cream stucco and cornice washed white, its windows and
// the shop's glass warm, its letters glowing over the dark portal; lamplight on the paving. The roof sheets, the
// membrane roof, the portal, the awning, the plant and the hedge stay dark.
import { type FxPartInfo, GLASS, LIGHT, type LightSpec, TINT, tinted } from '../fx/plan'

export function light(p: FxPartInfo): LightSpec {
  const id = p.id
  if (p.kind === 'sign') return { light: LIGHT.SIGN }
  // Niños: the brick gold, its windows (glass-role cells in the walls) warm
  if (id === 'ninos') return { ...tinted({ light: LIGHT.UPLIGHT, strength: 0.36 }, TINT.GOLD), glass: GLASS.WARM, glassStrength: 0.5 }
  if (id === 'ninos-annex') return { ...tinted({ light: LIGHT.UPLIGHT, strength: 0.25 }, TINT.WHITE), glass: GLASS.WARM, glassStrength: 0.35 }
  if (id === 'ninos-clerestory') return { light: LIGHT.NONE, glass: GLASS.WARM, glassStrength: 0.45 }
  if (id === 'ninos-entrance') return { light: LIGHT.NONE, glass: GLASS.WARM, glassStrength: 0.9 }
  // the yellow frame and louvres glow faintly in their own yellow (SIGN at a fraction): a white-tinted uplight greyed
  // them (a tint keeps the print's brightness, not its colour), and as accent-role parts any uplight drew the rails'
  // lamp sparks on them, white bars every 2.4 m (../fx/night.ts)
  if (id === 'ninos-entrance-frame') return { light: LIGHT.SIGN, strength: 0.42 }
  if (id.startsWith('louvre-')) return { light: LIGHT.SIGN, strength: 0.3 }
  // the Muscera: its stucco and cornice white, its windows and the shop warm
  if (id === 'muscera') return { ...tinted({ light: LIGHT.UPLIGHT, strength: 0.32 }, TINT.WHITE), glass: GLASS.WARM, glassStrength: 0.45 }
  if (id === 'muscera-cornice') return tinted({ light: LIGHT.UPLIGHT, strength: 0.4 }, TINT.WHITE)
  // lamplight on the paving
  if (id === 'paving') return { light: LIGHT.GROUND }
  return { light: LIGHT.NONE, glass: GLASS.OFF }
}
