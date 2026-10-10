// PROTOTYPE — the Naves Generadores, Mitsubishi y Sopladores at night (../fx/buildings.ts reads `light`). No night
// photo of them was found, so the plan takes the park's other brick halls (the Centro de las Artes', Nave Lewis's: brick
// washed warm gold from below, windows warm) and the buildings' use (the Mitsubishi an events forum, the Generadores a
// design house): the three naves' brick uplit gold, the Mitsubishi's stepped gables a little brighter, its oculi and
// glass blocks glowing warm, the windows warm (dimmer in the aisles and the core); the doors take the walls' wash; the
// roofs (part of each hall, so lit only as the wash fades up them), the plant and the machinery (the ducts, the cyclone,
// the platform) stay dark, so the steel reads apart from the brick at night too; lamplight on the Explanada, the
// Mitsubishi's landing and steps; the lawns, the fence and the yard dark; the back-of-house dark but for a few dim
// windows. No water here.
import { type FxPartInfo, GLASS, LIGHT, type LightSpec } from '../fx/plan'

export function light(p: FxPartInfo): LightSpec {
  const id = p.id
  if (p.kind === 'sign') return { light: LIGHT.SIGN }
  // the naves' brick washed gold, their windows (glass-role cells in the walls) warm
  if (id === 'mit-hall') return { light: LIGHT.UPLIGHT, strength: 0.42, glass: GLASS.WARM, glassStrength: 0.6 }
  if (id === 'gen-hall' || id === 'sop-hall') return { light: LIGHT.UPLIGHT, strength: 0.36, glass: GLASS.WARM, glassStrength: 0.5 }
  if (id === 'gen-aisle-n' || id === 'gen-aisle-s') return { light: LIGHT.UPLIGHT, strength: 0.26, glass: GLASS.WARM, glassStrength: 0.4 }
  // the Mitsubishi's stepped gables and their oculi
  if (id.startsWith('mit-parapet-')) return { light: LIGHT.UPLIGHT, strength: 0.5 }
  if (id.startsWith('mit-oculus-')) return { light: LIGHT.UPLIGHT, strength: 0.5, glass: GLASS.WARM, glassStrength: 0.8 }
  // the doors in the walls' wash
  if (id === 'mit-door-s' || id === 'mit-door-e' || id.startsWith('sop-door-')) return { light: LIGHT.UPLIGHT, strength: 0.3 }
  if (id === 'gen-core') return { light: LIGHT.NONE, glass: GLASS.WARM, glassStrength: 0.35 }
  // lamplight on the Explanada and the Mitsubishi's landing and steps
  if (id === 'explanada' || id === 'mit-landing' || id === 'mit-steps') return { light: LIGHT.GROUND }
  // the back-of-house: a few dim windows
  if (id.startsWith('b7') && id !== 'b759-canopy') return { light: LIGHT.NONE, glass: GLASS.WARM, glassStrength: 0.25 }
  // the machinery, the plant, the lawns, the fence, the yard, the canopy: dark
  return { light: LIGHT.NONE, glass: GLASS.OFF }
}
