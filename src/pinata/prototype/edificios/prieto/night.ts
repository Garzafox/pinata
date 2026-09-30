// PROTOTYPE — the Auditorio Carlos Prieto and the Escuela Adolfo Prieto at night (../fx/buildings.ts reads `light`;
// variant L reads WATER_SPOTS for the basins' underwater lamps). No night photo of either was found, so the plan takes
// the park's own habits (the Auditorio Banamex's warm entrance, Nave Lewis's warm glass, lamplight on the plazas) and
// the buildings' character: the school's white front softly washed white, its windows warm (a teaching centre with
// evening workshops), the fretwork portal lit brighter over its warm doors, its lettering glowing; the auditorio's Art
// Déco front washed warm gold on its pylons and porch, its doors warm, the hall's high windows a dim warm; the red roofs,
// the sheet roofs and the plant dark; the Obreros del Acero uplit gold from its basin, both basins lit from under the
// water (their own lamps, kit water: LIGHT.NONE here); lamplight on the Explanada, the steps and the garden's walks.
import { type FxPartInfo, GLASS, LIGHT, type LightSpec, TINT, tinted } from '../fx/plan'
import type { WaterSpot } from '../kit/water'
import type { V2 } from '../kit/parts'
import { park } from './info'

export function light(p: FxPartInfo): LightSpec {
  const id = p.id
  if (p.kind === 'sign') return { light: LIGHT.SIGN }
  // the school
  if (id === 'school') return { ...tinted({ light: LIGHT.UPLIGHT, strength: 0.3 }, TINT.WHITE), glass: GLASS.WARM, glassStrength: 0.5 }
  if (id === 'school-plinth') return tinted({ light: LIGHT.UPLIGHT, strength: 0.25 }, TINT.WHITE)
  if (id === 'school-portal') return tinted({ light: LIGHT.UPLIGHT, strength: 0.85 }, TINT.WHITE)
  if (id === 'school-doors' || id === 'aud-doors') return { light: LIGHT.NONE, glass: GLASS.WARM, glassStrength: 0.95 }
  if (id === 'school-landing' || id === 'school-steps' || id === 'school-ramp') return { light: LIGHT.GROUND }
  // the auditorio: its Déco front warm gold, its blocks' windows warm, the hall's high windows dim
  if (id.startsWith('aud-pylon-')) return { ...tinted({ light: LIGHT.UPLIGHT, strength: 0.9 }, TINT.GOLD), glass: GLASS.WARM, glassStrength: 0.6 }
  if (id === 'aud-porch-lintel' || id === 'aud-porch-back') return tinted({ light: LIGHT.UPLIGHT, strength: 0.6 }, TINT.GOLD)
  if (id === 'aud-foyer-n' || id === 'aud-foyer-s' || id === 'aud-foyer-upper') return { ...tinted({ light: LIGHT.UPLIGHT, strength: 0.35 }, TINT.WHITE), glass: GLASS.WARM, glassStrength: 0.45 }
  if (id === 'aud-south' || id === 'aud-east') return { light: LIGHT.NONE, glass: GLASS.WARM, glassStrength: 0.3 }
  if (id === 'aud-hall') return { light: LIGHT.NONE, glass: GLASS.WARM, glassStrength: 0.4 }
  // the fountain's sculpture uplit gold; the water lights itself
  if (id === 'obreros-statue') return tinted({ light: LIGHT.UPLIGHT, strength: 1.0 }, TINT.GOLD)
  if (id.startsWith('water-')) return { light: LIGHT.NONE, glass: GLASS.OFF }
  // lamplight on the Explanada and the garden's walks
  if (id === 'plaza' || id === 'garden-walks') return { light: LIGHT.GROUND }
  return { light: LIGHT.NONE, glass: GLASS.OFF }
}

/** the basins' underwater lamps (the landmark's frame: x, z): four round the Obreros del Acero's pedestal, warm white;
 *  two in the garden's basin, aqua */
const OBREROS: V2 = park([143.08, -84.13])
const GARDEN: V2 = park([198.7, -41.98])
const ring = (c: V2, r: number, n: number, color: string, a0 = 0.35): WaterSpot[] =>
  Array.from({ length: n }, (_, k) => ({ at: [c[0] + r * Math.cos(a0 + (k * 2 * Math.PI) / n), c[1] + r * Math.sin(a0 + (k * 2 * Math.PI) / n)] as V2, color, r: 1.9 }))
export const WATER_SPOTS: WaterSpot[] = [...ring(OBREROS, 2.3, 4, '#ffe2b0'), ...ring(GARDEN, 1.8, 2, '#9fe6e6')]
