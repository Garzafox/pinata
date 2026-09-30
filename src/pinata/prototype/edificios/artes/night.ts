// PROTOTYPE — the Centro de las Artes at night (../fx/buildings.ts reads it). From its one night photo (images/artes/
// w01: the Cineteca's gable washed warm amber from below, the glazed porch bright, the banner lit) and the park's other
// brick halls (Nave Lewis's plan): the naves' and the annexes' brick washed warm gold from below, their windows and the
// clerestory bands glowing amber inside; the entrances' glass brightest; the signs and the banners glowing; the white
// chimney softly uplit white; the sculptures uplit; lamplight on the paving. The roof sheets, the Cineteca's dark canopy
// and porch box, the white block, the plant yard and the machinery (the pylon, the water tower) stay dark, so the steel
// reads apart from the brick at night too.
import { type FxPartInfo, GLASS, LIGHT, type LightSpec, TINT, tinted } from '../fx/plan'

export function light(p: FxPartInfo): LightSpec {
  const id = p.id
  if (p.kind === 'sign') return { light: LIGHT.SIGN }
  if (p.kind === 'flags') return { light: LIGHT.SIGN, strength: 0.4 }
  // the naves' brick washed gold, their windows (glass-role cells in the walls) warm
  if (id === 'cda1' || id === 'cda2') return { light: LIGHT.UPLIGHT, strength: 0.38, glass: GLASS.WARM, glassStrength: 0.5 }
  if (id === 'annex-nw' || id === 'annex-se') return { light: LIGHT.UPLIGHT, strength: 0.3, glass: GLASS.WARM, glassStrength: 0.4 }
  // the clerestory bands, lit from inside; the entrances' glass brightest
  if (/clerestory/.test(id)) return { light: LIGHT.NONE, glass: GLASS.WARM, glassStrength: 0.45 }
  if (id === 'cda1-entrance-w-glass' || id === 'cda2-entrance-glass') return { light: LIGHT.NONE, glass: GLASS.WARM, glassStrength: 0.9 }
  if (id === 'cda1-porch-e') return { light: LIGHT.NONE, glass: GLASS.WARM, glassStrength: 0.85 }
  // the white chimney, the sculptures
  if (id === 'chimney') return tinted({ light: LIGHT.UPLIGHT, strength: 0.4 }, TINT.WHITE)
  if (id.startsWith('sculpture-') && p.kind === 'box') return tinted({ light: LIGHT.UPLIGHT, strength: 0.7 }, TINT.WHITE)
  // lamplight on the paving
  if (id === 'plaza-west' || id === 'apron-east' || id === 'apron-cda2') return { light: LIGHT.GROUND }
  return { light: LIGHT.NONE, glass: GLASS.OFF }
}
