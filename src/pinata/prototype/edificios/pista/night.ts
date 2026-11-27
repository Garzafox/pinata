// PROTOTYPE — the Pista de Hielo at night (../fx/buildings.ts reads `light`). No night photo of the rink was found, so
// the plan takes the park's own habits (the Centro de las Artes' and Carlos Prieto's: the walls washed from below, warm
// windows, lit signs, lamplight on the paving) and the hall's character: an ice rink open into the evening, its cream
// panels washed a cool white, its red frieze, parapets and frame uplit gold so the steel cage reads at night; the
// entrance range and its block washed white with the TAQUILLA and the display windows warm, the glass doors brightest;
// the boards lit; lamplight on the forecourt and the walks. The penthouses, the flat roof, the duct and its drums, the
// awnings and the sheds stay dark; the old motor only faintly uplit on its plinth, a relic, not a lamp.
import { type FxPartInfo, GLASS, LIGHT, type LightSpec, TINT, tinted } from '../fx/plan'

export function light(p: FxPartInfo): LightSpec {
  const id = p.id
  if (p.kind === 'sign') return { light: LIGHT.SIGN }
  // the hall's cream walls a cool white wash; the red frieze, the parapets and the frame's columns gold
  if (id === 'hall') return tinted({ light: LIGHT.UPLIGHT, strength: 0.32 }, TINT.WHITE)
  if (id === 'hall-frieze' || id.startsWith('hall-parapet')) return { light: LIGHT.UPLIGHT, strength: 0.55 }
  if (id.startsWith('col-')) return { light: LIGHT.UPLIGHT, strength: 0.45 }
  // the entrance: the range and its block washed white, their windows warm, the glass doors brightest
  if (id === 'range') return { ...tinted({ light: LIGHT.UPLIGHT, strength: 0.3 }, TINT.WHITE), glass: GLASS.WARM, glassStrength: 0.8 }
  if (id === 'entry') return tinted({ light: LIGHT.UPLIGHT, strength: 0.4 }, TINT.WHITE)
  if (id === 'entry-doors') return { light: LIGHT.NONE, glass: GLASS.WARM, glassStrength: 0.95 }
  // the old motor, faintly
  if (id === 'motor') return { light: LIGHT.UPLIGHT, strength: 0.3 }
  // lamplight on the paving
  if (id === 'apron') return { light: LIGHT.GROUND }
  return { light: LIGHT.NONE, glass: GLASS.OFF }
}
