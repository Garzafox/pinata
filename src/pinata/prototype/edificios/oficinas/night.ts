// PROTOTYPE — the Oficinas Generales and the Parque Acero's grandstand at night (../fx/buildings.ts reads `light`). No
// night photo of either was found (w03 is at dusk, the field lights off), so the plan takes the park's own habits (Prieto's
// white render softly washed, Nave Lewis's warm glass) and the place's character: the offices' white walls washed soft
// white, their ribbon windows a dim warm (the administration keeps some evening hours), the entrance brighter; the
// field's six light towers glowing white in their lamp frames (variant L puts the lamps' faces in role 'glass'), their
// red masts dark; the stands as if under them: the field wall's green and the seats faintly washed white, the dugouts
// warm inside, lamplight along the front aisle, the roof's red underside lit a little from the seats; the roof's top,
// the columns, the solar panels (mirror, nothing behind) and the flat roofs dark.
import { type FxPartInfo, GLASS, LIGHT, type LightSpec, TINT, tinted } from '../fx/plan'

export function light(p: FxPartInfo): LightSpec {
  const id = p.id
  if (p.kind === 'sign') return { light: LIGHT.SIGN }
  // the offices: soft white walls, warm windows; the west wing (the entrance on E5) a little brighter
  if (id === 'office-west') return { ...tinted({ light: LIGHT.UPLIGHT, strength: 0.3 }, TINT.WHITE), glass: GLASS.WARM, glassStrength: 0.55 }
  if (/^office-(tip|link|south|head|corner)$/.test(id)) return { ...tinted({ light: LIGHT.UPLIGHT, strength: 0.25 }, TINT.WHITE), glass: GLASS.WARM, glassStrength: 0.4 }
  // the field lights: the lamp frames' faces glow white; the masts stay dark
  if (id.startsWith('tower-') && id.endsWith('-lamps')) return { light: LIGHT.NONE, glass: GLASS.WHITE, glassStrength: 1.0 }
  // the stands under them: the green wall and the seats washed faintly white, the dugouts warm inside
  if (id.startsWith('stands-field-wall')) return tinted({ light: LIGHT.UPLIGHT, strength: 0.35 }, TINT.WHITE)
  if (id.startsWith('stands-seats')) return tinted({ light: LIGHT.UPLIGHT, strength: 0.18 }, TINT.WHITE)
  if (id.startsWith('stands-dugout')) return { light: LIGHT.NONE, glass: GLASS.WARM, glassStrength: 0.7 }
  if (id === 'stands-aisle') return { light: LIGHT.GROUND }
  // the roof's red underside caught a little from below
  if (id.startsWith('roof-') && p.kind === 'canopy') return tinted({ light: LIGHT.UPLIGHT, strength: 0.15 }, TINT.WHITE)
  return { light: LIGHT.NONE, glass: GLASS.OFF }
}
