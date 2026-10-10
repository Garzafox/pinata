// PROTOTYPE — the Salón de la Fama del Béisbol Mexicano at night (../fx/buildings.ts reads it). No night photo of it was
// found, so the plan takes the park's other brick buildings' (the Centro de las Artes', the Papalote's: the brick washed
// warm gold from below, the windows warm) and the museum's own character: its brick range softly uplit gold, the vaults'
// high walls and the chimney a little brighter (the silhouette from the park), the canal front's strip windows and the
// east wing's arched windows warm; the portal's arch washed brighter over its glass front, glowing warm from the lobby;
// the lettered wall washed and its letters lit; the pitcher uplit cool white from his stone bed; lamplight on the
// forecourt and the round plaza. The batting cages, the pergola, the roof garden, the seating terrace and the flat
// roofs stay dark.
import { type FxPartInfo, GLASS, LIGHT, type LightSpec, TINT, tinted } from '../fx/plan'

const gold = (strength: number, glassStrength = 0) => ({ ...tinted({ light: LIGHT.UPLIGHT, strength }, TINT.GOLD), glass: glassStrength ? GLASS.WARM : GLASS.OFF, glassStrength })

export function light(p: FxPartInfo): LightSpec {
  const id = p.id
  if (p.kind === 'sign') return { light: LIGHT.SIGN }
  // the entrance: the portal's arch brighter, its glass warm from the lobby
  if (id === 'portal-vidrio') return { light: LIGHT.NONE, glass: GLASS.WARM, glassStrength: 0.95 }
  if (id === 'portal-cabeza' || id.startsWith('portal-pilar')) return gold(0.6)
  if (id === 'portal-cuerpo') return { light: LIGHT.NONE, glass: GLASS.OFF }
  if (id === 'ala-letrero') return gold(0.5)
  // the vaulted blocks and the chimney: the silhouette, a little brighter
  if (id === 'mitras-1' || id === 'mitras-2' || id === 'ala-este') return gold(0.42, 0.55)
  if (id === 'chimenea') return gold(0.55)
  // the rest of the brick range, its windows warm
  if (id === 'ala-norte' || id === 'ala-norte-m' || id === 'ala-jardin') return gold(0.32, 0.5)
  if (id === 'nave' || id === 'boveda-oeste' || id === 'torre-oeste' || id.startsWith('bahia') || id === 'mirador-punta' || id === 'portal-enlace') return gold(0.3)
  // the pitcher, cool white from his bed
  if (id === 'estatua-pitcher') return tinted({ light: LIGHT.UPLIGHT, strength: 0.8 }, TINT.WHITE)
  // lamplight on the forecourt and the round plaza
  if (id === 'plaza-diamante' || id === 'plaza-circular') return { light: LIGHT.GROUND }
  // the cages, the pergola, the roof garden, the seats: dark
  return { light: LIGHT.NONE, glass: GLASS.OFF }
}
